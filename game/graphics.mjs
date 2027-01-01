// Keep the hull fixed in deck coordinates. The flight simulation, contact
// field and curved bridge camera all use the very same inertial transform.
import * as THREE from 'three'
import {calderaSky,dressBerth} from './caldera.mjs'
import {markHull} from './hull.mjs'
import {orbitalLight} from './lighting.mjs'
import {satellite} from './penumbra.mjs'
import {flightOptics} from './optics.mjs'
import {sightlines} from './visibility.mjs'
import {createCurrent} from './current.mjs'
import {createLandscape} from './landscape.mjs'
import {parseShip,bindShip,meta} from '../viewer/model.js'
import {createStage} from '../viewer/stage/index.js'
import {exteriorLayer} from '../viewer/stage/worlds.js'
import {createTorchWake} from './torch-wake.mjs'
import {hullCentre,nozzleStation,nozzleOffset,nozzleWidth} from '../viewer/stage/stations.js'
import {planet} from '../viewer/planet.js'
import {createCommandDeck} from './command-deck.mjs'
import {createPressureLights,pressureLevel} from './pressure.mjs'
import {displaySampler,displaySurfaces} from '../viewer/feeds.js'
import {seatById} from '../viewer/control/seats.js'
import {commandGate,isolate,initializeGates,refreshGates} from '../viewer/control/gates.js'
import apronBytes from '../viewer/payload/Berth.glb'
import {sub,dot,norm,len,clamp} from './math.mjs'

const {Vector2,Vector3,Group,Quaternion,PerspectiveCamera}=THREE
const captain=seatById.get('captain')
const centre=new Vector3(0,1.15,hullCentre)
const up=new Vector3(0,1,0)
const forward=new Vector3(0,0,-1)
const FAR=62000
const DEG=Math.PI/180
const newState=quality=>({
  id:'orbit',mode:'orbit',environment:'rings',quality,landed:false,
  load:'apc',handling:false,handlingAt:0,loadingRun:false,roofUp:false,roofProgress:0,
  turret:true,lift:false,ramp:false,cargo:false,doors:false,bunks:false,bridgeSeats:false,shopSeats:false,
  pose:{},section:1.75,spin:false,locked:false,ghost:false,zone:'deck',position:[0,0,40],
  yaw:0,attitude:new Quaternion(),manoeuvred:false,seat:null,chase:null
})

// Match the viewer cache key so visiting the game doesn't duplicate a 75 MB load.
export async function readModel(progress){
  const response=await fetch('../viewer/payload/Intrepid.glb?v='+__INTREPID_REV__)
  if(!response.ok)throw Error('Flight model unavailable ('+response.status+'). Please retry.')
  // The wire length can be missing or include transfer compression. This
  // reader receives decoded bytes of the same model the build fingerprinted.
  const size=__INTREPID_BYTES__
  if(!response.body)return response.arrayBuffer()
  const bytes=new Uint8Array(size)
  const reader=response.body.getReader()
  let pos=0
  for(;;){
    const {value,done}=await reader.read()
    if(done)break
    if(pos+value.length>size)throw Error('Hull revision mismatch. Please reload.')
    bytes.set(value,pos)
    pos+=value.length
    progress(.04+.51*pos/size)
  }
  if(pos!==size)throw Error('Incomplete flight model. Please retry.')
  return bytes.buffer
}

