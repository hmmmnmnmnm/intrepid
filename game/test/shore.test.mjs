import test from 'node:test'
import assert from 'node:assert/strict'
import {getEventListeners} from 'node:events'
import {createShore} from '../shore.mjs'

const lift = {id:'lift',name:'Board Intrepid',p:[0,1,-42],range:5}
const mast = {id:'mast',name:'Survey mast',p:[10,1,-70],range:3}
const ship = [-5,-44,5,44]
const near = (a,b,epsilon=1e-7) => assert.ok(Math.abs(a-b) <= epsilon, `${a} expected ${b}`)

function outside({colliders=[ship], sites=[lift,mast], next='', place='rocky',
  docked=false, saved, reduced=true} = {}) {
  const layout = {colliders,sites}
  const s = {
    mode:'campaign', view:'walk', place, paused:false, landed:!docked,
    voyage:{outside:true,docked}, mission:{result:'playing'}, trade:{cell:false},
    shore:saved, evidence:{found:{},next}
  }
  const camera = {
    aspect:16/9, near:.25, fov:48, position:{set(...p){camera.p=p}},
    rotation:{set(...args){camera.angles=args}}, updateProjectionMatrix(){}, updateMatrixWorld(){}
  }
  const captured = new Set()
  const canvas = Object.assign(new EventTarget(), {
    ownerDocument:{defaultView:{matchMedia:() => ({matches:reduced})}},
    style:{touchAction:'auto'}, clientHeight:720, focus(){this.focused=true},
    getBoundingClientRect:() => ({left:30,width:1200}), getAttribute:() => null,
    removeAttribute(){delete this.tabIndex}, setPointerCapture:id => captured.add(id),
    hasPointerCapture:id => captured.has(id), releasePointerCapture:id => captured.delete(id)
  })
  const actions = []
  const shore = createShore({camera,canvas,dispatch:a => actions.push(a)})
  const emit = (type, props={}) =>
    canvas.dispatchEvent(Object.assign(new Event(type,{cancelable:true}), props))
  const key = (code, pressed=true, more={}) => emit(pressed?'keydown':'keyup', {code,...more})
  const pointer = (action, x, y, id=1, kind='mouse') => {
    if (action === 'up' || action === 'cancel') captured.delete(id)
    return emit('pointer'+action, {pointerId:id, pointerType:kind, clientX:x, clientY:y, button:0})
  }
  function advance(seconds, hz=60) {
    for (let i=0; i<Math.round(seconds*hz); i++) shore.update(s,1/hz)
  }
  shore.enter(s,layout)
  return {s,shore,layout,camera,canvas,captured,actions,key,pointer,emit,advance}
}

test('surface-local camera and a signed target bearing are available on entry', () => {
  const {s,camera,canvas,shore} = outside()
  assert.deepEqual(s.shore.p,[0,1.68,-48])
  assert.deepEqual(camera.p,s.shore.p)
  assert.deepEqual(camera.angles,[0,-0,0,'YXZ'])
  assert.equal(s.shore.near,'')
  assert.equal(s.shore.next,'mast')
  near(s.shore.bearing,Math.atan2(10,22))
  near(s.shore.distance,Math.hypot(10,.68,22))
  assert.match(s.shore.hint,/Survey mast.*right/)
  assert.equal(shore.prompt(s),'')
  assert.ok(canvas.focused)
  camera.aspect = .8
  shore.update(s,0)
  assert.ok(camera.fov > 72 && camera.near < .1)
  s.evidence.next = 'lift'
  shore.update(s,0)
  assert.match(s.shore.hint,/Board Intrepid.*turn around/)
})

