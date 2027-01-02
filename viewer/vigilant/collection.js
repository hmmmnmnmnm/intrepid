import {BufferGeometry,DoubleSide,Float32BufferAttribute,Mesh,PointLight,ShaderMaterial} from 'three'
import {randomSequence} from '../stage/textures.js'

// Two flows at each ventral scoop. Gas that is being collected bends into the
// grille and brightens there, and is drawn only while the processor runs. Gas
// that merely streams past an open shutter stays dull and carries on aft, so
// an open scoop with an inhibited processor never looks like a working one.
//
// Move the texture and the eddies towards decreasing distance. The width
// faces the observer even when orbiting the ship.
const vertexShader=`
 uniform float seconds,taken;
 attribute vec4 strand;
 varying vec4 flow;
 varying float tone,gust;
 varying vec2 grainUV;
 uniform sampler2D grain;
 void main(){
   float d=strand.x, edge=strand.y, seed=strand.z, t=strand.w;
   float travel=d+seconds*(14.+6.*seed);
   float phase=.43*travel+seed*42.;
   float curl=sin(phase)+.38*sin(2.31*phase);
   float spread=max(d,0.)+(1.-taken)*.55*max(-d,0.);
   float loose=mix(.30+.045*abs(d),t*smoothstep(0.,1.,d),taken);
   vec3 p=position;
   p.xy+=loose*vec2(curl,.76*cos(.71*phase)+.25*sin(1.91*phase));
   vec3 tangent=vec3(sign(p.x)*.16,-.315-.38*exp(-.24*spread),-1.);
   tangent.xy*=smoothstep(.0,.65,d);
   vec3 across=normalize(cross(tangent,cameraPosition-p)+vec3(.0001));
   float width=(.46+.54*seed)*(.12+.12*spread)*mix(1.7,1.,taken);
   p+=across*edge*width;
   grainUV=vec2(.035*travel+seed*5.1,edge*.32+seed+.064*curl);
   flow=vec4(d,edge,t,distance(p,cameraPosition));
   tone=seed;
   // The stream arrives in gusts a few metres long, never as even strands.
   float puff=textureLod(grain,vec2(travel*.0115+seed*.9,seed*3.7+.21*sign(p.x)),1.).g;
   gust=mix(.24,1.,smoothstep(.40,.62,puff));
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }
`
const fragmentShader=`
 uniform sampler2D grain;
 uniform float taken,opening;
 varying vec4 flow;
 varying float tone,gust;
 varying vec2 grainUV;
 void main(){
   vec2 mist=texture2D(grain,grainUV).rg;
   float detail=texture2D(grain,grainUV*vec2(2.13,4.67)+.22*mist).g;
   float wool=texture2D(grain,grainUV*vec2(6.1,2.9)+.31*detail).r;
   float ridge=flow.y+.74*(mist.g-.5)+.30*(wool-.5);
   float streak=exp(-8.*ridge*ridge)*smoothstep(.29,.75,.69*mist.r+.42*detail);
   float hot=exp(-.87*max(0.,flow.x))*taken;
   float inward=smoothstep(-.71,.03,flow.x)*(1.-smoothstep(.38,1.,flow.z));
   float past=smoothstep(0.,.30,flow.z)*(1.-smoothstep(.62,1.,flow.z));
   float envelope=mix(past,inward,taken)*(1.-smoothstep(.52,1.,abs(flow.y)));
   // Fade only the gas between the eye and the grille in close inspection.
   float clarity=smoothstep(.4,2.9,flow.w)*mix(.75,1.,smoothstep(4.,10.,flow.w));
   float density=(.39*streak+.076*mist.r*(.6+.8*wool)+.075*hot)*envelope*clarity*opening;
   density*=mix(gust,1.,.72*hot);
   vec3 light=mix(vec3(.21,.057,.016),vec3(2.15,1.74,1.07),smoothstep(.39,.73,.63*mist.g+.37*tone));
   light+=vec3(1.25,.56,.17)*(.85*hot+.6*streak*tone);
   light=mix(vec3(.62,.33,.165)*(.55+.9*mist.g),light,taken);
   gl_FragColor=vec4(light,density*mix(.62,1.,taken));
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
`
function ribbons(rows){
 const points=[],strands=[],indices=[]
 for(const row of rows)row.forEach(([x,y,z,d,seed,t],i)=>{
   const base=points.length/3
   for(const edge of [-1,1]){
     points.push(x,y,z)
     strands.push(d,edge,seed,t)
   }
   if(i)indices.push(base-2,base-1,base,base-1,base+1,base)
 })
 const geometry=new BufferGeometry()
 geometry.setAttribute('position',new Float32BufferAttribute(points,3))
 geometry.setAttribute('strand',new Float32BufferAttribute(strands,4))
 geometry.setIndex(indices)
 return geometry
}

