import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Raycaster,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import spec from './ship.json' with {type:'json'}
import {bindMachinery} from './machinery.js'
import {pickRanges} from './pick-ranges.js'
import {createSCS} from './scs.js'
import {systems} from './systems.js'
import {readOrder} from './orders.js'

test('Both packed fin columns blank on isolation and return on local release',async()=>{
 const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
   .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
   .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 const machinery=bindMachinery(scene,spec)
 scene.updateMatrixWorld(true)
 const panels=scene.children.find(o=>spec.groups[o.name]?.system==='stations')
 const probe=pickRanges(panels.children.filter(m=>m.isMesh))
 for(const id of ['svcfinP','svcfinS']){
   const a=spec.access.find(p=>p.id===id),eye=new Vector3(...a.eye)
   const [x,y,z]=spec.hull.find(f=>f.station===id).accessPoint
   const dx=Math.sign(a.target[0]-x),dz=Math.sign(a.target[2]-z)
   const s={order:readOrder(),environment:'earth',pose:{},mode:'walk',zone:'service',position:a.eye,
     eva:{phase:'idle',pressure:101,locked:false,suit:0}}
   const sys=systems(s)
   sys.configure('earth')
   const {command}=createSCS(s,[],sys)
   function check(held){
     machinery.update(s)
     // The two columns look alike but belong to distinct material batches.
     for(const [u,material] of [[-.223,'water'],[-.109,'aqua']])for(const v of [-.040,.023]){
       const target=new Vector3(x+dz*u+dx*.110,y+v,z-dx*u+dz*.110)
       const hit=probe(new Raycaster(eye,target.sub(eye).normalize(),0,2))[0]
       const name=hit?.object.material.name.replace(/^Deck *\| */,'').split('.')[0]
       assert.ok(hit&&(held?!['water','aqua'].includes(name):name===material),
         id+' '+material+' at '+v+' while '+(held?'isolated':'connected')+' saw '+name)
     }
   }
   check(false)
   assert.equal(command('service:'+id),'')
   check(true)
   assert.equal(command('service:'+id),'')
   check(false)
 }
})