test('movement is frame independent, level at steep pitch and normalized diagonally', () => {
  const distance = (hz, diagonal=false, sprint=false) => {
    const {s,key,advance} = outside()
    key('ArrowUp')
    advance(2,hz)
    assert.ok(s.shore.pitch > 1.4 && s.shore.pitch < Math.PI/2)
    key('KeyW')
    if (diagonal) key('KeyD')
    if (sprint) key('ShiftRight')
    advance(1,hz)
    return Math.hypot(s.shore.p[0],s.shore.p[2]+48)
  }
  const d = distance(30)
  assert.ok(d > 2.9 && d < 3.2)
  near(distance(120),d)
  near(distance(60,true),d)
  near(distance(30,false,true),2*d)
})

test('a sprint slides on a thin wall, stops in a corner and can back out', () => {
  const {s,key,advance} = outside({colliders:[[-9,-53.001,9,-53],[2,-55,2.001,-49]]})
  key('ShiftLeft')
  key('KeyW')
  advance(2,7)
  near(s.shore.p[2],-52.7,.0001)
  key('KeyD')
  advance(1,7)
  near(s.shore.p[0],1.7,.0001)
  near(s.shore.p[2],-52.7,.0001)
  key('KeyD',false)
  key('KeyW',false)
  key('KeyA')
  key('KeyS')
  advance(.6)
  assert.ok(s.shore.p[0]<0 && s.shore.p[2]>-51)
})

test('rounded suit clearance follows a jamb and distinguishes a passable door from a slit', () => {
  const {s,key,advance} = outside({colliders:[[0,-55,6,-50]],saved:{p:[-1,1.68,-49]}})
  key('KeyW')
  key('KeyD')
  advance(2)
  near(Math.hypot(s.shore.p[0],s.shore.p[2]+50),.3,.0001)
  for (const gap of [.25,.33]) {
    const a = outside({colliders:[[-6,-52,-gap,-51],[gap,-52,6,-51]]})
    a.key('KeyW')
    a.key('ShiftLeft')
    a.advance(2,10)
    if (gap < .3) assert.ok(a.s.shore.p[2] > -51)
    else assert.ok(a.s.shore.p[2] < -59)
  }
})

test('the playable plain has firm boundaries in all four directions', () => {
  for (const [x,z,code,axis,limit] of [[-114,0,'KeyA',0,-114.7],[114,0,'KeyD',0,114.7],
    [0,-174,'KeyW',2,-174.7],[0,99,'KeyS',2,99.7]]) {
    const {s,key,advance} = outside({saved:{p:[x,1.68,z]}})
    key(code)
    advance(1)
    near(s.shore.p[axis],limit,.0001)
  }
})

test('nearest interaction requires reach and a clear sightline, including on a restored save', () => {
  const sites = [lift,{id:'lab',name:'Lab',p:[0,1,-50],range:3},
    {id:'quarters',name:'Bunks',p:[2.6,1,-48],range:3},
    {id:'airlock',name:'Outer door',p:[-2.9,1,-48],range:3}]
  const {shore,s,actions} = outside({sites,place:'moon',next:'lab',
    colliders:[[-4,-49.1,4,-49],[2,-48.5,3,-47.5]],saved:{p:[0,1.68,-48],near:'lab'}})
  assert.equal(s.shore.near,'quarters')
  assert.equal(s.shore.next,'lab')
  assert.match(shore.prompt(s),/Inspect Bunks/)
  s.shore.near = 'lift'
  shore.interact(s)
  assert.deepEqual(actions,[{type:'inspect',id:'quarters'}])
  s.evidence.found.quarters = true
  assert.match(shore.prompt(s),/Review Bunks/)
})

test('the nose lift can be used at the hull and never from the spawn point', () => {
  const {s,shore,actions,key,advance} = outside({next:'lift'})
  shore.interact(s)
  assert.deepEqual(actions,[])
  key('KeyS')
  advance(2)
  near(s.shore.p[2],-44.3,.0001)
  assert.equal(s.shore.near,'lift')
  assert.match(shore.prompt(s),/Board Intrepid/)
  shore.interact(s)
  assert.deepEqual(actions,[{type:'board'}])
  s.voyage.outside = false
  shore.update(s,0)
  assert.equal(s.shore,null)
  shore.interact(s)
  assert.equal(actions.length,1)
})

