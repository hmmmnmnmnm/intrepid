import {Color,Material,Matrix3,Matrix4,Quaternion,Vector3,Vector4} from 'three'
import {worlds} from './worlds.js'
import {reflections} from './planet-light.js'

// The sun, the planet under the keel and the reflected sky belong to the
// place. They stay put when the ship banks and ignore the camera entirely.
// Cabins and section views keep their own fixed studio rig.
// The lamp at the eye is only lit in a cabin. It is a white inspection torch
// at the level of the blue one it replaces, so paint, brass and cloth at
// arm's length show their own colour against the cool of the compartment.
const cabin={
  sun:new Vector3(-.63,.69,.55).normalize(),key:new Color(1,.89,.79),
  rim:new Color(0xc4ddff),sky:new Color(0xe7f0ff),ground:new Color(0xb0cbee),lamp:new Color(.87,.81,.70),
  aside:new Vector3(62,35,54),up:new Vector3(0,1,0)
}
// Work lights on real fittings. One lights the boarding lift on the apron,
// the other the transfer collar. Neither follows the viewer.
const fixtures={
  berth:{at:[0,-3.95,62.1],color:[1,.86,.66],power:19,reach:17},
  dock:{at:[1.72,-5.3,66.7],color:[.86,.94,1],power:10,reach:14}
}
const centre=new Vector3(0,0,48)

// Added to the exterior materials after their own finish. The bearing matrix
// replaces the renderer's Euler angles, so a compound bank stays exact.
const declarations=`
#define envMapRotation worldBearing
uniform mat3 worldAxes;
uniform vec3 worldSun;
uniform vec4 worldVeil;
uniform vec4 worldSky;
uniform float worldClock;
uniform sampler2D worldGrain;
`
const passing=`
vec3 worldSpot=worldAxes*(cameraPosition-vViewPosition*mat3(viewMatrix)-vec3(0.,0.,48.));
if(worldSky.x>0.){
  // Follow each point up its own sun ray to the cloud deck. The edge of a
  // patch then crosses a turret and the plate behind it at different times.
  vec2 foot=worldSpot.xz-worldSun.xz*(worldSpot.y/max(.2,worldSun.y));
  foot.y-=worldSky.y;
  float deckCloud=texture2D(worldGrain,foot*.00021+.37).r*.74+texture2D(worldGrain,foot*.00118+.11).g*.26;
  float sunny=1.-worldSky.x*smoothstep(.494,.532,deckCloud);
  reflectedLight.directDiffuse*=sunny;
  reflectedLight.directSpecular*=sunny;
}
if(worldSky.w>0.){
  // In transit the passing streaks light the plates that face them, bow first.
  vec3 worldFace=worldAxes*(normal*mat3(viewMatrix));
  float run=worldSpot.z*.0052-worldClock*.47;
  float streak=texture2D(worldGrain,vec2(run,dot(worldSpot.xy,vec2(.031,.043)))).g;
  float lane=texture2D(worldGrain,vec2(run*2.7+.31,dot(worldSpot.xy,vec2(-.052,.061)))).r;
  float gather=.16+.84*max(0.,dot(worldFace,normalize(vec3(worldSpot.xy*.018,-1.))));
  vec3 rush=vec3(.27,.70,1.)*worldSky.w*gather*(2.1*smoothstep(.55,.73,streak)+.9*smoothstep(.57,.70,lane));
  reflectedLight.directDiffuse+=rush*diffuseColor.rgb*.31831;
  reflectedLight.directSpecular+=rush*mix(vec3(.03),diffuseColor.rgb,metalnessFactor)*(.44-.32*roughnessFactor);
}
`
const air=`
if(worldVeil.a>0.){
  // Distance takes the far tip first. Torn vapour then crosses the shoulder.
  vec2 wind=vec2(worldSpot.x+.6*worldSpot.y,worldSpot.z-worldSky.y*.34)*.0045;
  float torn=texture2D(worldGrain,wind).r*.7+texture2D(worldGrain,wind*3.1+.23).g*.3;
  float loss=worldVeil.a*(1.+8.5*worldSky.z*smoothstep(.53,.75,torn));
  gl_FragColor.rgb=mix(worldVeil.rgb,gl_FragColor.rgb,exp(-length(vViewPosition)*loss));
}
`

