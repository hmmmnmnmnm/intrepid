import {AddEquation,AdditiveBlending,BoxGeometry,CustomBlending,DoubleSide,InstancedBufferAttribute,InstancedBufferGeometry,Mesh,OneFactor,OneMinusSrcAlphaFactor,ShaderMaterial,Vector3} from 'three'
import {inAtmosphere} from '../environments.js'
import spec from './ship.json' with {type:'json'}

export const thrustLevel=drive=>drive.run?Math.sqrt(drive.thrust/spec.refit.continuousMN):0
// Share of the selected acceleration the plant cannot deliver, as the LIMIT
// flag on the Command display reports it. Coast and standby are not limited.
export const shortfall=drive=>drive.run&&drive.setting>0?Math.min(1,Math.max(0,1-drive.g/drive.setting)):0

// One instanced box per exit. Evaluate soft sheets along the view ray
// analytically, with no per-frame geometry, lights, particles or ray march.
const vertexShader=`
 attribute vec3 nozzle;
 uniform float driveLevel,air;
 varying vec3 point,eye,extent;
 void main(){
   // The jet opens in vacuum and is held to a column by an atmosphere.
   extent=vec3(mix(6.4,4.9,air),mix(3.3,1.9,air),6.+mix(20.,15.,air)*driveLevel);
   point=position*extent;
   eye=cameraPosition-nozzle;
   gl_Position=projectionMatrix*viewMatrix*vec4(nozzle+point,1.);
 }`
const fragmentShader=`
 uniform float driveLevel,air,starve,seconds;
 uniform vec3 gas;
 varying vec3 point,eye,extent;
 // Closest approach of the view ray to a soft ellipsoid, and its weight. A
 // firm lobe keeps a level top and a definite edge across its width and
 // thickness, as gas does where it has only just left a slot.
 vec4 lobe(vec3 p,vec3 ray,vec3 centre,vec3 size,float firm){
   vec3 v=ray/size;
   vec3 q=(p-centre)/size;
   float t=max(0.,-dot(v,q)/dot(v,v));
   q+=v*t;
   q*=q;
   return vec4(p+ray*t,exp(-mix(q.x,q.x*q.x*q.x,firm)-mix(q.y,q.y*q.y,firm)-q.z));
 }
 vec4 sheet(vec3 p,vec3 ray,vec3 centre,vec3 size){
   return lobe(p,ray,centre,size,0.);
 }
 // A thin sheet spreads across its thickness first and hardly at all along
 // the slot. Find the station where the ray meets it, open the sheet to its
 // size there and look again. The same flow through a thicker sheet is
 // fainter. The limits keep every lobe inside the box at full reach.
 vec4 fan(vec3 p,vec3 ray,vec3 centre,vec3 size,vec2 open,float firm){
   float z=max(0.,lobe(p,ray,centre,size,firm).z);
   vec2 grow=min(1.+open*z,vec2(1.5,3.2));
   vec4 s=lobe(p,ray,centre,size*vec3(grow,1.),firm);
   s.w*=inversesqrt(grow.y);
   return s;
 }
 // Take the wide layers to nothing before they reach the sides of the box.
 float kept(vec4 s){
   vec3 f=abs(s.xyz)/extent;
   return s.w*(1.-smoothstep(.70,1.,max(f.x,f.y)))*smoothstep(.01,.14,f.z)*(1.-smoothstep(.76,1.,f.z));
 }
 void main(){
   // The torch inspection camera can be inside the bounding box.
   bool within=eye.z>0.&&all(lessThan(abs(eye),extent));
   if(gl_FrontFacing==within)discard;
   vec3 ray=normalize(point-eye),p=within?eye:point;
   // A burn the bus cannot feed is short and thin, never simply dimmer.
   float reach=extent.z*(1.-.40*starve);
   // Vacuum lets each sheet open. An atmosphere holds it to a column.
   vec2 open=mix(vec2(.03,.42),vec2(.012,.07),air);
   // Each slot burns evenly from end to end, and the two sheets stay apart
   // until they have opened into one another.
   vec3 slot=vec3(2.02,.15,reach*.19);
   vec4 upper=fan(p,ray,vec3(0.,.28,0.),slot,open,1.),lower=fan(p,ray,vec3(0.,-.28,0.),slot,open,1.);
   float core=upper.w+lower.w;
   // Ambient pressure pinches the sheets into evenly spaced bright cells.
   float station=(upper.z*upper.w+lower.z*lower.w)/max(.0001,core);
   float cell=.5+.5*cos(6.2832*station/(1.30+1.10*driveLevel));
   core*=mix(1.,.64+.70*cell*cell,air);
   // The light is thin across a sheet and deep along it.
   core*=.72+.40*(1.-abs(ray.y));
   // A starved burn is unsteady as well as short. A fed one holds still.
   core*=1.-starve*(.10+.22*(.5+.5*sin(seconds*61.+station*2.3)*sin(seconds*23.7)));
   float tail=fan(p,ray,vec3(0.),vec3(1.56,.47,reach*.39),.5*open,0.).w;
   float flare=sheet(p,ray,vec3(0.),vec3(2.1,.53,1.2)).w;
   float bell=0.,haze=0.;
   if(air<1.){
     bell=(1.-air)*(.30*kept(sheet(p,ray,vec3(0.,0.,reach*.33),vec3(2.7,1.25,reach*.28)))
       +.15*kept(sheet(p,ray,vec3(0.,0.,reach*.60),vec3(3.7,2.0,reach*.30))));
   }
   if(air>0.){
     // Shear at the edge of the jet folds the surrounding gas aft with it.
     vec4 mantle=sheet(p,ray,vec3(0.,0.,reach*.36),vec3(2.5,1.0,reach*.42));
     vec3 q=mantle.xyz;
     float aft=q.z-seconds*(9.+14.*driveLevel);
     float roll=sin(aft*1.7+2.1*sin(q.x*1.3+aft*.43))*sin(aft*.83-q.x*1.9+q.y*2.3)
       +.5*sin(aft*3.9+q.x*3.1-q.y*4.7)*sin(aft*2.7+q.y*1.7);
     float wisp=smoothstep(-.35,1.05,roll);
     haze=air*kept(mantle)*(.22+.78*wisp);
     tail*=mix(1.,.70+.50*wisp,air);
   }
   vec3 colour=vec3(.09,.29,1.)*tail+vec3(.27,.67,1.)*flare+vec3(.85,1.,1.)*core+vec3(.15,.19,.66)*bell;
   colour+=vec3(1.,.42,.13)*flare*(.26*starve+.12*air);
   gl_FragColor=vec4(colour,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   // Light adds to the scene. Only entrained gas can hide what lies beyond,
   // so the veil and its alpha are zero in vacuum.
   float glow=(.29+.65*driveLevel)*min(1.,core+tail+flare+bell);
   float veil=.44*haze*(.35+.65*driveLevel);
   gl_FragColor=vec4(gl_FragColor.rgb*glow+gas*veil,veil);
 }`