// Follow only the directions given to the player. No teleport or path API.
function follow({s,canvas,key,emit,shore}, goal, seconds) {
  canvas.ownerDocument.pointerLockElement = canvas
  key('KeyW')
  for (let i=0; i<seconds*30 && s.shore.near !== goal; i++) {
    emit('pointermove',{pointerId:1,movementX:s.shore.turn/.0022,movementY:0})
    shore.update(s,1/30)
  }
  assert.equal(s.shore.near,goal,JSON.stringify(s.shore))
}

test('Nacre hints lead through opposed gaps to a recessed recorder', () => {
  const recorder = {id:'recorder',name:'Flight recorder',p:[0,1,-83],range:3}
  const a = outside({place:'moon',sites:[lift,recorder],next:'recorder',
    colliders:[[-20,-61,2,-60],[-2,-73,20,-72],[-1,-84,1,-82]]})
  near(a.s.shore.bearing,0)
  assert.ok(a.s.shore.turn > 0)
  assert.match(a.s.shore.hint,/right for/)
  follow(a,'recorder',18)
  a.shore.interact(a.s)
  assert.deepEqual(a.actions,[{type:'inspect',id:'recorder'}])
  a.s.evidence.next = 'lift'
  a.shore.update(a.s,0)
  follow(a,'lift',20)
})

test('guidance from aft goes around the hull to the recessed lift', () => {
  const a = outside({next:'lift',saved:{p:[0,1.68,48]}})
  assert.notEqual(a.s.shore.turn,a.s.shore.bearing)
  follow(a,'lift',40)
})

test('docked without landing, the counter opens the exchange and the cell leads back to the lift', () => {
  const sites = [{...lift,p:[0,1,-43]},{id:'notice',name:'Board',p:[-5,1,-49],range:3},
    {id:'scope',name:'Scope',p:[4,1,-68],range:3},
    {id:'exchange',name:'Exchange',p:[0,1,-57],range:3}]
  const a = outside({docked:true,place:'orbit',next:'lift',sites})
  const {s,shore,actions,key,advance} = a
  assert.equal(s.landed,false)
  assert.equal(s.shore.next,'exchange')
  assert.equal(s.shore.near,'')
  follow(a,'exchange',5)
  assert.match(shore.prompt(s),/exchange/i)
  shore.interact(s)
  assert.deepEqual(actions,[{type:'inspect',id:'exchange'}])
  s.trade.cell = true
  shore.update(s,0)
  assert.equal(s.shore.next,'lift')
  key('KeyW')
  key('ShiftLeft')
  advance(15,10)
  near(s.shore.p[2],-124.7,.0001)
})

test('secondary concourses remember an exchange visit across saves', () => {
  const options = {docked:true,place:'jovian',sites:[lift,{id:'exchange',name:'Exchange',p:[0,1,-50],range:3}]}
  const a = outside(options)
  a.s.trade.cell = true
  a.shore.update(a.s,0)
  assert.equal(a.s.shore.next,'exchange')
  a.shore.interact(a.s)
  const b = outside({...options,saved:JSON.parse(JSON.stringify(a.s.shore))})
  assert.equal(b.s.shore.next,'lift')
})

