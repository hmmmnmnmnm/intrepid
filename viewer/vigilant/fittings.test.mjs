import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import spec from './ship.json' with {type:'json'}
import {bridgeHit,bridgeControls} from './bridge-layout.js'
import {bridgeProbe} from './bridge-pointer.js'
import {frameControls} from './bridge-focus.js'
import {die} from './cabinet.js'
import {cartridge} from './service-trim.js'
import {findJackets,mountJackets} from './jackets.js'
import {fitWings} from './wing-fittings.js'
import {fitSeats} from './seat-fittings.js'
import {fitGalley} from './galley-fittings.js'
import {fitWorkshop} from './workshop-fittings.js'
import {fitBerths} from './berth-fittings.js'

test('Service inserts fit the packed trays and paired unions, and seat fittings clear the bridge controls',async()=>{
 const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
   .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
   .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 const tubes=scene.children.find(o=>spec.groups[o.name]?.system==='tubes'&&!spec.groups[o.name]?.gate)
 const fittings=findJackets(tubes)
 const {aqua,amber,trace}=Object.groupBy(fittings,b=>b.key)
 assert.equal(trace.length,203)
 for(const width of new Set(trace.map(t=>Math.round(t.w*1000)))){
   const g=cartridge('loom',die,width)
   g.computeBoundingBox()
   const {max,min}=g.boundingBox
   assert.ok(Math.abs((max.x-min.x)-.54*width/520)<.00015)
   const p=g.attributes.position
   const cx=(251-270*(1-width/520))/1000,vertices=new Set()
   for(let j=0;j<p.count;j++){
     const x=p.getX(j)-cx,y=p.getY(j)+.0975,r=Math.hypot(x,y)
     if(p.getZ(j)<.0238||r>.005||r<.000001)continue
     assert.ok(Math.abs(r-.00133)<.000002,'undistorted hex socket at '+width)
     vertices.add([x.toFixed(6),y.toFixed(6)].join())
   }
   assert.equal(vertices.size,6,'hex socket at '+width)
   g.dispose()
 }
 assert.equal(aqua.length,205)
 assert.equal(amber.length,aqua.length)
 // At passage distances a camera must see the covered loom, never
 // a one-frame gap or the bare export taking its place.
 const offset=tubes.children.length
 const dress=mountJackets(scene,spec,(name,width)=>cartridge(name,die,width))
 for(const b of [trace[0],amber[0],aqua[0]]){
   const part=tubes.children[offset+fittings.indexOf(b)]
   const look=d=>dress({position:{x:b.x+d*b.dx,y:b.y,z:b.z+d*b.dz}})
   look(1)
   assert.ok(part.visible)
   const close=part.geometry
   look(6)
   assert.ok(part.visible)
   assert.ok(part.geometry.attributes.position.count<close.attributes.position.count)
   look(-1)
   assert.equal(part.visible,false)
   look(2)
   assert.equal(part.geometry,close)
 }
 dress.dispose()
 for(const a of aqua){
   const mates=amber.filter(b=>b.dx===a.dx&&b.dz===a.dz&&Math.abs(b.y-a.y)<.001&&
     Math.abs((b.x-a.x)*a.dx+(b.z-a.z)*a.dz)<.002&&Math.hypot(b.x-a.x,b.z-a.z)<.312)
   assert.equal(mates.length,1)
 }
 const assembly=scene.children.find(o=>spec.groups[o.name]?.system==='consoles')
 const original=new Set()
 scene.traverse(m=>original.add(m))
 fitSeats(scene,spec)
 fitWings(scene,spec)
 fitBerths(scene,spec)
 fitGalley(scene,spec)
 fitWorkshop(scene,spec)
 scene.updateMatrixWorld(true)
 const meshes=[]
 const probe=new Vector3()
 let seats=0,bunks=0,sockets=0,scales=0,lamps=0,galley=0,shop=0
 for(const root of scene.children){
   const tags=spec.groups[root.name]
   root.traverse(m=>{
     if(!m.isMesh)return
     if(!original.has(m)){
       if(tags.system==='consoles'&&!m.userData.passive){
         assert.equal(m.userData.seatTrim,true,m.name+' passive upholstery')
         seats++
         const {position,normal}=m.geometry.attributes
         assert.ok(normal.array.every(Number.isFinite),m.name+' normals')
         for(let i=0;i<position.count;i++){
           probe.fromBufferAttribute(position,i).applyMatrix4(m.matrixWorld)
           assert.ok(Number.isFinite(probe.lengthSq()),m.name+' vertex')
           assert.equal(bridgeHit(probe,tags),undefined,m.name+' seat clearance')
         }
       }
       if(m.name.startsWith('berth fittings'))bunks++
       if(m.name.startsWith('galley hardware'))galley++
       if(m.name.startsWith('workshop • '))shop++
       if(m.name.startsWith('Lamp strip / ')){lamps++;assert.ok(m.userData.passive)}
       if(m.name.startsWith('Dial plate / ')){scales++;assert.ok(m.userData.passive)}
       if(m.name.startsWith('Bezel / ')){
         sockets++
         const pos=m.geometry.attributes.position
         for(let i=0;i<pos.count;i++){
           probe.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld)
           assert.equal(bridgeHit(probe,tags),undefined,m.name+' fixed lip')
         }
       }
       assert.ok(!tags.gate&&!tags.screen&&!tags.cartridge)
       if(!m.geometry.boundingSphere)m.geometry.computeBoundingSphere()
       const {radius}=m.geometry.boundingSphere
       assert.ok(radius>0&&Number.isFinite(radius))
     }
     if(root===assembly||tags.system==='deck'&&tags.screen?.startsWith('panel/')){
       m.userData.info=tags
       meshes.push(m)
     }
   })
 }
 assert.equal(scales,12)
 assert.equal(lamps,12)
 assert.equal(galley,2)
 assert.equal(shop,2)
 assert.equal(bunks,2)
 assert.equal(sockets,24)
 assert.ok(seats>0&&bunks>0)
 const hover=bridgeProbe(meshes)
 for(const [w,h] of [[1440,810],[390,844]]){
   const camera=new PerspectiveCamera(60,w/h,.01,4200)
   camera.rotation.order='YXZ'
   for(const {id,seat,area,label,point} of bridgeControls){
     assert.ok(frameControls(camera,seat,label==='TRIGGER'?'trigger':area),id)
     const p=new Vector3(...point).project(camera)
     const x=Math.round((1+p.x)*w/2)*2/w-1,y=1-Math.round((1-p.y)*h/2)*2/h
     assert.equal(hover(camera,x,y)?.id,id,'fitted seat ray '+id+' at '+w)
   }
 }
})
