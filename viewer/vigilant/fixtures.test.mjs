import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Group,Raycaster,Scene,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import spec from './ship.json' with {type:'json'}
import {route} from './views.js'
import {fixtures,fixtureHit,mountFixtures} from './fixtures.js'
import {createSCS} from './scs.js'

test('each appliance has a reachable control in the packed ship',async()=>{
 const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
   .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
   .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 scene.updateMatrixWorld(true)
 const targets={
   toiletP:[-4.589,1.353,35.593],tapP:[-4.703,1.041,36.955],showerP:[-4.703,2.409,36.392],
   toiletS:[4.703,.542,35.758],tapS:[4.703,1.041,36.955],showerS:[4.703,2.409,36.392],
   tapG:[-7.231,1.242,39.312],washer:[-6.86,.48,39.217],ovenG:[-7.009,1.278,38.1],
   tea:[-7.125,1.653,36.09],ovenA:[-6.312,1.507,36.078],ovenB:[-5.499,1.507,36.078],
   toiletR:[-7.573,.888,42.796],showerR:[-7.44,1.876,42.651]
 }
 assert.deepEqual(Object.keys(targets).sort(),fixtures.map(f=>f.id).sort())
 for(const {id,room,view} of fixtures){
   const v=route(view),r=spec.compartments.find(c=>c.id===room)
   assert.equal(r.zone,v.zone||'deck',room)
   const [x,h,z]=targets[id],deck=spec.levels[r.zone]?.deck??spec.deck
   const start=new Vector3(...v.eye),aim=new Vector3(x,deck+h,z).sub(start).normalize()
   const ray=new Raycaster(start,aim,0,4)
   const parts=scene.children.filter(g=>{
     const tag=spec.groups[g.name]
     return tag.layer==='inside'&&!v.open?.includes(tag.gate)
   })
   const hit=ray.intersectObjects(parts,true)[0]
   assert.ok(hit,id)
   let part=hit.object
   while(part.parent!==scene)part=part.parent
   assert.equal(fixtureHit(hit.point,spec.groups[part.name]),id,view+' · '+id)
 }
})

test('adjacent buttons resolve separately and leave the door and room structure alone',()=>{
 function press(x,h,z,system='deck',extra={}){
   return fixtureHit({x,y:(system==='upper'?spec.levels.upper.deck:spec.deck)+h,z},{layer:'inside',system,...extra})
 }
 assert.equal(press(-4.817,1.353,35.593),'toiletP:rinse')
 assert.equal(press(-4.703,.999,35.713),'cassette')
 assert.equal(press(-4.703,.024,36.45,'hotel'),'showerP')
 assert.equal(press(-4.703,.024,36.45,'deck',{gate:'washP'}),'')
 assert.equal(press(-4.703,1.5,37.25),'')
 for(const [i,key] of ['cold','mix','warm'].entries())assert.equal(press(4.867-.164*i,1.266,37.11),'tapS:'+key)
 for(const [i,key] of ['heat','hold','stop'].entries())assert.equal(press(-7.009,1.128,38.239-.141*i),'ovenG:'+key)
 for(const [i,key] of ['150','250','pour'].entries())assert.equal(press(-7.295+.17*i,1.092,36.045,'upper'),'tea:'+key)
 for(const [i,key] of ['stop','set','hold','release'].entries())assert.equal(press(-5.712+.142*i,1.225,36.122,'upper'),'ovenB:'+key)
})

test('the local readouts follow cycles, isolation and the sealed vacuum cassette',()=>{
 const s={pose:{},gateIndex:{battery:{open:false}},environment:'earth',mode:'walk',position:route('wash').eye}
 const {os,command,tick}=createSCS(s,fixtures)
 const scene=new Scene(),hull=new Group(),texts=[]
 for(const name of Object.keys(spec.groups))hull.add(Object.assign(new Group(),{name}))
 const ctx={fillRect(){},fillText(value){texts.push(value)}}
 const old=globalThis.document
 let update
 try{
   globalThis.document={createElement:()=>({getContext:()=>ctx})}
   update=mountFixtures(scene,s,hull)
 }finally{
   if(old===undefined)delete globalThis.document
   else globalThis.document=old
 }
 function expect(part){
   texts.length=0
   update()
   assert.ok(texts.some(t=>t.includes(part)),part+' in '+texts.join(', '))
 }
 expect('VACUUM  /  READY')
 assert.equal(command('toiletP'),'')
 expect('FLUSH  3 s')
 assert.ok(command('cassette'))
 tick(3)
 expect('VACUUM  /  READY')
 assert.equal(os.waste,0)
 assert.ok(Math.abs(os.cassette-.3)<1e-7)
 os.cassette=30
 tick(.1)
 expect('VACUUM  /  FULL')
 assert.ok(command('toiletS'))
 assert.equal(command('cassette'),'')
 expect('CASSETTE  /  0.0 L')
 assert.equal(command('tapP:cold'),'')
 expect('12 °C')
 assert.equal(command('supply'),'')
 expect('OFF')
 assert.equal(command('ovenG:heat'),'')
 expect('HEAT  30 s')
 assert.equal(command('ovenG:hold'),'')
 expect('HOLD  30 s')
 texts.length=0
 tick(1)
 update()
 assert.deepEqual(texts,[])
})
