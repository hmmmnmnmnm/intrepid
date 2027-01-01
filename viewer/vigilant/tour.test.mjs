import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog,indexed} from './tour.js'
import {shortcuts,searchAliases} from './view-picker.js'
import {allViews,aliases,byId,accessById,route} from './views.js'
import {cameras,portrait} from './framing.js'
import {entries,fittings,hullReference} from './inspection.js'
import {panelName,panelAddress} from './panel-name.js'
import {outside} from './hardware.js'
import {systems} from './systems.js'
import {eyeHeight} from './routes.js'
import spec from './ship.json' with {type:'json'}

const publicIds=new Set(catalog.map(v=>v.id))
const delta=(a,b)=>a.map((v,i)=>v-b[i])
const distance=(a,b)=>Math.hypot(...delta(a,b))
function checkFrame(v,id){
  for(const p of [v.eye,v.target])assert.ok(p.length===3&&p.every(Number.isFinite),id)
  assert.ok(distance(v.eye,v.target)>.05,id)
  assert.ok(v.fov>0&&v.fov<180,id)
  for(const gate of v.open||[])assert.ok(spec.gates[gate],id+' / '+gate)
  if(v.focus)assert.ok(spec.gates[v.focus],id+' / '+v.focus)
}

test('one grouped sequence starts in Flight with the orbit view',()=>{
  assert.equal(catalog[0].id,'orbit')
  assert.equal(catalog[0].group,'Flight')
  assert.equal(publicIds.size,catalog.length)
  const groups=new Set()
  let previous
  for(const view of catalog){
    const {id,group}=view
    assert.ok(group&&byId.has(id)&&!accessById.has(id),id)
    assert.deepEqual(view,{...route(id),group},id)
    assert.equal(indexed(id),id)
    checkFrame(view,id)
    if(group!==previous){
      assert.ok(!groups.has(group),'split group '+group)
      groups.add(group)
      previous=group
    }
  }
})

test('deep links preserve the original camera and use its visible neighbour context',()=>{
  assert.equal(new Set(allViews.map(v=>v.id)).size,allViews.length)
  for(const view of allViews){
    const {id}=view,anchor=indexed(id)
    assert.equal(route(id),view,id)
    assert.ok(publicIds.has(anchor),id)
    assert.equal(indexed(anchor),anchor,id)
    if(anchor==='orbit')assert.equal(id,'orbit')
  }
  assert.equal(catalog.length,145)
  for(const [mode,count] of Object.entries({orbit:52,walk:73,cutaway:20}))
    assert.equal(catalog.filter(v=>v.mode===mode).length,count,mode)
  for(const id of accessById.keys()){
    const study=[...byId.values()].find(v=>v.panelId===id)
    assert.ok(study,id)
    assert.equal(indexed(study.id),indexed(id))
    assert.ok(!publicIds.has(id),id)
  }
  for(const [alias,id] of Object.entries(aliases)){
    assert.equal(route(alias),route(id),alias)
    assert.equal(indexed(alias),indexed(id),alias)
  }
  for(const name of ['unknown','constructor','__proto__',''])assert.equal(indexed(name),'orbit')
})

test('keyboard shortcuts and search terms target only the visible views',()=>{
  assert.equal(new Set(shortcuts).size,shortcuts.length)
  for(const id of shortcuts)assert.ok(publicIds.has(id),id)
  const terms=searchAliases(catalog)
  assert.deepEqual([...terms.keys()],[...publicIds])
  assert.match(terms.get('suits'),/\bspacesuit\b/i)
  assert.match(terms.get('suits'),/01-P10/)
  assert.match(terms.get('dcport'),/\bD8\b/i)
  for(const [alias,id] of Object.entries(aliases))
    assert.ok(terms.get(indexed(id)).split(' ').includes(alias),alias)
  const keywords=[...terms.values()].join(' ').toLowerCase()
  for(const id of accessById.keys())assert.ok(!keywords.includes(id.toLowerCase()),id)
})

test('the directory and direct links identify each D2 panel independently of its hull fitting',()=>{
  assert.equal(fittings.size,spec.access.length)
  assert.equal(accessById.size,fittings.size)
  const titles=new Set()
  for(const a of spec.access){
    const {id}=a,entry=entries.get(id),f=fittings.get(id),v=route(id)
    assert.equal(f.id,a.fitting,id)
    assert.equal(entry.hardwareTitle,a.title,id)
    assert.equal(entry.title,panelName(a),id)
    assert.equal(v.title,entry.title,id)
    assert.match(v.title,/\b(controls|panel)\b/,id)
    assert.ok(v.access&&!publicIds.has(id),id)
    assert.equal(v.zone,'service',id)
    assert.deepEqual(v.eye,a.eye,id)
    assert.deepEqual(v.target,a.target,id)
    assert.equal(entry.address,panelAddress(a),id)
    assert.ok(entry.address.startsWith('D2 · '+(a.panelSide==='P'?'port':'starboard')),id)
    assert.equal(Number(/station ([\d.]+) m/.exec(entry.address)?.[1]),a.panelStation,id)
    assert.ok(hullReference(entry).startsWith('S '+f.p[2].toFixed(2)+' m · '),id)
    titles.add(v.title)
  }
  assert.equal(titles.size,fittings.size)
  // The midships panel, its standing eye and its well have three different stations.
  const a=entries.get('svcgear2S')
  assert.equal(a.title,'S2 pad controls')
  assert.equal(a.eye[2],62.156)
  assert.match(a.address,/starboard midships .*station 62\.00 m/)
  assert.match(hullReference(a),/^S 53\.80 m/)
})