export function makeWorldLight({scene,renderer,grain,axes,key,rim,fill,lamp,track,reflection}){
  const studio=scene.environment,painted=studio?reflections(reflection):null
  const uniforms={
    worldBearing:{value:new Matrix3()},worldAxes:{value:axes},worldSun:{value:new Vector3(0,1,0)},
    worldVeil:{value:new Vector4()},worldSky:{value:new Vector4()},worldClock:{value:0},worldGrain:{value:grain}
  }
  const rotation=new Quaternion(),alignment=new Matrix4(),bearing=new Matrix3()
  const bound=new WeakSet(),back=new Matrix3()
  const sun=new Vector3(),shadowSun=new Vector3(),aim=new Vector3()
  // A turn redraws the cast shadow once it has moved a few centimetres at the
  // hull's edge. Touch devices also space those redraws out.
  const coarse=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches
  const still=Math.cos((coarse?1.1:.28)*Math.PI/180),interval=coarse?.1:0
  const at=new Vector3()
  let world=null,within=false,stamp=-1

  function patch(shader){
    Object.assign(shader.uniforms,uniforms)
    shader.fragmentShader=declarations+shader.fragmentShader
      .replace('#include <lights_fragment_end>',passing+'\n#include <lights_fragment_end>')
      .replace('#include <tonemapping_fragment>',air+'\n#include <tonemapping_fragment>')
  }
  // Interior decks never see this sky. Leave their programs alone.
  function bind(root){
    root.traverse(mesh=>{
      if(!mesh.isMesh)return
      for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
        if(!m?.isMeshStandardMaterial||bound.has(m)||m.name.startsWith('Deck'))continue
        bound.add(m)
        const compile=m.onBeforeCompile,name=m.customProgramCacheKey
        const plain=name===Material.prototype.customProgramCacheKey?compile.toString():null
        m.onBeforeCompile=(shader,gl)=>{compile.call(m,shader,gl);patch(shader)}
        m.customProgramCacheKey=()=>'vigilant-world/'+(plain??name.call(m))
        m.needsUpdate=true
      }
    })
  }

  function indoors(inside){
    key.intensity=inside?.19:3.65
    rim.intensity=inside?.17:1.57
    fill.intensity=inside?.32:.94
    key.color.copy(cabin.key);rim.color.copy(cabin.rim)
    fill.color.copy(cabin.sky);fill.groundColor.copy(cabin.ground)
    key.position.copy(centre).addScaledVector(cabin.sun,97)
    rim.position.copy(centre).add(cabin.aside)
    fill.position.copy(cabin.up)
    lamp.color.copy(cabin.lamp);lamp.distance=9
    scene.environmentIntensity=inside?.238:.44
  }
  function outdoors(id,share){
    const w=worlds[id],light=fixtures[id]
    key.intensity=w.power
    key.color.fromArray(w.key)
    rim.intensity=w.rim.power
    rim.color.fromArray(w.rim.color)
    fill.intensity=w.fill.power*share
    fill.color.fromArray(w.fill.sky)
    fill.groundColor.fromArray(w.fill.ground)
    lamp.intensity=light?.power||0
    if(light){
      lamp.position.fromArray(light.at)
      lamp.color.fromArray(light.color)
      lamp.distance=light.reach
    }
  }
  // Turn the sources out of the sky's frame and into the ship's.
  function bearings(w){
    back.copy(axes).transpose()
    sun.copy(w.sun).applyMatrix3(back)
    key.position.copy(centre).addScaledVector(sun,97)
    const disc=track?.body&&w===worlds[track.env]?track.primary:null
    rim.position.copy(centre).addScaledVector(aim.copy(disc?.axis||w.rim.axis).applyMatrix3(back),97)
    fill.position.copy(w.fill.up)
    if(disc){
      fill.position.copy(disc.axis).negate()
      const source=w.mirror.disc
      const share=Math.min(1,(disc.radius/source.radius)**2)
      rim.intensity=w.rim.power*share
      fill.intensity=w.fill.power*(studio?1:2.6)*(.15+.85*share)
      // The bridge borrows the lights, never the exterior cubemap. Leave
      // the cabin reflection frame fixed between successive camera feeds.
      if(world){
        rotation.setFromUnitVectors(disc.axis,source.axis)
        bearing.setFromMatrix4(alignment.makeRotationFromQuaternion(rotation))
        uniforms.worldBearing.value.premultiply(bearing)
        scene.environmentIntensity=.28+.72*share
      }
    }
    fill.position.applyMatrix3(back)
  }

  // Called when the place or the camera's side of the hull changes.
  function set(id,mode){
    world=mode==='outside'?worlds[id]:null
    within=mode==='inside'
    shadowSun.set(0,0,0)
    key.castShadow=!!world
    if(!world){
      indoors(within)
      scene.environment=studio
      renderer.toneMappingExposure=within?1.01:.99
      lamp.intensity=within?.12:0
      uniforms.worldBearing.value.identity()
      uniforms.worldVeil.value.w=0
      uniforms.worldSky.value.set(0,0,0,0)
      return
    }
    // The painted sky carries most of the planet's light. Without float
    // targets there is no reflection and the hemisphere has to do it all.
    outdoors(id,studio?1:2.6)
    if(painted)scene.environment=painted.get(id)
    scene.environmentIntensity=1
    renderer.toneMappingExposure=1
    const {color=[0,0,0],loss=0,torn=0}=world.veil||{}
    uniforms.worldVeil.value.set(...color,loss)
    uniforms.worldSky.value.set(world.shade||0,0,torn,0)
    uniforms.worldSun.value.copy(world.sun)
  }

  // A feed seen from a cabin shows the yard or the station in their own
  // light. Lend it for that pass and keep the reflection and shadow setup, so
  // no material has to change its program between the two pictures.
  let held=0
  function lend(id){
    if(world)return
    held=lamp.intensity
    at.copy(lamp.position)
    outdoors(id,studio?1.7:2.6)
    bearings(worlds[id])
    scene.environmentIntensity=.44
  }
  function recall(){
    if(world)return
    indoors(within)
    lamp.intensity=held
    lamp.position.copy(at)
  }

  // Every exterior frame. Nothing here allocates.
  function turn(clock,transit=0){
    if(!world)return
    uniforms.worldBearing.value.copy(axes)
    bearings(world)
    // Both wrap on a whole number of noise tiles, so no patch ever jumps.
    uniforms.worldClock.value=clock%1000
    uniforms.worldSky.value.y=track?.free?-track.displacement.z%1e6:(clock*196)%1e6
    uniforms.worldSky.value.w=transit
    if(shadowSun.dot(sun)<still&&(shadowSun.lengthSq()===0||clock-stamp>=interval)){
      shadowSun.copy(sun);stamp=clock
      renderer.shadowMap.needsUpdate=true
    }
  }
  return {
    bind,set,turn,lend,recall,
    dispose(){
      painted?.dispose()
      if(studio&&scene.environment!==studio)studio.dispose()
    }
  }
}