// The bridge screen is a curved, UV-mapped surface, not the pilot's field of
// view. Project contact bearings onto its real triangles for the cockpit HUD.
function screenMap(ship) {
  const screen=displaySurfaces(ship).find(s=>s.name==='panorama')
  if(!screen)return null
  const {mesh,still}=screen
  const {index,attributes:{position,uv}}=mesh.geometry
  if(!uv)return null
  mesh.updateWorldMatrix(true,false)
  if(still.matrixAutoUpdate)still.updateMatrix()
  const vertices=Array.from({length:position.count},(_,i)=>{
    const {x,y}=new Vector2().fromBufferAttribute(uv,i).applyMatrix3(still.matrix)
    const p=new Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
    return {x,y:still.flipY?y:1-y,p}
  })
  const triangles=[]
  for(let i=0;i<(index?.count??position.count);i+=3){
    const [a,b,c]=[0,1,2].map(k=>vertices[index?index.getX(i+k):i+k])
    const det=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y)
    if(Math.abs(det)>1e-9)triangles.push({a,b,c,det})
  }
  return (u,v,out)=>{
    for(const {a,b,c,det} of triangles){
      const wa=((b.y-c.y)*(u-c.x)+(c.x-b.x)*(v-c.y))/det
      if(wa<-.0001)continue
      const wb=((c.y-a.y)*(u-c.x)+(a.x-c.x)*(v-c.y))/det
      if(wb<-.0001||wa+wb>1.0001)continue
      out.copy(a.p).multiplyScalar(wa).addScaledVector(b.p,wb).addScaledVector(c.p,1-wa-wb)
      return true
    }
    return false
  }
}