export function driveEffects(scene,ship,hull){
 const torches=ship.hull.filter(f=>f.kind==='torch')
 const geometry=new InstancedBufferGeometry().copy(new BoxGeometry(2,2,1).translate(0,0,.5))
 // The emitters are recessed inside the exit rims.
 const origins=torches.flatMap(({exit:[x,y],p:[,,z]})=>[x,y,z+.04])
 geometry.setAttribute('nozzle',new InstancedBufferAttribute(new Float32Array(origins),3))
 geometry.instanceCount=torches.length
 const driveLevel={value:0},air={value:0},starve={value:0},seconds={value:0},gas={value:new Vector3(.33,.35,.39)}
 // The shader writes premultiplied light. Vacuum uses the additive state. The
 // custom factors below only apply in air, where haze also covers the scene.
 const jet=new ShaderMaterial({uniforms:{driveLevel,air,starve,seconds,gas},vertexShader,fragmentShader,
   blending:AdditiveBlending,blendEquation:AddEquation,blendSrc:OneFactor,blendDst:OneMinusSrcAlphaFactor,
   premultipliedAlpha:true,transparent:true,side:DoubleSide,forceSinglePass:true,depthWrite:false})
 const plume=new Mesh(geometry,jet)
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
 // Stopped slots are dark, standby keeps the pilot glow, and a burn follows
 // the thrust SCS delivers. The housings answer through the finish pass.
 return state=>{
   const drive=state.os.drive
   const level=thrustLevel(drive)
   glow.value=level?1+level:drive.run?.064:0
   plume.visible=level>0&&(state.mode==='orbit'||state.mode==='walk'&&!!state.chase)
   driveLevel.value=level
   if(!plume.visible)return
   starve.value=shortfall(drive)
   air.value=state.environment&&inAtmosphere(state)?1:0
   jet.blending=air.value?CustomBlending:AdditiveBlending
   // Only entrained gas and a starved burn move. A fed burn in vacuum is
   // steady, and its clock stays where it was.
   if(air.value||starve.value)seconds.value=performance.now()*.001%240
   if(!air.value)return
   // The haze is the local atmosphere, warm among the Jovian cloud tops.
   if(state.environment==='jovian')gas.value.set(.47,.35,.23)
   else gas.value.set(.33,.35,.39)
 }
}
