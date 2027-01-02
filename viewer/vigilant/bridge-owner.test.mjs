import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Raycaster,Vector3,PerspectiveCamera} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import spec from './ship.json' with {type:'json'}
import {bridgeControls,bridgeHit} from './bridge-layout.js'
import {bridgeProbe,direction} from './bridge-pointer.js'
import {frameControls} from './bridge-focus.js'
import {bindBridge} from './bridge-motion.js'
import {fitWings} from './wing-fittings.js'
import {fitBridgeArchitecture} from './bridge-architecture.js'
import {fitSeats} from './seat-fittings.js'
import {pickRanges} from './pick-ranges.js'
import {systems} from './systems.js'
import {createSCS} from './scs.js'
import {readOrder} from './orders.js'
import {bridgeField} from './bridge.js'

const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
 .register(()=>({name:'geometryOnly',loadTexture:async()=>null}))
 .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
fitWings(scene,spec)
fitSeats(scene,spec)
fitBridgeArchitecture(scene,spec)
function watch(id){
 const s={order:readOrder(),environment:'earth',pose:{},mode:'walk',zone:'deck',position:[0,-1.2,48],seat:{id}}
 const sys=systems(s)
 sys.configure('earth')
 const {command,os,tick}=createSCS(s,[],sys)
 if(id==='operations')sys.configure('earth',true,['aft','forward','strike'])
 return {s,sys,os,press(control){
   if(!control)return
   assert.equal(command('bridge:'+control.id+':1'),'',control.id)
   sys.tick(0);tick(0)
 }}
}
const {s}=watch('systems')
const moving=new Map()
const update=bindBridge(scene,spec,s,parts=>{
 for(const part of parts)for(const {p,indices} of part.groups){
   if(!moving.has(p))moving.set(p,new Map())
   for(const i of indices)moving.get(p).set(i,part)
 }
})
update(.016)
scene.updateMatrixWorld(true)
const meshes=[]
for(const ob of scene.children){
 const tags=spec.groups[ob.name]||ob.userData
 const desk=tags.system==='consoles'||tags.screen?.startsWith('panel/')&&tags.system==='deck'
 ob.traverse(m=>{
   if(!m.isMesh||!desk&&!m.userData.architecture)return
   m.userData.info=tags
   meshes.push(m)
 })
}
const hover=bridgeProbe(meshes),cast=pickRanges(meshes)
let width=390,height=844
const camera=new PerspectiveCamera(60,width/height,.01,4200)
camera.rotation.order='YXZ'
const ray=new Raycaster()
ray.far=4
function focus(k){
 assert.ok(frameControls(camera,k.seat,k.label==='TRIGGER'?'trigger':k.area),k.id)
}
function project(k,u=0,h=0,v=0){
 const {point,c,s}=k
 const ndc=new Vector3(...point).add(new Vector3(c*u+s*v,h,c*v-s*u)).project(camera)
 return [Math.round(width/2*(1+ndc.x)),Math.round(height/2*(1-ndc.y))]
}
function tap(x,y){
 const ndc={x:x*2/width-1,y:1-y*2/height}
 ray.setFromCamera(ndc,camera)
 const hit=cast(ray)[0]
 assert.ok(hit,'Missing fitted GLB hit at '+[x,y])
 const {point,object,face}=hit,p=object.geometry.attributes.position
 const owner=moving.get(p)?.get(face.a)
 const tags=object.userData.info
 const click=object.userData.passive||object.userData.seatTrim?undefined:bridgeHit(point,tags,hit)
 return {owner,material:object.material.name,click,probe:hover(camera,ndc.x,ndc.y)}
}

