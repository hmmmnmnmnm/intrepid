import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Box3,Triangle,Vector3,Raycaster,DoubleSide} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import spec from './ship.json' with {type:'json'}
import {bindBridge} from './bridge-motion.js'
import {bindMachinery} from './machinery.js'
import {fitWings} from './wing-fittings.js'
import {fitSeats} from './seat-fittings.js'
import {fitBridgeArchitecture} from './bridge-architecture.js'
import {pickRanges} from './pick-ranges.js'
import {systems} from './systems.js'
import {readOrder} from './orders.js'

test('Both bridges keep their shutter travel, routes, indicators and light paths clear',async()=>{
 const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
   .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
   .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 const state={order:readOrder(),environment:'earth',pose:{},mode:'walk',zone:'deck',position:[0,-1.2,48]}
 const doors=['watchP','watchS','alcoveP'],sys=systems(state)
 sys.configure('earth',true,doors)
 const swept=[]
 for(const root of scene.children){
   const info=spec.groups[root.name]
   if(!doors.includes(info?.gate))continue
   // Each leaf moves on one axis. Cover its continuous motion, including
   // the pocket and a 3 mm allowance for the packed mesh.
   const bounds=new Box3().setFromObject(root)
   const open=bounds.clone().translate(new Vector3(...info.move[0].slice(2)))
   swept.push({id:root.name,bounds:bounds.union(open).expandByScalar(.003)})
 }
 assert.equal(swept.length,6)
 fitWings(scene,spec)
 fitSeats(scene,spec)
 fitBridgeArchitecture(scene,spec)
 fitBridgeArchitecture(scene,spec)
 scene.updateMatrixWorld(true)
 const kit=[],materials=new Set()
 scene.traverse(m=>{
   if(!m.userData.architecture)return
   const info=spec.groups[m.parent.name]
   assert.ok(m.userData.passive&&!info.gate&&!info.screen&&!info.move,m.name)
   if(info.system==='consoles')assert.ok(m.userData.seatTrim)
   assert.equal(m.material.emissive.getHex(),0,m.name)
   assert.ok(m.material.vertexColors,m.name)
   materials.add(m.material)
   kit.push(m)
 })
 assert.equal(kit.length,14,'one batch per group and finish')
 assert.equal(materials.size,6)
 const attrs=new Set(kit.map(m=>m.geometry.attributes.position))
 function audit(links){
   for(const link of links)for(const {p} of link.groups)assert.ok(!attrs.has(p),'passive batch attached to actuator')
 }
 bindMachinery(scene,spec,audit)
 bindBridge(scene,spec,state,audit)
 const tri=new Triangle(),p=new Vector3(),light=new Box3(
   new Vector3(-.77,spec.deck+.120,47.08),new Vector3(.77,spec.deck+.126,48.56))
 for(const m of kit){
   const {position,normal,color}=m.geometry.attributes
   assert.ok(normal.array.every(Number.isFinite)&&position.array.every(Number.isFinite),m.name)
   assert.ok(color.array.every(v=>v>0&&v<=1),m.name)
   for(let i=0;i<position.count;i++){
     p.fromBufferAttribute(position,i).applyMatrix4(m.matrixWorld)
     const h=p.y-spec.deck
     if(h>.04&&h<2.18)assert.ok(!sys.canWalk(p.x,p.z),m.name+' enters walkable area')
     if(i%3===0)tri.a.copy(p)
     if(i%3===1)tri.b.copy(p)
     if(i%3!==2)continue
     tri.c.copy(p)
     assert.ok(tri.getArea()>1e-11,m.name)
     for(const {id,bounds} of swept)if(bounds.intersectsTriangle(tri))assert.fail(m.name+' touches '+id)
     if(light.intersectsTriangle(tri))assert.fail(m.name+' obscures the command step light')
   }
 }
 for(const m of materials)m.side=DoubleSide
 const cast=pickRanges(kit)
 for(const f of spec.lighting.filter(f=>['01-C09','01-P07'].includes(f.room))){
   const dir=new Vector3(...f.aim),u=new Vector3(...f.axis),v=new Vector3().crossVectors(dir,u)
   for(const k of [-.45,0,.45])for(const j of [-.42,0,.42]){
     const q=new Vector3(...f.position).addScaledVector(u,f.size[0]*k).addScaledVector(v,f.size[1]*j)
     assert.equal(cast(new Raycaster(q,dir,0,.5)).length,0,f.id)
   }
 }
})
