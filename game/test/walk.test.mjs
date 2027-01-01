import test from 'node:test'
import assert from 'node:assert/strict'
import { getEventListeners } from 'node:events'
import { createWalk } from '../walk.mjs'
import { initializeGates, advanceGates, commandGate } from '../../viewer/control/gates.js'
import { inside, floorHeight } from '../../viewer/control/deck.js'

function aboard(position, {load = 'apc', reduced = true, model} = {}) {
  const v = {load, pose:{}, landed:false}
  initializeGates(v)
  const s = {view:'walk', paused:false, walkEye:position, damage:{repair:0}, mission:{result:'playing'}}
  const camera = {aspect:16/9, fov:48, near:.07, position:{set(...p){camera.eye = p}},
    rotation:{set(...angles){camera.angles = angles}}, updateProjectionMatrix(){}, updateMatrixWorld(){}}
  const canvas = Object.assign(new EventTarget(), {
    ownerDocument:{defaultView:{matchMedia:() => ({matches:reduced})}},
    clientHeight:720, style:{touchAction:'auto'}, focus(){this.focused = true},
    getBoundingClientRect:() => ({width:1280, left:0}), getAttribute:() => null,
    removeAttribute(){delete this.tabIndex}
  })
  const actions = []
  const walk = createWalk({camera, canvas, model, viewerState:v, dispatch:a => actions.push(a)})
  const emit = (type, props = {}) =>
    canvas.dispatchEvent(Object.assign(new Event(type,{cancelable:true}), props))
  const key = (code, down = true, extra = {}) => emit(down ? 'keydown' : 'keyup', {code,...extra})
  const pointer = (type, x, y, pointerId = 1, pointerType = 'mouse') =>
    emit('pointer' + type, {button:0, clientX:x, clientY:y, pointerId, pointerType})
  const run = (seconds, hz = 60) => {
    for (let i = 0; i < Math.round(seconds * hz); i++) {
      // Only the shell's model.update should advance the shared doors.
      if (!s.paused) advanceGates(v,1/hz)
      walk.update(s,1/hz)
    }
  }
  const look = yaw => {
    const dx = (yaw - v.yaw) * canvas.clientHeight / 2.65
    pointer('down',500,200)
    pointer('move',500+dx,200)
    pointer('up',500+dx,200)
    walk.update(s,0)
  }
  walk.enter(s)
  return {walk, s, v, canvas, camera, actions, emit, key, pointer, run, look}
}

test('listening stations put you on the right deck with a clear sightline, including after a reload',()=>{
  const {walk,s,v,actions}=aboard()
  const records={tern:true,'orbit-scope':true,'jovian-scope':true}
  s.voyage={outside:false,records}
  for(const [station,room,id] of [['avionics','avionics','bearing'],['med','med bay','breath'],
      ['robot','port robot bay','thread'],['avionics','avionics','contact']]){
    walk.enter(s,station)
    assert.equal(s.room,room)
    const [x,,z]=s.walkEye
    assert.ok(inside(x,z,v.load))
    for(const spot of [station,undefined]){
      walk.enter(s,spot)
      walk.interact(s)
      assert.deepEqual(actions.pop(),{type:'inspect',id},station+' · '+walk.prompt(s))
    }
    records[id]=true
  }
  walk.dispose()
})

test('the five station cuts land on the actual deck and present the corresponding action', () => {
  const {walk,s,v,camera,actions,canvas} = aboard()
  for (const [station,room,hint,action] of [
    ['bridge','bridge',/captain/i,{type:'view',view:'cockpit'}],
    ['engineering','workshop',/manual repair/i,{type:'manualRepair'}],
    ['bay','bay',/cargo manifest/i,{type:'panel',id:'logbook',file:2}],
    ['lounge','lounge',/case file/i,{type:'panel',id:'logbook',file:1}],
    ['lab','lab',/navigation chart/i,{type:'panel',id:'nav'}]
  ]) {
    walk.enter(s,station)
    const [x,y,z] = s.walkEye
    assert(inside(x,z,v.load))
    assert.equal(y, floorHeight()(x,z) + 1.54)
    assert.equal(s.room,room)
    assert.deepEqual(camera.eye,v.position)
    assert.deepEqual(s.walkEye,v.position)
    assert.equal(camera.near,.024)
    assert.equal(v.seat,null)
    assert.match(walk.prompt(s),hint)
    walk.interact(s)
    assert.deepEqual(actions.pop(),action)
  }
  assert.equal(getEventListeners(canvas,'keydown').length,1)
  assert(canvas.focused)
  assert.doesNotThrow(() => JSON.stringify(s))
  v.load = 'freight'
  walk.enter(s,'bay')
  assert(inside(s.walkEye[0],s.walkEye[2],v.load))
  assert.equal(s.room,'bay')
})