test('a map mark and a dark torch survive a checkpoint until arrival restores the story route', () => {
  const sites = [lift,mast,{id:'fossil',name:'Trace fossil',p:[-6,1,-58],range:3}]
  const a = outside({sites,next:'mast'})
  assert.equal(a.s.shore.torch,true)
  assert.equal(a.s.shore.mark,'')
  assert.ok(a.key('KeyF'))
  a.s.shore.torch = false
  a.s.shore.mark = 'fossil'
  a.shore.update(a.s,0)
  assert.equal(a.s.shore.next,'fossil')
  assert.ok(a.s.shore.bearing<0)
  assert.match(a.s.shore.hint,/Trace fossil/)
  const saved = JSON.parse(JSON.stringify(a.s.shore))
  const b = outside({sites,next:'mast',saved})
  assert.equal(b.s.shore.mark,'fossil')
  assert.equal(b.s.shore.torch,false)
  assert.equal(b.s.shore.next,'fossil')
  follow(b,'fossil',6)
  assert.equal(b.s.shore.mark,'')
  assert.equal(b.s.shore.next,'mast')
  assert.equal(b.s.evidence.next,'mast')
  assert.equal(b.s.shore.torch,false)
  assert.match(b.shore.prompt(b.s),/Inspect Trace fossil/)
})

test('the map can clear a mark, and invalid or stale destinations fall back to the current site', () => {
  const {s,shore} = outside({next:'mast'})
  s.shore.mark = 'lift'
  shore.update(s,0)
  assert.equal(s.shore.next,'lift')
  for (const mark of ['', 'recorder', 17]) {
    s.shore.mark = mark
    shore.update(s,0)
    assert.equal(s.shore.mark,'')
    assert.equal(s.shore.next,'mast')
  }
  const other = outside({saved:{...s.shore,place:'moon',mark:'lift'}})
  assert.equal(other.s.shore.mark,'')
  assert.equal(other.s.shore.next,'mast')
})

test('concourse marks override the exchange and clear on a successful interaction', () => {
  const sites = [lift,{id:'exchange',name:'Exchange',p:[0,1,-63],range:3},
    {id:'scope',name:'View scope',p:[6,1,-56],range:3},
    {id:'notice',name:'Notice board',p:[-2,1,-48],range:3}]
  const {s,shore,actions} = outside({sites,docked:true,place:'orbit'})
  s.shore.mark = 'scope'
  shore.update(s,0)
  assert.equal(s.shore.next,'scope')
  assert.equal(s.shore.near,'notice')
  shore.interact(s)
  assert.deepEqual(actions,[{type:'inspect',id:'notice'}])
  assert.equal(s.shore.mark,'')
  assert.equal(s.shore.next,'exchange')
})

test('keyboard, drag and existing pointer lock share the same local camera axes', () => {
  const {s,canvas,camera,shore,key,pointer,advance,emit} = outside()
  key('ArrowRight')
  key('ArrowUp')
  advance(.3)
  key('ArrowRight',false)
  key('ArrowUp',false)
  const {yaw,pitch} = s.shore
  assert.ok(yaw>0 && pitch>0)
  pointer('move',200,240)
  assert.equal(s.shore.yaw,yaw)
  pointer('down',200,240)
  pointer('move',290,280)
  pointer('up',290,280)
  shore.update(s,0)
  assert.ok(s.shore.yaw>yaw && s.shore.pitch<pitch)
  assert.deepEqual(camera.angles,[s.shore.pitch,-s.shore.yaw,0,'YXZ'])
  canvas.ownerDocument.pointerLockElement = canvas
  emit('pointermove',{movementX:(Math.PI/2-s.shore.yaw)/.0022,movementY:0})
  key('KeyW')
  advance(.5)
  assert.ok(s.shore.p[0]>1)
  near(s.shore.p[2],-48)
  near(camera.angles[1],-Math.PI/2)
})

test('a touch stick and look finger operate independently, and cancel stops the stick', () => {
  const {s,pointer,advance} = outside()
  pointer('down',180,440,5,'touch')
  pointer('move',180,438,5,'touch')
  advance(.25)
  assert.deepEqual(s.shore.p,[0,1.68,-48])
  pointer('move',180,330,5,'touch')
  pointer('down',900,310,6,'touch')
  pointer('move',971,280,6,'touch')
  pointer('up',971,280,6,'touch')
  advance(1)
  assert.ok(s.shore.p[0] > 1 && s.shore.p[2] < -53)
  assert.ok(s.shore.yaw>0 && s.shore.pitch>0)
  pointer('cancel',180,330,5,'touch')
  advance(1)
  const z = s.shore.p[2]
  advance(1)
  near(s.shore.p[2],z)
})