export function makeCollection(scene,grain,spec){
 const random=randomSequence(0x4798c)
 const caught=[],passing=[]
 const mouths=spec.hull.filter(f=>f.kind==='scoop')
 for(const {p:[x,y,z]} of mouths){
   const side=Math.sign(x)
   for(let j=0;j<24;j++){
     // Distribute endpoints across the 1.72 x 0.46 m clear aperture.
     const u=2*(j+random())/24-1, h=2*random()-1
     const seed=random(),length=19+random()*18
     caught.push(Array.from({length:41},(_,i)=>{
       // Pack more samples around the bend at the lip.
       const t=(i/40)**2,d=t*length-.72,forward=d>0?d*d/(d+.56):0
       const bend=1-Math.exp(-forward*.24)
       const px=x+side*(u*.69+forward*(.14+.14*u)+.32*bend)
       const py=y+h*.085-forward*(.315-.12*h)-1.58*bend
       return [px,py,z-d,d,seed,t]
     }))
   }
 }
 // The stream that misses the lip keeps clear of the belly all the way aft.
 const loose=randomSequence(0x1d72e5)
 for(const {p:[x,y,z]} of mouths){
   const side=Math.sign(x)
   for(let j=0;j<15;j++){
     const u=2*(j+loose())/15-1,h=loose(),seed=loose(),ahead=17+13*loose(),astern=12+11*loose()
     passing.push(Array.from({length:31},(_,i)=>{
       const t=i/30,d=ahead-(ahead+astern)*t,front=Math.max(0,d),back=Math.max(0,-d)
       const px=x+side*(u*1.08+front*(.10+.08*u)+back*.045)
       const py=y-.46-1.3*h-front*(.215-.07*h)-.9*(1-Math.exp(-front*.2))-back*.052
       return [px,py,z-d,d,seed,t]
     }))
   }
 }
 const seconds={value:0},tile={value:grain}
 function flow(name,rows,taken){
   const opening={value:1}
   const mesh=new Mesh(ribbons(rows),new ShaderMaterial({name,vertexShader,fragmentShader,
     uniforms:{grain:tile,seconds,taken:{value:taken},opening},
     transparent:true,depthWrite:false,side:DoubleSide,forceSinglePass:true}))
   mesh.name=name
   mesh.visible=mesh.frustumCulled=false
   mesh.raycast=()=>{}
   scene.add(mesh)
   return {mesh,opening}
 }
 const {mesh:stream}=flow('Ventral collection',caught,1)
 const wake=flow('Ventral slipstream',passing,0)
 for(const {p:[x,y,z]} of mouths){
   const glow=new PointLight(0xff9f48,1.45,.86)
   glow.position.set(x,y,z+.61)
   stream.add(glow)
 }
 return (state,time)=>{
   const outside=state.mode==='orbit'||state.mode==='walk'&&!!state.chase
   stream.visible=state.os.processor&&outside
   // Actual shutter travel decides how much gas spills past the opening.
   const travel=state.environment==='jovian'?state.pose?.scoops||0:0
   wake.mesh.visible=travel>0&&outside
   wake.opening.value=Math.sqrt(travel)*(state.os.processor ? .42 : 1)
   seconds.value=time
 }
}
