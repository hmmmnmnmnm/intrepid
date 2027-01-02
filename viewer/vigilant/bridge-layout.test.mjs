import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PerspectiveCamera,Raycaster,Texture,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import spec from './ship.json' with {type:'json'}
import {bridgeControls,bridgeHit} from './bridge-layout.js'
import {bridgeProbe,direction} from './bridge-pointer.js'
import {frameControls} from './bridge-focus.js'

test('each desk, arm and captain’s pod has a separate control for every contact',()=>{
 const ids=new Set(bridgeControls.map(k=>k.id))
 assert.equal(ids.size,101)
 assert.equal(bridgeControls.length,ids.size)
 for(const {id} of spec.seats.filter(seat=>!seat.id.startsWith('battle'))){
   const areas=bridgeControls.filter(k=>k.seat===id).map(k=>k.area)
   const expected={strip:5,left:3,right:3,...(id==='captain'?{voice:5,tactical:5,thrust:4}:
     id==='pilot'?{port:1,starboard:4}:{port:2,starboard:2})}
   for(const [area,n] of Object.entries(expected))assert.equal(areas.filter(a=>a===area).length,n,id+' '+area)
 }
 for(const k of bridgeControls){
   const point=new Vector3(...k.point)
   assert.equal(bridgeHit(point,{system:'consoles'}),k,k.id)
   assert.equal(bridgeHit(point,{system:'deck'}),undefined,k.id)
 }
 // The guard rail next to RELEASE, the separator on the voice pod and
 // the centre detent between rocker ends must never issue an order.
 const at=(id,u,h,v)=>{
   const {point:[x,y,z],c,s}=bridgeControls.find(k=>k.id===id)
   return bridgeHit({x:x+u*c+v*s,y:y+h,z:z-u*s+v*c},{system:'consoles'})
 }
 assert.equal(at('captain.right.RELEASE',.0336,.008,0),undefined)
 assert.equal(at('captain.thrust.LESS',.018,0,0),undefined)
 assert.equal(at('captain.thrust.ENGINE',0,0,-.022),undefined)
 assert.equal(at('captain.voice.ALL',.017,0,0),undefined)
 assert.equal(at('navigation.port.FWD',0,-.007,.0165),undefined)
 assert.equal(at('pilot.port.THROTTLE',0,-.01,-.06)?.id,'pilot.port.THROTTLE')
})

