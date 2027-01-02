import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PerspectiveCamera,Raycaster,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import spec from './ship.json' with {type:'json'}
import {bridgeControls,bridgeHit} from './bridge-layout.js'
import {bridgeProbe} from './bridge-pointer.js'
import {frameControls} from './bridge-focus.js'
import {bindBridge} from './bridge-motion.js'

test('Bridge keys, encoders, selectors and helm controls move intact and return to rest',async()=>{
 const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
   .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
   .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 const assembly=scene.children.find(n=>spec.groups[n.name]?.system==='consoles')
 const {thrust}=assembly.userData
 const pod=assembly.children.find(m=>m.material.name===thrust.material)
 const caps=pod.geometry.attributes.position
 scene.updateMatrixWorld(true)
 const count=assembly.children.length
 const b={serial:0,last:'',dials:{},voice:'BRG',tactical:'ACK'}
 const drive={setting:0},os={bridge:b,drive,units:4,alert:'',trip:''}
 let parts
 const state={os,pose:{},order:{}}
 const update=bindBridge(scene,spec,state,list=>{parts=list})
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
 // Check membership against the four physical moulding footprints. Include
 // the lens and tactile marks but exclude the glass and both printed strips.
 const keys=owner.get(caps),counts={LESS:0,MORE:0,COAST:0,ENGINE:0}
 for(let i=0;i<caps.count;i++){
   const key=thrust.keys.find(({point:[x,,z],width,depth})=>
      Math.abs(caps.getX(i)-x)<=width/2&&Math.abs(caps.getZ(i)-z)<=depth/2)
   assert.equal(keys.get(i)?.a.label,key?.label,'Command vertex '+i)
   if(key)counts[key.label]++
 }
 // Includes the moving grip ribs, thumb case and throttle ferrules.
 assert.equal(total-keys.size,50445,'remaining registered Bridge vertices')
 const expected={contact:30,dial:14,press:36,state:23,throttle:2,button:2,trigger:1,grip:1,
                 rocker:16,lamp:2,power:12,activity:12,warning:12}
 assert.deepEqual(Object.fromEntries(Object.entries(Object.groupBy(parts,p=>p.type))
   .map(([type,list])=>[type,list.length])),expected)
 const faces={LESS:0,MORE:0,COAST:0,ENGINE:0,fixed:0}
 const idx=pod.geometry.index.array
 for(let i=0;i<idx.length;i+=3)faces[keys.get(idx[i])?.a.label??'fixed']++
 assert.deepEqual(faces,{LESS:362,MORE:440,COAST:362,ENGINE:500,fixed:170},
                  'review every registered cap, raised mark, lens and static face')
 // The two ends share a single rigid cross-pin. At the boot only the
 // immobile bottom fold can straddle a fixed triangle at the clamp ring.
 const joins=[],clamp=[]
 const amber=assembly.children.find(m=>m.material.name==='Deck | amber').geometry.attributes.position
 assembly.traverse(m=>{
   if(!m.isMesh)return
   m.userData.info=assembly.userData
   const p=m.geometry.attributes.position,v=owner.get(p),a=m.geometry.index.array
   for(let i=0;i<a.length;i+=3){
     const first=v.get(a[i])
     if(first===v.get(a[i+1])&&first===v.get(a[i+2]))continue
     const indices=[a[i],a[i+1],a[i+2]],owners=indices.map(j=>v.get(j)),part=owners.find(Boolean)
     if(part.type==='rocker'&&owners.every(o=>o?.type==='rocker'&&
          o.a.seat===part.a.seat&&o.a.area===part.a.area)){
       joins.push({p,indices,part})
     }else if(part.type==='grip'&&m.material.name==='Deck | seam'&&
        owners.every(o=>o===undefined||o===part)&&indices.every(j=>p.getY(j)<-2.86+.790+.0041)){
       clamp.push({p,indices})
     }else assert.fail('split triangle on '+m.material.name+' at '+part.a.id)
   }
 })
 assert.equal(joins.length,8*12)
 assert.equal(clamp.length,56)
 const hover=bridgeProbe(assembly.children)
 const close=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' vs '+b)
 function delta(p,i,a){
   const originalData=original.get(p)
   const x=p.getX(i)-originalData[3*i],z=p.getZ(i)-originalData[3*i+2]
   return [x*a.c-z*a.s,p.getY(i)-originalData[3*i+1],x*a.s+z*a.c]
 }
 function stateLights(...lit){
   for(const {a,groups} of parts.filter(p=>p.type==='state')){
     for(const {p,indices} of groups)for(const i of indices)
       close(delta(p,i,a)[1],lit.includes(a.id)?.003:0)
   }
 }
 // Check changes due to the plant, order or pickets with no key serial.
 Object.assign(b,{hold:true,rcs:true,lock:'Relay'})
 state.order.hold=true
 Object.assign(state.pose,{picketP:1,picketS:.999})
 const lit=['pilot.left.HOLD','pilot.right.RCS','sensor.left.LOCK','captain.right.HOLD','operations.left.PORT']
 assert.ok(update(.016))
 stateLights(...lit)
 state.pose.picketS=1
 assert.ok(update(.016))
 stateLights(...lit,'operations.left.STBD','captain.left.WING')
 os.units=0
 assert.ok(update(.016))
 stateLights()
 Object.assign(b,{hold:false,rcs:false,lock:''})
 state.order.hold=false
 Object.assign(state.pose,{picketP:0,picketS:0})
 os.units=4
 assert.ok(update(.016))
 stateLights()
 // Drive all annunciators on both wings, independent of the operator's
 // current seat. Emergency power still supports the warning system.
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
 lights('power',-.004);lights('warning',.004)
 os.units=4;os.trip='';os.alert='Cooler isolated'
 update(.016)
 lights('power',0);lights('warning',.004)
 os.alert=''
 update(.016)
 lights('warning',0)
 // The TRIM face is in a pocket. Raycast the real cap and both sides
 // of the raised steel lip along the 24-degree rake, before and during
 // travel. Average symmetric contacts to limit position packing error.
 const trim=bridgeControls.find(k=>k.id==='pilot.starboard.TRIM')
 const angle=24*Math.PI/180
 const along=new Vector3(trim.s*Math.cos(angle),Math.sin(angle),trim.c*Math.cos(angle))
 const across=new Vector3(trim.c,0,-trim.s)
 function exposure(expected){
   function depth(u,material){
     const origin=new Vector3(...trim.point).addScaledVector(across,u).addScaledVector(along,.025)
     const hit=new Raycaster(origin,along.clone().negate()).intersectObject(assembly,true)[0]
     assert.equal(hit.object.material.name,'Deck | '+material)
     if(material==='tape')assert.equal(bridgeHit(hit.point,assembly.userData),trim)
     return hit.distance
   }
   const rim=depth(-.0079,'steel')+depth(.0079,'steel')
   const key=depth(-.0044,'tape')+depth(.0044,'tape')
   const proud=500*(rim-key)
   assert.ok(Math.abs(proud-expected)<.25,'TRIM relative to steel lip '+proud+' mm')
 }
 exposure(1.1)
 b.serial++
 b.last=trim.id
 assert.ok(update(.016))
 exposure(-.9)
 assert.ok(update(.13))
 exposure(.1)
 assert.ok(update(.1))
 exposure(1.1)
 // Each contact line must pulse, each physical key must travel and each
 // knob's amber mark must turn clockwise at positive settings.
 for(const a of bridgeControls){
   const solids=parts.filter(p=>p.a===a&&!['lamp','state'].includes(p.type))
   assert.ok(solids.length,a.id)
   b.serial++;b.last=a.id
   if(a.kind==='dial')b.dials[a.id]=2
   else if(a.area==='voice'||a.area==='tactical')b[a.area]=a.label
   if(a.label==='THROTTLE')drive.setting=10
   assert.equal(update(.016),true,a.id)
   lights('activity',.004,a.seat)
   for(const part of solids)for(const {p,indices} of part.groups){
     const old=original.get(p)
     if(part.type==='button'){
       const stroke=a.label==='THUMB'?.003:.002
       for(const i of indices){
         const [x,y,z]=delta(p,i,a)
         close(x,0);close(y,-stroke*Math.sin(24*Math.PI/180));close(z,-stroke*Math.cos(24*Math.PI/180))
       }
     }
     if(part.type==='trigger'){
       // The finger end draws aft. The trigger pin remains in the housing.
       const tip=indices.reduce((i,j)=>old[3*i+1]<old[3*j+1]?i:j)
       const [,y,z]=delta(p,tip,a)
       assert.ok(y<0&&z>.004&&z<.005,a.id+' tip')
     }
     if(a.area==='thrust'){
       assert.equal(p,caps)
       assert.equal(indices.length,counts[a.label])
       for(const i of indices)close(old[i*3+1]-p.getY(i),.003)
       // Touch the same marked point after full stroke. At each aspect the
       // first hit must be this key, clear of the wiper and palm rail.
       for(const [width,height] of [[390,844],[1440,810]]){
         const camera=new PerspectiveCamera(60,width/height,.01,4200)
         camera.rotation.order='YXZ'
         assert.ok(frameControls(camera,a.seat,a.area))
         const aim=new Vector3(...a.point).project(camera)
         const ray=new Raycaster()
         ray.setFromCamera({x:Math.round((1+aim.x)*width/2)*2/width-1,
                            y:1-Math.round((1-aim.y)*height/2)*2/height},camera)
         const hit=ray.intersectObject(assembly,true)[0]
         assert.ok(hit.object===pod,a.id+' hidden on press')
         assert.equal(bridgeHit(hit.point,assembly.userData)?.id,a.id)
         assert.equal(keys.get(hit.face.a)?.a.id,a.id)
       }
     }
     assert.ok(indices.some(i=>p.getX(i)!==old[i*3]||p.getY(i)!==old[i*3+1]||p.getZ(i)!==old[i*3+2]),a.id)
   }
   if(a.kind==='rocker'){
     const ends=parts.filter(p=>p.type==='rocker'&&p.a.seat===a.seat&&p.a.area===a.area)
     assert.equal(ends.length,2)
     for(const end of ends){
       const {p,indices}=end.groups[0]
       const mean=indices.reduce((v,i)=>v+delta(p,i,a)[1],0)/indices.length
       assert.ok((end.a===a?-mean:mean)>.001,a.id+' pivots both ends')
     }
     const shared=joins.filter(({part})=>part.a.seat===a.seat&&part.a.area===a.area)
     assert.equal(shared.length,12)
     for(const {p,indices} of shared){
       const before=i=>new Vector3().fromArray(original.get(p),3*i)
       const after=i=>new Vector3().fromBufferAttribute(p,i)
       for(const [i,j] of [[0,1],[1,2],[2,0]]){
         const u=indices[i],v=indices[j]
         close(before(u).distanceTo(before(v)),after(u).distanceTo(after(v)))
       }
     }
   }else if(a.kind==='dial'){
     const {p,indices}=solids[0].groups.find(g=>g.p===amber)
     assert.equal(indices.length,40,a.id+' top and skirt index marks')
     const right=indices.reduce((sum,i)=>sum+(p.getX(i)-a.point[0])*a.c-(p.getZ(i)-a.point[2])*a.s,0)/indices.length
     assert.ok(right>.008,a.id+' index did not turn clockwise')
   }else if(a.area==='voice'||a.area==='tactical'){
     const {p,indices}=parts.find(p=>p.a.area===a.area&&p.type==='lamp').groups[0]
     close(p.getY(indices[0])-original.get(p)[indices[0]*3+1],-.003)
     for(const i of indices){
       assert.ok(Math.abs(p.getX(i)-a.point[0])<.009)
       assert.ok(Math.abs(p.getZ(i)-a.point[2]+.0052)<.0015)
     }
   }
   update(.25)
 }
 lights('activity',0)
 // All five actual detents and a remote shutdown. Hover and click must
 // follow the lever off its exported slot even at the forward end stop.
 const lever=parts.filter(p=>p.type==='throttle')
 const a=lever[0].a
 const camera=new PerspectiveCamera(60,844/390,.01,4200)
 camera.rotation.order='YXZ'
 assert.ok(frameControls(camera,a.seat,a.area))
 for(const [setting,d] of [[5,.054],[1,.036],[.25,.018],[10,.072],[0,0]]){
   drive.setting=setting
   assert.equal(update(.02),true)
   for(const part of lever)for(const {p,indices} of part.groups)for(const i of indices){
     const [x,y,z]=delta(p,i,a)
     close(x,0);close(y,0);close(z,-d)
   }
   const q=new Vector3(...a.point).add(new Vector3(-a.s*d,0,-a.c*d)).project(camera)
   const ray=new Raycaster()
   ray.setFromCamera(q,camera)
   const hit=ray.intersectObject(assembly,true)[0]
   assert.equal(bridgeHit(hit.point,assembly.userData),a)
   assert.equal(hover(camera,q.x,q.y),a)
 }
 // Reverse each pulse while still deflected. The shell and thumb head
 // turn as one, the lower bellows remain stationary on the clamp.
 const thumb=parts.find(p=>p.a.label==='THUMB')
 const {p,indices}=thumb.groups[0]
 for(const [code,axis,sign,min] of [['KeyW',2,-1,.019],['KeyS',2,1,.019],['KeyE',0,1,.019],
    ['KeyQ',0,-1,.019],['KeyD',0,-1,.004],['KeyA',0,1,.004]]){
   Object.assign(b,{serial:b.serial+1,last:'pilot.starboard.STICK',pulse:{code}})
   assert.ok(update(.016),code)
   const mean=indices.reduce((v,i)=>v+delta(p,i,thumb.a)[axis],0)/indices.length
   assert.ok(mean*sign>min,code+' thumb moved '+mean)
   for(const {p,indices} of clamp)for(const i of indices)
     for(const d of delta(p,i,thumb.a))close(d,0)
 }
 update(.25)
 Object.assign(b,{serial:b.serial+1,last:'',dials:{},voice:'BRG',tactical:'ACK'})
 update(.25)
 const versions=()=>[...original.keys()].map(a=>(a.data||a).version)
 const before=versions()
 for(let i=0;i<100;i++)assert.equal(update(.016),false)
 assert.deepEqual(versions(),before)
 for(const [attribute,data] of original)assert.deepEqual(attribute.array,data)
})
