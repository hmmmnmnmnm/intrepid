import {mountCrew,bunkHit} from './crew-visual.js'
import {reliefHit} from './relief.js'
import {doorFocus} from './door-focus.js'
import {bowWindow} from './window.js'
import {mountFixtures,fixtureHit} from './fixtures.js'
import {bindMachinery} from './machinery.js'
import {mountTether} from './eva-visual.js'
import {driveEffects} from './drive-effects.js'
import {makeCollection} from './collection.js'
import {bridgeProbe} from './bridge-pointer.js'
import {bridgeHit} from './bridge-layout.js'
import {bindBridge} from './bridge-motion.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'meshoptimizer/decoder'
import {makeEnvironment,makeGrain} from '../stage/textures.js'
import {makeOptics} from '../stage/optics.js'
import {makeSky} from '../stage/sky.js'
import {makeBelt} from '../stage/belt.js'
import {sunlight,lighting} from '../stage/worlds.js'
import {planet} from '../planet.js'
import {course} from '../stage/displays.js'
import outpost from '../payload/Berth.glb'
import concrete from '../payload/concrete.jpg'
import {instrument,plateUV,bridgeFeedsActive} from './instruments.js'
import {fitMaterials} from './finish.js'
import {mountNetworkContext} from './network-context.js'
import {smooth} from './systems.js'
import {stations} from './orders.js'
import spec from './ship.json' with {type:'json'}

