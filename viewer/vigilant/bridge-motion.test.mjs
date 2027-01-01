import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import spec from './ship.json' with {type:'json'}
import {bridgeControls} from './bridge-layout.js'
import {bindBridge} from './bridge-motion.js'

test('Bridge keys, encoders, selectors and helm controls move intact and return to rest',async()=>{
 const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
   .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
   .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 const assembly=scene.children.find(n=>spec.groups[n.name]?.system==='consoles')
 const {thrust}=assembly.userData
 const caps=assembly.children.find(m=>m.material.name===thrust.material).geometry.attributes.position
 const count=assembly.children.length
 const b={serial:0,last:'',dials:{},voice:'BRG',tactical:'ACK'}
 const drive={setting:0},os={bridge:b,drive,units:4,alert:'',trip:''}
 let parts
 const update=bindBridge(scene,spec,{os},list=>{parts=list})
 update(.016)
 assert.equal(assembly.children.length,count,'SCS must use the exported console hardware')
 const original=new Map(),owner=new Map()
 assembly.traverse(m=>{
   if(!m.isMesh)return
   const {position:p,normal:n}=m.geometry.attributes
   original.set(p,p.array.slice());original.set(n,n.array.slice())
   owner.set(p,new Map())
 })
 assert.equal(update(.016),false)
 let total=0
 for(const part of parts){
   assert.ok(part.groups.length,part.a.id+' missing '+part.type)
   for(const {p,indices} of part.groups){
     const map=owner.get(p)
     for(const i of indices){
       assert.ok(!map.has(i),part.a.id+' overlaps a moving solid')
       map.set(i,part);total++
     }
   }
 }
 assert.equal(total,33756+4*80,'review the mechanical bindings against the current export')
 assembly.traverse(m=>{
   if(!m.isMesh)return
   const v=owner.get(m.geometry.attributes.position),a=m.geometry.index.array
   for(let i=0;i<a.length;i+=3){
     if(v.get(a[i])!==v.get(a[i+1])||v.get(a[i])!==v.get(a[i+2]))assert.fail('split triangle on '+m.material.name)
   }
 })
 // Drive all annunciators on both wings, independent of the operator's
 // current seat. Emergency power still supports the warning system.
 const close=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' vs '+b)
 function lights(type,dy,seat){
   const lamps=parts.filter(p=>p.type===type)
   assert.equal(lamps.length,12)
   for(const {a,groups} of lamps){
     const {p,indices}=groups[0]
     const offset=seat&&a.seat!==seat?0:dy
     for(const i of indices)close(p.getY(i)-original.get(p)[3*i+1],offset)
   }
 }
 os.units=0;os.trip='Drive offline'
 update(.016)
 lights('power',-.004);lights('warning',.0044)
 os.units=4;os.trip='';os.alert='Cooler isolated'
 update(.016)
 lights('power',0);lights('warning',.0044)
 os.alert=''
 update(.016)
 lights('warning',0)
 // Each contact line must pulse, each physical key must travel and each
 // knob's amber mark must turn clockwise at positive settings.
 for(const a of bridgeControls){
   const solids=parts.filter(p=>p.a===a&&p.type!=='lamp')
   assert.ok(solids.length,a.id)
   b.serial++;b.last=a.id
   if(a.kind==='dial')b.dials[a.id]=2
   else if(a.area==='voice'||a.area==='tactical')b[a.area]=a.label
   if(a.label==='THROTTLE')drive.setting=10
   assert.equal(update(.016),true,a.id)
   lights('activity',.004,a.seat)
   for(const part of solids)for(const {p,indices} of part.groups){
     const old=original.get(p)
     if(a.area==='thrust'){
       assert.equal(p,caps)
       assert.equal(indices.length,80)
       for(const i of indices)close(old[i*3+1]-p.getY(i),.003)
     }
     assert.ok(indices.some(i=>p.getX(i)!==old[i*3]||p.getY(i)!==old[i*3+1]||p.getZ(i)!==old[i*3+2]),a.id)
   }
   if(a.kind==='dial'){
     const {p,indices}=solids[0].groups.find(g=>g.indices.length===24)
     const right=indices.reduce((sum,i)=>sum+(p.getX(i)-a.point[0])*a.c-(p.getZ(i)-a.point[2])*a.s,0)/indices.length
     assert.ok(right>.008,a.id+' index did not turn clockwise')
   }else if(a.area==='voice'||a.area==='tactical'){
     const {p,indices}=parts.find(p=>p.a.area===a.area&&p.type==='lamp').groups[0]
     close(p.getY(indices[0])-original.get(p)[indices[0]*3+1],-.003+(a.label==='ACK'||a.label==='BRG'?0:.0004))
     for(const i of indices){
       assert.ok(Math.abs(p.getX(i)-a.point[0])<.009)
       assert.ok(Math.abs(p.getZ(i)-a.point[2]-.008)<.002)
     }
   }
   update(.25)
 }
 lights('activity',0)
 // An engine-room shutdown also resets the physical lever at Helm.
 drive.setting=0
 assert.equal(update(.02),true)
 Object.assign(b,{serial:b.serial+1,last:'',dials:{},voice:'BRG',tactical:'ACK'})
 update(.25)
 const versions=()=>[...original.keys()].map(a=>(a.data||a).version)
 const before=versions()
 for(let i=0;i<100;i++)assert.equal(update(.016),false)
 assert.deepEqual(versions(),before)
 for(const [attribute,data] of original)assert.deepEqual(attribute.array,data)
})