test('first hits on the standalone GLB resolve each desk, key and grip before SCS starts',async()=>{
 const data=readFileSync(new URL('../../docs/viewer/vigilant/Vigilant.glb',import.meta.url))
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
   .register(()=>({name:'textureCoordinates',loadTexture:async()=>new Texture()}))
   .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 const assembly=scene.children.find(n=>spec.groups[n.name]?.system==='consoles')
 const {thrust}=assembly.userData
 assert.deepEqual(thrust,spec.groups[assembly.name].thrust)
 assert.deepEqual(thrust.keys.map(k=>k.label),['LESS','MORE','COAST','ENGINE'])
 const pod=assembly.children.filter(m=>m.material.name===thrust.material)
 assert.equal(pod.length,1)
 const g=pod[0].geometry
 // Three dishes, one ribbed engine key, the glass and two engraved strips.
 // The non-moving housing shares materials with the other consoles.
 assert.equal(g.index.count/3,3*284+4*78+500+14+2*78,'Command printed solids')
 assert.equal(thrust.travel,.003)
 assert.deepEqual(thrust.face.sheet,[148,104])
 assert.deepEqual(thrust.face.glow,[0,0,74,66])
 assert.equal(pod[0].material.emissive.getHex(),0,'The blank material must receive room lighting before binding')
 assert.equal(g.attributes.uv.count,g.attributes.position.count)
 // Undo packed texture transforms before measuring registration in print mm.
 // The lens rides with the engine cap and has a separate emissive patch.
 const map=pod[0].material.map
 map.updateMatrix()
 const {position,uv}=g.attributes
 const patches=Object.fromEntries([...thrust.keys.map(k=>[k.label,[k.point[0],k.point[2]]]),
    ['lens',[-.376,47.886]],['title',[-.376,47.7216]],['glass',[-.376,47.7525]],['engines',[-.376,47.8654]]])
 const used=new Set()
 for(let i=0;i<uv.count;i++){
   const pixel=new Vector3(uv.getX(i),uv.getY(i),1).applyMatrix3(map.matrix)
   const u=pixel.x*thrust.face.sheet[0],v=pixel.y*thrust.face.sheet[1]
   const name=Object.keys(patches).find(name=>{
     const [a,b,w,d]=thrust.face[name]
     return u>a-.6&&u<a+w+.6&&v>b-.6&&v<b+d+.6
   })
   assert.ok(name,'Unmapped ink at '+[u,v])
   const [a,b,w,d]=thrust.face[name],[x,z]=patches[name]
   assert.ok(Math.abs(u-a-w/2-(position.getX(i)-x)*1000)<.08,'Lateral registration '+name)
   // Float quantization at station 48 m contributes up to .49 mm aft.
   assert.ok(Math.abs(v-b-d/2-(position.getZ(i)-z)*1000)<.52,'Aft registration '+name)
   used.add(name)
 }
 assert.deepEqual(used,new Set(Object.keys(patches)))
 scene.updateMatrixWorld(true)
 const parts=scene.children.filter(g=>{
   const tags=spec.groups[g.name]
   return tags.system==='consoles'||tags.screen
 })
 const meshes=[]
 for(const root of parts)root.traverse(m=>{
   if(!m.isMesh)return
   m.userData.info=spec.groups[root.name]
   meshes.push(m)
 })
 const hover=bridgeProbe(meshes)
 const ray=new Raycaster()
 ray.far=4
 function picked(){
   const hit=ray.intersectObjects(parts,true)[0]
   let part=hit.object
   while(part.parent!==scene)part=part.parent
   const control=bridgeHit(hit.point,spec.groups[part.name])
   if(control?.area==='thrust'){
     assert.equal(hit.object,pod[0])
     // Target centres are the travel datum. First contact is on the raised
     // minus/plus, dish bottom or recessed engine lens, depending on the key.
     const below={LESS:.45,MORE:.45,COAST:1.2,ENGINE:1.7}[control.label]
     assert.ok(Math.abs(1000*(control.point[1]-hit.point.y)-below)<.1,control.id)
   }
   return control?.id
 }
 const camera=new PerspectiveCamera(60,390/844,.01,4200)
 camera.rotation.order='YXZ'
 // A hand on either side of the stop guard, its palm rail or a fastener
 // must land on a static part without operating a key.
 const [u,h,v]=thrust.keys.find(k=>k.label==='ENGINE').point
 for(const [dx,dz,height] of [[-35.8,0,5.425],[35.8,0,5.425],[0,20,6],[-30,28.2,-5],[30,28.2,-5]]){
   ray.set(new Vector3(u+dx/1000,h+.030,v+dz/1000),new Vector3(0,-1,0))
   const hit=ray.intersectObject(assembly,true)[0]
   assert.ok(hit&&hit.object!==pod[0])
   assert.ok(Math.abs((hit.point.y-h)*1000-height)<.15,'Guard or hex recess at '+[dx,dz])
   assert.equal(bridgeHit(hit.point,assembly.userData),undefined)
 }
 // The guarded release well is surrounded by a steel fence. Its edges
 // must not fire the key, even though they stand proud of the button.
 const release=bridgeControls.find(k=>k.id==='captain.right.RELEASE')
 for(const [u,v] of [[-.026,0],[.026,0],[0,-.020]]){
   ray.set(new Vector3(...release.point).add(new Vector3(u,.030,v)),new Vector3(0,-1,0))
   const hit=ray.intersectObject(assembly,true)[0]
   assert.equal(hit.object.material.name,'Deck | steel')
   assert.ok(hit.point.y-release.point[1]>.006)
   assert.equal(bridgeHit(hit.point,assembly.userData),undefined)
 }
 for(const {id,seat,area,label,point,kind} of bridgeControls){
   const target=new Vector3(...point),eye=new Vector3(...spec.seats.find(s=>s.id===seat).eye)
   ray.set(eye,target.clone().sub(eye).normalize())
   // From the Helm the narrower grip exposes RCS but masks the trigger.
   // Its real surface takes precedence until the operator leans in.
   const masked=id==='pilot.starboard.TRIGGER'
   assert.equal(picked(),masked?'pilot.starboard.STICK':id,'seat '+id)
   assert.ok(frameControls(camera,seat,label==='TRIGGER'?'trigger':area),id)
   const ndc=target.project(camera)
   const x=Math.round((1+ndc.x)*195),y=Math.round((1-ndc.y)*422)
   assert.ok(x>=0&&x<390&&y>=0&&y<844,id)
   ray.setFromCamera({x:x/195-1,y:1-y/422},camera)
   assert.equal(picked(),id,'detail '+id)
   assert.equal(hover(camera,x/195-1,1-y/422)?.id,id,'hover '+id)
   if(kind!=='dial')continue
   assert.equal(direction({kind},x,x,false),1)
   assert.equal(direction({kind},x+16,x,true),-1)
   for(const side of [-1,1]){
     const x1=x+side*32
     const control=hover(camera,x1/195-1,1-y/422)
     ray.setFromCamera({x:x1/195-1,y:1-y/422},camera)
     assert.equal(control?.id,id)
     assert.equal(picked(),control.id)
     assert.equal(direction(control,x1,x,false),side)
   }
 }
})
