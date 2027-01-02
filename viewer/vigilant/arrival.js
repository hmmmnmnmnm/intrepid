// Touchdown on the Caldera 09 apron. Measured gear travel closes the ground
// on the keel in stage.js. Sky shade, contact shade and displaced air are all
// worked out here from that one distance. There is no jet, lamp or lift force
// in this file and SCS never reads it.
import * as T from 'three'
import {yard} from './port-blocks.js'
import {smooth} from './systems.js'

// Half breadth by station, in metres. Reduced from the measured projection
// behind the Bridge plot, with the bow and stern closed square.
const plan=[[0,9],[12,11.5],[32.4,16.2],[42,19],[51,19],[68.3,22],[72.3,22],[78,19.1],[94,17.6],[96,16.9]]
const sole=-4.2           // underside of a stowed pad, services.py
const pad=[1.05,1.4]      // half plan of the shock plate
const crossing=26         // metres of drift in the life of one puff
const padCrossing=4.6
const settling=3.4,lifting=.45 // seconds
const SHADE=.36           // share of the sky under the hull that reaches the slab

const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const ramp=(a,b,x)=>smooth((x-a)/(b-a))

// Evenly spaced points around the plan, with outward normals.
function perimeter(count){
 const right=plan.map(([z,x])=>[x,z]),left=[...right].reverse().map(([x,z])=>[-x,z])
 const loop=[[0,0],...right,[0,96],...left],run=[0]
 for(let i=1;i<=loop.length;i++){
   const [a,b]=loop[i-1],[c,d]=loop[i%loop.length]
   run.push(run[i-1]+Math.hypot(c-a,d-b))
 }
 const total=run.at(-1)
 let points=[],i=0
 for(let k=0;k<count;k++){
   const s=k/count*total
   while(run[i+1]<s)i++
   const [a,b]=loop[i],[c,d]=loop[(i+1)%loop.length],t=(s-run[i])/(run[i+1]-run[i])
   points.push([a+t*(c-a),b+t*(d-b)])
 }
 const near=(i,d)=>points[(i+d+count)%count]
 for(let pass=0;pass<2;pass++)
   points=points.map((p,i)=>[0,1].map(k=>.5*p[k]+.25*(near(i,-1)[k]+near(i,1)[k])))
 let area=0
 const ring=points.map((p,i)=>{
   const a=near(i,-1),b=near(i,1),dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)
   area+=p[0]*b[1]-b[0]*p[1]
   return {x:p[0],z:p[1],nx:dz/l,nz:-dx/l}
 })
 // Air leaves through the edge, so its speed is the fall times this length
 // over the clearance.
 return {ring,spread:Math.abs(area)/2/total}
}

// Ground sheet. Rows run from the keel line to open apron and carry a signed
// distance from the outline. Six small quads follow for the pads.
function slab(ring,feet){
 const rows=[[0,0],[.38,0],[.72,0],[.92,0],[1,0],[1,1.4],[1,4],[1,9],[1,17],[1,32]]
 const position=[],skirt=[],foot=[],index=[],n=ring.length
 for(const [blend,out] of rows)for(let i=0;i<=n;i++){
   const {x,z,nx,nz}=ring[i%n],mid=clamp(z,10,86)
   position.push(x*blend+nx*out,0,mid+(z-mid)*blend+nz*out)
   // Fourteen whole repeats of the noise close the loop without a seam.
   skirt.push(blend<1?-(1-blend)*Math.hypot(x,z-mid):out,i/n*14)
   foot.push(1000,1000)
 }
 for(let r=1;r<rows.length;r++)for(let i=0;i<n;i++){
   const a=(r-1)*(n+1)+i,b=r*(n+1)+i
   index.push(a,b,b+1,a,b+1,a+1)
 }
 for(const [x,z] of feet){
   const k=position.length/3,w=pad[0]+1.7,l=pad[1]+1.7
   for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
     position.push(x+a*w,.004,z+b*l);skirt.push(1000,0);foot.push(a*w,b*l)
   }
   index.push(k,k+1,k+2,k,k+2,k+3)
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(position,3))
 geometry.setAttribute('skirt',new T.Float32BufferAttribute(skirt,2))
 geometry.setAttribute('foot',new T.Float32BufferAttribute(foot,2))
 geometry.setIndex(index)
 return geometry
}