test('deck velocity integrates consistently and diagonal movement cannot stack speed', () => {
  function distance(hz, diagonal = false, sprint = false) {
    const {s,run,key,look} = aboard([0,-.96,67],{load:'empty'})
    look(0)
    key('KeyW')
    if (diagonal) key('KeyD')
    if (sprint) key('ShiftRight')
    run(.5,hz)
    return Math.hypot(s.walkEye[0],s.walkEye[2]-67)
  }
  const normal = distance(30)
  assert(normal > .9 && normal < 1)
  assert(Math.abs(distance(120)-normal) < 1e-8)
  assert(Math.abs(distance(60,true)-normal) < 1e-8)
  assert(distance(60,false,true) > 2 * normal)
})

test('a sprint stops at a sealed pressure door until its real leaves have cleared', () => {
  const {s,v,actions,walk,run,look,key} = aboard([4.55,1.54,43])
  look(0)
  const gate = v.gateIndex.fwdS
  assert(commandGate(v,gate.id,false))
  run(1.3)
  key('KeyW')
  key('ShiftLeft')
  run(.8)
  const stop = s.walkEye[2]
  assert(Math.abs(stop - gate.z - gate.clearance) < .001)
  assert.match(walk.prompt(s),/Open Forward bulkhead/)
  walk.interact(s)
  run(.65)
  assert.match(walk.prompt(s),/Opening/)
  assert.equal(s.walkEye[2],stop)
  run(.8)
  assert(s.walkEye[2] < gate.z)
  assert.deepEqual(actions,[])
  look(Math.PI)
  assert.match(walk.prompt(s),/Seal Forward bulkhead/)
  walk.interact(s)
  assert.equal(gate.open,false)
})

test('at either side of every sill, I targets the near hatch even with another directly behind it', () => {
  const {s,v,walk,look} = aboard()
  for (const g of v.gates.filter(g => g.passage)) {
    const across = g.axis === 'x'
    for (const side of [-1,1]) {
      const offset = side * (g.clearance + .02)
      s.walkEye = [across ? g.x : g.line + offset, g.y + 1.54, across ? g.line + offset : g.z]
      walk.enter(s)
      look(across ? (side > 0 ? 0 : Math.PI) : -side * Math.PI / 2)
      const hint = walk.prompt(s)
      assert(hint.includes(g.title) || (g.mark && hint.includes(g.mark)), g.id + ' · ' + hint)
    }
  }
})

test('the bay lock seals, equalizes and opens before a walk down the transverse stairs', () => {
  const {s,v,walk,run,look,key} = aboard([4.55,1.54,58.7])
  const {stairS,baylockS} = v.gateIndex
  look(Math.PI)
  assert.match(walk.prompt(s),/Cycle.*stairhead/)
  walk.interact(s)
  assert(!baylockS.open && stairS.pending)
  assert.match(walk.prompt(s),/Sealing/)
  key('KeyW')
  run(1.4)
  assert.equal(baylockS.progress,0)
  assert.match(walk.prompt(s),/Equalizing/)
  run(2)
  assert(stairS.progress < 1)
  assert(s.walkEye[2] < stairS.z)
  run(.7)
  key('KeyW',false)
  run(.25)
  assert.equal(stairS.progress,1)
  assert.equal(s.room,'starboard landing')
  key('KeyD')
  run(1.8)
  assert.equal(s.room,'bay landing')
  assert(Math.abs(s.walkEye[1]+.96) < .001)
})

test('looking down selects the bridge floor hatch and its open lip halts a stride', () => {
  const {walk,s,v,look,pointer,key,run} = aboard([0,1.6,35.4])
  const hatch = v.gateIndex.podHatch
  look(0)
  assert.doesNotMatch(walk.prompt(s),/escape hatch/)
  pointer('down',600,250)
  pointer('move',600,500)
  pointer('up',600,500)
  run(.1)
  assert.match(walk.prompt(s),/Open Bridge escape hatch/)
  walk.interact(s)
  run(1.8)
  assert.equal(hatch.progress,1)
  key('KeyW')
  run(.5)
  assert(Math.abs(s.walkEye[2] - hatch.z - hatch.width / 2 - .2) < .001)
})

test('restoring a saved position uses the actual floor and the nearby system', () => {
  const {walk,s,actions,look} = aboard([0,200,40.2])
  look(0)
  assert.equal(s.room,'avionics')
  assert.deepEqual(s.walkEye,[0,1.54,40.2])
  walk.interact(s)
  assert.deepEqual(actions.pop(),{type:'panel',id:'nav'})
  s.walkEye = [0,1.54,-50]
  walk.enter(s)
  assert.equal(s.room,'bridge')
})