test('low vertical motion is camera-only and respects reduced motion', () => {
  for (const reduced of [false,true]) {
    const {s,key,camera,advance} = outside({reduced})
    key('KeyW')
    let peak = 0
    for (let i=0;i<120;i++) {
      advance(1/60)
      peak = Math.max(peak,Math.abs(camera.p[1]-1.68))
      assert.equal(s.shore.p[1],1.68)
      assert.equal(camera.angles[2],0)
    }
    if (reduced) assert.equal(peak,0)
    else assert.ok(peak>0 && peak<=.01)
  }
})

test('saved pose resumes on the same ground with fresh evidence and no stale near ID', () => {
  const a = outside()
  a.key('KeyW')
  a.key('ArrowLeft')
  a.key('ArrowDown')
  a.advance(.6)
  const saved = JSON.parse(JSON.stringify(a.s.shore))
  a.shore.leave()
  assert.deepEqual(a.s.shore,saved)
  const b = outside({saved:{...saved,near:'mast'},next:'lift'})
  assert.deepEqual(b.s.shore.p,saved.p)
  assert.equal(b.s.shore.yaw,saved.yaw)
  assert.equal(b.s.shore.pitch,saved.pitch)
  assert.equal(b.s.shore.next,'lift')
  assert.equal(b.s.shore.near,'')
  assert.deepEqual(b.camera.p,saved.p)
  assert.deepEqual(b.camera.angles,[saved.pitch,-saved.yaw,0,'YXZ'])
  for (const patch of [{place:'moon'},{p:[0,1.68,0]},{p:[250,1.68,-60]},{p:[NaN,0,0]}]) {
    const c = outside({saved:{...saved,...patch}})
    assert.deepEqual(c.s.shore.p,[0,1.68,-48])
    assert.equal(c.s.shore.yaw,0)
  }
})

test('pause, blur and terminal state release input and suppress interaction', () => {
  const {s,key,pointer,advance,emit,actions,captured,shore} = outside({saved:{p:[0,1.68,-45]}})
  assert.equal(s.shore.near,'lift')
  for (const code of ['KeyC','KeyI','Enter','Escape','KeyP','Tab']) assert.ok(key(code))
  assert.ok(key('KeyW',true,{ctrlKey:true}))
  assert.equal(key('KeyW'),false)
  pointer('down',700,450)
  assert.equal(captured.size,1)
  s.paused = true
  advance(.25)
  assert.equal(captured.size,0)
  assert.equal(shore.prompt(s),'')
  shore.interact(s)
  pointer('move',900,300)
  s.paused = false
  key('KeyW',true,{repeat:true})
  advance(.5)
  assert.equal(s.shore.yaw,0)
  assert.equal(s.shore.p[2],-45)
  key('KeyW')
  emit('blur')
  advance(.5)
  assert.equal(s.shore.p[2],-45)
  s.mission.result = 'won'
  assert.ok(key('KeyW'))
  shore.interact(s)
  assert.deepEqual(actions,[])
})

test('re-entry does not stack handlers and disposal restores the shared canvas and lens', () => {
  const {s,shore,layout,canvas,camera} = outside()
  shore.enter(s,layout)
  assert.equal(getEventListeners(canvas,'keydown').length,1)
  assert.equal(canvas.style.touchAction,'none')
  assert.equal(canvas.tabIndex,-1)
  shore.dispose()
  shore.dispose()
  shore.enter(s,layout)
  assert.equal(canvas.style.touchAction,'auto')
  assert.equal(canvas.tabIndex,undefined)
  assert.equal(camera.near,.25)
  assert.equal(camera.fov,48)
  for (const name of ['keydown','keyup','blur','pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])
    assert.equal(getEventListeners(canvas,name).length,0)
})
