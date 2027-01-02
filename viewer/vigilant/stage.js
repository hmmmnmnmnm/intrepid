import {fitBridgeArchitecture} from './bridge-architecture.js'
import {fitCare} from './care-fittings.js'
import {fitEngines} from './engine-fit.js'
import {loadHardpoints} from './hardpoints.js'
import {flightLens,fitShadows} from './exterior-optics.js'
import {fitSeats} from './seat-fittings.js'
import {fitWings} from './wing-fittings.js'
import {trimIndex} from './trim-index.js'
import {mountJackets} from './jackets.js'
import {cartridge} from './service-trim.js'
import {mountManifold} from './manifold.js'
import {fitBerths} from './berth-fittings.js'
import {fitGalley} from './galley-fittings.js'
import {fitWorkshop} from './workshop-fittings.js'
import {fitBulkheads} from './bulkhead-fit.js'
import {installCabinets,die} from './cabinet.js'
import {makeStation} from './station.js'
import {pickRanges} from './pick-ranges.js'
import {waterRun} from './apron.js'
import {mountCrew,bunkHit} from './crew-visual.js'
import {reliefHit} from './relief.js'
import {doorFocus} from './door-focus.js'
import {fitDoorSeals} from './door-seals.js'
import {bowWindow} from './window.js'
import {mountFixtures,fixtureHit} from './fixtures.js'
import {makeWatchMarks} from './watch-marks.js'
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
import {makeOptics} from './cabin-optics.js'
import {makeDrift} from './skyline.js'
import {planet} from '../planet.js'
import {makeCosmos} from './cosmos.js'
import {makeWorldLight} from './world-light.js'
import {makeWeather} from './weather.js'
import {makeBeltField,makeTraffic} from './skyline.js'
import {calderaFog,dressPlain} from './horizon.js'
import {worlds,worldFor} from './worlds.js'
import {makePort} from './port.js'
import {parseHull} from './mesh-loader.js'
import {warmCabinShaders} from './shader-warmup.js'
import {coverGlass,watchPanels,plateUV,bridgeFeedsActive} from './instruments.js'
import {prepareFinish,fitMaterials} from './finish.js'
import {route} from './views.js'
import {linkLocation} from './locations.js'
import {mountNetworkContext} from './network-context.js'
import {smooth} from './systems.js'
import {stations} from './orders.js'
import spec from './ship.json' with {type:'json'}

let portable
async function asset(index){
 if(location.protocol==='file:'){
   if(!globalThis.R12_FILES)await (portable??=new Promise((resolve,reject)=>{
     const tag=document.createElement('script')
     tag.src='local.js';tag.onload=resolve;tag.onerror=()=>reject(Error('Local model is missing. Run the local build or serve docs over HTTP.'));document.head.append(tag)
   }))
   const b64=globalThis.R12_FILES[index]
   return (Uint8Array.fromBase64?Uint8Array.fromBase64(b64):Uint8Array.from(atob(b64),c=>c.charCodeAt(0))).buffer
 }
 const url=__VIGILANT_URLS__[index],response=await fetch(url)
 if(!response.ok)throw Error('Missing '+url+' ('+response.status+')')
 return response.arrayBuffer()
}
async function load(index){
 const bytes=await asset(index)
 if(index===0)return (await parseHull(bytes)).scene
 await MeshoptDecoder.ready
 return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes,'')).scene
}
// The collar, outer plugs, legs and lift are service geometry. A sealed
// ship at the pier needs the same hull as a sealed ship in orbit. Keep
// the full interior from the first movement of any access cover until it
// seats again, including each of the six ground service covers.
const openings=Object.keys(spec.gates).filter(id=>
 ['lift','dock','ground','mission','scoops','station'].includes(spec.gates[id].kind))