// The displaced sheet lifts at the wind wall. Leave the three narrow gates and
// the carbon service gap open. Both ground dust and airborne cards use the
// surveyed wall runs, so the shadow on the slab remains a separate effect.
const windWall=`
 float lee(vec2 p){
   if(p.x>${(yard.wall+1.5).toFixed(3)})return 0.;
   float span=0.;
   ${yard.runs.map(([a,b])=>`span=max(span,smoothstep(${(a-.25).toFixed(3)},${(a+.25).toFixed(3)},p.y)*(1.-smoothstep(${(b-.25).toFixed(3)},${(b+.25).toFixed(3)},p.y)));`).join('\n   ')}
   return span*(1.-smoothstep(${(yard.wall+.15).toFixed(3)},${(yard.wall+1.5).toFixed(3)},p.x));
 }`

const slabVertex=`
 attribute vec2 skirt,foot;
 uniform float ground;
 varying vec2 vSkirt,vFoot,vSlab;
 #include <fog_pars_vertex>
 void main(){
   vSkirt=skirt;vFoot=foot;vSlab=position.xz;
   vec4 mvPosition=viewMatrix*vec4(position.x,ground+position.y,position.z,1.);
   gl_Position=projectionMatrix*mvPosition;
   #include <fog_vertex>
 }`
const slabFragment=`
 uniform float clearance,gap,lift,drift;
 uniform vec3 litGrit;
 uniform sampler2D grit;
 varying vec2 vSkirt,vFoot,vSlab;
 #include <fog_pars_fragment>
 ${windWall}
 // Cosine weighted share of the sky hidden by a level edge overhead.
 float hides(float x){return .5+.5*x*inversesqrt(1.+x*x);}
 void main(){
   float keel=hides(-vSkirt.x/clearance);
   vec2 q=abs(vFoot),size=vec2(${pad.map(v=>v.toFixed(2)).join()});
   float under=(hides((size.x-q.x)/gap)+hides((size.x+q.x)/gap)-1.)*(hides((size.y-q.y)/gap)+hides((size.y+q.y)/gap)-1.);
   // After contact the shoe and its lower sleeve darken the joint.
   float d=length(max(q-size,0.));
   float joint=(1.-d*inversesqrt(d*d+.05))/(1.+9.*gap);
   float shade=1.-(1.-${SHADE.toFixed(2)}*keel)*(1.-.62*max(0.,under))*(1.-.5*joint);
   float veil=0.;
   if(lift>.004&&vSkirt.x<900.){
     float n=.62*texture2D(grit,vec2(vSkirt.y,(vSkirt.x-drift)*.043)).r
            +.38*texture2D(grit,vec2(vSkirt.y*3.,(vSkirt.x-drift)*.112)+.37).g;
     float reach=2.+1.15*drift;
     veil=(1.-lee(vSlab))*.46*lift*smoothstep(.40,.78,n)*smoothstep(-13.,-2.,vSkirt.x)*(1.-smoothstep(.35*reach,reach,vSkirt.x));
   }
   float alpha=1.-(1.-shade)*(1.-veil);
   if(alpha<.004)discard;
   gl_FragColor=vec4(litGrit*veil/alpha,alpha);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   #include <fog_fragment>
 }`

// Loose grit carried by the displaced air. A puff moves with the distance
// that air has travelled. Once the hull stops it coasts, thins and settles.
const puffVertex=`
 ${windWall}
 attribute vec4 spot,seed;
 uniform float ground,drift,lift,padDrift,padLift;
 uniform vec3 sun;
 varying vec4 vPuff;
 varying vec3 vAt,vSun;
 varying vec2 vTurn;
 #include <fog_pars_vertex>
 void main(){
   float atFoot=seed.w;
   float life=fract(seed.x+mix(drift/${crossing.toFixed(1)},padDrift/${padCrossing.toFixed(1)},atFoot));
   float d=mix(life*${crossing.toFixed(1)}-4.,life*${padCrossing.toFixed(1)},atFoot);
   float ahead=mix(1.25*drift+1.5-d,1.2*padDrift+.4-d,atFoot);
   float size=mix(mix(.8,4.2,sqrt(life)),mix(.22,1.15,sqrt(life)),atFoot)*(.7+.6*seed.y);
   float fade=mix(lift,padLift,atFoot)*smoothstep(0.,.14,life)*(1.-smoothstep(.4,1.,life))*smoothstep(0.,mix(4.,.7,atFoot),ahead);
   vec3 centre=vec3(spot.x,ground,spot.y);
   centre.xz+=spot.zw*d+vec2(-spot.w,spot.z)*(seed.z-.5)*life*mix(5.,.9,atFoot);
   centre.y+=size*(.3+.34*life*seed.y);
   // Rise over the coping rather than travelling through solid concrete.
   float wall=lee(centre.xz);
   centre.y+=wall*(2.38+.5*size);
   fade*=1.-.65*wall;
   float a=6.2832*seed.z+1.7*life*(seed.y-.5),c=cos(a),s=sin(a);
   vTurn=mat2(c,s,-s,c)*position.xy*2.;
   vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
   vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
   vAt=centre+.5*size*(right*vTurn.x+up*vTurn.y);
   vPuff=vec4(position.xy*2.,fade,seed.z*3.1);
   vSun=(viewMatrix*vec4(sun,0.)).xyz;
   vec4 mvPosition=viewMatrix*vec4(vAt,1.);
   gl_Position=fade<.004?vec4(2.,2.,2.,1.):projectionMatrix*mvPosition;
   #include <fog_vertex>
 }`