for(const [id,snapshot,initial,operated,field] of [
 ['systems.right.BUS',({os})=>[os.plants.FP,os.capacity],[true,1800],[false,1350],/FP isolated/],
 ['operations.right.TEST',({s})=>s.order.used,0,4,/4 used/]
])for(const path of ['probe','click']){
 test(path+' ignores the fixed rib beside '+id+' and the actual cap still commands SCS',()=>{
   const k=bridgeControls.find(c=>c.id===id)
   focus(k)
   const w=watch(k.seat)
   const rib=tap(241,441)
   assert.equal(rib.material,'Deck | rib')
   assert.equal(rib.owner,undefined)
   assert.deepEqual(snapshot(w),initial)
   const cap=tap(...project(k))
   assert.equal(cap[path]?.id,id)
   w.press(cap[path])
   assert.deepEqual(snapshot(w),operated)
   assert.match(bridgeField(w.s,k.seat),field)
   const after=watch(k.seat)
   after.press(rib[path])
   assert.deepEqual(snapshot(after),initial,'A tap on a fixed rib actuated '+id)
   assert.equal(rib[path],undefined)
 })
}

test('all fitted control centres and dial arrows stay reachable',()=>{
 assert.equal(bridgeControls.length,101)
 const lost=[]
 for([width,height] of [[844,390],[1440,900],[390,844]]){
   camera.aspect=width/height
   for(const k of bridgeControls){
     focus(k)
     const [x,y]=project(k),samples=[[x,y,0]]
     if(k.kind==='dial'){
       // Match bridge-pointer.js frame() and bridge.css. At the inner edge of
       // a desk an unshifted 32 px offset can land on the fixed bezel.
       const p=new Vector3(...k.point).project(camera)
       const cx=width/2*(1+p.x),cy=height/2*(1-p.y)
       const edge=new Vector3(...k.point).add(new Vector3(k.w*k.c,0,-k.w*k.s)).project(camera)
       const scale=Math.abs(width/2*(1+edge.x)-cx)/k.w
       const span=.042*scale,button=Math.min(38,Math.max(18,.24*span))
       for(const side of [-1,1])samples.push([Math.round(cx+side*(span-button)/2),Math.round(cy+.011*scale),side])
     }
     for(const [px,py,side] of samples){
       const {click,probe,material,owner}=tap(px,py)
       if(click!==k||probe!==k)lost.push([width,k.id,side,click?.id,probe?.id,material,owner?.a?.id])
       if(side)assert.equal(direction(k,px,x,false),side)
     }
   }
 }
 assert.deepEqual(lost,[])
})

test('fixed ring, well, bezel and desk triangles never actuate a key or dial',()=>{
 const failing=new Map()
 let fixed=0
 for(const k of bridgeControls){
   if(!['left','right','voice','tactical','thrust'].includes(k.area))continue
   focus(k)
   const dial=k.kind==='dial'
   const radii=dial?[.023,.026,.03,.034,.038]:[.88,.94,.98,1,1.06]
   const seen=new Set()
   for(let a=0;a<8;a++)for(const r of radii){
     const u=Math.cos(a*Math.PI/4)*r*(dial?1:k.w),v=Math.sin(a*Math.PI/4)*r*(dial?1:k.d)
     const [x,y]=project(k,u,dial?-.016:0,v)
     if(x<0||x>=390||y<0||y>=844||seen.has(y*390+x))continue
     seen.add(y*390+x)
     const {owner,click,probe,material}=tap(x,y)
     if(owner)continue
     fixed++
     if((click||probe)&&!failing.has(k.id))failing.set(k.id,[x,y,material,click?.id,probe?.id])
   }
 }
 assert.ok(fixed>300,'Expected hundreds of rays to clear the moving parts')
 console.log(fixed+' stationary hits, '+failing.size+' affected controls')
 assert.deepEqual(Object.fromEntries(failing),{})
})

test('the live lamp follows a changed captain’s selection without stealing the underlying command',()=>{
 for(const area of ['voice','tactical']){
   const b=s.os.bridge
   for(const k of bridgeControls.filter(k=>k.area===area&&k.kind==='key')){
     b[area]=k.label
     b.last=k.id;b.serial++
     update(.016)
     focus(k)
     for(const dt of [0,.2]){
       update(dt)
       const {click,probe,material,owner}=tap(...project(k,0,dt?0:-.003,-.0052))
       assert.equal(material,'Deck | lime',k.id)
       assert.equal(owner?.type,'lamp',k.id)
       assert.equal(click?.id,k.id,'Click on lit '+k.id)
       assert.equal(probe?.id,k.id,'Hover on lit '+k.id)
     }
   }
 }
})