const serviceSystems=new Set(['serviceDeck','stations','tubes','harness'])
const networkSystems=new Set([...serviceSystems,'ordnance','distribution','ladders'])
const v=(...a)=>new T.Vector3(...a)
// Let the loading bar paint and the browser process input between big
// fitting jobs, even when all the transfer promises are already resolved.
const breathe=()=>globalThis.scheduler?.yield?.()??new Promise(done=>setTimeout(done,0))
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
 const finishReady=prepareFinish(spec)
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
 renderer.toneMapping=T.ACESFilmicToneMapping
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false
 // The sky, the sunlight on the hull, her reflections and both feeds read the
 // same two values. axes turns the ship's frame into the place's frame.
 const scene=new T.Scene(),grain=makeGrain(),axes=new T.Matrix3(),sun=worlds.earth.sun.clone()
 // Ground and cloud are mostly seen at a shallow angle.
 grain.anisotropy=matchMedia('(pointer: coarse)').matches?1:4
 const sky=makeCosmos(scene,grain,sun,axes,state.track,renderer.capabilities.maxTextureSize,
    name=>{canvas.dataset.region=name;lastFeed=-1;stillView=null})
 planet(sky).then(()=>{lastFeed=-1})
 const hdr=!!renderer.extensions.has('EXT_color_buffer_float')
 // Share the HDR lens between exterior, walk and section cameras.
 // Navigation feeds and the low-memory path keep direct rendering.
 let optics
 const desktop=()=>!matchMedia('(pointer: coarse)').matches
 const useOptics=()=>hdr&&(state.high||(desktop()&&size.x*size.y<=4608000))
 if(hdr)scene.environment=makeEnvironment()
 const key=new T.DirectionalLight(0xffefd9,4),fill=new T.HemisphereLight(0xe7f0ff,0xb0cbee,1),rim=new T.DirectionalLight(0xc4ddff,2)
 key.target.position.set(0,0,48);rim.target=key.target
 scene.add(key,key.target,rim,fill)
 key.castShadow=true
 // At dusk her shadow runs more than 70 m across the apron.
 Object.assign(key.shadow.camera,{left:-57,right:57,bottom:-54,top:54,near:24,far:205});key.shadow.camera.updateProjectionMatrix()
 const fineShadows=desktop()&&renderer.capabilities.maxTextureSize>=4096
 // The slab keeps its 10 m concrete tile. Beyond the yard it becomes the ash
 // plain, which fades into the air before its far edge.
 const floor=new T.Mesh(new T.PlaneGeometry(2600,2600),new T.MeshStandardMaterial({color:0x707780,roughness:.86}))
 floor.rotation.x=-Math.PI/2;floor.position.y=spec.apron;floor.receiveShadow=true;floor.layers.enable(1);scene.add(floor)
 dressPlain(floor.material,grain)
 // Only a landing needs the terminal and ground texture. A direct link
 // starts both transfers alongside the hull and waits for the complete yard.
 async function ground(){
   const url=URL.createObjectURL(new Blob([await asset(3)],{type:'image/jpeg'}))
   try{return await new T.TextureLoader().loadAsync(url)}
   finally{URL.revokeObjectURL(url)}
 }
 let yard,loadingYard
 function ensureYard(){
   return loadingYard??=addYard().catch(err=>{
     console.error(err);state.message='Caldera terminal could not load'
     canvas.dataset.yard='failed'
   })
 }
 async function addYard(){
   const [apron,tex]=await Promise.all([load(2),ground()])
   if(retired){tex.dispose();return}
   tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(260,260);tex.anisotropy=4
   floor.material.map=tex;floor.material.needsUpdate=true
   // Spot Vigilant 2.4 m forward so neither aft stencil falls on a drain.
   apron.position.set(0,spec.apron+5,2.4)
   for(const part of apron.children){
     if(part.name.includes('_08_Hull'))part.visible=false
     if(part.name.includes('_07_Surface_party'))part.position.x-=11
     part.traverse(ob=>{ob.layers.enable(1);if(ob.isMesh){ob.receiveShadow=true;ob.castShadow=true}})
   }
   apron.traverse(node=>{
     if(node!==apron&&node.matrixAutoUpdate){node.updateMatrix();node.matrixAutoUpdate=false}
   })
   apron.visible=false
   yard=apron;scene.add(apron);prev=''
 }
 const fog=new T.FogExp2(calderaFog(),.00235)
 const collect=makeCollection(scene,grain,spec),cutPlane=new T.Plane(v(0,-1,0),0)
 // Park the section plane beyond the far clip in a cabin. This lets rooms
 // and deck studies use the same compiled programs for the same materials.
 const openPlane=new T.Plane(v(0,-1,0),1e6)
 const lamp=new T.PointLight(0xd4e8ff,5,9,1.6);scene.add(lamp)
 const world=makeWorldLight({scene,renderer,grain,axes,key,rim,fill,lamp,reflection:sky.reflection,track:state.track})
 const weather=makeWeather(scene,grain,axes,state.track.offset),traffic=makeTraffic(scene,axes,state.track)
 const port=makePort(scene,spec)
 const station=makeStation(scene,spec)
 const feedCamera=new T.PerspectiveCamera(47,1296/368,.1,2200);feedCamera.layers.set(1)
 const feeds=new Map(),panels=watchPanels(state),desks=[],parts=[],clickable=[],tanks=[]
 const earthDetail={value:false}
 let bow
 let scout,belt,field,retired=false,clock=0,prev='',lastFeed=-1,size=new T.Vector2()
 // Transit has a start, a steady run and an end, each with its own light.
 let lastWorld='',entered=-9,departed=-9,lastWake=0
 progress(28)
 const [id,query]=location.hash.slice(1).split('?')
 if(linkLocation(route(id),new URLSearchParams(query).get('env'))==='berth')ensureYard()
 const hull=await load(0)
 progress(75)
 await breathe()
 scene.add(hull)
 // The scene frame and exported local transforms stay fixed. Three still
 // traverses the tree and propagates dirty matrices to descendants. Gates,
 // plugs and deck separation write their matrices explicitly in adjust().
 scene.matrixAutoUpdate=false
 hull.traverse(node=>{
   if(node.matrixAutoUpdate){node.updateMatrix();node.matrixAutoUpdate=false}
 })
 // Temporary shore equipment belongs to the berth. Show the connector only after full travel.
 const hose=new T.Group(),scaleBar=new T.Group()
 scene.add(hose,scaleBar)
 const trim=(parent,geo,xyz,c)=>{const x=new T.Mesh(geo,new T.MeshStandardMaterial({color:c,roughness:.54,metalness:.3}))
   x.position.set(...xyz);parent.add(x);x.castShadow=x.receiveShadow=true;return x}
 for(const [y,r,h,c] of [[-4.19,.222,.168,0xc9cbd0],[-4.32,.191,.131,0xd99237],[-4.52,.173,.279,0x354154],[-4.68,.169,.06,0xdf9b33]]){
   trim(hose,new T.CylinderGeometry(r,r,h,36),[6.5,y,43.37],c)
 }
 const curve=new T.CatmullRomCurve3(waterRun.map(p=>new T.Vector3(...p)))
 trim(hose,new T.TubeGeometry(curve,160,.132,16,false),[0,0,0],0x254c69)
 for(let i=0;i<8;i++)trim(hose,new T.CylinderGeometry(.145,.145,.039,32),[6.5,-4.78-i*.079,43.37],i===6?0xdda751:0x778693)
 hose.name='Caldera water service'
 hose.traverse(o=>o.layers.enable(1))
 for(let i=0;i<10;i++)trim(scaleBar,new T.BoxGeometry(.099,.056,.066),[-6.37+i*.1,1.44,31.14],i%2?0xfed681:0x15232c)

 fitDoorSeals(hull,spec)
 const cabinets=installCabinets(hull,spec)
 trimIndex(hull,spec)
 fitWings(hull,spec)
 fitSeats(hull,spec)
 const jackets=mountJackets(hull,spec,(name,width)=>cartridge(name,die,width))
 const manifold=mountManifold(hull,spec)
 fitBerths(hull,spec)
 fitGalley(hull,spec)
 fitWorkshop(hull,spec)
 const maps=await finishReady
 const hardpoints=await loadHardpoints(hull,spec)
 fitEngines(hull,spec)
 fitCare(hull,spec)
 fitBridgeArchitecture(hull,spec)
 const updateFinish=fitMaterials(hull,scene,spec,grain,maps)
 progress(81)
 await breathe()
 const machinery=bindMachinery(hull,spec)
 await breathe()
 const moveControls=bindBridge(hull,spec,state)
 progress(87)
 await breathe()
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
       let rt=desk?{texture:panels.bind(child,tags.screen.slice(6),tags.system)}:feeds.get(tags.screen)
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
       child.material=desk?coverGlass(rt.texture):new T.MeshBasicMaterial({map:rt.texture,side:T.DoubleSide,toneMapped:false})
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
 // Last, once every fitting has its own material and finish.
 const trimSheet=fitBulkheads(hull,spec,maps?.bulkheads)
 world.bind(hull)
 const frustum=new T.Frustum(),projection=new T.Matrix4()
 // Submit the visible programs together on the first draw of each distinct
 // pipeline. The driver can compile in parallel before the first draw call
 // consumes any one program. Avoid compiling hidden decks and other skies.
 const compiled=new Set()
 if(renderer.extensions.has('KHR_parallel_shader_compile'))scene.onBeforeRender=(gl,root,eye,target)=>{
   if(eye!==camera)return
   const key=[lighting,!!target,!!root.fog,renderer.localClippingEnabled,!!yard?.visible].join('/')
   if(compiled.has(key))return
   compiled.add(key)
   frustum.setFromProjectionMatrix(projection.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse))
   const visible=new T.Group(),seen=new Set()
   root.traverseVisible(mesh=>{
     if(!mesh.isMesh||!mesh.layers.test(eye.layers)||seen.has(mesh.material)||
        mesh.frustumCulled&&!frustum.intersectsObject(mesh))return
     seen.add(mesh.material)
     // Leave every parent, transform and render hook in the live tree intact.
     visible.children.push(mesh)
   })
   gl.compile(visible,eye,root)
 }
 hull.updateMatrixWorld(true)
 progress(92)
 await breathe()
 const marks=makeWatchMarks(scene,spec)
 progress(97)
 await breathe()
 const frameDoor=doorFocus(scene,parts,spec.gates)
 const probe=new T.Raycaster(),nearby=pickRanges(clickable)
 let probeBridge
 function bridgeTarget(x,y){
   probeBridge??=bridgeProbe(clickable)
   return probeBridge(camera,2*x/canvas.clientWidth-1,1-2*y/canvas.clientHeight)
 }
 function pick(x,y){
   let shield
   probe.setFromCamera({x:2*x/canvas.clientWidth-1,y:1-2*y/canvas.clientHeight},camera)
   for(const hit of nearby(probe)){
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
     // A fitting stops the ray. It inherits its carrier's travel, never its command.
     if(hit.object.userData.passive)return {passive:true}
     if(state.mode==='walk'&&!state.ghost&&!state.chase&&!state.eva.exterior&&hit.distance<4&&!tags.gate&&!tags.suit){
       const local=reliefHit(tags,hit.uv)
       if(local)return {action:local}
       if(hit.object.userData.seatTrim)return tags
       // The triangle goes with the point. On the fitted Bridge its owner
       // decides, so the casting beside a key stays silent.
       const control=bridgeHit(hit.point,tags,hit)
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
   optics?.resize(size.x,size.y,state.high||desktop())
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
 let lastWatch=-1,lastVersion=-1,lastGlass=-1
 let lighting=''
 const feedAxes=new T.Matrix3(),attitude=new T.Matrix4(),surveyed=v()
 const feedGap=matchMedia('(pointer: coarse)').matches?.076:.05
 // Both cameras see only layer 1. The hull has no objects on that layer.
 // Update external transforms only, leaving the full traversal for the main eye.
 function renderFeed(id,eye){
   for(const child of scene.children)if(child!==hull&&child.visible)child.updateMatrixWorld()
   renderer.setRenderTarget(feeds.get(id));renderer.render(scene,eye)
 }
 function adjust(){
   const cut=state.mode==='cutaway',walk=state.mode==='walk'&&!state.chase&&!state.eva.exterior
   const inside=walk&&state.zone!=='apron'&&(state.zone!=='car'||state.pose.lift<.68)
   frameDoor(inside&&!state.hudHidden&&!state.seat&&!state.ghost&&state.gateFocus,camera.position)
   const room=updateFinish(camera,inside,state)
   const place=state.environment==='dock'?'earth':state.environment
   const where=worldFor(state.environment,state.landed)
   if(where!==lastWorld){
     delete canvas.dataset.region
     sky.selectRegion(where)
   }
   earthDetail.value=place==='earth'&&!state.landed
   // At rest her frame is the place's frame, inside and out. Only a helm
   // input turns one against the other, so sitting down moves no planet.
   const flying=!state.landed&&!cut&&state.environment!=='dock'&&(state.seat||state.manoeuvred)
   sun.copy(worlds[where].sun)
   if(flying)axes.setFromMatrix4(attitude.makeRotationFromQuaternion(state.attitude))
   else axes.identity()
   if(where!==lastWorld){
     if(where==='warp')entered=clock
     else if(lastWorld==='warp')departed=clock
     lastWorld=where
   }
   const transit=where==='warp'?smooth((clock-entered)/2.6):0
   const wake=where==='warp'?0:Math.max(0,1-(clock-departed)/1.5)
   sky.travel(transit,wake)
   if(!wake&&lastWake)lastFeed=-1
   lastWake=wake
   const exploded=state.id==='exploded'
   const sig=[state.id,state.order.station,state.seat?.id,inside,state.zone,cut,place,state.high,state.tank,state.environment,state.landed,state.chase].join('.')
   panels.frame(clock,sig)
   if(sig!==prev){
     prev=sig;lastFeed=lastWatch=-1
     const priorSize=key.shadow.mapSize.x
     fitShadows(key.shadow,fineShadows,!!state.view.formation)
     if(key.shadow.mapSize.x!==priorSize)renderer.shadowMap.needsUpdate=true
     const mode=inside?'inside':cut?'cut':'outside'
     if(lighting!==where+mode){
       lighting=where+mode
       world.set(where,mode)
       renderer.shadowMap.needsUpdate=true
     }
     renderer.localClippingEnabled=exploded
     renderer.clippingPlanes=cut&&!exploded?[cutPlane]:inside?[openPlane]:[]
     floor.visible=state.landed&&!cut
     if(floor.visible&&!yard)ensureYard()
     if(yard)yard.visible=floor.visible
     // Keep one exterior shader variant through descent and touchdown.
     // Zero density gives full transmission outside the atmosphere.
     scene.fog=inside||cut?null:fog
     fog.density=floor.visible?.00235:0
     for(const [child,id,col,strength] of tanks){
       const chosen=id===state.tank
       child.material.emissive.copy(chosen?new T.Color(0xff9b17):col)
       child.material.emissiveIntensity=chosen?.48:strength
     }
     if(state.view.formation&&!scout){
       scout={visible:false}
       load(1).then(model=>{
         if(retired)return
         // Both hulls see the same sky. Her model and finish stay as built.
         world.bind(model)
         scout=model;scene.add(model);prev=''
       }).catch(e=>{console.error(e);state.message='Formation model unavailable'})
     }
     if(scout?.isObject3D){
       if(scout.visible||state.view.formation)renderer.shadowMap.needsUpdate=true
       scout.visible=!!state.view.formation
       if(state.id==='alongside')scout.position.set(56,0,6)
       else if(state.id==='escort'){
         const [x,y,z]=stations[state.order.station].offset
         scout.position.set(x,y,z+(spec.length-88.2)/2)
       }
     }
   }
   // Sunlight, planet light and the reflected sky follow a bank. The camera
   // has no say in any of them, including from under the keel.
   world.turn(clock,transit)
   // Moving terminal hardware, station traffic and EVA still cast live shadows.
   if(state.landed||state.environment==='dock'||state.eva.locked||state.landing)
     renderer.shadowMap.needsUpdate=true
   const sink=state.landing?-(1-smooth(state.pose.gear))*10:0
   floor.position.y=spec.apron+sink
   if(yard?.isObject3D)yard.position.y=spec.apron+5+sink
   // The line stays on for as long as the coupling is made, in every view.
   hose.visible=place==='berth'&&state.landed&&!cut&&state.pose.fuelS===1
   scaleBar.visible=state.id==='breech'&&cut
   const {axis,only}=state.view
   if(axis==='x')cutPlane.normal.set(1,0,0)
   else if(axis==='s')cutPlane.normal.set(0,0,1)
   else cutPlane.normal.set(0,-1,0)
   cutPlane.constant=axis?-state.section:state.section
   // The yard tram and transfers cast moving shadows even when the
   // hull itself is still. Do not dirty every star-lit view for an
   // empty move tag on a hidden apron.
   if(state.landed||state.environment==='dock'||cut)renderer.shadowMap.needsUpdate=true
   const servicing=(state.landed||state.environment==='dock')&&
     (state.mode!=='orbit'||state.inTube||state.order.lost||openings.some(id=>state.pose[id]>0))
   const bankOpen=state.pose.forward>0||state.pose.aft>0||state.pose.strike>0
   for(const {obj,tags,origin,motion,plug} of parts){
     const g=tags.gate
     const visible=obj.visible
     obj.visible=!(tags.suit&&Number(tags.suit)===state.eva.suit)&&!(g==='sled'&&state.order.lost)&&(!tags.shell||!cut&&!walk||state.zone==='apron')&&
       (tags.layer!=='inside'||state.eva.exterior||walk||cut||servicing||
         (bankOpen&&(tags.system==='cells'||tags.system==='ordnance')))&&
       (g!=='station'||state.environment==='dock')&&(g!=='apron'||state.landed)
     if(cut&&state.id==='nozzle'&&tags.machine&&tags.machine!=='Torch pack P')obj.visible=false
     if(cut&&state.view.network){
       if(!networkSystems.has(tags.system)&&!(state.view.cells&&['upper','cells'].includes(tags.system)))obj.visible=false
     }else if(cut&&only&&!only.includes(tags.system||tags.layer)&&!(['hotel','consoles','relief'].includes(tags.system)&&only.includes('deck')))obj.visible=false
     // An isolated floor retains the moving platform and hatch. The separate
     // ventral service fairings, legs and fuel ports belong with the hull.
     if(cut&&only?.includes('deck')&&tags.layer==='service'&&g!=='lift'&&g!=='dock')obj.visible=false
     if(visible!==obj.visible)renderer.shadowMap.needsUpdate=true
     if(g==='apron'&&obj.position.y!==sink){obj.position.y=sink;obj.updateMatrix()}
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
         renderer.shadowMap.needsUpdate=true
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
     // An empty motion track has no pose entry. Comparing 0 to undefined
     // here used to invalidate the full 2048² shadow pass on every frame.
     if(tags.move?.length&&motion&&obj.userData.t!==(state.pose[motion]??0)){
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
     lamp.position.copy(camera.position)
   }
   if(place==='belt'&&!belt){
     belt=makeDrift(scene,grain,sun,axes,state.track)
     field=makeBeltField(scene,grain,sun,axes,state.track)
   }
   const time=state.track.free||state.track.body?state.track.time:clock
   belt?.update(place==='belt'&&!cut,time)
   field?.update(place==='belt'&&!cut,time)
   traffic.update(where,time,!cut,size.y/980)
   weather.update(where,time,sun,!cut,!inside)
   port.update(state,clock,place,cut)
   station.update(state,clock,place,cut)
   if(station.visible&&canvas.dataset.station!=='ready')canvas.dataset.station='ready'
   else if(!station.visible&&canvas.dataset.station==='ready')delete canvas.dataset.station
   collect(state,clock)
   cabinets(camera,state)
   jackets(camera)
   manifold(camera,state)
   updateDrive(state)
   marks.update(state,clock,cut)
   updateTether()
   updateCrew(inside,cut)
   updateFixtures()
   // At 1/100 speed the plant advances once in ten real seconds. Flight
   // instruments still sample altitude and speed ten times per real second.
   const readingDue=state.track.slow&&clock-lastGlass>=.001
   if((inside||cut)&&(readingDue||state.os.time!==lastWatch||state.os.version!==lastVersion)){
     lastWatch=state.os.time;lastVersion=state.os.version;lastGlass=clock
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
   // Even under a steady Earth sky the shipping lanes and station move.
   // Keep traffic live at the watch cadence until the helm starts a turn.
   const steady=!state.track.fast&&place==='earth'&&!state.landed&&!wake&&!state.turnLoad&&feedAxes.equals(axes)
   const due=lastFeed<0||clock-lastFeed>=(state.track.fast?0:cut?.2:steady?.095:state.turnLoad||wake?1/30:feedGap)
   if(live&&(due||bow.moved(camera))){
     if(due){lastFeed=clock;feedAxes.copy(axes)}
     const target=renderer.getRenderTarget(),shadow=renderer.shadowMap.needsUpdate
     const auto=scene.matrixWorldAutoUpdate
     scene.matrixWorldAutoUpdate=false;hull.visible=false
     renderer.shadowMap.needsUpdate=false
     try{
      world.lend(where)
      if(due){
       // The aft array is trained on whatever this place keeps astern: the
       // limb in low orbit, the ringed giant, the lunar horizon.
       feedCamera.position.set(0,2,97)
       feedCamera.lookAt(surveyed.fromArray(worlds[where].survey).add(feedCamera.position))
       sky.update(feedCamera.position,false,state.landed,where,clock,state.high,true,false)
       renderFeed('aft',feedCamera)
      }
      // The bow display is a window. It shares the hull's bearing exactly.
      bow.aim(camera)
      sky.update(bow.camera.position,false,state.landed,where,clock,state.high,true,true)
      renderFeed('forward',bow.camera)
     }finally{
       scene.matrixWorldAutoUpdate=auto;hull.visible=true
       world.recall()
       renderer.setRenderTarget(target)
       renderer.shadowMap.needsUpdate=shadow
     }
   }
   sky.update(camera.position,cut,state.landed&&!cut,where,clock,state.high)
   if(!inside)sky.prepareWeather(renderer,camera,size,state.high,hdr)
   return inside
 }
 // A static cabin or plan can wait for the next watch sample. Keep traffic
 // moving at 30 Hz in a parked Earth shot. The first camera movement, burn,
 // actuator motion or change to the lens bypasses this on the same frame.
 const eye=v(),look=new T.Quaternion(),lens=new T.Matrix4()
 let stillView=null,portPull,starboardPull,section,tank,environment,hidden,stopWarmup
 let lastDraw=-1,drawVersion=-1
 function render(dt){
   clock+=dt
   const movingValve=machinery.travel(dt)
   const activity=moveControls(dt)||movingValve||updateCrew.moving
   const parked=state.mode==='orbit'&&state.environment==='earth'&&!state.landed&&!state.os.drive.thrust
   const still=!state.track.fast&&(parked||state.mode==='cutaway'||state.mode==='walk'&&state.environment==='earth')&&
     !state.chase&&clock-departed>1.7&&!state.spin&&!state.landing&&
     !state.eva.locked&&!state.turnLoad&&!state.climbing&&!state.os?.crew?.cargo?.phase&&!state.gateMoving
   const pull=state.os?.pull
   const fresh=parked?clock-lastDraw<.032&&drawVersion===state.os.version:
     lastWatch===state.os.time&&lastVersion===state.os.version
   if(!activity&&still&&fresh&&stillView===state.view&&prev&&
     state.section===section&&state.tank===tank&&state.environment===environment&&state.hudHidden===hidden&&
     pull?.P===portPull&&pull?.S===starboardPull&&
     eye.equals(camera.position)&&look.equals(camera.quaternion)&&lens.equals(camera.projectionMatrix))return
   portPull=pull?.P;starboardPull=pull?.S
   lastDraw=clock;drawVersion=state.os.version
   section=state.section;tank=state.tank;environment=state.environment;hidden=state.hudHidden
   stillView=still?state.view:null
   if(still){eye.copy(camera.position);look.copy(camera.quaternion);lens.copy(camera.projectionMatrix)}
   const inside=adjust()
   if(useOptics()&&!state.view.formation){
     if(!optics){
       optics=makeOptics(renderer,{...flightLens,tint:'vec3(.79,.82,.86)'})
       optics.resize(size.x,size.y,state.high||desktop())
     }
     optics.render(scene,camera,inside||state.mode==='cutaway'?1:0,updateFinish)
   }else renderer.render(scene,camera)
   context.draw(state,camera)
   stopWarmup??=warmCabinShaders(renderer,scene,camera,clickable,state,useOptics,openPlane)
   if(yard?.visible&&canvas.dataset.yard!=='ready')canvas.dataset.yard='ready'
   else if(!yard?.visible&&canvas.dataset.yard==='ready')delete canvas.dataset.yard
 }
 function dispose(){
   stopWarmup?.()
   for(const variants of isolated.values())for(const mat of variants.values())mat.dispose()
   retired=true;port.dispose();station.dispose();sky.dispose();weather.dispose();traffic.dispose();belt?.dispose();field?.dispose();world.dispose()
   for(const rt of feeds.values())rt.dispose()
   nearby.dispose();marks.dispose()
   // The skin variant and every moving carrier share the same finish maps.
   const released=new Set()
   const release=item=>{
     if(!item?.dispose||released.has(item))return
     released.add(item)
     item.dispose()
   }
   hardpoints.dispose(release)
   scene.traverse(x=>{release(x.geometry);release(x.material?.map);release(x.material)})
   optics?.dispose()
   context.dispose()
   trimSheet.dispose();cabinets.dispose();jackets.dispose();manifold.dispose();updateFinish.dispose();grain.dispose();scene.environment?.dispose();key.dispose();renderer.dispose()
 }
 resize()
 return {render,resize,pick,bridgeTarget,dispose,ensureYard}
}

const plates=new Set(['BRIDGE DC','COMMAND NET','D3 PLAN','D2 PLAN','MEDICAL','REHEAT A','REHEAT B','OPTICAL','SIGNALS','SPINDLE',
 'DEPOSITION','DC ROUTING','ROLLER','operations','captain','systems','sensor','navigation','pilot','RELIEF HELM','LOOP P'])
function geomHasPlate(geometry,id){
 return geometry.hasAttribute('uv')&&(id==='aft'||plates.has(id.slice(6)))
}
