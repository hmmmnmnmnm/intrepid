import test from 'node:test'
import assert from 'node:assert/strict'
import {chapters,tour,catalog,lists,labels,section,validList,nextId,collection,related} from './tour.js'
import {allViews,byId,accessById,route} from './views.js'
import {cameras,portrait} from './framing.js'
import {entries,fittings,hullReference} from './inspection.js'
import {panelName,panelAddress} from './panel-name.js'
import {outside} from './hardware.js'
import {eyeHeight} from './routes.js'
import spec from './ship.json' with {type:'json'}

const query=(id,params='')=>collection(id,new URLSearchParams(params))
const delta=(a,b)=>a.map((v,i)=>v-b[i])
const distance=(a,b)=>Math.hypot(...delta(a,b))
function checkFrame(v,id){
  for(const p of [v.eye,v.target])assert.ok(p.length===3&&p.every(Number.isFinite),id)
  assert.ok(distance(v.eye,v.target)>.05,id)
  assert.ok(v.fov>0&&v.fov<180,id)
  for(const gate of v.open||[])assert.ok(spec.gates[gate],id+' / '+gate)
  if(v.focus)assert.ok(spec.gates[v.focus],id+' / '+v.focus)
}

test('the five chapters run from the apron through the ship to patrol',()=>{
  assert.deepEqual(chapters.map(([,ids])=>ids.split(' ').length),[3,3,6,2,4])
  assert.deepEqual(tour,[
    'landed','gear','quartersSlice','galley','board','quiet',
    'fabrication','dcport','suits','jtwingP','galleryP','drive',
    'command','seatPilot','battery','picketOut','withdrawal','escort'
  ])
  assert.deepEqual(lists.tour,tour)
  for(const id of tour){
    assert.ok(byId.has(id),id)
    assert.equal(section(route(id)),'tour',id)
    assert.ok(related(id).length,id)
  }
})

test('each view belongs to one collection, with circular navigation in every list',()=>{
  const ids=allViews.map(v=>v.id)
  assert.equal(new Set(ids).size,ids.length)
  assert.deepEqual(lists.all,catalog.map(v=>v.id))
  assert.deepEqual(new Set(lists.all),new Set(ids))
  const members=['tour','explore','plans','access'].flatMap(name=>lists[name])
  assert.deepEqual(members.sort(),ids.sort())
  for(const [name,list] of Object.entries(lists)){
    assert.ok(labels[name]&&list.length,name)
    assert.equal(new Set(list).size,list.length,name)
    list.forEach((id,i)=>{
      assert.ok(validList(name,id),id)
      if(name!=='all')assert.equal(section(route(id)),name,id)
      assert.equal(nextId(name,id,1),list[(i+1)%list.length],id)
      assert.equal(nextId(name,id,-1),list[(i+list.length-1)%list.length],id)
    })
  }
  assert.equal(nextId('tour','svcgear3S',1),nextId('all','svcgear3S',1))
})

test('unspecified landing, deep links, and inspection links choose the correct sequence',()=>{
  assert.equal(query(''),'tour')
  assert.equal(query('suits'),'all')
  assert.equal(query('suits','list=tour'),'tour')
  assert.equal(query('seatPilot','list=tour&seat=pilot'),'tour')
  assert.equal(query('seatPilot','list=tour&seat=captain'),'all')
  assert.equal(query('gear','list=tour&outside=svcgear3P'),'all')
  assert.equal(query('suits','list=tour&room=01-P10'),'all')
  assert.equal(query('svcgear3S','list=access&from=svcgear3S'),'all')
  assert.equal(query('svcgear3S','list=access'),'access')
  assert.equal(query('suits','list=plans'),'all')
  assert.equal(query('unknown','list=tour'),'all')
  for(const name of ['unknown','constructor','__proto__'])assert.equal(query('suits','list='+name),'all')
})

test('related details link both ways without duplicate stops or self links',()=>{
  for(const id of lists.all){
    const neighbors=related(id)
    assert.equal(new Set(neighbors).size,neighbors.length,id)
    for(const next of neighbors){
      assert.notEqual(next,id)
      assert.ok(validList('all',next)&&related(next).includes(id),id+' → '+next)
    }
  }
  assert.deepEqual(related('suits'),['manifold','rescuePacks','transferLock'])
  assert.ok(related('gear').includes('svcgear3S'))
  for(const [id,a] of fittings){
    const peers=[...fittings].filter(([key,f])=>key!==id&&f.kind===a.kind)
    for(const [key] of peers)assert.ok(related(id).includes(key),id+' → '+key)
  }
  assert.deepEqual(related('unknown'),[])
})

test('the directory and picker identify each D2 panel independently of its hull fitting',()=>{
  assert.equal(fittings.size,101)
  assert.equal(accessById.size,fittings.size)
  const titles=new Set()
  for(const a of spec.access){
    const {id}=a,entry=entries.get(id),f=fittings.get(id),v=route(id)
    assert.equal(f.id,a.fitting,id)
    assert.equal(entry.hardwareTitle,a.title,id)
    assert.equal(entry.title,panelName(a),id)
    assert.equal(v.title,entry.title,id)
    assert.match(v.title,/\b(controls|panel)\b/,id)
    assert.equal(section(v),'access',id)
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

test('six deployed pads frame their own wells in landscape and portrait',()=>{
  const pads=[...fittings].filter(([,f])=>f.kind==='gear')
  assert.equal(pads.length,6)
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
  for(const id of new Set([...Object.keys(cameras),...Object.keys(portrait)])){
    const view=byId.get(id)
    assert.ok(view,id)
    for(const [key,value] of Object.entries(cameras[id]||{}))assert.deepEqual(view[key],value,id)
    for(const v of [view,{...view,...portrait[id]}]){
      checkFrame(v,id)
      if(v.mode!=='walk'||v.seat)continue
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
