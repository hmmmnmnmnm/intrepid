import test from 'node:test'
import assert from 'node:assert/strict'
import {lightLayout,deckField} from './lighting.js'
import {networkRoute} from './network-context.js'
import {roomFootprint} from './routes.js'
import spec from './ship.json' with {type:'json'}

const rig=lightLayout(spec)
const forward={x:0,y:0,z:1}
const vector=([x,y,z])=>({x,y,z})
const ids=['ring','aidPlan','routes','foreHarness','junctions','aftHarness','bearing','lids','watchService']
test('Bridge passage follows the elbow and both thresholds reach their seals',()=>{
  const footprint=id=>roomFootprint(spec,spec.compartments.find(r=>r.id===id))
  assert.deepEqual(footprint('01-P13').outline,[
    [-5.38,42.14],[-1,42.14],[-1,43.4],[-4.2,43.4],[-4.2,44.75],
    [-3.9,44.75],[-3.9,45.95],[-4.2,45.95],[-4.2,49.95],[-5.38,49.95]
  ])
  assert.deepEqual(footprint('01-C03').rects[1],[-.6,49.7,.6,49.95])
  for(const [x,z,id] of [[-4.8,46,'01-P13'],[-2.55,43,'01-P13'],[0,43,'01-C02'],
    [-4.05,45.35,'01-P13'],[0,49.8,'01-C03'],[-3.7,45.35,'01-C09'],
    [-4.05,46.7,undefined],[0,43.5,undefined]])assert.equal(rig.zoneAt('deck',x,z),id)
})

test('D1 Bridge, port passage and Relief bridge retain separate lighting',()=>{
  const seats=spec.seats.filter(s=>['pilot','navigation','sensor','systems','captain',
    'operations','battleHelm','battleDefence'].includes(s.id))
  assert.equal(seats.length,8)
  const fixtures=[[.66,-.671,44.773,29],[-14.165,-.645,51.105,44],[-14.215,-.979,50.316,16,true]]
  for(const d of [-1,1])fixtures.push([d*2.596,-.649,44.773,31],[d*2.596,-.649,47.119,26],
    [d*2.596,-.649,48.851,16],[d*.992,-.693,47.45,25,true])
  const {watchP,watchS,alcoveP}=spec.gates
  const layout=lightLayout({...spec,seats,fixtures,lighting:null,gates:{watchP,watchS,alcoveP}})
  assert.equal(layout.doors.length,3)
  assert.equal(layout.spill.length,8)
  assert.equal(layout.zoneAt('deck',-4.8,46),'01-P13')
  assert.equal(layout.zoneAt('deck',-2.55,43),'01-P13')
  const field=deckField(layout)
  for(const {id,eye} of seats){
    const expected=id.startsWith('battle')?'01-P07':'01-C09'
    const {room,near}=layout.select(vector(eye),{x:0,y:0,z:-1},'deck')
    assert.equal(room,expected,id)
    assert.ok(near.length<=4&&near.some(s=>s.weight>.5),id)
    assert.ok(near.every(s=>s.light.room===room))
    const [x,y,z]=eye.map((p,i)=>Math.floor((p-field.origin[i])*field.scale[i]*[field.nx,field.ny,field.nz][i]))
    const k=4*(x+field.nx*(y+z*field.ny))
    assert.equal(field.data[k+3],field.ids.get(room))
    assert.ok(field.data[k+1]>90,id)
  }
  const corridor=vector([-4.79,-1.24,45.35])
  const through=open=>layout.select(corridor,vector([1,0,0]),'deck',{watchP:open}).near
  assert.equal(through(0).length,0)
  assert.ok(through(1).some(s=>s.light.room==='01-C09'&&s.weight>0))
})