const puffFragment=`
 ${windWall}
 uniform sampler2D grit;
 uniform vec3 litGrit,dimGrit;
 uniform float ground;
 varying vec4 vPuff;
 varying vec3 vAt,vSun;
 varying vec2 vTurn;
 #include <fog_pars_fragment>
 void main(){
   float r=length(vPuff.xy);
   vec2 n=texture2D(grit,vPuff.xy*.23+vPuff.w).rg;
   float body=(1.-smoothstep(.18,1.,r+.7*(n.x-.5)+.25*(n.y-.5)))*(1.-smoothstep(.7,1.,r));
   // Thin out at the slab and close to the eye, where a flat card would show.
   float alpha=.42*vPuff.z*body*smoothstep(.02,.6,vAt.y-ground)*smoothstep(.8,4.5,distance(vAt,cameraPosition));
   alpha*=1.-lee(vAt.xz)*(1.-smoothstep(2.34,2.6,vAt.y-ground));
   if(alpha<.003)discard;
   vec3 bulge=normalize(vec3(vTurn,sqrt(max(.04,1.-min(1.,r*r)))));
   float sunward=.5+.5*dot(bulge,vSun);
   gl_FragColor=vec4(mix(dimGrit,litGrit,clamp(sunward*(.7+.6*n.y),0.,1.)),alpha);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   #include <fog_fragment>
 }`

function puffs(ring,feet,count){
 const spot=[],seed=[]
 let state=0x2f6b1d
 const random=()=>{state=Math.imul(state,1664525)+1013904223|0;return (state>>>0)/4294967296}
 for(let i=0;i<count;i++){
   const {x,z,nx,nz}=ring[Math.floor((i+random())/count*ring.length)%ring.length]
   spot.push(x,z,nx,nz);seed.push(random(),random(),random(),0)
 }
 // The last half metre under each shoe drives its own small ring.
 for(const [x,z] of feet)for(let i=0;i<8;i++){
   const a=(i+random())*Math.PI/4,c=Math.cos(a),s=Math.sin(a),k=Math.min(pad[0]/Math.max(.01,Math.abs(c)),pad[1]/Math.max(.01,Math.abs(s)))
   spot.push(x+c*k,z+s*k,c,s);seed.push(random(),random(),random(),1)
 }
 const geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1))
 geometry.setAttribute('spot',new T.InstancedBufferAttribute(new Float32Array(spot),4))
 geometry.setAttribute('seed',new T.InstancedBufferAttribute(new Float32Array(seed),4))
 geometry.instanceCount=spot.length/4
 return geometry
}

