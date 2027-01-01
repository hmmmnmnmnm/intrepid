// Landed worlds use local metre coordinates. Intrepid stays in her surveyed
// frame, so her hatches and the captain’s screen share the same transforms.
import * as THREE from 'three'
import {clamp} from './math.mjs'
import {exteriorLayer} from '../viewer/stage/worlds.js'
import {hullCentre,design} from '../viewer/stage/stations.js'
import plan from '../model/plan.json' with {type:'json'}

const {Vector3,Group,PerspectiveCamera}=THREE
const places=new Set(['rocky','moon','atmosphere'])
const collar=plan.gates.find(g=>g.id==='outerS')
const anchor=new Vector3(49,collar.y,collar.z+92)
// Sable's interior is a local survey frame. Her distant exterior model
// stays in the inertial contact field, out of the suit camera's pass.
const transfer=new Vector3(208,4,80)
const landing=new Vector3(0,design.groundElevation,hullCentre)
const sunVector=new Vector3(80,48,-55).normalize()
const unit=n=>clamp(n,0,1)
const ease=n=>n*n*(3-2*n)
const palette={
  moon:{key:0xffeede,rim:0xa1beff,sky:0x819bd1,soil:0x566a89,sun:6.55,fill:.69,reflection:.64},
  rocky:{key:0xffc394,rim:0x91beff,sky:0xa0c1f1,soil:0xe89864,sun:5.72,fill:1.56,reflection:.79},
  atmosphere:{key:0xfff0d7,rim:0x9accff,sky:0xc3e3ff,soil:0x98af9c,sun:5.9,fill:1.59,reflection:.91}
}

export function groundTrack(s){
  const a=s.approach
  if(!places.has(s.place))return null
  const arriving=a?.active&&a.kind==='land'
  const leaving=a?.active&&a.kind==='launch'
  if(!arriving&&!leaving&&!s.landed)return null
  // During the high-altitude crossover the cloud or dust layer fills both
  // camera frames. The landing lights come into view on the far side.
  const progress=arriving?a.progress:leaving?1-a.progress:1
  const q=unit((1-progress)/.72)
  const active=progress>=.28
  const flare=ease(unit(1-Math.abs(progress-.28)/.123))
  return {
    active,flare,
    height:290*q*q*(.28+.72*q),distance:560*q*q*(.64+.36*q),
    gear:q<.53,tilt:q,progress
  }
}

function excursion(site,port) {
  const lift={
    id:'lift',name:port?'Transfer to Intrepid':'Board Intrepid',
    p:port?[0,1,-43]:[0,1,design.lift.station-hullCentre-design.lift.radius-1],range:5
  }
  // Hull nose, chine and ramp are solid to a walker, with enough room at
  // the forward lift to stand facing the exit and to step back aboard.
  const hull=[[-2.7,-40,2.7,-25],[-7.6,-25,7.6,-10],[-11,-10,11,9],
    [-18,9,18,22],[-24,22,24,37],[-8,37,8,45]]
  return {sites:[lift,...site.sites],colliders:port?site.colliders:[...hull,...site.colliders]}
}

