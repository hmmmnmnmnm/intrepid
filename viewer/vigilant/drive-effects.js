import {AdditiveBlending,BoxGeometry,DoubleSide,InstancedBufferAttribute,InstancedBufferGeometry,Mesh,ShaderMaterial,Vector3} from 'three'
import {soundMix as roomMix} from '../sound/mix.js'
import spec from './ship.json' with {type:'json'}

const thrustLevel=drive=>drive.run?Math.sqrt(drive.thrust/spec.refit.continuousMN):0

// The Vigilant bundle routes the player here. Preserve its room profiles,
// crossfades and preferences while applying measured drive and lock state.
export function soundMix(state){
 if(state.eva?.exterior)return {room:'EVA',levels:{}}
 const mix=roomMix(state),{drive,air}=state.os
 const {levels}=mix
 if(levels.thrust)levels.thrust*=drive.run&&state.environment==='warp'?1:thrustLevel(drive)
 if(!air)levels.duct=0
 if(state.eva?.locked)for(const name in levels)levels[name]*=state.eva.pressure/101
 return mix
}

// One instanced box per exit. Evaluate soft sheets along the view ray
// analytically, with no per-frame geometry, lights, particles or ray march.
const vertexShader=`
 attribute vec3 nozzle;
 uniform float driveLevel;
 varying vec3 point,eye,extent;
 void main(){
   extent=vec3(4.5,1.3,6.+18.*driveLevel);
   point=position*extent;
   eye=cameraPosition-nozzle;
   gl_Position=projectionMatrix*viewMatrix*vec4(nozzle+point,1.);
 }`
const fragmentShader=`
 uniform float driveLevel;
 varying vec3 point,eye,extent;
 float sheet(vec3 p,vec3 ray,vec3 size){
   vec3 v=ray/size;
   vec3 q=p/size;
   q+=v*max(0.,-dot(v,q)/dot(v,v));
   return exp(-dot(q,q));
 }
 void main(){
   // The torch inspection camera can be inside the bounding box.
   bool within=eye.z>0.&&all(lessThan(abs(eye),extent));
   if(gl_FrontFacing==within)discard;
   vec3 ray=normalize(point-eye),p=within?eye:point;
   vec3 slot=vec3(1.95,.135,extent.z*.19);
   float core=sheet(p-vec3(0.,.28,0.),ray,slot)+sheet(p+vec3(0.,.28,0.),ray,slot);
   float tail=sheet(p,ray,vec3(1.56,.47,extent.z*.39));
   float flare=sheet(p,ray,vec3(2.1,.53,1.2));
   vec3 colour=vec3(.09,.29,1.)*tail+vec3(.27,.67,1.)*flare+vec3(.85,1.,1.)*core;
   gl_FragColor=vec4(colour,(.29+.65*driveLevel)*min(1.,core+tail+flare));
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`
export function driveEffects(scene,ship,hull){
 const torches=ship.hull.filter(f=>f.kind==='torch')
 const geometry=new InstancedBufferGeometry().copy(new BoxGeometry(2,2,1).translate(0,0,.5))
 // The emitters are recessed inside the exit rims.
 const origins=torches.flatMap(({exit:[x,y],p:[,,z]})=>[x,y,z+.04])
 geometry.setAttribute('nozzle',new InstancedBufferAttribute(new Float32Array(origins),3))
 geometry.instanceCount=torches.length
 const driveLevel={value:0}
 const plume=new Mesh(geometry,new ShaderMaterial({uniforms:{driveLevel},vertexShader,fragmentShader,
   blending:AdditiveBlending,transparent:true,side:DoubleSide,forceSinglePass:true,depthWrite:false}))
 plume.visible=plume.frustumCulled=false
 plume.name='Torch exhaust'
 scene.add(plume)

 // Cyan also covers navigation lights. Mask just the two rows of recessed
 // bars in each packed nozzle and leave every other triangle unchanged.
 const glow={value:0},centre={value:new Vector3(Math.abs(origins[0]),origins[1],origins[2])}
 hull.traverse(mesh=>{
   const m=mesh.material
   if(!mesh.isMesh||!['Cyan','Glow'].includes(m.name)||ship.groups[mesh.parent.name]?.layer!=='skin')return
   const mat=mesh.material=m.clone()
   mat.onBeforeCompile=shader=>{
     shader.uniforms.torchGlow=glow
     shader.uniforms.torchCentre=centre
     shader.vertexShader='varying float slotMask;uniform vec3 torchCentre;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
       #include <begin_vertex>
       vec3 offset=vec3(abs(position.x),position.yz)-torchCentre;
       slotMask=all(lessThan(abs(offset),vec3(3.,.42,.24)))?1.:0.;
     `)
     shader.fragmentShader='varying float slotMask;uniform float torchGlow;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
       #include <emissivemap_fragment>
       totalEmissiveRadiance*=mix(1.,torchGlow,slotMask);
       diffuseColor.rgb*=mix(1.,.06+min(.94,torchGlow),slotMask);
     `)
   }
 })
 return state=>{
   const drive=state.os.drive
   const level=thrustLevel(drive)
   glow.value=level?1+level:drive.run?.064:0
   plume.visible=level>0&&(state.mode==='orbit'||state.mode==='walk'&&state.chase)
   driveLevel.value=level
 }
}