export async function loadStage(canvas,{progress=()=>{},readBinary=readModel,quality='balanced',builders={}}={}){
  const camera=new PerspectiveCamera(45,1,.25,FAR)
  const state=newState(quality)
  initializeGates(state)
  const stage=createStage({canvas,camera,state,opticsProfile:flightOptics(state),skies:{rings:satellite(THREE),berth:calderaSky}})
  const textures=planet(stage)
  const suitMaps=new Map()
  let bytes=await readBinary(progress)
  progress(.56)
  const apron=apronBytes.buffer.slice(apronBytes.byteOffset,apronBytes.byteOffset+apronBytes.byteLength)
  const [ship,ground]=await Promise.all([parseShip(bytes,suitMaps),parseShip(apron,suitMaps),textures])
  bytes=null
  progress(.78)
  stage.scene.add(ship)
  const model=bindShip(ship,state)
  const screenPoint=screenMap(ship)
  stage.mount(ship,meta,ground)
  const deck=createCommandDeck(THREE,ship,canvas.ownerDocument,displaySampler)
  const pressure=createPressureLights(ship)
  const yards=dressBerth(THREE,ground,exteriorLayer,stage.scene.getObjectByName('Orbital sky').material.uniforms.grain)
  const plates=markHull(THREE,ship,{nozzleOffset,nozzleWidth,nozzleStation})
  let alarm=0
  const exhaust=new Group()
  exhaust.name='Port and starboard torches'
  stage.scene.add(exhaust)
  const jets=createTorchWake(THREE,exhaust,{nozzleStation,nozzleOffset,nozzleWidth})
  const landscape=createLandscape(stage,ground.parent,builders)
  const skimRotation=new THREE.Euler(0,0,0,'YXZ')
  const world=new Group(),origin=new Group()
  world.name='External contacts'
  world.position.copy(centre)
  world.add(origin)
  // The atmospheric stream follows the flight reference frame, even
  // when the distant orbital contacts have disappeared below the clouds.
  const stream=new Group()
  stream.name='Pelagos atmosphere'
  stream.visible=false
  stream.position.copy(centre)
  let current
  stage.scene.add(world,stream)
  const layers=[]
  const cached=new WeakSet()
  const sight=sightlines(THREE,ship,meta,state,world,ground.parent)
  const light=orbitalLight(stage.scene)
  let display=null,berthLens=0,lit=false
  // The ship's two feeds normally only see things a few ship lengths away.
  // Extend those two frusta for this scene without altering the viewer.
  stage.scene.onBeforeRender=(renderer,_scene,cam)=>{
    pressure.set(cam===camera?alarm:0)
    if(cam===camera)light.before(state,lit,berthLens)
    landscape.before(cam)
    const shadow=renderer.shadowMap
    sight.before(cam,shadow.autoUpdate||shadow.needsUpdate)
    if(cam.layers.mask===(1<<exteriorLayer)){
      if(cam.far<FAR){cam.far=FAR;cam.updateProjectionMatrix()}
      if(cam.aspect===4){
        // The receiver closes around the bow lens. Hand the panorama to
        // the dorsal camera for the seal and the first metres of release.
        // Reapply the nose position when the same feed returns to flight.
        display=cam
        cam.position.set(0,3.81+14*berthLens,-2.35+65*berthLens)
        cam.updateMatrixWorld(true)
      }
    }
  }
  stage.scene.onAfterRender=()=>{
    sight.after()
    landscape.after()
    light.after()
  }
  function add(factory) {
    const g=new Group()
    origin.add(g)
    const api=factory(THREE,g)
    layers.push({g,api})
    return api
  }
  let w=1,h=1
  function resize(width,height,dpr=1) {
    w=Math.max(1,width);h=Math.max(1,height)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    landscape.camera.aspect=w/h
    landscape.camera.updateProjectionMatrix()
    stage.resize(w,h,dpr)
  }
  function reset(){
    const quality=state.quality
    Object.assign(state,newState(quality))
    state.gates=state.gateIndex=undefined
    initializeGates(state)
    state.snapGates=true
    pulse.clear()
    previous=null
    berthView=0
  }
  const pulse=new Map()
  const aim=new Vector3()
  let time=0,previous=null,shake=0,berthView=0
  function event(e,s){
    if((e.type==='damage'||e.type==='shield')&&!e.enemy)shake=Math.min(.32,shake+.1)
    if(!e.enemy&&e.type==='probe')pulse.set('orb'+(6-(s.survey?.probes??5)%6),3.8)
    if(!e.enemy&&e.type==='missile')pulse.set('lid'+(1+((s.stats?.missiles||1)-1)%4),2.5)
    for(const {api} of layers)api.event?.(e,s)
  }
  function pose(dt,s,title,orbit,reduce,track) {
    const outside=!title&&s.voyage?.outside
    const skimming=!title&&s.scoop?.active
    const surface=track?.active
    const walk=!title&&s.view==='walk', bridge=!title&&s.view==='cockpit'
    const landed=!title&&(s.landed||surface)
    const view=title?'title':s.view
    const pickup=s.approach?.active&&!s.approach.surface
    const handoff=s.voyage?.docked?1:pickup?clamp((20-s.approach.clearance)/18,0,1):0
    berthLens=handoff*handoff*(3-2*handoff)
    state.landed=surface?track.gear:landed
    state.environment=title?'rings':landed?'berth':s.nav.jumping?'warp':s.place==='orbit'?'earth':s.place
    state.attitude.fromArray(s.flight.q)
    if(skimming)state.attitude.setFromEuler(skimRotation.set(s.scoop.pitch,(s.scoop.x||0)*-.00035,-s.scoop.bank))
    if(surface)state.attitude.identity()
    state.manoeuvred=!title&&!landed
    state.chase=null
    state.zone=walk?state.zone:'deck'
    state.mode=!outside&&(walk||bridge)?'walk':'orbit'
    if(outside){
      state.zone='apron'
      state.seat=null
      state.ghost=false
      state.yaw=s.shore?.yaw||0
    }
    if(!walk)state.seat=bridge?captain:null
    state.ramp=false
    state.lift=!!(surface&&s.voyage?.outside)
    if(!walk){
      state.ghost=false
      camera.clearViewOffset()
      camera.aspect=w/h
      camera.up.copy(up)
      camera.near=bridge?.033:.28
      camera.far=FAR
      if(title){
        const t=reduce?0:time
        const bearing=-.73+.09*Math.sin(.078*t)
        const wide=w/h>1.16
        const radius=wide?111*Math.max(1,1.66*h/w):130*Math.max(1,1.09*h/w)
        camera.fov=wide?37:42
        camera.position.set(Math.sin(bearing)*radius,42+Math.sin(.16*t)*2.6,hullCentre-Math.cos(bearing)*radius)
        camera.lookAt(centre)
        camera.setViewOffset(w,h,wide?-w*.16:0,wide?0:h*.17,w,h)
      }else if(bridge){
        camera.position.fromArray(captain.eye)
        camera.fov=Math.min(100,68*Math.max(1,1.15*h/w))
        camera.rotation.set(-.045,0,0,'YXZ')
      }else{
        // A pilot aligning the latch needs an axial view. Once the pilot
        // hands over, follow the port side so the prow stays in frame
        // as the receiver and service arms pass alongside.
        const a=s.approach
        const follow=a?.active&&!a.surface&&(a.guided||a.phase==='settle')
        const u=s.voyage?.docked?1:follow?clamp((a.blend-.18)/.82,0,1):0
        const desired=reduce?0:u*u*(3-2*u)
        berthView=previous!==view||reduce?desired:
          berthView+(desired-berthView)*(1-Math.exp(-dt*(follow?3.1:5)))
        const yaw=(orbit?.yaw??0)-.66*berthView
        const pitch=orbit?.pitch??0
        const av=s.flight.omega??[0,0,0]
        const rot=reduce?0:clamp(av[2]||0,-1,1)
        const dist=(orbit?.zoom??1)*Math.max(1,1.06*h/w)
        const radius=(landed?117:108+9*berthView)*dist
        const elevation=(surface?.21+track.tilt*.34:landed?.29:.238+.148*berthView)+pitch
        const scale=Math.cos(elevation)*radius
        const motion=reduce?0:shake+(skimming?.033:0)
        camera.position.set(Math.sin(yaw)*scale+motion*Math.sin(time*58),1.1+Math.sin(elevation)*radius+motion*Math.cos(time*47),hullCentre+Math.cos(yaw)*scale)
        camera.up.set(rot*.145+(skimming?s.scoop.bank*.51:0),1,0).normalize()
        aim.set(0,surface?8:landed?2:18.7-10*berthView,hullCentre-5*berthView)
        camera.lookAt(aim)
        const f=landed?43:50+clamp(s.flight.speed/100,0,5)
        camera.fov=previous!==view||reduce?f:camera.fov+(f-camera.fov)*(1-Math.exp(-dt*4))
      }
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld(true)
      state.position=camera.position.toArray()
    }
    previous=view
  }
  const eyeDirection=new Quaternion()
  function render(s,dt,{title=false,orbit=null,reduce=false,lens=null}={}){
    time+=dt
    shake*=Math.exp(-5*dt)
    if(s.place==='berth'&&!title&&!reduce)yards.advance(dt)
    const track=landscape.sync(s,title)
    pose(dt,s,title,orbit,reduce,track)
    const aboard=!title&&s.view==='walk'&&!s.voyage.outside
    deck.update(s,(!title&&s.view==='cockpit')||(aboard&&s.room==='bridge'),aboard&&s.room==='workshop',track?.active)
    alarm=title?0:pressureLevel(s,reduce)
    landscape.update(s,dt,camera)
    // Sable's only open apertures face starboard. Intrepid is behind
    // the sealed port bulkhead, including when facing the darkroom bench.
    ship.visible=title||!s.voyage.wreck
    if(s.voyage?.outside)state.position=camera.position.toArray()
    world.visible=!title&&!s.landed&&!s.nav.jumping&&!landscape.active&&!s.scoop?.active
    lit=title||world.visible
    jets.update(title?null:s,dt,reduce)
    stream.visible=!title&&!!s.scoop?.active
    if(stream.visible){
      current??=createCurrent(THREE,stream)
      current.update(s,dt)
    }
    world.quaternion.copy(state.attitude).invert()
    origin.position.fromArray(s.flight.p).negate()
    if(!title)for(const {g,api} of layers){
      api.update(s,dt)
      // Also include dynamic arrivals and muzzle flashes on the bridge feed.
      if(world.visible)g.traverseVisible(o=>{
        if(!cached.has(o)){o.layers.enable(exteriorLayer);cached.add(o)}
      })
    }
    if(!title)for(const [id,left] of pulse){
      if(state.gateIndex[id])commandGate(state,id,left>0)
      if(left<=0)pulse.delete(id)
      else pulse.set(id,left-dt)
    }
    // Orbiting Pelagos leaves the intakes stowed. The gas pass drives
    // their existing wing kinematics, with the renderer still using the
    // same Jovian sky as the approach.
    const environment=state.environment
    if(environment==='jovian'&&(!s.scoop?.active||s.scoop.outbound||s.scoop.exit>0))state.environment='earth'
    model.update(dt,state)
    state.environment=environment
    refreshGates(state)
    // Keep the exterior lenses looking straight ahead on surface approach.
    // The berth uses a fixed hangar camera and has a static refresh policy.
    const flightLens=track?.active&&state.mode==='walk'
    const draw=flightLens?{...state,landed:false,manoeuvred:true,environment:s.place}:state
    if(!lens)return stage.render(dt,draw)
    // Shore and cabin controllers own this camera between render calls.
    // Apply the survey optics just for the photograph, after terrain sync.
    const zoom=camera.zoom
    eyeDirection.copy(camera.quaternion)
    try{
      camera.zoom=zoom*lens.zoom
      if(lens.view!=='chase'){
        camera.rotateOnWorldAxis(up,-lens.yaw)
        camera.rotateX(lens.pitch)
      }
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld(true)
      stage.render(dt,draw)
    }finally{
      camera.quaternion.copy(eyeDirection)
      camera.zoom=zoom
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld(true)
    }
  }
  const pos=new Vector3(),scr=new Vector3(),viewDir=new Vector3()
  function project(s){
    const items=[]
    if(!world.visible||s.view==='walk')return items
    const cockpit=s.view==='cockpit'&&display&&screenPoint
    camera.getWorldDirection(viewDir)
    for(const e of s.entities){
      if(e.dead||(e.kind==='rock'&&s.target!==e.id))continue
      const rel=sub(e.p,s.flight.p)
      const range=len(rel), closing=dot(sub(s.flight.v,e.v||[0,0,0]),norm(rel))
      pos.fromArray(rel).applyQuaternion(world.quaternion).add(centre)
      let behind,visible=true
      if(cockpit){
        behind=pos.z>display.position.z
        scr.copy(pos).project(display)
        const u=.5+.5*scr.x,v=.5+.5*scr.y
        if(behind||Math.abs(scr.x)>1||Math.abs(scr.y)>1||!screenPoint(u,v,pos))visible=false
        else scr.copy(pos).project(camera)
      }else{
        behind=pos.sub(camera.position).dot(viewDir)<0
        scr.copy(pos.add(camera.position)).project(camera)
      }
      const x=(1+scr.x)*w/2,y=(1-scr.y)*h/2
      visible=visible&&!behind&&x>=0&&x<=w&&y>=0&&y<=h
      const factor=behind?-1:1
      const angle=Math.atan2((y-h/2)*factor,(x-w/2)*factor)
      if(Number.isFinite(x)&&Number.isFinite(y))items.push({id:e.id,x,y,visible,behind,angle,range,closing,selected:e.id===s.target,objective:e.id===s.mission.targetId})
    }
    return items
  }
  function dispose(){
    for(const {api} of layers)api.dispose?.()
    landscape.dispose()
    current?.dispose()
    sight.dispose()
    stage.scene.remove(world,stream)
    jets.dispose()
    exhaust.removeFromParent()
    pressure.dispose()
    plates.dispose()
    yards.dispose()
    deck.dispose()
    stage.dispose()
    const resources=new Set()
    for(const obj of [ship,ground])obj.traverse(node=>{
      if(node.geometry)resources.add(node.geometry)
      for(const mat of [].concat(node.material||[])){
        resources.add(mat)
        for(const tex of Object.values(mat))if(tex?.isTexture)resources.add(tex)
      }
    })
    resources.forEach(x=>x.dispose())
  }
  progress(.9)
  return {stage,camera,ship,model,landscape,deck,viewerState:state,resize,render,project,event,add,reset,dispose,openDoors:secure=>isolate(state,secure)}
}