export function createLandscape(stage,apron,builders){
  const {scene,renderer}=stage
  const base=new Group()
  base.name='Excursion'
  scene.add(base)
  const sky=scene.getObjectByName('Orbital sky')
  const stars=scene.getObjectByName('Fixed stars')
  const jets=scene.children.filter(o=>o.name.endsWith(' discharge'))
  const key=scene.getObjectByName('Sun'),rim=scene.getObjectByName('Planet shine')
  const ambient=scene.getObjectByName('Scattered light')
  const camera=new PerspectiveCamera(69,1,.052,62000)
  const local=new PerspectiveCamera()
  // Keep one physical cone on the helmet. Temper the falloff at a nearby
  // surface without illuminating the entire outpost.
  const torch=new THREE.SpotLight(0xe3f2ff,0,25,.34,.67,1.58)
  torch.visible=false
  scene.add(torch,torch.target)
  let terrain,site,layout,place='',seed,port=false,active=false,aboard=false
  let wreck=false,track=null,docked=false,last=false
  const scratch={
    key:new THREE.Color(),rim:new THREE.Color(),sky:new THREE.Color(),soil:new THREE.Color(),
    sun:new Vector3(),bounce:new Vector3()
  }
  function close(){
    if(!site)return
    terrain?.dispose()
    site.dispose()
    base.clear()
    site=terrain=layout=null
    place=''
    base.visible=false
  }
  function layer(factory,s) {
    const root=new Group()
    base.add(root)
    const api=factory(THREE,root,s.place,s.seed)
    root.traverse(o=>o.layers.enable(exteriorLayer))
    return api
  }
  function load(s) {
    const visiting=!!(s.voyage.docked||s.voyage.wreck)
    if(site&&(visiting!==port||s.place!==place||seed!==s.seed))close()
    if(!site){
      port=visiting
      wreck=!!s.voyage.wreck
      place=s.place
      seed=s.seed
      if(!port)terrain=layer(builders.terrain,s)
      site=layer(wreck?builders.mailroom:port?builders.concourse:place==='moon'?builders.outpost:place==='atmosphere'?builders.estuary:builders.fieldsite,s)
      layout=excursion(site,port)
      renderer.shadowMap.needsUpdate=true
    }
    return layout
  }
  function sync(s,title){
    track=title?null:groundTrack(s)
    docked=!title&&!!(s.voyage?.docked||s.voyage?.wreck)
    active=!!(track?.active||(docked&&s.voyage.outside))
    aboard=active&&!s.voyage.outside&&s.view!=='chase'
    if(active!==last)renderer.shadowMap.needsUpdate=true
    last=active
    base.visible=active
    if(!active){
      if(site&&(title||place!==s.place||(!s.approach?.active&&!s.landed&&!docked)))close()
      return track
    }
    load(s)
    // Replacing a site tears down the previous root, which is shared.
    base.visible=true
    if(port)base.position.copy(wreck?transfer:anchor)
    else{
      base.position.copy(landing)
      base.position.y-=track.height
      base.position.z-=track.distance
    }
    return track
  }
  function update(s,dt,eyes) {
    torch.visible=active&&!!s.voyage?.outside
    if(!active)return
    if(s.voyage.outside){
      eyes.clearViewOffset()
      eyes.position.copy(camera.position).add(base.position)
      eyes.quaternion.copy(camera.quaternion)
      eyes.fov=camera.fov
      eyes.near=camera.near
      eyes.far=62000
      eyes.updateProjectionMatrix()
      eyes.updateMatrixWorld(true)
      torch.position.set(.19,-.11,0).applyQuaternion(eyes.quaternion).add(eyes.position)
      torch.target.position.set(0,-.14,-6).applyQuaternion(eyes.quaternion).add(eyes.position)
      torch.intensity=s.shore?.torch?34:0
    }
    local.copy(eyes,false)
    local.position.sub(base.position)
    local.updateMatrixWorld(true)
    terrain?.update(s,dt,local)
    site.update(s,dt,local)
  }

  // Temporarily replace Caldera's apron and sky for this pass. Keep the
  // ship's original shadow, material, exposure and post-processing pipeline.
  let overridden=false
  const bounds=['left','right','top','bottom','near','far']
  const shadowBox={left:-51,right:51,top:47,bottom:-47,near:42,far:148}
  const restoreBox={}
  function frameShadow(next){
    const lens=key.shadow.camera
    for(const k of bounds)lens[k]=next[k]
    lens.updateProjectionMatrix()
  }
  function before(cam) {
    if(docked||active)for(const jet of jets)jet.visible=false
    if(!active||port)return
    const feed=cam.layers.mask===(1<<exteriorLayer)
    scratch.apron=apron.visible
    scratch.fog=scene.fog
    scratch.visible=sky.visible
    scratch.stars=stars.visible
    scratch.base=base.visible
    apron.visible=false
    sky.visible=stars.visible=false
    scene.fog=null
    overridden=true
    if(!feed&&aboard){
      // Exterior geometry is absent from the cabin render itself. It is
      // still visible on the two independent camera feeds.
      base.visible=false
      return
    }
    scratch.lit=true
    scratch.key.copy(key.color)
    scratch.sun.copy(key.position)
    scratch.bounce.copy(rim.position)
    scratch.rim.copy(rim.color)
    scratch.sky.copy(ambient.color)
    scratch.soil.copy(ambient.groundColor)
    scratch.power=key.intensity
    scratch.radiance=rim.intensity
    scratch.fill=ambient.intensity
    scratch.ambient=scene.environmentIntensity
    scratch.shadow=key.shadow.intensity
    // The hangar lamp normally grazes the ship lengthwise. At a landing
    // site the sun crosses the beam, so the exhausts and wing tips must
    // fit the wider, taller projected outline.
    for(const k of bounds)restoreBox[k]=key.shadow.camera[k]
    frameShadow(shadowBox)
    const p=palette[place]
    key.color.setHex(p.key)
    key.position.copy(key.target.position).addScaledVector(sunVector,95)
    key.updateMatrixWorld(true)
    key.intensity=p.sun
    key.shadow.intensity=.83
    rim.color.setHex(p.rim)
    rim.position.set(-62,26,97)
    rim.updateMatrixWorld(true)
    rim.intensity=1.48
    ambient.color.setHex(p.sky)
    ambient.groundColor.setHex(p.soil)
    ambient.intensity=p.fill
    scene.environmentIntensity=p.reflection
  }
  function after(){
    if(!overridden)return
    base.visible=scratch.base
    sky.visible=scratch.visible
    stars.visible=scratch.stars
    scene.fog=scratch.fog
    apron.visible=scratch.apron
    overridden=false
    if(!scratch.lit)return
    scratch.lit=false
    key.color.copy(scratch.key)
    key.position.copy(scratch.sun)
    rim.position.copy(scratch.bounce)
    rim.color.copy(scratch.rim)
    ambient.color.copy(scratch.sky)
    ambient.groundColor.copy(scratch.soil)
    key.intensity=scratch.power
    key.shadow.intensity=scratch.shadow
    frameShadow(restoreBox)
    rim.intensity=scratch.radiance
    ambient.intensity=scratch.fill
    scene.environmentIntensity=scratch.ambient
  }
  return {camera,load,sync,update,before,after,get active(){return active},
    dispose(){after();close();base.removeFromParent();scene.remove(torch,torch.target);torch.dispose()}}
}