test('the workshop wall shields the bay lock and repairs can take over from Patch', () => {
  const {walk,s,v,actions,look} = aboard([3,1.54,57.15])
  const lock = v.gateIndex.baylockS
  look(Math.atan2(lock.x - 3, 57.15 - lock.z))
  Object.assign(s.damage, {breach:true,bot:true,repair:.24999999999})
  assert.match(walk.prompt(s),/Take over from Patch.*25%/)
  walk.interact(s)
  assert(lock.open)
  assert.deepEqual(actions.pop(),{type:'manualRepair'})
  Object.assign(s.damage, {manual:true,bot:false,repair:.75})
  assert.match(walk.prompt(s),/Repair cycle.*75%/)
  walk.interact(s)
  assert.deepEqual(actions,[])
})

test('the shell owns shortcuts, pause and returning to flight, with no latched inputs', () => {
  const {s,walk,run,key,emit,pointer,actions,camera,canvas} = aboard()
  assert(key('KeyC') && key('KeyI') && key('KeyW',true,{ctrlKey:true}))
  assert.equal(key('KeyW'),false)
  run(.25)
  const here = s.walkEye
  const angles = camera.angles
  s.paused = true
  run(.2)
  assert(key('KeyW'))
  pointer('down',20,30)
  pointer('move',120,110)
  walk.interact(s)
  assert.equal(walk.prompt(s),'')
  s.paused = false
  run(.5)
  assert.deepEqual(s.walkEye,here)
  assert.deepEqual(camera.angles,angles)
  key('KeyW')
  emit('blur')
  run(.2)
  assert.deepEqual(s.walkEye,here)
  s.view = 'cockpit'
  assert(key('KeyD'))
  walk.update(s,.1)
  walk.interact(s)
  assert.deepEqual(actions,[])
  assert.equal(s.walkEye,null)
  assert.equal(s.room,'')
  assert.equal(camera.fov,48)
  assert.equal(camera.near,.07)
  assert.equal(canvas.style.touchAction,'auto')
  assert.equal(canvas.tabIndex,undefined)
  walk.dispose()
  walk.enter(s,'bridge')
  for (const type of ['keydown','keyup','blur','pointerdown','pointermove','pointerup','pointercancel','lostpointercapture']) {
    assert.equal(getEventListeners(canvas,type).length,0)
  }
})

test('a short click operates nearby hardware, while a look gesture never raycasts', () => {
  let casts = 0, distance = 1.5
  const model = {rayHit(){casts++; return {distance,point:{x:0,y:1.6,z:37.16}}}, pickGate:() => null}
  const {pointer,actions,run,key,camera} = aboard(null,{model})
  pointer('down',400,300)
  pointer('move',500,250)
  pointer('up',500,250)
  run(.1)
  assert.equal(casts,0)
  assert(camera.angles[0] > 0)
  key('ArrowLeft')
  const yaw = camera.angles[1]
  run(.1)
  assert(camera.angles[1] > yaw)
  for (distance of [4,1.5]) {
    pointer('down',400,300)
    pointer('up',400,300)
  }
  assert.equal(casts,2)
  assert.deepEqual(actions,[{type:'view', view:'cockpit'}])
})

test('independent touch movement and look stop on cancellation, including camera bob', () => {
  const {pointer,run,s,v} = aboard([0,-.96,67],{load:'empty',reduced:false})
  const yaw = v.yaw
  pointer('down',200,500,1,'touch')
  pointer('down',800,300,2,'touch')
  pointer('move',200,430,1,'touch')
  pointer('move',900,310,2,'touch')
  run(.45)
  assert(s.walkEye[2] < 66.4)
  assert.notEqual(s.walkEye[1],-.96)
  assert(v.yaw > yaw)
  pointer('cancel',200,430,1,'touch')
  pointer('cancel',900,310,2,'touch')
  run(1)
  const still = s.walkEye
  assert(Math.abs(still[1]+.96) < 1e-7)
  pointer('move',200,430,1,'touch')
  run(.5)
  assert.equal(s.walkEye[2],still[2])
})

test('relative look follows an existing canvas pointer lock only while playing', () => {
  const {canvas,s,emit,run,v} = aboard()
  const start = v.yaw
  canvas.ownerDocument.pointerLockElement = canvas
  const turn = () => emit('pointermove',{pointerId:1,movementX:100,movementY:0})
  turn()
  run(.05)
  assert(Math.abs(v.yaw - start - .22) < 1e-8)
  const heading = v.yaw
  s.mission.result = 'lost'
  turn()
  run(.05)
  assert.equal(v.yaw,heading)
})
