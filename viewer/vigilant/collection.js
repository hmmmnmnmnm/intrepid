import {BufferGeometry,DoubleSide,Float32BufferAttribute,Mesh,PointLight,ShaderMaterial} from 'three'
import {randomSequence} from '../stage/textures.js'

// A ribbon starts just inside a shutter and fans down and out towards the
// bow. Move the texture and the eddies towards decreasing distance, into
// the grille. The width faces the observer even when orbiting the ship.
const vertexShader=`
 uniform float seconds;
 attribute vec4 strand;
 varying vec4 flow;
 varying float tone;
 varying vec2 grainUV;
 void main(){
   float d=strand.x, edge=strand.y, seed=strand.z, t=strand.w;
   float travel=d+seconds*(14.+6.*seed);
   float phase=.43*travel+seed*42.;
   float curl=sin(phase)+.38*sin(2.31*phase);
   float spread=max(d,0.);
   vec3 p=position;
   p.xy+=t*smoothstep(0.,1.,d)*vec2(curl,.76*cos(.71*phase)+.25*sin(1.91*phase));
   vec3 tangent=vec3(sign(p.x)*.16,-.315-.38*exp(-.24*spread),-1.);
   tangent.xy*=smoothstep(.0,.65,d);
   vec3 across=normalize(cross(tangent,cameraPosition-p)+vec3(.0001));
   float width=(.46+.54*seed)*(.12+.12*spread);
   p+=across*edge*width;
   grainUV=vec2(.035*travel+seed*5.1,edge*.32+seed+.064*curl);
   flow=vec4(d,edge,t,distance(p,cameraPosition));
   tone=seed;
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }
`
const fragmentShader=`
 uniform sampler2D grain;
 varying vec4 flow;
 varying float tone;
 varying vec2 grainUV;
 void main(){
   vec2 mist=texture2D(grain,grainUV).rg;
   float detail=texture2D(grain,grainUV*vec2(2.13,4.67)+.22*mist).g;
   float ridge=flow.y+.74*(mist.g-.5);
   float streak=exp(-8.*ridge*ridge)*smoothstep(.29,.75,.69*mist.r+.42*detail);
   float hot=exp(-.87*max(0.,flow.x));
   float envelope=smoothstep(-.71,.03,flow.x)*(1.-smoothstep(.38,1.,flow.z))*(1.-smoothstep(.52,1.,abs(flow.y)));
   // Fade only the gas between the eye and the grille in close inspection.
   float clarity=smoothstep(.4,2.9,flow.w)*mix(.75,1.,smoothstep(4.,10.,flow.w));
   float density=(.39*streak+.076*mist.r+.075*hot)*envelope*clarity;
   vec3 light=mix(vec3(.21,.057,.016),vec3(2.15,1.74,1.07),smoothstep(.39,.73,.63*mist.g+.37*tone));
   light+=vec3(1.25,.56,.17)*(.85*hot+.6*streak*tone);
   gl_FragColor=vec4(light,density);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
`

export function makeCollection(scene,grain,spec){
 const random=randomSequence(0x4798c)
 const points=[],strands=[],indices=[]
 const mouths=spec.hull.filter(f=>f.kind==='scoop')
 for(const {p:[x,y,z]} of mouths){
   const side=Math.sign(x)
   for(let j=0;j<24;j++){
     // Distribute endpoints across the 1.72 x 0.46 m clear aperture.
     const u=2*(j+random())/24-1, h=2*random()-1
     const seed=random(),length=19+random()*18
     for(let i=0;i<=40;i++){
       // Pack more samples around the bend at the lip.
       const t=(i/40)**2,d=t*length-.72,forward=d>0?d*d/(d+.56):0
       const bend=1-Math.exp(-forward*.24)
       const px=x+side*(u*.69+forward*(.14+.14*u)+.32*bend)
       const py=y+h*.085-forward*(.315-.12*h)-1.58*bend
       const base=points.length/3
       for(const edge of [-1,1]){
         points.push(px,py,z-d)
         strands.push(d,edge,seed,t)
       }
       if(i)indices.push(base-2,base-1,base,base-1,base+1,base)
     }
   }
 }
 const geometry=new BufferGeometry()
 geometry.setAttribute('position',new Float32BufferAttribute(points,3))
 geometry.setAttribute('strand',new Float32BufferAttribute(strands,4))
 geometry.setIndex(indices)
 const seconds={value:0}
 const material=new ShaderMaterial({vertexShader,fragmentShader,uniforms:{grain:{value:grain},seconds},
   transparent:true,depthWrite:false,side:DoubleSide,forceSinglePass:true})
 const stream=new Mesh(geometry,material)
 stream.name='Ventral collection'
 stream.visible=false
 stream.frustumCulled=false
 stream.raycast=()=>{}
 for(const {p:[x,y,z]} of mouths){
   const glow=new PointLight(0xff9f48,1.45,.86)
   glow.position.set(x,y,z+.61)
   stream.add(glow)
 }
 scene.add(stream)
 return (state,time)=>{
   stream.visible=state.environment==='jovian'&&state.pose.scoops===1&&
     (state.mode==='orbit'||state.mode==='walk'&&!!state.chase)
   seconds.value=time
 }
}
