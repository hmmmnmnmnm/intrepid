import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Scene} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'meshoptimizer/decoder'
import spec from './ship.json' with {type:'json'}
import {makeWatchMarks,measureYard} from './watch-marks.js'

test('packed exterior retains service boards, measured signals and wear after indexing',async t=>{
 const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
 const {scene:hull}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
   .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
   .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 const scene=new Scene()
 scene.add(hull)
 const marks=makeWatchMarks(scene,spec)
 t.after(()=>marks.dispose())
 const root=scene.getObjectByName('Watch marks'),survey=root.userData.survey
 assert.deepEqual(survey.placed,['B1P','B2P','R2P','fuelP','reactP','react2P','scoopP','gear1P','gear2P',
   'B1S','B2S','R1S','R2S','fuelS','reactS','react2S','scoopS','gear1S','gear2S','gear3S','lift'])
 assert.equal(survey.letters,31)
 assert.equal(survey.film,291962)
 const skin=root.getObjectByName('Watch film'),soles=root.getObjectByName('Apron grit')
 for(const {geometry:g} of [skin,soles]){
   const {position,normal,wear}=g.attributes
   assert.ok(position.count<g.index.count)
   assert.equal(position.count,normal.count)
   assert.equal(position.count,wear.count)
   assert.ok(g.index.array.every(i=>i<position.count))
 }
 const state={mode:'orbit',environment:'earth',pose:{gear:0,svcB1P:0},os:{units:true,isolated:{}}}
 const signals=root.getObjectByName('Service signals').geometry.attributes.color
 const lit=i=>signals.getX(i*8)>0
 marks.update(state,0,false)
 assert.deepEqual([lit(0),lit(1),lit(2)],[true,false,false])
 assert.ok(!skin.visible&&!soles.visible)
 const idle=signals.version
 marks.update(state,.1,false)
 assert.equal(signals.version,idle)
 state.pose.svcB1P=1
 marks.update(state,.2,false)
 assert.deepEqual([lit(0),lit(1),lit(2)],[false,true,false])
 state.os.isolated.svcB1P=true
 state.landed=true
 state.pose.gear=1
 marks.update(state,.3,false)
 assert.deepEqual([lit(0),lit(1),lit(2)],[false,false,true])
 assert.ok(soles.visible&&soles.position.y<0)
 marks.update(state,.4,true)
 assert.equal(root.visible,false)
})

test('published service plate placements match a full hull survey including signals, stencils and wear',async t=>{
 const bytes=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
 const {scene:hull}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
   .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
   .parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
 const scene=new Scene()
 scene.add(hull)
 const plan=JSON.parse(JSON.stringify(measureYard(hull,spec)))
 const marks=makeWatchMarks(scene,spec,plan)
 const root=scene.getObjectByName('Watch marks')
 marks.dispose()
 const local=makeWatchMarks(scene,spec)
 t.after(()=>local.dispose())
 const other=scene.getObjectByName('Watch marks')
 assert.deepEqual(root.userData.survey,other.userData.survey)
 for(const name of ['Yard fittings','Yard print','Isolation tags','Service signals','Watch film','Apron grit']){
   const a=root.getObjectByName(name).geometry,b=other.getObjectByName(name).geometry
   assert.deepEqual(a.index?.array,b.index?.array,name)
   for(const [key,attr] of Object.entries(a.attributes)){
     // JSON writes both signed zeros as 0. Require exact numeric equality.
     const expected=b.attributes[key].array
     assert.equal(attr.array.length,expected.length)
     assert.equal(attr.array.findIndex((x,i)=>x!==expected[i]),-1,name+' '+key)
   }
 }
})
