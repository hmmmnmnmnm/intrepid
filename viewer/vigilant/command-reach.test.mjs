import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3,Raycaster,BufferAttribute,PerspectiveCamera,Box3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import spec from './ship.json' with {type:'json'}
import {chairs} from './stations.js'
import {cameras,portrait} from './framing.js'
import {systems} from './systems.js'
import {bindMachinery} from './machinery.js'
import {stopPoint} from './drive-stop.js'
import {plateUV} from './instruments.js'
import {reliefHit,reliefRows} from './relief.js'

const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
  .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
const old=globalThis.document
globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]||(()=>{})})})}
let model
try{
 model=bindMachinery(scene,spec)
}finally{
 if(old===undefined)delete globalThis.document
 else globalThis.document=old
}
scene.updateMatrixWorld()
const objects=[],panels={}
for(const obj of scene.children){
 const tags=spec.groups[obj.name]||obj.userData
 obj.traverse(m=>{
   if(!m.isMesh)return
   objects.push(m);m.userData.info=tags
   const panel=tags.screen?.slice(6)
   if(tags.system==='relief'&&reliefRows[panel]){
     m.geometry.setAttribute('uv',new BufferAttribute(plateUV(m.geometry,tags.screen),2))
     panels[panel]=m
   }
 })
}
function first(eye,target){
 const dir=target.clone().sub(eye)
 const ray=new Raycaster(eye,dir.clone().normalize(),0,dir.length()+.005)
 return ray.intersectObjects(objects,false)[0]
}
function view(seat,aspect){
 const narrow=aspect<1&&(seat.portrait||portrait[seat.id])
 const fov=narrow?.fov??seat.fov
 const slope=Math.tan((narrow?.horizontal??fov)*Math.PI/360)/aspect
 const camera=new PerspectiveCamera(seat.id==='drivewatch'?fov:Math.max(fov,360*Math.atan(slope)/Math.PI),aspect,.035,4200)
 camera.position.set(...seat.eye)
 camera.lookAt(...narrow?.target||seat.target)
 camera.updateMatrixWorld()
 return camera
}
// Evaluate the same top-down UV islands as stage.js, without assuming a
// flat screen in world X/Y. The packed glass is raked back in both banks.
function surface(m,u,v){
 const {position:p,uv}=m.geometry.attributes
 const target=new Vector3()
 assert.equal(p.count,4)
 for(let i=0;i<4;i++){
   const weight=(uv.getX(i)>.5?u:1-u)*(uv.getY(i)>.5?v:1-v)
   target.addScaledVector(new Vector3().fromBufferAttribute(p,i),weight)
 }
 return target.applyMatrix4(m.matrixWorld)
}
test('all 19 Relief targets are in frame from their respective seats and win first contact on the packed model',()=>{
 let count=0
 for(const [panel,row] of Object.entries(reliefRows)){
   const seat=chairs.find(s=>s.id===(panel==='sensor'?'battleDefence':'battleHelm'))
   for(const [i,[id]] of row.entries()){
     const target=surface(panels[panel],(i+.5)/row.length,.925)
     for(const aspect of [16/9,390/844]){
       const p=target.clone().project(view(seat,aspect))
       assert.ok(Math.abs(p.x)<.92&&Math.abs(p.y)<.82,id+' '+p.toArray())
     }
     const eye=new Vector3(...seat.eye)
     const hit=first(eye,target)
     assert.equal(hit?.object.uuid,panels[panel].uuid,id+' obstructed by '+hit?.object?.material?.name)
     assert.equal(reliefHit(hit.object.userData.info,hit.uv),'relief:'+id)
     count++
   }
 }
 assert.equal(count,19)
 assert.equal(reliefHit({screen:'panel/sensor',system:'consoles'},{x:.4,y:.91}),undefined)
})
test('port STOP can be seen and reached past a loaded climber with a gloved arm and no lean into the rungs',()=>{
 const [x,h,z]=stopPoint
 const pad=new Vector3(x,spec.deck+h,z)
 const camera={...cameras.drivewatch,id:'drivewatch'}
 const state={zone:'deck',mode:'walk',pose:{},environment:'earth',position:camera.eye}
 const sys=systems(state);sys.configure('earth')
 const [cx,cz]=spec.ladders[2]
 // Extrude the 660 by 390 mm pack through every level, plus 100 mm of
 // ladder-side torso depth. The operator occupies a 500 mm strip to port.
 const climber=new Box3(new Vector3(cx-.33,spec.deck,cz-.195),new Vector3(cx+.33,4,cz+.295))
 const standing=new Box3(new Vector3(-.90,spec.deck,71.14),new Vector3(-.40,spec.deck+1.8,71.54))
 assert.ok(!standing.intersectsBox(climber))
 for(let t=0;t<=1;t+=.05)assert.ok(sys.canWalk(-.56-.09*t,70.82+.52*t))
 for(const aspect of [16/9,390/844]){
   const p=pad.clone().project(view(camera,aspect))
   assert.ok(Math.abs(p.x)<.9&&Math.abs(p.y)<.8,p.toArray().join(','))
 }
 const shoulder=new Vector3(-.505,spec.deck+1.46,71.39)
 assert.ok(shoulder.distanceTo(pad)<.62)
 const glove=.065
 for(const eye of [new Vector3(...camera.eye),new Vector3(-.65,spec.deck+1.62,71.34),shoulder]){
   for(let step=0;step<16;step++){
     const a=step*Math.PI/8
     const shift=eye===shoulder?new Vector3(glove*Math.cos(a),glove*Math.sin(a),0):new Vector3()
     const begin=eye.clone().add(shift),end=pad.clone().add(shift)
     const ray=new Raycaster(begin,end.clone().sub(begin).normalize())
     assert.ok(!ray.ray.intersectsBox(climber))
     const hit=first(begin,end)
     assert.equal(hit?.object.name,'Port emergency stop','first surface '+hit?.object.name+' '+hit?.point.toArray())
     assert.equal(model.pick(hit.point,hit.object.userData.info),'stop')
     if(eye!==shoulder)break
   }
 }
})