test('light ownership covers each fixture and pressure door',()=>{
  assert.equal(rig.lights.length,spec.fixtures.length)
  assert.equal(new Set(rig.lights.map(l=>l.id)).size,rig.lights.length)
  assert.equal(rig.doors.length,Object.values(spec.gates).filter(g=>g.kind==='door'&&g.rect).length)
  for(const f of rig.lights){
    assert.ok(f.room,f.id)
    assert.ok(f.flux.every(x=>x>0)&&f.size.every(x=>x>0))
    for(const axis of [f.aim,f.axis])assert.ok(Math.abs(Math.hypot(...axis)-1)<.0001)
    assert.ok(Math.abs(f.aim.reduce((n,v,i)=>n+v*f.axis[i],0))<.0001)
  }
})
test('close EVA door rejects centerline fixtures and opening admits a clear ray',()=>{
  const eye=vector([-2.4,-1.24,63.232])
  const shut=rig.select(eye,forward,'deck',{workP:0})
  assert.equal(shut.room,'01-P10')
  assert.ok(shut.near.length>=2&&shut.near.every(s=>s.light.room==='01-P10'))
  // Place a test fixture on the transverse aisle opposite the door.
  const sample=structuredClone(spec)
  sample.lighting=[...rig.lights,{...rig.lights[0],room:'01-P09',position:[-2.4,-.65,62.2],id:'aisle'}]
  const layout=lightLayout(sample)
  const amount=t=>layout.select(eye,{x:0,y:0,z:-1},'deck',{workP:t}).near.find(s=>s.light.id==='aisle')?.weight||0
  assert.equal(amount(0),0)
  assert.ok(amount(1)>amount(.42))
  if(spec.lighting)assert.equal(rig.lights.filter(l=>l.room==='01-P10'&&l.task).length,7)
})
test('all inspection positions stay in D2 with at most four active sources',()=>{
  for(const v of spec.access){
    const {room,near}=rig.select(vector(v.eye),forward,'service')
    assert.ok(room&&(room.startsWith('02-')||room==='tube'),v.id)
    assert.ok(near.length>0&&near.length<=4,v.id)
    assert.ok(near.every(s=>s.light.zone==='service'&&s.weight>=0&&s.weight<=1))
    if(spec.lighting){
      assert.ok(['P','S'].includes(v.panelSide),v.id)
      assert.ok(Math.abs(v.panelStation-v.eye[2]-Math.sign(v.target[2]-v.eye[2])*.156)<.00001,v.id)
      assert.equal(v.id,'svc'+v.fitting)
    }
  }
})
test('bounce volume fits WebGL2 minimum and distinguishes overlapping decks',()=>{
  const f=deckField(rig)
  assert.ok([f.nx,f.ny,f.nz].every(n=>n<=256))
  assert.equal(f.data.length,f.nx*f.ny*f.nz*4)
  const rooms=new Set()
  for(let i=3;i<f.data.length;i+=4)rooms.add(f.data[i])
  for(const key of ['01-P10','02-P02','03-P01','tube'])assert.ok(rooms.has(f.ids.get(key)))
})
test('nine cutaway overlays use measured deck paths and actual fitting endpoints',()=>{
  for(const id of ids){
    const route=networkRoute(spec,id)
    assert.ok(route.points.length>=2&&route.points.every(p=>p.length===3&&p.every(Number.isFinite)),id)
  }
  const end=id=>networkRoute(spec,id).points.at(-1)
  const conduit=id=>spec.conduits.find(c=>c.id===id).path.at(-1)
  assert.deepEqual(end('ring'),networkRoute(spec,'aidPlan').points[0])
  assert.ok(networkRoute(spec,'ring').points.some(([x,,z])=>x< -8.46&&z>61))
  assert.deepEqual(end('aftHarness'),conduit('torchS'))
  assert.deepEqual(end('junctions'),conduit('converter 2S'))
  assert.deepEqual(end('bearing'),conduit('R2S'))
  assert.deepEqual(end('lids'),conduit('forwardS-35'))
  assert.deepEqual(end('watchService'),spec.hotel.find(h=>h.id==='S · panorama').path.at(-1))
  assert.equal(networkRoute(spec,'orbit'),null)
  assert.equal(networkRoute(spec,'suits'),null)
})
