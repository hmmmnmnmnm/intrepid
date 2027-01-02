import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Raycaster,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'meshoptimizer/decoder'
import spec from './ship.json' with {type:'json'}
import {fitDoorSeals} from './door-seals.js'
import {pickRanges} from './pick-ranges.js'
import {systems,inside,liftRect} from './systems.js'
import {route} from './views.js'

const doors=Object.entries(spec.gates).filter(([,a])=>a.kind==='door')
test('Every pressure door has a physical centre hit from both sides and a clear opening at the end stop',async()=>{
 const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
   .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
   .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 fitDoorSeals(scene,spec)
 assert.equal(doors.length,40)
 for(const [id,gate] of doors){
   const leaves=scene.children.filter(o=>spec.groups[o.name]?.gate===id),meshes=[]
   for(const leaf of leaves)leaf.traverse(o=>{if(o.isMesh)meshes.push(o)})
   const hit=pickRanges(meshes),[x,z,u,v]=gate.rect
   const across=u-x<v-z,h=(spec.levels[gate.zone]||spec).deck+(gate.zone==='service'?.65:1.08)
   for(const open of [false,true,false]){
     for(const leaf of leaves){
       const [[a,b,dx,dy,dz]]=spec.groups[leaf.name].move
       assert.equal(a,0);assert.equal(b,1)
       leaf.position.set(dx*open,dy*open,dz*open)
       leaf.updateMatrixWorld()
     }
     for(const side of [-1,1])for(const offset of [-.19,0,.19]){
       const origin=new Vector3((x+u)/2+(across?side:offset),h,(z+v)/2+(across?offset:side))
       const probe=new Raycaster(origin,new Vector3(across?-side:0,0,across?0:-side))
       assert.equal(hit(probe).length>0,!open,[id,side,offset,open].join(' / '))
     }
   }
 }
})

test('Reopen all forty doors after closing, during closure and after the automatic timeout',()=>{
 const state={mode:'walk',zone:'deck',pose:{},position:[0,0,41.2]}
 const sys=systems(state)
 sys.configure('earth',true)
 for(const [id,gate] of doors){
   const a=sys.g[id]
   const toggle=()=>assert.ok(sys.request(id),id+' '+a.blocked)
   const end=value=>{
     sys.tick(a.seconds+.05)
     assert.equal(a.progress,value,id)
     assert.equal(state.pose[id],value,id)
   }
   toggle();end(1);toggle();sys.tick(.3)
   assert.ok(a.progress>0&&a.progress<1)
   toggle();end(1);toggle();end(0)
   toggle();end(1);sys.tick(20);end(0)
   toggle();end(1);toggle();end(0)
 }
})

test('A facing door can be reopened while standing clear of the boarding platform and lock',()=>{
 const s={mode:'walk',zone:'deck',position:[0,0,60],pose:{}}
 const sys=systems(s)
 function face(x,z,heading,id){
   s.zone=inside(liftRect,x,z)?'car':'deck';s.position=[x,-1.24,z];s.heading=heading
   assert.ok(sys.canWalk(x,z))
   assert.equal(sys.focus(),id)
 }
 for(const env of ['earth','dock','berth']){
   sys.configure(env,true)
   for(const [z,heading,id] of [[63.6,0,'liftIn'],[65.1,180,'liftAft'],[69.65,180,'dockIn']]){
     face(0,z,heading,id)
     for(const open of [true,false,true,false]){
       assert.ok(sys.request(sys.focus()))
       sys.tick(2)
       assert.equal(sys.g[id].progress,+open)
       assert.equal(sys.focus(),id)
     }
   }
   if(env==='berth')face(0,64.2,0,'lift')
   else face(0,64.2,0,'liftIn')
   if(env==='dock')face(0,67.55,180,'dock')
 }
 face(-3.04,61.95,90,'aftP')
 face(3.04,61.95,-90,'aftS')
 s.id='shutter';s.view=route(s.id)
 s.position=s.view.eye
 s.heading=61
 assert.equal(sys.focus(),'privacy5')
 s.heading=-119
 assert.equal(sys.focus(),'washS')
})