export function makeArrival(scene,spec,grit){
 const group=new T.Group()
 group.name='Apron arrival'
 const query=q=>typeof matchMedia!=='undefined'&&matchMedia(q).matches
 const calm=query('(prefers-reduced-motion: reduce)'),small=query('(pointer: coarse)')
 const feet=spec.feet.flatMap(([x,z])=>[[-x,z],[x,z]]),{ring,spread}=perimeter(88)
 // Full stroke of the shoes, from the exported gear track.
 const stroke=Math.min(0,...Object.values(spec.groups).filter(g=>g.gate==='gear').flatMap(g=>(g.move||[]).map(m=>m[3])))
 // Follow whichever sun and sky light the apron is given.
 const key=scene.children.find(o=>o.isDirectionalLight&&o.castShadow)||scene.children.find(o=>o.isDirectionalLight)
 const sky=scene.children.find(o=>o.isHemisphereLight)

 const value=v=>({value:v})
 const shared={ground:value(spec.apron),drift:value(0),lift:value(0),grit:value(grit),litGrit:value(new T.Color(.4,.35,.3))}
 const clearance=value(4.8),gap=value(.02),padDrift=value(0),padLift=value(0)
 const sun=value(new T.Vector3(-.6,.66,.44)),dimGrit=value(new T.Color(.2,.19,.18))
 const fog=()=>T.UniformsUtils.clone(T.UniformsLib.fog)
 const floor=new T.Mesh(slab(ring,feet),new T.ShaderMaterial({name:'Apron shade',vertexShader:slabVertex,fragmentShader:slabFragment,
   uniforms:{...fog(),...shared,clearance,gap},fog:true,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
   polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}))
 const cloud=new T.Mesh(puffs(ring,feet,calm?0:small?84:168),new T.ShaderMaterial({name:'Displaced grit',vertexShader:puffVertex,fragmentShader:puffFragment,
   uniforms:{...fog(),...shared,sun,dimGrit,padDrift,padLift},fog:true,transparent:true,depthWrite:false}))
 floor.name='Apron shade';cloud.name='Displaced grit'
 floor.renderOrder=-1;cloud.renderOrder=3
 for(const mesh of [floor,cloud]){
   mesh.frustumCulled=false
   mesh.raycast=()=>{}
   group.add(mesh)
 }
 group.visible=cloud.visible=false

 const albedo=new T.Color(.37,.325,.28),warm=new T.Color(),cool=new T.Color()
 function daylight(){
   warm.setRGB(.95,.86,.76);cool.setRGB(.6,.62,.66)
   if(key){
     sun.value.copy(key.position).sub(key.target.position).normalize()
     warm.copy(key.color).multiplyScalar(key.intensity/Math.PI)
   }
   if(sky)cool.copy(sky.color).lerp(sky.groundColor,.3).multiplyScalar(sky.intensity/Math.PI)
   shared.litGrit.value.copy(warm).multiplyScalar(.9*clamp(sun.value.y+.25,0,1)).add(cool).multiply(albedo)
   dimGrit.value.copy(cool).multiplyScalar(.72).multiply(albedo)
 }
 // Raise quickly with the flow, then fall out of still air.
 function charge(u,target,dt){
   u.value=target>u.value?u.value+(target-u.value)*(1-Math.exp(-dt/lifting)):u.value*Math.exp(-dt/settling)
   if(u.value<.003)u.value=0
 }
 let height=null,opening=null
 function update(state,dt){
   group.visible=!!state.landed
   if(!state.landed){
     shared.drift.value=shared.lift.value=padDrift.value=padLift.value=0
     height=opening=null
     cloud.visible=false
     return
   }
   // The same expression moves the floor and terminal in stage.js.
   const t=smooth(state.pose.gear??1),ground=spec.apron+(state.landing?-(1-t)*10:0)
   const clear=sole-ground,open=Math.max(0,sole+stroke*t-ground)
   if(dt>0){
     // Air swept out by the falling plan escapes at its edge. Both speeds
     // come from the change in distance since the last frame.
     const fall=height===null?0:clamp((height-clear)/dt,0,4),closing=opening===null?0:clamp((opening-open)/dt,0,4)
     const wind=state.landing?Math.min(7,fall*spread/clear):0
     const squeeze=state.landing&&open<1.4?Math.min(6,closing*.6/Math.max(.05,open)):0
     shared.drift.value+=(wind+.35*shared.lift.value)*dt
     padDrift.value+=(squeeze+.2*padLift.value)*dt
     charge(shared.lift,ramp(.5,3,wind),dt)
     charge(padLift,ramp(.8,4,squeeze),dt)
     height=clear;opening=open
   }
   shared.ground.value=ground+.03
   clearance.value=Math.max(.5,clear)
   gap.value=Math.max(.02,open)
   cloud.visible=!calm&&shared.lift.value+padLift.value>0
   if(shared.lift.value+padLift.value>0)daylight()
 }
 function dispose(){
   for(const mesh of [floor,cloud]){mesh.geometry.dispose();mesh.material.dispose()}
 }
 return {group,update,dispose}
}