test('every service link uses an exterior preset without changing its regular camera',()=>{
  const originals=structuredClone([...byId.values()])
  for(const [id,f] of fittings){
    const v=outside(id)
    assert.equal(v.mode,'orbit',id)
    assert.equal(byId.get(v.id)?.mode,'orbit',id)
    assert.ok(v.text&&v.title&&v.env,id)
    checkFrame(v,id)
    if(f.kind==='gear')continue
    if(f.kind==='fixed'||f.kind==='sled'){
      // A muzzle or sled viewed from outside is forward of its concealed receiver.
      assert.ok(v.eye[2]<0&&v.target[2]<f.p[2],id)
      assert.equal(v.target[0],f.p[0],id)
    }else if(f.kind==='lift'){
      assert.ok(v.open.includes('lift')&&v.env==='berth',id)
      assert.equal(v.target[2],f.p[2],id)
    }else{
      assert.ok(distance(v.target,f.p)<.5,id)
      if(f.kind==='magazine')assert.deepEqual(v.open,[f.id.slice(0,-1)],id)
      if(f.kind==='picket')assert.equal(v.focus,f.id,id)
      if(f.kind==='scoop')assert.equal(v.env,'jovian',id)
    }
  }
  assert.deepEqual([...byId.values()],originals)
  for(const id of ['suits','01-P10','svcunknown',''])assert.equal(outside(id),undefined)
})

test('each deployed pad frames its own well in landscape and portrait',()=>{
  const pads=[...fittings].filter(([,f])=>f.kind==='gear')
  assert.equal(pads.length,spec.feet.length*2)
  for(const [id,f] of pads){
    const v=outside(id),[x,,z]=f.p
    assert.equal(v.id,'gear')
    assert.equal(v.env,'berth')
    assert.ok(v.portrait,id)
    for(const shot of [v,v.portrait]){
      checkFrame(shot,id)
      assert.ok(Math.sign(x)*shot.eye[0]>Math.abs(x),id)
      assert.ok(shot.eye[1]>spec.apron&&shot.eye[1]<f.p[1],id)
      assert.ok(Math.hypot(shot.target[0]-x,shot.target[2]-z)<1.2,id)
      assert.ok(shot.target[1]>spec.apron&&shot.target[1]<f.p[1],id)
      assert.equal(shot.eye[2]<z,f.id.startsWith('gear1'),id)
    }
  }
  const s3=outside('svcgear3S')
  for(const field of ['eye','target','fov'])assert.deepEqual(s3[field],route('gear')[field])
  assert.deepEqual(s3.portrait,portrait.gear)
})

test('framing overrides preserve walkable eye positions and keep EVA close-ups in the bay',()=>{
  const state={mode:'walk',pose:{},position:[0,0,0],zone:'deck'}
  const sys=systems(state)
  sys.configure('earth',true)
  for(const id of new Set([...Object.keys(cameras),...Object.keys(portrait)])){
    const view=byId.get(id)
    assert.ok(view,id)
    for(const [key,value] of Object.entries(cameras[id]||{}))assert.deepEqual(view[key],value,id)
    for(const v of [view,{...view,...portrait[id]}]){
      checkFrame(v,id)
      if(v.mode!=='walk'||v.seat)continue
      state.zone=v.zone||'deck'
      if(!['apron','car'].includes(v.zone))assert.ok(sys.canWalk(v.eye[0],v.eye[2]),id)
      if(['apron','car'].includes(v.zone))continue
      const level=spec.levels[v.zone]||spec,[x,y,z]=v.eye
      const contains=([a,b,c,d])=>a<=x&&x<=c&&b<=z&&z<=d
      assert.ok(level.walk.some(contains)&&!level.blocks.some(contains),id)
      assert.ok(Math.abs(y-eyeHeight(level,x,z))<.001,id)
    }
  }
  const [left,fore,right,aft]=entries.get('01-P10').rect
  for(const id of ['suits','manifold','rescuePacks']){
    const v=route(id)
    for(const [x,,z] of [v.eye,v.target,portrait[id]?.target||v.target])
      assert.ok(x>left&&x<right&&z>fore&&z<aft,id)
  }
  assert.ok(route('manifold').fov<route('suits').fov)
})