async function load(index){
 const name=['Vigilant','Formation'][index]
 let bytes
 if(location.protocol==='file:'){
   if(!globalThis.R12_FILES)await new Promise((resolve,reject)=>{
     const tag=document.createElement('script')
     tag.src='local.js';tag.onload=resolve;tag.onerror=()=>reject(Error('Local model is missing. Run the local build or serve docs over HTTP.'));document.head.append(tag)
   })
   const b64=globalThis.R12_FILES[index]
   bytes=(Uint8Array.fromBase64?Uint8Array.fromBase64(b64):Uint8Array.from(atob(b64),c=>c.charCodeAt(0))).buffer
 }else{
   const response=await fetch(name+'.glb?v='+__R12_REV__)
   if(!response.ok)throw Error('Missing '+name+' mesh ('+response.status+')')
   bytes=await response.arrayBuffer()
 }
 await MeshoptDecoder.ready
 return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes,'')).scene
}
const serviceSystems=new Set(['serviceDeck','stations','tubes','harness'])
const networkSystems=new Set([...serviceSystems,'ordnance','distribution','ladders'])
const v=(...a)=>new T.Vector3(...a)
export function applyPose(node,origin,stages,t){
 const result=origin.clone()
 for(const [start,end,x,y,z,ax,ay,az,angle,px,py,pz] of stages){
   const f=smooth((t-start)/(end-start))
   if(angle){
     const r=new T.Matrix4().makeTranslation(px,py,pz)
     r.multiply(new T.Matrix4().makeRotationAxis(v(ax,ay,az).normalize(),f*angle*Math.PI/180)).multiply(new T.Matrix4().makeTranslation(-px,-py,-pz))
     result.premultiply(r)
   }
   result.premultiply(new T.Matrix4().makeTranslation(x*f,y*f,z*f))
 }
 node.matrixAutoUpdate=false;node.matrix.copy(result);node.matrixWorldNeedsUpdate=true
}
export async function stage(canvas,state,camera,progress){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
 renderer.toneMapping=T.ACESFilmicToneMapping
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false
 const scene=new T.Scene(),grain=makeGrain(),axes=new T.Matrix3(),sun=sunlight.clone()
 const sky=makeSky(scene,grain,sun,axes)
 planet(sky).then(()=>{lastFeed=-1})
 const hdr=!!renderer.extensions.has('EXT_color_buffer_float')
 // Only walk uses the HDR contact and diffusion pass. The section camera,
 // navigation feeds and low-memory path render straight to their targets.
 let optics
 const useOptics=()=>hdr&&(state.high||(!matchMedia('(pointer: coarse)').matches&&size.x*size.y<=4608000))
 if(hdr)scene.environment=makeEnvironment()
 const key=new T.DirectionalLight(0xffefd9,4),fill=new T.HemisphereLight(0xe7f0ff,0xb0cbee,1),rim=new T.DirectionalLight(0xc4ddff,2)
 key.target.position.set(0,0,48);rim.target=key.target
 scene.add(key,key.target,rim,fill)
 key.castShadow=true
 Object.assign(key.shadow.camera,{left:-57,right:57,bottom:-54,top:54,near:24,far:170});key.shadow.camera.updateProjectionMatrix()
 key.shadow.mapSize.set(2048,2048);key.shadow.normalBias=.012;key.shadow.bias=-.00004
 const floor=new T.Mesh(new T.PlaneGeometry(650,650),new T.MeshStandardMaterial({color:0x707780,roughness:.86}))
 floor.rotation.x=-Math.PI/2;floor.position.y=spec.apron;floor.receiveShadow=true;floor.layers.enable(1);scene.add(floor)
 const url=URL.createObjectURL(new Blob([concrete],{type:'image/jpeg'}))
 new T.TextureLoader().load(url,tex=>{tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(65,65);floor.material.map=tex;floor.material.needsUpdate=true;URL.revokeObjectURL(url)})
 let yard
 async function addYard(){
   const apron=(await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(outpost.buffer,'')).scene
   if(retired)return
   // Spot Vigilant 2.4 m forward so neither aft stencil falls on a drain.
   apron.position.set(0,spec.apron+5,2.4)
   for(const part of apron.children){
     if(part.name.includes('_08_Hull'))part.visible=false
     if(part.name.includes('_07_Surface_party'))part.position.x-=11
     part.traverse(ob=>{ob.layers.enable(1);if(ob.isMesh){ob.receiveShadow=true;ob.castShadow=true}})
   }
   yard=apron;scene.add(apron);prev=''
 }
 const fog=new T.FogExp2(0x17283c,.00365)
 const collect=makeCollection(scene,grain,spec),cutPlane=new T.Plane(v(0,-1,0),0)
 const lamp=new T.PointLight(0xd4e8ff,5,9,1.6);scene.add(lamp)
 const feedCamera=new T.PerspectiveCamera(47,1296/368,.1,2200);feedCamera.layers.set(1)
 const feeds=new Map(),desks=[],parts=[],clickable=[],tanks=[]
 const earthDetail={value:false}
 let bow
 let scout,belt,retired=false,clock=0,prev='',lastFeed=-1,size=new T.Vector2()
 progress(28)
 const hull=await load(0)
 progress(75)
 scene.add(hull)
 // Temporary shore equipment belongs to the berth. Show the connector only after full travel.
 const hose=new T.Group(),scaleBar=new T.Group()
 scene.add(hose,scaleBar)
 const trim=(parent,geo,xyz,c)=>{const x=new T.Mesh(geo,new T.MeshStandardMaterial({color:c,roughness:.54,metalness:.3}))
   x.position.set(...xyz);parent.add(x);x.castShadow=x.receiveShadow=true;return x}
 for(const [y,r,h,c] of [[-4.19,.222,.168,0xc9cbd0],[-4.32,.191,.131,0xd99237],[-4.52,.173,.279,0x354154],[-4.68,.169,.06,0xdf9b33]]){
   trim(hose,new T.CylinderGeometry(r,r,h,36),[6.5,y,43.37],c)
 }
 const curve=new T.CatmullRomCurve3([[6.5,-4.65,43.37],[6.5,-5.58,43.37],[6.64,-7.77,43.61],[7,-8.57,44.05],[7.93,-8.86,44.92],[12,-8.86,47.55],[25,-8.86,46]].map(p=>new T.Vector3(...p)))
 trim(hose,new T.TubeGeometry(curve,160,.132,16,false),[0,0,0],0x254c69)
 for(let i=0;i<8;i++)trim(hose,new T.CylinderGeometry(.145,.145,.039,32),[6.5,-4.78-i*.079,43.37],i===6?0xdda751:0x778693)
 for(let i=0;i<10;i++)trim(scaleBar,new T.BoxGeometry(.099,.056,.066),[-6.37+i*.1,1.44,31.14],i%2?0xfed681:0x15232c)

 const updateFinish=fitMaterials(hull,scene,spec,grain)
 const machinery=bindMachinery(hull,spec)
 const moveControls=bindBridge(hull,spec,state)
 const updateFixtures=mountFixtures(scene,state,hull)
 const updateDrive=driveEffects(scene,spec,hull)
 const updateTether=mountTether(scene,camera,state)
 const updateCrew=mountCrew(scene,state)
 const context=mountNetworkContext(canvas,hull,spec)
 for(const obj of [...hull.children]){
   const tags=spec.groups[obj.name]||obj.userData
   if(!tags.layer)throw Error('Untagged group '+obj.name)
   // The two landing displays round onto the backing plate in the packed
   // GLB. Restore 2 mm of clearance for both depth testing and tap rays.
   if(tags.screen==='panel/D2 PLAN'||tags.screen==='panel/D3 PLAN'){
     obj.position.z+=.002
     obj.updateMatrix()
   }
   const member=tags.mount||tags.bank,motion=member?'svc'+member:tags.gate
   const part={obj,origin:obj.matrix.clone(),tags,motion,plug:tags.plug?.split(',').map(Number)}
   parts.push(part)
   obj.traverse(child=>{
     if(!child.isMesh)return
     child.castShadow=child.receiveShadow=true
     child.userData.info=tags
     clickable.push(child)
     if(child.material.map?.updateWatch)desks.push(child)
     if(tags.screen){
       const desk=tags.screen.startsWith('panel/')
       let rt=desk?{texture:instrument(tags.screen.slice(6),tags.system,state)}:feeds.get(tags.screen)
       if(rt?.texture.updateWatch)desks.push(child)
       if(!rt){
         rt=tags.screen==='aft'?new T.WebGLRenderTarget(1296,368):new T.WebGLRenderTarget(2560,720)
         if(tags.screen==='forward'){
           // The wide array doubles as a soft light source. Reuse its
           // smaller mip levels for diffuse colour rather than a readback.
           rt.texture.generateMipmaps=true
           rt.texture.minFilter=T.LinearMipmapLinearFilter
           updateFinish.bow.value=rt.texture
         }
         feeds.set(tags.screen,rt)
       }
       // Preserve the authored UVs on angled glass and side-facing instruments.
       const plate=geomHasPlate(child.geometry,tags.screen)&&plateUV(child.geometry,tags.screen)
       if(plate){
         child.geometry.setAttribute('uv',new T.BufferAttribute(plate,2))
         rt.texture.flipY=false
       }else{
         // Rebuild normalized screen coordinates after meshopt's integer UV packing.
         const geom=child.geometry,pos=geom.getAttribute('position')
         geom.computeBoundingBox()
         const {min,max}=geom.boundingBox,uv=new Float32Array(pos.count*2)
         // Each FEED mesh contains two separate readouts, one on either side
         // of the centreline. Give each its own left-to-right texture span.
         const reversed=['panel/DC DISPATCH','panel/SIGNALS','panel/AP','panel/AS'].includes(tags.screen)
         const paired=tags.screen.startsWith('panel/FEED ')&&min.x<0&&max.x>0
         let left=max.x,right=min.x
         if(paired)for(let i=0;i<pos.count;i++){
            const x=pos.getX(i)
            if(x<0)right=Math.max(right,x)
            else left=Math.min(left,x)
         }
         for(let i=0;i<pos.count;i++){
            const x=pos.getX(i)
            const x0=paired&&x>0?left:min.x,x1=paired&&x<0?right:max.x
            const u=(x-x0)/(x1-x0)
            uv[i*2]=reversed?1-u:u
            uv[i*2+1]=(pos.getY(i)-min.y)/(max.y-min.y)
         }
         geom.setAttribute('uv',new T.BufferAttribute(uv,2))
       }
       child.material=new T.MeshBasicMaterial({map:rt.texture,side:T.DoubleSide,toneMapped:false})
       if(tags.screen==='forward'){
         bow=bowWindow(child)
         // Recover fine cloud and coastline contrast lost to the two stages
         // of minification. One coarser sample uses the existing light mips.
         // Bound the luminance gain at the limb and preserve chromaticity.
         child.material.customProgramCacheKey=()=>'vigilant-bow-array'
         child.material.onBeforeCompile=shader=>{
           shader.uniforms.earthDetail=earthDetail
           // Project the actual eye-to-glass ray, not the authored UV.
           // Divide after interpolation so the curved edges stay straight
           // in perspective, even when seen obliquely from a wing seat.
           shader.uniforms.bowProjection=bow.projection
           shader.vertexShader='uniform mat4 bowProjection; varying vec3 bowRay;\n'+shader.vertexShader.replace('#include <project_vertex>',`
             #include <project_vertex>
             vec3 ray=(modelMatrix*vec4(transformed,1.)).xyz-cameraPosition;
             bowRay=(bowProjection*vec4(ray,1.)).xyw;
           `)
           shader.fragmentShader='uniform bool earthDetail; varying vec3 bowRay;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
             vec2 uv=.5+.5*bowRay.xy/bowRay.z;
             if(earthDetail){
               vec3 fine=texture2D(map,uv,-.36).rgb;
               vec3 soft=texture2D(map,uv,1.55).rgb;
               vec3 luma=vec3(.2126,.7152,.0722);
               float detail=dot(fine-soft,luma)/(.065+dot(soft,luma));
               diffuseColor.rgb*=fine*(1.+clamp(.64*detail,-.12,.16));
             }else{
               diffuseColor.rgb*=texture2D(map,uv).rgb;
             }
           `)
         }
       }
       if(!desk||tags.system==='relief'||/^panel\/[a-z]/.test(tags.screen)){
         child.material.color.setScalar(desk?1.19:1.44)
       }
     }
     if(tags.tank){
       child.material=child.material.clone()
       tanks.push([child,tags.tank,child.material.emissive.clone(),child.material.emissiveIntensity])
     }
   })
 }
 const frustum=new T.Frustum(),projection=new T.Matrix4()
 hull.updateMatrixWorld(true)
 const frameDoor=doorFocus(scene,parts,spec.gates)
 const probe=new T.Raycaster()
 let probeBridge
 function bridgeTarget(x,y){
   probeBridge??=bridgeProbe(clickable)
   return probeBridge(camera,2*x/canvas.clientWidth-1,1-2*y/canvas.clientHeight)
 }
 function pick(x,y){
   let shield
   probe.setFromCamera({x:2*x/canvas.clientWidth-1,y:1-2*y/canvas.clientHeight},camera)
   for(const hit of probe.intersectObjects(clickable,false)){
     let obj=hit.object
     while(obj.visible&&obj.parent)obj=obj.parent
     if(!obj.visible||(state.mode==='cutaway'&&(state.id==='exploded'?hit.object.material.clippingPlanes[0]:cutPlane).distanceToPoint(hit.point)<0))continue
     const tags=hit.object.userData.info
     // Transparent guards pass taps aimed directly at a machine screen.
     // All other taps on the pane or its solid pull operate the guard.
     if(state.mode==='walk'&&hit.object.material.name==='Deck | shield'){
       shield??=tags
       continue
     }
     if(shield&&!['panel/DEPOSITION','panel/SPINDLE'].includes(tags.screen))return shield
     if(state.mode==='walk'&&!state.ghost&&!state.chase&&!state.eva.exterior&&hit.distance<4&&!tags.gate&&!tags.suit){
       const local=reliefHit(tags,hit.uv)
       if(local)return {action:local}
       const control=bridgeHit(hit.point,tags)
       if(control)return {control}
       const action=fixtureHit(hit.point,tags)||bunkHit(hit.point,tags)||machinery.pick(hit.point,tags)
       if(action)return {action}
     }
     return tags
   }
   return shield
 }
 function resize(){
   stillView=null
   renderer.setPixelRatio(Math.min(devicePixelRatio,state.high?2:1.35))
   renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
   renderer.getDrawingBufferSize(size);sky.resize(size.y)
   if(optics&&!useOptics()){optics.dispose();optics=null}
   optics?.resize(size.x,size.y,state.high)
 }
 // In the exploded study each deck has its own cutting plane, measured
 // above its own sole. Material copies are only needed during that study.
 const sections=new Map(),isolated=new Map()
 function isolate(mesh,offset){
   if(!sections.has(offset))sections.set(offset,new T.Plane(v(0,-1,0),0))
   const original=mesh.material
   let variants=isolated.get(original)
   if(!variants)isolated.set(original,variants=new Map())
   if(!variants.has(offset)){
     const copy=original.clone()
     copy.onBeforeCompile=original.onBeforeCompile
     copy.customProgramCacheKey=original.customProgramCacheKey
     copy.clippingPlanes=[sections.get(offset)]
     variants.set(offset,copy)
   }
   mesh.deckMaterial=original;mesh.material=variants.get(offset)
 }
 let lastWatch=-1,lastVersion=-1
 const feedAxes=new T.Matrix3()
 function adjust(){
   const cut=state.mode==='cutaway',walk=state.mode==='walk'&&!state.chase&&!state.eva.exterior
   const inside=walk&&state.zone!=='apron'&&(state.zone!=='car'||state.pose.lift<.68)
   frameDoor(inside&&!state.hudHidden&&!state.seat&&!state.ghost&&state.gateFocus,camera.position)
   const room=updateFinish(camera,inside,state)
   const place=state.environment==='dock'?'earth':state.environment
   earthDetail.value=place==='earth'&&!state.landed
   const profile=!cut&&!inside&&lighting[place]
   const exploded=state.id==='exploded'
   const sig=[state.id,state.order.station,state.seat?.id,inside,state.zone,cut,place,state.high,state.tank,state.environment,state.chase].join('.')
   if(sig!==prev){
     prev=sig;renderer.shadowMap.needsUpdate=true;lastFeed=lastWatch=-1
     key.castShadow=!inside&&!cut
     key.intensity=inside?.19:cut?3.65:profile?.power||(state.landed?3.2:4.42)
     key.color.fromArray(profile?.key||[1,.89,.79])
     key.position.copy(key.target.position).addScaledVector(profile?.sun||v(-.63,.69,.55).normalize(),97)
     rim.position.copy(key.target.position).add(v(62,35,54))
     rim.intensity=inside?.17:cut?1.57:profile?.bounce||2.35
     fill.intensity=inside?.32:cut?.94:state.landed?1.95:profile?.fill||1.32
     lamp.intensity=inside?.12:state.landed?5.2:0
     scene.environmentIntensity=inside?.238:profile?.probe||(cut?.44:state.landed?.73:.42)
     renderer.toneMappingExposure=inside?1.01:profile?.exposure||(cut?.99:state.landed?1.01:.86)
     renderer.localClippingEnabled=exploded
     renderer.clippingPlanes=cut&&!exploded?[cutPlane]:[]
     floor.visible=state.landed&&!cut
     if(floor.visible&&!yard){
       yard={visible:false}
       addYard().catch(err=>{console.error(err);state.message='Caldera terminal could not load'})
     }
     if(yard)yard.visible=floor.visible
     scene.fog=floor.visible&&!inside?fog:null
     for(const [child,id,col,strength] of tanks){
       const chosen=id===state.tank
       child.material.emissive.copy(chosen?new T.Color(0xff9b17):col)
       child.material.emissiveIntensity=chosen?.48:strength
     }
     if(state.view.formation&&!scout){
       scout={visible:false}
       load(1).then(model=>{
         if(retired)return
         scout=model;scene.add(model);prev=''
       }).catch(e=>{console.error(e);state.message='Formation model unavailable'})
     }
     if(scout?.isObject3D){
       scout.visible=!!state.view.formation
       if(state.id==='alongside')scout.position.set(56,0,6)
       else if(state.id==='escort'){
         const [x,y,z]=stations[state.order.station].offset
         scout.position.set(x,y,z+(spec.length-88.2)/2)
       }
     }
   }
   // Move the existing blue rim below the chine as the camera comes
   // under the keel. Leave the sun, reflected sky and ground views intact.
   if(!cut&&!inside&&!state.landed){
     const below=smooth((-camera.position.y-1)/3.2)
     rim.position.set(62-98*below,35-90*below,54-13*below).add(key.target.position)
     fill.intensity=(profile?.fill||1.32)+.66*below
     rim.intensity=(profile?.bounce||2.35)*(1+.30*below)
   }
   const sink=state.landing?-(1-smooth(state.pose.gear))*10:0
   floor.position.y=spec.apron+sink
   if(yard?.isObject3D)yard.position.y=spec.apron+5+sink
   hose.visible=state.id==='transferLine'&&state.landed&&state.pose.fuelS===1
   scaleBar.visible=state.id==='breech'&&cut
   const {axis,only}=state.view
   if(axis==='x')cutPlane.normal.set(1,0,0)
   else if(axis==='s')cutPlane.normal.set(0,0,1)
   else cutPlane.normal.set(0,-1,0)
   cutPlane.constant=axis?-state.section:state.section
   const bankOpen=state.pose.forward>0||state.pose.aft>0||state.pose.strike>0
   for(const {obj,tags,origin,motion,plug} of parts){
     const g=tags.gate
     obj.visible=!(tags.suit&&Number(tags.suit)===state.eva.suit)&&!(g==='sled'&&state.order.lost)&&(!tags.shell||!cut&&!walk||state.zone==='apron')&&
       (tags.layer!=='inside'||state.eva.exterior||walk||cut||state.landed||state.environment==='dock'||
         (bankOpen&&(tags.system==='cells'||tags.system==='ordnance')))&&
       (g!=='station'||state.environment==='dock')&&(g!=='apron'||state.landed)
     if(cut&&state.id==='nozzle'&&tags.machine&&tags.machine!=='Torch pack P')obj.visible=false
     if(cut&&state.view.network){
       if(!networkSystems.has(tags.system)&&!(state.view.cells&&['upper','cells'].includes(tags.system)))obj.visible=false
     }else if(cut&&only&&!only.includes(tags.system||tags.layer)&&!(['hotel','consoles','relief'].includes(tags.system)&&only.includes('deck')))obj.visible=false
     // An isolated floor retains the moving platform and hatch. The separate
     // ventral service fairings, legs and fuel ports belong with the hull.
     if(cut&&only?.includes('deck')&&tags.layer==='service'&&g!=='lift'&&g!=='dock')obj.visible=false
     if(g==='apron'){obj.position.y=sink;obj.updateMatrix()}
     const spread=exploded&&obj.visible
     if(spread!==!!obj.userData.spread){
       const upper=tags.system==='upper',mid=serviceSystems.has(tags.system)
       const lift=upper?16.5:mid?9:0
       obj.userData.spread=spread;obj.userData.t=undefined
       obj.userData.lift=spread?lift:0
       // A shared material may be used on more than one deck.
       obj.traverse(mesh=>{
         if(!mesh.isMesh)return
         if(spread)isolate(mesh,lift+(upper?spec.levels.upper.deck:mid?spec.levels.service.deck:spec.deck))
         else {mesh.material=mesh.deckMaterial;delete mesh.deckMaterial}
       })
       applyPose(obj,origin,[[0,1,0,obj.userData.lift,0]],1)
     }
     if(plug){
       const [slot,level,sign]=plug,c=state.climbing
       const t=c&&slot===c.slot&&level===c.level?c.plug:slot===1?state.os?.crew?.cargo?.plug||0:0
       if(t!==obj.userData.plugT||obj.userData.plugSpread!==spread){
         obj.userData.plugT=t;obj.userData.plugSpread=spread
         applyPose(obj,origin,[[0,1,0,obj.userData.lift||0,0],[0,1,sign*.631*smooth(t),0,0]],1)
       }
     }
     if(tags.cartridge){
       const side=tags.cartridge,travel=state.os?.pull?.[side]||0
       if(obj.userData.t!==travel){
         const {axis,stroke}=spec.levels.service.cartridges[side]
         obj.userData.t=travel
         applyPose(obj,origin,[[0,1,...axis.map(v=>v*stroke*travel)]],1)
         if(spread)obj.matrix.elements[13]+=obj.userData.lift
         renderer.shadowMap.needsUpdate=true
       }
     }
     if(tags.move&&motion&&obj.userData.t!==state.pose[motion]){
       obj.userData.t=state.pose[motion]??0
       applyPose(obj,origin,tags.move,obj.userData.t)
       if(spread)obj.matrix.elements[13]+=obj.userData.lift
       renderer.shadowMap.needsUpdate=true
     }
   }
   if(exploded)for(const [offset,plane] of sections)plane.constant=offset+state.section
   // Preserve a small inspection fill in narrow tubes and on the ladder.
   if(inside){
     if(state.seat)lamp.intensity=.15
     else if(state.zone==='service')lamp.intensity=state.view.access&&!state.start ? .34 : .24
     else lamp.intensity=room==='01-P10' ? .12 : .176
   }
   lamp.position.copy(camera.position)
   const flying=!state.landed&&!cut&&state.environment!=='dock'&&(state.seat||state.manoeuvred)
   sun.copy(lighting[place]?.sun||sunlight)
   if(flying)axes.setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(state.attitude).premultiply(course(place)))
   else axes.identity()
   if(place==='belt'&&!belt)belt=makeBelt(scene,grain,sun,axes)
   belt?.update(place==='belt'&&!cut,clock)
   collect(state,clock)
   updateDrive(state)
   updateTether()
   updateCrew(inside,cut)
   updateFixtures()
   if((inside||cut)&&(state.os.time!==lastWatch||state.os.version!==lastVersion)){
     lastWatch=state.os.time;lastVersion=state.os.version
     machinery.update(state)
     // Limit canvas uploads to instruments in the camera frustum. The
     // instruments also compare quantized readings before repainting.
     camera.updateMatrixWorld()
     frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
     for(const mesh of desks)if(mesh.visible&&mesh.parent.visible&&frustum.intersectsObject(mesh))
       mesh.material.map.updateWatch(state)
   }
   // Both pictures can be seen at once from either end of the same room.
   // Keep them active through open pressure doors and on the bridge plan.
   const live=bridgeFeedsActive(state,room)
   if(!live)lastFeed=-1
   // A stationary Earth view only needs a fresh exposure when the
   // ship turns or the maps change. The bow also follows a moving eye.
   const sameSky=place==='earth'&&!state.landed&&feedAxes.equals(axes)
   const due=lastFeed<0||!sameSky&&clock-lastFeed>=(cut?.2:state.turnLoad?1/24:.076)
   if(live&&(due||bow.moved(camera))){
     if(due){lastFeed=clock;feedAxes.copy(axes)}
     const target=renderer.getRenderTarget(),shadow=renderer.shadowMap.needsUpdate
     renderer.shadowMap.needsUpdate=false
     try{
      if(due){
       feedCamera.position.set(0,2,97)
       // The aft array surveys the limb to starboard in Earth orbit.
       const line=v(0,0,1)
       if(place==='earth'&&!state.landed){
         line.set(.89,-.68,.79).applyMatrix4(course(place).clone().invert())
       }
       if(!flying)line.applyMatrix4(course(place))
       feedCamera.lookAt(line.add(feedCamera.position))
       sky.update(feedCamera.position,false,state.landed,place,clock,state.high,true,false)
       renderer.setRenderTarget(feeds.get('aft'));renderer.render(scene,feedCamera)
      }
      bow.aim(camera)
      // Keep the same hull bearing when standing or taking the conn.
      if(!flying&&!state.landed)axes.setFromMatrix4(course(place))
      sky.update(bow.camera.position,false,state.landed,place,clock,state.high,true,true)
      renderer.setRenderTarget(feeds.get('forward'));renderer.render(scene,bow.camera)
     }finally{
       if(!flying)axes.identity()
       renderer.setRenderTarget(target)
       renderer.shadowMap.needsUpdate=shadow
     }
   }
   sky.update(camera.position,cut,state.landed&&!cut,place,clock,state.high)
   if(!inside)sky.prepareWeather(renderer,camera,size,state.high,hdr)
   return inside
 }
 // With a still eye in a static cabin, reuse the last frame until the
 // next SCS sample. Motion, changes to the lens and EVA draw immediately.
 const eye=v(),look=new T.Quaternion(),lens=new T.Matrix4()
 let stillView=null,portPull,starboardPull
 function render(dt){
   clock+=dt
   const activity=moveControls(dt)
   const cabin=state.mode==='walk'&&state.environment==='earth'&&!state.chase&&
     !state.eva.locked&&!state.turnLoad&&!state.climbing&&!state.os?.crew?.cargo?.phase&&!state.gateMoving
   const pull=state.os?.pull
   if(!activity&&cabin&&stillView===state.view&&lastWatch===state.os.time&&lastVersion===state.os.version&&
     pull?.P===portPull&&pull?.S===starboardPull&&
     eye.equals(camera.position)&&look.equals(camera.quaternion)&&lens.equals(camera.projectionMatrix))return
   portPull=pull?.P;starboardPull=pull?.S
   stillView=cabin?state.view:null
   if(cabin){eye.copy(camera.position);look.copy(camera.quaternion);lens.copy(camera.projectionMatrix)}
   const inside=adjust()
   if((inside||state.mode==='cutaway')&&(optics||useOptics())){
     if(!optics){
       optics=makeOptics(renderer,{tint:'vec3(.79,.82,.86)'})
       optics.resize(size.x,size.y,state.high)
     }
     optics.render(scene,camera,1,updateFinish)
   }else renderer.render(scene,camera)
   context.draw(state,camera)
 }
 function dispose(){
   for(const variants of isolated.values())for(const mat of variants.values())mat.dispose()
   retired=true;sky.dispose();belt?.dispose()
   for(const rt of feeds.values())rt.dispose()
   scene.traverse(x=>{x.geometry?.dispose();x.material?.map?.dispose();x.material?.dispose?.()})
   optics?.dispose()
   context.dispose()
   updateFinish.dispose();grain.dispose();scene.environment?.dispose();key.dispose();renderer.dispose()
 }
 resize()
 return {render,resize,pick,bridgeTarget,dispose}
}

const plates=new Set(['BRIDGE DC','COMMAND NET','D3 PLAN','D2 PLAN','MEDICAL','REHEAT A','REHEAT B','OPTICAL','SIGNALS','SPINDLE',
 'DEPOSITION','DC ROUTING','ROLLER','operations','captain','systems','sensor','navigation','pilot','RELIEF HELM','LOOP P'])
function geomHasPlate(geometry,id){
 return geometry.hasAttribute('uv')&&(id==='aft'||plates.has(id.slice(6)))
}
