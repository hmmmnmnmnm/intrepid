// Caldera beyond the fence. A loop road rings the port and six working yards
// stand on it. A viaduct crosses the middle distance, the town climbs the old
// rim on cut benches behind it and one road leads on to the relay tower. One
// draw for the built ground, one for a tram and one for every distant light.
import * as T from 'three'
import {worlds} from './worlds.js'
import {lampCount,lamp,sequence} from './apron.js'
import {duskAir,loop,loopLamps,yards} from './horizon.js'

const townVertex=`
 attribute vec3 tint,wash;
 attribute vec4 front;
 varying vec3 vTint,vN,vWash,vAt;
 varying vec4 vFront;
 varying float vReach;
 void main(){
   vec4 world=modelMatrix*vec4(position,1.);
   vec4 eye=viewMatrix*world;
   vTint=tint;vWash=wash;vFront=front;vN=mat3(modelMatrix)*normal;vReach=-eye.z;vAt=world.xyz;
   gl_Position=projectionMatrix*eye;
 }
`
// The fourth number of 'front' says what a face is made of:
//   0 paint · up to 1 a housing front with that share of rooms lit · 2 a lit
//   band · 3 ground · 4 sheet cladding · 5 road · 6 tank shell.
// Floors are 3.2 m. Each stack of rooms has its own window: living room and
// balcony, bedroom, blank gable or a stair lit all night. Beyond the point
// where a pane is a pixel the front resolves to its own average, so it
// cannot crawl while orbiting. Wash is lamplight baked at each vertex.
const townFragment=`
 uniform vec3 portSun,portKey;
 uniform float haze,seconds;
 varying vec3 vTint,vN,vWash,vAt;
 varying vec4 vFront;
 varying float vReach;
 ${duskAir}
 float hash(vec2 p){return fract(sin(dot(p,vec2(41.37,289.13)))*23758.53);}
 float grainAt(vec2 p){
   vec2 i=floor(p),f=fract(p);
   f=f*f*(3.-2.*f);
   return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
 }
 float fbm(vec2 p){return .5*grainAt(p)+.3*grainAt(p*2.13+7.1)+.2*grainAt(p*4.7+3.3);}
 float pane(vec2 q,vec2 lo,vec2 hi,vec2 w){
   vec2 m=smoothstep(lo-w,lo+w,q)*(1.-smoothstep(hi-w,hi+w,q));
   return m.x*m.y;
 }
 void main(){
   vec3 n=normalize(vN),tone=vTint,lampGlow=vec3(0.);
   float code=vFront.w,seed=vFront.z;
   float foot=max(fwidth(vAt.x),max(fwidth(vAt.y),fwidth(vAt.z)));
   vec2 wideUV=max(fwidth(vFront.xy),vec2(.0005)),uv=vFront.xy;
   if(code>2.5&&code<3.5){
     // Ash and scree over old flows. Flow fronts crop out dark where the
     // ground steepens, the same beds at the same height all round the rim.
     vec2 g=vAt.xz;
     float broad=fbm(g*.045),mid=fbm(g*.21+11.),fine0=mix(.5,fbm(g*1.3+5.),1.-smoothstep(.3,1.5,foot));
     float steep=1.-smoothstep(.62,.90,n.y);
     float bedAt=fbm(vec2(vAt.y*.45+2.*broad,dot(g,vec2(.021,.013))+3.));
     float crop=smoothstep(.44,.58,bedAt+.45*steep+.35*uv.x-.22);
     vec3 ashTone=mix(vec3(.060,.052,.050),vec3(.170,.128,.100),smoothstep(.25,.75,mid+.5*broad-.25));
     ashTone=mix(ashTone,vec3(.150,.070,.046),smoothstep(.62,.80,broad+.3*mid-.1));
     tone=mix(ashTone*(.8+.4*fine0),vec3(.040,.036,.038)*(.7+.9*fine0),crop)*vTint;
     tone*=1.-.25*uv.y*(.5+fine0);
     vec2 tilt=vec2(grainAt(g*.31+2.7),grainAt(g*.31+9.4))-.5;
     n=normalize(n+vec3(tilt.x,0.,tilt.y)*(.35+.9*crop)*(1.-smoothstep(1.5,7.,foot)));
   }else if(code>3.5&&code<4.5){
     // Sheet cladding: seams, rust from the fixings, one row of high lights
     // and a door to every fifth bay.
     float seamV=(1.-smoothstep(.04,.08+wideUV.x,abs(fract(uv.x/2.4+.5)-.5)*2.4))*min(1.,.5/wideUV.x);
     float seamH=(1.-smoothstep(.04,.08+wideUV.y,abs(fract(uv.y/3.+.5)-.5)*3.))*min(1.,.5/wideUV.y);
     float rust=smoothstep(.45,.80,fbm(vec2(uv.x*.7+seed,uv.y*.09)));
     tone=mix(tone,tone*vec3(.95,.62,.42),.55*rust)*(1.-.3*max(seamV,seamH))*(.78+.22*smoothstep(0.,1.8,uv.y));
     vec2 slot=vec2(fract(uv.x/2.4),uv.y),thin=vec2(wideUV.x/2.4,wideUV.y);
     float high=pane(slot,vec2(.15,4.4),vec2(.85,5.3),thin);
     float door=pane(vec2(fract(uv.x/12.),uv.y),vec2(.30,-1.),vec2(.70,4.2),vec2(wideUV.x/12.,wideUV.y))*step(hash(vec2(floor(uv.x/12.),seed+2.)),.5);
     float open=step(hash(vec2(floor(uv.x/12.),seed+5.)),.4);
     tone=mix(tone,vec3(.014,.016,.020),max(.6*high,.8*door));
     lampGlow=vec3(.42,.46,.40)*high*step(.55,hash(vec2(floor(uv.x/2.4),seed)))+vec3(.62,.36,.15)*door*open*(1.-.5*smoothstep(0.,4.2,uv.y));
   }else if(code>4.5&&code<5.5){
     float stripe=(1.-smoothstep(.08,.14+wideUV.x,abs(uv.x)))*step(.5,fract(uv.y/6.))*min(1.,.3/wideUV.x);
     tone=mix(tone*(.85+.3*grainAt(vAt.xz*.7)),vec3(.32,.30,.26),.7*stripe);
   }else if(code>5.5){
     float weld=(1.-smoothstep(.03,.07+wideUV.y,abs(fract(uv.y/2.2+.5)-.5)*2.2))*min(1.,.4/wideUV.y);
     tone*=(.84+.32*fbm(vec2(uv.x*.55+seed,uv.y*.08)))*(1.-.28*weld);
   }else if(code>0.&&code<1.5){
     float bayW=3.1+.9*hash(vec2(seed,7.));
     vec2 bay=uv/vec2(bayW,3.2),wide=wideUV/vec2(bayW,3.2),q=fract(bay),cell=floor(bay);
     float merge=smoothstep(.30,.85,max(wide.x,wide.y));
     float kind=hash(vec2(cell.x,seed+3.7)),room=hash(cell+seed*1.31),mood=hash(cell*1.7+seed+4.1);
     vec2 lo=vec2(.26,.30),hi=vec2(.74,.80);
     float share=code;
     bool street=cell.y<.5,stair=!street&&kind<.09,balcony=!street&&kind>=.09&&kind<.40;
     if(street){lo=vec2(.10,.06);hi=vec2(.90,.74);share=kind<.55?.72:0.;}
     else if(stair){lo=vec2(.37,-.2);hi=vec2(.63,1.2);share=1.;mood=.85;}
     else if(balcony){lo=vec2(.12,.18);hi=vec2(.88,.84);share=min(1.,code*1.25);}
     else if(kind>.84){lo=vec2(2.);hi=vec2(3.);share=0.;}
     float glass=pane(q,lo,hi,wide);
     float lit=step(1.-share,room);
     vec3 hue=mood<.55?vec3(1.,.58,.26):mood<.78?vec3(.62,.30,.11):mood<.93?vec3(1.,.86,.66):vec3(.55,.74,1.)*(.75+.25*sin(seconds*(2.+5.*room)+room*40.));
     // A lamp near the ceiling, and a curtain drawn part of the way across.
     float inside=(.55+.6*clamp((q.y-lo.y)/(hi.y-lo.y),0.,1.))*(q.x<lo.x+(hi.x-lo.x)*.55*hash(cell+seed+9.1)?.45:1.);
     if(stair)inside=.32;
     if(street)inside*=1.25;
     float slab=(1.-smoothstep(.02,.05+wide.y,q.y))*(1.-merge);
     float ledge=balcony?(1.-smoothstep(.13,.16+wide.y,q.y))*(1.-merge):0.;
     tone*=(.86+.28*grainAt(vec2(uv.x*.9,uv.y*.07+seed)))*(.74+.26*smoothstep(0.,2.6,uv.y))*(1.-.22*slab)*(1.+.18*ledge);
     tone=mix(tone,vec3(.012,.018,.026),.72*glass);
     lampGlow=mix(hue*lit*inside,vec3(.86,.55,.27)*share*.62,merge)*glass*.95;
   }
   vec3 light=vec3(.1,.13,.195)*(.62+.38*n.y)+portKey*max(0.,dot(n,portSun))+vWash;
   vec3 colour=tone*light+lampGlow;
   if(code>1.5&&code<2.5)colour=vTint*.9;
   vec2 away=vAt.xz-cameraPosition.xz;
   colour=mix(duskAir(away/max(.01,length(away))),colour,exp(-haze*haze*vReach*vReach));
   gl_FragColor=vec4(colour,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
`
const sparkVertex=`
 attribute vec4 glow,beat;
 attribute vec3 to;
 uniform float seconds,view,haze,portLamp[${lampCount}];
 varying vec4 vGlow;
 varying vec3 vSpread;
 void main(){
   // Beat holds lamp channel, mode, phase and rate. Modes: 0 steady,
   // 1 slow obstruction flash, 2 approach sequence, 3 road traffic, 4 flame.
   // A negative radius is lit vapour: a soft disc with no lamp at its heart.
   float t=fract(seconds*beat.w+beat.z),level=portLamp[int(beat.x+.5)];
   vec3 p=position;
   if(beat.y>5.5){
     // One of nine connected bends of a journey. Only its active point
     // lights up. A single straight chord would cross the hillside.
     float leg=t*9.-(beat.y-6.);
     p=mix(position,to,clamp(leg,0.,1.));
     level*=float(leg>=0.&&leg<1.)*smoothstep(0.,.03,t)*(1.-smoothstep(.97,1.,t));
   }else if(beat.y>3.5)level*=.62+.38*sin(seconds*11.+beat.z*40.)*sin(seconds*4.3+beat.z*17.);
   else if(beat.y>2.5){p=mix(position,to,t);level*=smoothstep(0.,.03,t)*(1.-smoothstep(.97,1.,t));}
   else if(beat.y>1.5)level*=.1+1.6*(1.-smoothstep(.03,.1,t));
   else if(beat.y>.5)level*=.04+smoothstep(0.,.1,t)*(1.-smoothstep(.34,.52,t));
   vec4 eye=modelViewMatrix*vec4(p,1.);
   float size=abs(glow.w)*projectionMatrix[1][1]*view/max(.1,-eye.z);
   // Air between the eye and a lamp spreads part of its light into a halo.
   float fogged=1.-exp(-haze*haze*eye.z*eye.z),spread=1.+1.6*fogged;
   gl_Position=projectionMatrix*eye;
   gl_PointSize=clamp(size*spread,1.6,60.);
   float through=exp(-.24*haze*haze*eye.z*eye.z);
   vGlow=vec4(glow.rgb,level*through*min(1.,size*size/2.56));
   vSpread=vec3(spread*spread,fogged,step(glow.w,0.));
 }
`
const sparkFragment=`
 varying vec4 vGlow;
 varying vec3 vSpread;
 void main(){
   vec2 q=2.*gl_PointCoord-1.;
   float r=dot(q,q);
   if(r>1.||vGlow.a<.002)discard;
   float r0=r*vSpread.x;
   float core=exp(-9.*r0)+.24*exp(-2.4*r0)*max(0.,1.-r0)+.16*vSpread.y*exp(-3.2*r)*(1.-r);
   core=mix(core,.22*(1.-r)*(1.-r),vSpread.z);
   gl_FragColor=vec4(mix(vGlow.rgb,vec3(1.),.55*exp(-18.*r0)*(1.-vSpread.z)),min(1.,core*vGlow.a));
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
`
const colour=new T.Color()
function masonry(){
 const pos=[],nor=[],tint=[],front=[],wash=[],index=[],frame=new T.Matrix4(),p=new T.Vector3(),n=new T.Vector3()
 let rgb=[1,1,1],seed=0,shine=[0,0,0]
 const kit={
   at(x,y,z,turn=0){frame.makeRotationY(turn).setPosition(x,y,z);return kit},
   paint(hex,id=0){colour.set(hex);rgb=[colour.r,colour.g,colour.b];seed=id;return kit},
   tone(r,g,b,id=0){rgb=[r,g,b];seed=id;return kit},
   // Lamplight at the foot of whatever is built next. It fades up the wall.
   lit(r=0,g=0,b=0){shine=[r,g,b];return kit},
   vertex(x,y,z,a,b,c,u=0,v=0,lit=0,glow=0){
     p.set(x,y,z).applyMatrix4(frame);n.set(a,b,c).transformDirection(frame)
     pos.push(p.x,p.y,p.z);nor.push(n.x,n.y,n.z);tint.push(...rgb);front.push(u,v,seed,lit)
     wash.push(shine[0]*glow,shine[1]*glow,shine[2]*glow)
     return pos.length/3-1
   },
   quad(a,b,c,d){index.push(a,b,c,a,c,d);return kit},
   // A block standing on y0. Its sides can carry windows, cladding or plate.
   block(x,y0,z,w,h,d,lit=0){
     const u=w/2,v=d/2,g=Math.max(0,1-h/10)
     for(const [ax,az,bx,bz,nx,nz,l] of [[-u,v,u,v,0,1,w],[u,v,u,-v,1,0,d],[u,-v,-u,-v,0,-1,w],[-u,-v,-u,v,-1,0,d]]){
       kit.quad(kit.vertex(x+ax,y0,z+az,nx,0,nz,0,0,lit,1),kit.vertex(x+bx,y0,z+bz,nx,0,nz,l,0,lit,1),
         kit.vertex(x+bx,y0+h,z+bz,nx,0,nz,l,h,lit,g),kit.vertex(x+ax,y0+h,z+az,nx,0,nz,0,h,lit,g))
     }
     return kit.quad(kit.vertex(x-u,y0+h,z+v,0,1,0),kit.vertex(x+u,y0+h,z+v,0,1,0),kit.vertex(x+u,y0+h,z-v,0,1,0),kit.vertex(x-u,y0+h,z-v,0,1,0))
   },
   // The harbour builds in vaults and drums. Both read from a long way off.
   vault(x,y0,z,w,rise,d,seg=8){
     const ring=i=>{const a=Math.PI*i/seg;return [Math.cos(a),Math.sin(a)]}
     for(let i=0;i<seg;i++){
       const [c,s]=ring(i),[e,f]=ring(i+1),u=w/2,v=d/2
       kit.quad(kit.vertex(x+u,y0+s*rise,z+c*v,0,s,c),kit.vertex(x+u,y0+f*rise,z+e*v,0,f,e),kit.vertex(x-u,y0+f*rise,z+e*v,0,f,e),kit.vertex(x-u,y0+s*rise,z+c*v,0,s,c))
       for(const q of [1,-1]){
         const a=kit.vertex(x+u*q,y0,z,q,0,0),b=kit.vertex(x+u*q,y0+s*rise,z+c*v,q,0,0),g=kit.vertex(x+u*q,y0+f*rise,z+e*v,q,0,0)
         if(q>0)index.push(a,g,b)
         else index.push(a,b,g)
       }
     }
     return kit
   },
   drum(x,y0,z,r,h,lit=0,top=r,seg=14){
     const g=Math.max(0,1-h/10)
     for(let i=0;i<seg;i++){
       const a=2*Math.PI*i/seg,b=2*Math.PI*(i+1)/seg,c=Math.cos(a),s=Math.sin(a),e=Math.cos(b),f=Math.sin(b),l=2*Math.PI*r/seg
       kit.quad(kit.vertex(x+r*c,y0,z+r*s,c,0,s,i*l,0,lit,1),kit.vertex(x+top*c,y0+h,z+top*s,c,0,s,i*l,h,lit,g),
         kit.vertex(x+top*e,y0+h,z+top*f,e,0,f,i*l+l,h,lit,g),kit.vertex(x+r*e,y0,z+r*f,e,0,f,i*l+l,0,lit,1))
       index.push(kit.vertex(x,y0+h,z,0,1,0),kit.vertex(x+top*e,y0+h,z+top*f,0,1,0),kit.vertex(x+top*c,y0+h,z+top*s,0,1,0))
     }
     return kit
   },
   bar(a,b,r){
     const d=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize(),u=new T.Vector3(0,Math.abs(d.y)>.9?0:1,Math.abs(d.y)>.9?1:0).cross(d).normalize(),v=new T.Vector3().crossVectors(d,u)
     const ring=q=>[0,1,2,3].map(i=>{
       const c=[1,0,-1,0][i],s=[0,1,0,-1][i],x=u.x*c+v.x*s,y=u.y*c+v.y*s,z=u.z*c+v.z*s
       return kit.vertex(q[0]+r*x,q[1]+r*y,q[2]+r*z,x,y,z)
     })
     const A=ring(a),B=ring(b)
     for(let i=0;i<4;i++){const j=(i+1)%4;kit.quad(A[i],A[j],B[j],B[i])}
     return kit
   },
   // A road laid over the ground from its centre line.
   ribbon(points,half){
     let edge,run=0
     points.forEach((q,i)=>{
       const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],l=Math.hypot(b.x-a.x,b.z-a.z)||1,u=(b.z-a.z)/l*half,v=-(b.x-a.x)/l*half
       if(i)run+=Math.hypot(q.x-points[i-1].x,q.z-points[i-1].z)
       const next=[kit.vertex(q.x+u,q.y,q.z+v,0,1,0,half,run,5,1),kit.vertex(q.x-u,q.y,q.z-v,0,1,0,-half,run,5,1)]
       // Bank the edges into the ground, including where a switchback
       // crosses the cut for a lower bench.
       for(const side of [1,-1]){
         const x=side*u/half,z=side*v/half
         next.push(kit.vertex(q.x+side*u,q.y,q.z+side*v,x,0,z))
         next.push(kit.vertex(q.x+side*u+x*.7,-.6,q.z+side*v+z*.7,x,0,z))
       }
       if(edge)kit.quad(edge[0],edge[1],next[1],next[0])
         .quad(edge[2],next[2],next[3],edge[3]).quad(edge[4],edge[5],next[5],next[4])
       if(i===0||i===points.length-1){
         const sign=i===0?-1:1,nx=-v*sign/half,nz=u*sign/half
         const end=(side,depth)=>kit.vertex(q.x+side*(u+.7*depth*u/half),depth?-.6:q.y,q.z+side*(v+.7*depth*v/half),nx,0,nz)
         kit.quad(end(sign,0),end(-sign,0),end(-sign,1),end(sign,1))
       }
       edge=next
     })
     return kit
   },
   build(){
     const g=new T.BufferGeometry()
     g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
     g.setAttribute('normal',new T.Float32BufferAttribute(nor,3))
     g.setAttribute('tint',new T.Float32BufferAttribute(tint,3))
     g.setAttribute('wash',new T.Float32BufferAttribute(wash,3))
     g.setAttribute('front',new T.Float32BufferAttribute(front,4))
     g.setIndex(new T.BufferAttribute(pos.length/3>65535?new Uint32Array(index):new Uint16Array(index),1))
     return g
   }
 }
 return kit
}
export function sparks(){
 const pos=[],to=[],glow=[],beat=[]
 const list={
   // Radius in metres. Traffic supplies an end point and a rate.
   add(x,y,z,hex,size,{channel=lamp.steady,mode=0,phase=0,rate=0,end}={}){
     colour.set(hex)
     pos.push(x,y,z);to.push(...(end||[x,y,z]));glow.push(colour.r,colour.g,colour.b,size);beat.push(channel,mode,phase,rate)
     return list
   },
   build(){
     const g=new T.BufferGeometry()
     g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('to',new T.Float32BufferAttribute(to,3))
     g.setAttribute('glow',new T.Float32BufferAttribute(glow,4));g.setAttribute('beat',new T.Float32BufferAttribute(beat,4))
     return g
   }
 }
 return list
}

// Rim of the old caldera. It rises outside the working port as stepped flow
// fronts, cut by ravines that run down towards the basin. Left and right of
// the town it falls away to low hummocks with two cinder mounds to port.
const unit=v=>Math.min(1,Math.max(0,v)),ease=v=>{v=unit(v);return v*v*(3-2*v)}
const lattice=(i,j)=>{let n=Math.imul(i,374761393)+Math.imul(j,668265263)|0;n=Math.imul(n^n>>>13,1274126177);return ((n^n>>>16)>>>0)/4294967296}
function field(x,z){
 const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j,a=u*u*(3-2*u),b=v*v*(3-2*v)
 return (lattice(i,j)*(1-a)+lattice(i+1,j)*a)*(1-b)+(lattice(i,j+1)*(1-a)+lattice(i+1,j+1)*a)*b
}
const hill=(t,c,w)=>Math.exp(-(((t-c)/w)**2))
const rise=t=>35*hill(t,1.2,.31)+13*hill(t,.64,.17)+11*hill(t,1.83,.2)+6*hill(t,-1.5,.5)+4*hill(t,2.9,.4)+8*hill(t,-.75,.14)+7*hill(t,-2.3,.16)+2.4
const swell=(t,r)=>.5+.5*Math.sin(t*23+r*.031)*Math.sin(t*9.3-r*.047+1.3)
const mass=(t,r)=>rise(t)*ease((r-206)/112)*(.8+.34*swell(t,r))*(1-.45*ease((r-334)/40))
const ravine=(t,r)=>{const g=1-Math.abs(2*field(t*14+3.1,r*.012)-1);return g*g}
function raw(t,r,x,z){
 const m=mass(t,r),s=m/5.5,stepped=.55*m+.45*5.5*(Math.floor(s)+ease((s%1-.5)/.5))
 return stepped*(1-.24*ravine(t,r))+((field(x*.11,z*.11)-.5)*2.6+(field(x*.31+9,z*.31)-.5)*.9)*ease((r-206)/30)
}
const polar=(t,r)=>[r*Math.sin(t),40+r*Math.cos(t)]
// Viaduct line, clear of the perimeter by at least twenty-five metres.
const rail={x:78,z:-130,u:.1228,v:.9924,length:350,height:8.6}
const railAt=s=>[rail.x+rail.u*s,rail.z+rail.v*s]
const WALLS=[0x77786f,0x5f6c69,0x837a6b,0x8a7d6d,0x6d6a72,0x7b8178],ROOFS=[0x4d4a48,0x5a4a40,0x2f5751,0x3f4a4c]

export function makeCity(group,finish,list){
 // The town mixes air before tone mapping. Use the linear dusk colour
 // and the same sun as the apron, including on the bridge feeds.
 const w=worlds.berth,kit=masonry(),random=sequence(0x51a09e)
 const uniforms={mist:{value:new T.Color().fromArray(w.fog)},haze:finish.haze,seconds:{value:0},
   portSun:{value:w.sun},portKey:{value:new T.Color().fromArray(w.key).multiplyScalar(.5)}}

 // Streets follow four benches. Every lot and every length of street is cut
 // level into the slope before the ground is meshed, so nothing floats.
 // The relay road serves the lowest bench and crosses the others, so each
 // street stops short of it.
 const benches=[{r:232,a:.66,b:1.43,tall:1,skip:[],lane:null},{r:261,a:.80,b:1.47,tall:.8,skip:[[1.23,1.35]],lane:[.78,1.35]},
   {r:288,a:.94,b:1.43,tall:.6,skip:[[1.14,1.33]],lane:[.92,1.19]},{r:313,a:1,b:1.42,tall:.45,skip:[[1.13,1.30]],lane:[.98,1.12]}]
 const lots=[],pads=[],pools=[],streets=[]
 let towers=0
 for(const {r,a,b,tall,skip,lane} of benches){
   let t=a
   while(t<b){
     const heart=Math.exp(-(((t-1.13)/.3)**2)),pick=random()
     const kind=pick<.05*heart&&towers<3?'tower':pick<.28+.34*heart?'slab':'terrace'
     const wide=kind==='tower'?13:kind==='slab'?24+16*random():9+6*random(),dt=wide/r,centre=t+dt/2
     const gap=skip.find(([from,to])=>centre+dt/2>from&&centre-dt/2<to)
     if(gap){t=gap[1];continue}
     if(centre+dt/2>b)break
     if(kind==='tower')towers++
     const floors=kind==='tower'?8+Math.floor(3*random()):kind==='slab'?Math.max(3,Math.round((3+3*random())*(.55+.45*tall)+heart)):2+Math.floor(2*random())
     const [x,z]=polar(centre,r),level=raw(centre,r,x,z)
     lots.push({t:centre,r,x,z,wide,floors,kind,level,id:lots.length})
     pads.push([centre,r,wide/2+2,7,level])
     t+=dt+(random()<.12?12:3+4*random())/r
   }
   if(!lane)continue
   const line=[]
   for(let s=lane[0];s<=lane[1];s+=8/r){
     pads.push([s,r-11,5,3.4,mass(s,r-11)*.97])
     line.push([s,r-11])
   }
   streets.push(line)
 }
 const ground=(x,z)=>{
   const r=Math.hypot(x,z-40)
   if(r<=206)return 0
   const t=Math.atan2(x,z-40)
   let h=raw(t,r,x,z)
   for(const [pt,pr,hu,hv,level] of pads){
     const s=Math.hypot(Math.max(0,Math.abs(t-pt)*pr-hu),Math.max(0,Math.abs(r-pr)-hv))
     if(s<7)h+=(level-h)*(1-ease(s/7))
   }
   for(const y of yards){
     const s=Math.max(Math.abs(x-y.x)-y.w-6,Math.abs(z-y.z)-y.d-6)
     if(s<16)h*=ease(s/16)
   }
   return Math.max(0,h)
 }
 const glowAt=(x,z)=>{
   let r=0,g=0,b=0
   for(const [px,pz,rad,cr,cg,cb] of pools){
     const d=((x-px)**2+(z-pz)**2)/(rad*rad)
     if(d<6){const k=Math.exp(-d);r+=cr*k;g+=cg*k;b+=cb*k}
   }
   return [r,g,b]
 }
 const WARM=[.105,.066,.032]

 // One road from the gate. It switches back twice before the mast.
 const gate=[74,106],way=[[...gate],[96,126],[128,139],...[[.83,202],[.94,214],[1.07,218],[1.24,219],[1.41,219],[1.58,238],[1.5,250],[1.36,247],[1.212,269],[1.226,275],[1.267,281],[1.24,291]].map(v=>polar(...v))]
 const curve=new T.CatmullRomCurve3(way.map(([x,z])=>new T.Vector3(x,0,z))).getSpacedPoints(72)
 curve.forEach((p,i)=>{
   p.y=ground(p.x,p.z)+.34
   if(i%3===1)pools.push([p.x,p.z,11,...WARM])
 })
 const lanes=streets.map(line=>line.map(([t,r])=>{const [x,z]=polar(t,r);return new T.Vector3(x,ground(x,z)+.45,z)}))
 for(const lane of lanes)lane.forEach((p,i)=>{if(i%3===1)pools.push([p.x,p.z,10,...WARM])})
 {const [x,z]=polar(1.13,186);pools.push([x,z,30,.12,.085,.05])}

 // Grade each road as a continuous run. Sampled scree alone would make
 // abrupt ridges at lot edges and reverse the grade between street lamps.
 const roads=[curve,...lanes]
 for(const lane of roads){
   for(let pass=0;pass<3;pass++){
     const h=lane.map(p=>p.y)
     for(let i=1;i<lane.length-1;i++)lane[i].y=(h[i-1]+2*h[i]+h[i+1])*.25
   }
   for(let pass=0;pass<18;pass++)for(const step of [1,-1]){
     for(let i=step===1?1:lane.length-2;i>=0&&i<lane.length;i+=step){
       const a=lane[i-step],b=lane[i]
       const delta=.5*Math.max(0,b.y-a.y-.16*Math.hypot(b.x-a.x,b.z-a.z))
       a.y+=delta;b.y-=delta
     }
   }
   for(const step of [1,-1]){
     for(let i=step===1?1:lane.length-2;i>=0&&i<lane.length;i+=step){
       const a=lane[i-step],b=lane[i]
       b.y=Math.min(b.y,a.y+.18*Math.hypot(b.x-a.x,b.z-a.z))
     }
   }
 }
 // Bench cuts extend past the footprint. A corner of the coarse terrain
 // mesh can otherwise poke up through the near lane or into a window.
 const cut=(x,z)=>{
   let h=ground(x,z)
   if(x<130||x>335||z<14||z>257)return h
   for(const lot of lots){
     const dx=x-lot.x,dz=z-lot.z
     if(Math.abs(dx)>38||Math.abs(dz)>38)continue
     const s=Math.sin(lot.t),c=Math.cos(lot.t)
     const d=Math.max(Math.abs(c*dx-s*dz)-lot.wide/2,Math.abs(s*dx+c*dz)-(lot.kind==='tower'?6.5:5))
     h=Math.min(h,lot.level-.25+Math.max(0,d-3.7)*.7)
   }
   for(const lane of roads)for(let i=1;i<lane.length;i++){
     const a=lane[i-1],b=lane[i],dx=x-a.x,dz=z-a.z
     if(Math.abs(dx)>24||Math.abs(dz)>24)continue
     const u=b.x-a.x,v=b.z-a.z,k=unit((dx*u+dz*v)/(u*u+v*v))
     const d=Math.hypot(dx-u*k,dz-v*k)
     h=Math.min(h,a.y+(b.y-a.y)*k-.65+Math.max(0,d-6.6)*.72)
   }
   return Math.max(0,h)
 }

 // Terrain. Level ground is carried well under the plain and comes up
 // through it at a clean line, so the two surfaces never share a depth.
 const around=264,out=[206,212,219,227,236,245,254,263,272,281,290,299,308,318,329,341,354,364,372]
 const sunk=h=>h>1.2?h:h-1.2*(1-ease(h/1.2))
 kit.at(0,0,0)
 let previous
 for(let i=0;i<=around;i++){
   const t=i===around?-Math.PI:-Math.PI+2*Math.PI*i/around,row=out.map(r=>{
     const [x,z]=polar(t,r),e=2,high=(u,v)=>r>=372?-1.5:sunk(cut(u,v))
     const n=new T.Vector3(high(x-e,z)-high(x+e,z),2*e,high(x,z-e)-high(x,z+e)).normalize()
     const m=.85+.3*field(x*.02,z*.02)
     kit.tone(m,m*.98,m*.96).lit(...glowAt(x,z))
     return kit.vertex(x,high(x,z),z,n.x,n.y,n.z,unit((1-n.y)*3+field(x*.07,z*.07)-.5),r>206?ravine(t,r):0,3,1)
   })
   if(previous)for(let j=1;j<row.length;j++)kit.quad(previous[j-1],previous[j],row[j],row[j-1])
   previous=row
 }

 // Housing. Terraces of two and three floors, longer blocks with a stair
 // drum, and three towers near the hall. Each stands on a plinth behind a
 // retaining wall and faces the port.
 for(const {t,x,z,wide,floors,kind,level,id} of lots){
   const h=floors*3.2,deep=kind==='tower'?13:10,share=kind==='tower'?.5:.3+.3*random()
   kit.at(x,level,z,t+Math.PI).lit().paint(0x4f4c4a).block(0,-level-.5,0,wide+.8,level+.7,deep+.8).paint(0x5c564f).block(0,-level-.5,deep/2+2.6,wide+3,level+.8,.9)
   kit.lit(.14,.088,.042).paint(WALLS[Math.floor(random()*WALLS.length)],id*7.3+1).block(0,.2,0,wide,h,deep,share)
   kit.lit().paint(ROOFS[Math.floor(random()*ROOFS.length)])
   if(kind==='tower'){
     kit.block(0,h+.2,0,wide-3,2.4,deep-3).paint(0x7d8483).bar([2,h+2.6,1],[2,h+9,1],.14)
     list.add(x,level+h+9.6,z,0xff3322,1.1,{mode:1,phase:random(),rate:.5})
   }else{
     kit.vault(0,h+.2,0,wide,1.5+.8*random(),deep).paint(0x565b5c).block(wide*(random()*.6-.3),h+1.2,-1,2.6,1.6+random(),2.4)
     if(kind==='slab'){
       kit.lit(.14,.088,.042).paint(0x2f5751,id*3.1+50).drum((id%2?1:-1)*(wide/2+2.1),.2,2.4,3.3,h+4.5,.66)
       if(id%3===0)kit.lit().paint(0x6c736f).drum(-wide*.22,h+1.4,0,1.5,2.2).drum(-wide*.22+3.6,h+1.4,0,1.5,2.2)
     }
   }
   if(id%2===0){
     const s=Math.sin(t),c=Math.cos(t),off=wide*(random()*.6-.3)
     list.add(x-s*(deep/2+.5)-c*off,level+2.8,z-c*(deep/2+.5)+s*off,0xffc079,.5)
   }
 }
 // The public hall spends its money on glass. The water drum marks its end.
 {
   const [x,z]=polar(1.13,194);kit.at(x,0,z,1.13+Math.PI).lit(.17,.12,.07)
   kit.paint(0x77786f,91).block(0,0,0,74,1.1,15).paint(0x3c5f59,92).block(0,1.1,0,71,6.4,12,.97).lit().paint(0x8b8a7f).vault(0,7.5,0,76,3.3,16,10)
   for(let i=-5;i<=5;i++)kit.paint(0x2f5751).block(i*7,1.1,6.5,.7,6.6,.9)
   kit.paint(0x8a8a80).drum(48,0,-4,.9,17).drum(48,17,-4,3,2,0,5.6).paint(0x8a8a80,7).drum(48,19,-4,5.6,5,6).paint(0x2f5751).drum(48,21,-4,5.72,1.3)
 }

 // Viaduct, tapered piers and a low parapet.
 const turn=Math.atan2(rail.u,rail.v)
 {
   const [mx,mz]=railAt(rail.length/2)
   kit.at(mx,rail.height,mz,turn).paint(0x6f7371).block(0,-1.1,0,5.2,.9,rail.length+32).paint(0x868982).block(-2.5,-.2,0,.22,.95,rail.length+32).block(2.5,-.2,0,.22,.95,rail.length+32)
   kit.paint(0x40484a).block(0,-.2,0,1.3,.34,rail.length+32)
   for(let s=-11;s<rail.length+16;s+=25){
     const [x,z]=railAt(s)
     kit.at(x,0,z,turn).paint(0x6a6e6c).drum(0,0,0,1.15,5.9,0,.92,10).drum(0,5.9,0,.92,1.6,0,2.35,10)
   }
 }
 // A three-legged relay mast with real ties. Its base is on the crest bench.
 const [tx,tz]=polar(1.2,296),ty=ground(tx,tz)-1
 kit.at(tx,ty,tz).paint(0x7d8483)
 const leg=(i,y)=>{const a=i*Math.PI*2/3+.4,r=3.7-2.9*y/35;return [r*Math.cos(a),y,r*Math.sin(a)]}
 // The three legs stand above different cuts. Carry their footings
 // through the slope to the plain so every pad seats on solid ground.
 for(let i=0;i<3;i++){
   const [x,,z]=leg(i,0)
   kit.drum(x,-ty-.5,z,.82,ty+.6,0,.57,8)
 }
 for(let i=0;i<3;i++)for(let y=0;y<35;y+=5){
   kit.bar(leg(i,y),leg(i,y+5),.24).bar(leg(i,y+5),leg((i+1)%3,y+5),.13).bar(leg(i,y),leg((i+1)%3,y+5),.11)
 }
 kit.bar([0,35,0],[0,43,0],.15).paint(0xa7aaa2).drum(1.2,23,0,1.6,.7).drum(-1,29,.8,1.2,.6).paint(0x5f6c69,120).block(8,-1,2,8,5,6,.6)

 // Road hierarchy: the tarred relay road with tall lamps and traffic, bench
 // streets with low warm lamps, and the loop road with sodium lanterns.
 kit.at(0,0,0).lit(...WARM).paint(0x35383a).ribbon(curve,3.1)
 curve.forEach((p,i)=>{
   const a=curve[Math.max(0,i-1)],b=curve[Math.min(72,i+1)],l=Math.hypot(b.x-a.x,b.z-a.z)||1,u=(b.z-a.z)/l*3.1,v=-(b.x-a.x)/l*3.1
   if(i%3===1)list.add(p.x+u*1.25,p.y+6.4,p.z+v*1.25,0xffb066,1.05)
 })
 for(let i=0;i<curve.length-9;i+=9){
   const outward=i%18===0,phase=random()
   for(let j=0;j<9;j++){
     const s=i+(outward?j:9-j),a=curve[s],b=curve[s+(outward?1:-1)]
     list.add(a.x,a.y+.8,a.z,outward?0xff3a24:0xfff0d2,outward?.42:.68,
       {mode:6+j,phase,rate:outward?.034:.031,end:[b.x,b.y+.8,b.z]})
   }
 }
 kit.paint(0x3d3b3a)
 for(const lane of lanes){
   kit.ribbon(lane,2.4)
   lane.forEach((p,i)=>{if(i%3===1)list.add(p.x,p.y+4.6,p.z,0xffbe7c,.7)})
 }
 kit.lit().paint(0x6a6e6c)
 for(const [x,z] of loopLamps()){
   kit.bar([x,0,z],[x,7.4,z],.16)
   list.add(x,7.6,z,0xffb066,1.05)
 }
 {
   const {x,z,hx,hz,r}=loop,far=hz-r,wide=hx-r
   for(const [a,b,hex,size,rate] of [[[x+hx-1.6,z-far],[x+hx-1.6,z+far],0xff3a24,.42,.026],[[x+hx+1.6,z+far],[x+hx+1.6,z-far],0xfff0d2,.68,.03],
     [[x-hx+1.6,z+far],[x-hx+1.6,z-far],0xff3a24,.42,.022],[[x+wide,z+hz-1.6],[x-wide,z+hz-1.6],0xfff0d2,.68,.036],[[x-wide,z-hz+1.6],[x+wide,z-hz+1.6],0xff3a24,.42,.033]]){
     list.add(a[0],.9,a[1],hex,size,{mode:3,phase:random(),rate,end:[b[0],.9,b[1]]})
   }
 }
 list.add(tx,ty+43.4,tz,0xff3322,1.5,{mode:1,rate:.5}).add(tx,ty+22,tz,0xff3322,.95,{mode:1,phase:.5,rate:.5})
 for(let i=-4;i<=4;i++){const [x,z]=polar(1.13,186);list.add(x+i*8*Math.cos(1.13),3.1,z-i*8*Math.sin(1.13),0xffd29a,.8)}
 industry(kit,list,random,ground)

 const material=new T.ShaderMaterial({vertexShader:townVertex,fragmentShader:townFragment,uniforms})
 const town=new T.Mesh(kit.build(),material)
 town.name='Caldera rim and town'
 // Two rounded cars, 31 m in all, with one continuous window line.
 const cars=masonry()
 for(const z of [-7.9,7.9])cars.at(0,0,z).paint(0xa9a798,z+20).block(0,.5,0,2.5,1.1,14.8).paint(0xe0b275).block(0,1.6,0,2.46,1.05,14.5,2).paint(0xa9a798).block(0,2.65,0,2.5,.5,14.8).block(0,3.15,0,2,.2,14)
 for(const z of [-13,-3,3,13])cars.at(0,0,z).paint(0x40484a).block(0,.02,0,1.16,.48,2.7)
 const tram=new T.Mesh(cars.build(),material)
 tram.name='Rim tram';tram.rotation.y=turn;tram.visible=false
 for(const o of [town,tram]){o.raycast=()=>{};group.add(o)}
 return {
   material,uniforms,
   update(time){
     uniforms.seconds.value=time
     // A crossing takes 27 seconds and comes round every 84.
     const t=time%84,s=t*13
     tram.visible=s<rail.length
     if(tram.visible)tram.position.set(rail.x+rail.u*s,rail.height+.12,rail.z+rail.v*s)
   },
   dispose(){town.geometry.dispose();tram.geometry.dispose();material.dispose()}
 }
}

// Six yards on the loop road. Each has its own trade, its own lamps and its
// own outline against the dusk, and all of them stand outside the fence.
function industry(kit,list,random,ground){
 const at=id=>yards.find(y=>y.id===id)
 const FLOOD=0xeaf2ff,SODIUM=0xffb066,RED=0xff3322,VAPOUR=0x8a7a70
 const mast=(x,z,h=15)=>{
   kit.at(0,0,0).lit().paint(0x6a6e6c).bar([x,0,z],[x,h,z],.2).bar([x-1.2,h,z],[x+1.2,h,z],.14)
   list.add(x,h+.3,z,FLOOD,1.5)
 }
 // Long axis first. A quarter turn lays the shed along z.
 const shed=(x,z,long,wide,h,turn,id,hex=0x6f7672)=>{
   kit.at(x,0,z,turn).lit(.13,.09,.05).paint(hex,id).block(0,0,0,long,h,wide,4).lit().paint(0x4a4f50).vault(0,h,0,long,wide*.2,wide)
 }
 const tank=(x,z,r,h,id,hex=0x8a8d86)=>{
   kit.at(0,0,0).lit(.1,.07,.04).paint(hex,id).drum(x,0,z,r,h,6,r,16).lit().paint(0x5d6263).drum(x,h,z,r,r*.16,0,r*.25,16)
 }
 const stack=(x,z,h,r,flash)=>{
   kit.at(0,0,0).lit(.08,.055,.03).paint(0x7a746c,x).drum(x,0,z,r,h,6,r*.62,12)
   list.add(x,h+.8,z,RED,1.3,{mode:1,phase:flash,rate:.5}).add(x,h*.55,z+r,RED,.8,{mode:1,phase:flash+.5,rate:.5})
 }

 // Freight: three transit sheds, boxes stacked at both ends and a gantry.
 {
   const {x,z}=at('freight'),BOX=[0x8c4a32,0x2f5751,0xa7843a,0x6a6e6c,0x7b3f35]
   for(const [dx,id] of [[-14,1],[1,2],[15,3]]){
     shed(x+dx,z-6,58,11.5,7.5+id*.6,Math.PI/2,id*13.7)
     list.add(x+dx,6,z+23.7,SODIUM,.8)
   }
   for(let i=0;i<14;i++){
     const bx=x-18+(i%7)*6,bz=i<7?z+41:z-35,high=1+Math.floor(random()*3)
     for(let k=0;k<high;k++){
       kit.at(bx,k*2.6,bz).lit(...(k?[0,0,0]:[.1,.07,.04])).paint(BOX[Math.floor(random()*BOX.length)]).block(0,0,0,2.5,2.6,12.2)
     }
   }
   kit.at(0,0,0).lit().paint(0xb08a2e)
   for(const s of [-1,1])kit.bar([x+s*21,0,z+35],[x+s*21,14,z+38],.35).bar([x+s*21,0,z+47],[x+s*21,14,z+44],.35)
   kit.bar([x-23,14,z+41],[x+23,14,z+41],.7).paint(0x2f3436).block(x+6,11,z+41,3,2.6,3)
   list.add(x+6,10.6,z+41,FLOOD,1.2).add(x-21,14.8,z+41,RED,.8,{mode:1,phase:.2,rate:.5})
   mast(x-22,z-42);mast(x+22,z+53);mast(x+22,z-20,13)
 }
 // Steam works: two cooling towers, a turbine hall and three wells up the
 // slope, each piped back over the ground.
 {
   const {x,z}=at('steam')
   for(const dx of [-22,-4]){
     kit.at(0,0,0).lit(.07,.08,.09).paint(0x8d8f8a,dx).drum(x+dx,0,z+2,8,14,6,5.2,18).drum(x+dx,14,z+2,5.2,6,6,5.9,18)
     for(let k=0;k<3;k++)list.add(x+dx+1.5*k,23+5*k,z+2-k,VAPOUR,-(9+3*k))
   }
   shed(x+18,z+4,26,12,9,0,77)
   tank(x+6,z-10,2.2,7,5);tank(x+12,z-10,2.2,7,6)
   for(const [t,r] of [[.5,250],[.64,264],[.75,252]]){
     const [wx,wz]=polar(t,r),wy=ground(wx,wz),mx=(wx+x+8)/2,mz=(wz+z+10)/2,my=ground(mx,mz)+1.2
     kit.at(0,0,0).lit().paint(0xa9aca4).bar([x+8,1.4,z+10],[mx,my,mz],.45).bar([mx,my,mz],[wx,wy+1.2,wz],.45)
     kit.paint(0x7a746c,t).drum(wx,wy-.5,wz,1.6,3.4,6).paint(0x5d6263).bar([wx,wy+2.9,wz],[wx,wy+6,wz],.3)
     list.add(wx,wy+4,wz,SODIUM,.7).add(wx+1,wy+9,wz,VAPOUR,-7)
   }
   list.add(x+18,7,z+10.3,FLOOD,.9).add(x+6,8,z-10,SODIUM,.6)
   mast(x-31,z-16);mast(x+31,z+16)
 }
 // Tank farm: six shells in two ranks, a pipe rack and the pump house.
 {
   const {x,z}=at('tanks')
   for(let i=0;i<6;i++){
     const ax=x-10+(i%2)*20,az=z-20+Math.floor(i/2)*20,h=8+2*(i%3)
     tank(ax,az,7.2,h,i*3.3,i%3?0x8a8d86:0x9a9384)
     list.add(ax+7.4,h+.6,az,SODIUM,.6)
   }
   kit.at(0,0,0).lit().paint(0x8f9290)
   for(const y of [5,5.7])kit.bar([x+21,y,z-28],[x+21,y,z+28],.28)
   for(let k=-28;k<=28;k+=14)kit.bar([x+21,0,z+k],[x+21,5.7,z+k],.22)
   kit.lit(.1,.07,.04).paint(0x6c736f,31).block(x+16,0,z+27,6,3.6,5,.5)
   mast(x-20,z-28);mast(x+19,z+30)
 }
 // Ash works: crusher house, inclined belts, three silos and the stockpiles.
 {
   const {x,z}=at('works')
   kit.at(x-6,0,z-14).lit(.12,.085,.045).paint(0x71695f,41).block(0,0,0,13,15,11,4).lit().paint(0x4a4f50).block(0,15,0,8,3,7)
   kit.at(0,0,0)
   for(let i=0;i<3;i++){
     kit.lit(.1,.07,.04).paint(0x8f8a7e,i+1).drum(x+10,0,z-22+i*9.5,4.2,17,6,4.2,14).lit().paint(0x5d6263).drum(x+10,17,z-22+i*9.5,4.2,2.4,0,.6,14)
   }
   kit.paint(0x5f6466).bar([x-14,1.5,z+22],[x-6,15.5,z-9],.8).bar([x-1,15,z-14],[x+10,19.8,z-13],.7).bar([x-10,0,z+6.5],[x-10,8.4,z+6.5],.25)
   for(const [dx,dz,r,h] of [[-12,22,10,6.5],[6,20,8,5],[-2,8,5,3.2]])kit.paint(0x4a4038).drum(x+dx,0,z+dz,r,h,0,.3,14)
   list.add(x-6,18.6,z-14,RED,.9,{mode:1,phase:.7,rate:.5}).add(x-6,6,z-8.2,SODIUM,.8).add(x+10,20,z-12.5,SODIUM,.7)
   mast(x-21,z+30);mast(x+21,z-30)
 }
 // Foundry: one long hall with roof monitors, two stacks and the light of
 // the furnace through its doors.
 {
   const {x,z}=at('foundry')
   shed(x-6,z+2,40,17,13,0,55,0x6a625c)
   kit.at(x-6,0,z+2).lit().paint(0x4a4f50)
   for(let i=-1;i<=1;i++)kit.block(i*12,15.6,0,7,2.2,5)
   stack(x+22,z-6,38,2.3,.2);stack(x+15,z+10,22,1.6,.6)
   kit.at(0,0,0).lit().paint(0x3a3432).drum(x-24,0,z-12,7,4.5,0,.4,12)
   list.add(x-6,3,z+11.2,0xff7a2a,2.6,{mode:4,phase:.3}).add(x-14,3,z+11.2,0xff9a3c,1.4,{mode:4,phase:.7}).add(x+22,40.5,z-6,VAPOUR,-8)
   mast(x-28,z+17);mast(x+27,z+18,13)
 }
 // Ground station: three dishes, a lattice mast, the watch room and the
 // pylons that carry its feed round to the freight yard.
 {
   const {x,z}=at('station')
   for(const [dx,dz,s] of [[-16,2,1.25],[-3,-4,1],[9,3,.8]]){
     kit.at(0,0,0).lit(.06,.075,.09).paint(0x8f9290).drum(x+dx,0,z+dz,1.1*s,4.2*s,0,.8*s,10).lit().paint(0xc9c9c0).drum(x+dx,4.2*s,z+dz,.7*s,1.9*s,0,4.4*s,16)
   }
   kit.at(x+19,0,z-4).paint(0x7d8483)
   for(let i=0;i<3;i++){const a=i*2.094;kit.bar([2.2*Math.cos(a),0,2.2*Math.sin(a)],[.4*Math.cos(a),26,.4*Math.sin(a)],.2)}
   kit.bar([0,26,0],[0,31,0],.12)
   list.add(x+19,31.4,z-4,RED,1.2,{mode:1,phase:.35,rate:.5})
   kit.at(x+14,0,z+8).lit(.08,.09,.1).paint(0x6c736f,61).block(0,0,0,12,4,7,.7).lit().paint(0x4a4f50).vault(0,4,0,12,1.4,7)
   for(const [px,pz] of [[150,-118],[158,-86],[164,-56]]){
     kit.at(px,0,pz).paint(0x7d8483).bar([-1.6,0,0],[-.3,19,0],.2).bar([1.6,0,0],[.3,19,0],.2).bar([-4,16,0],[4,16,0],.16).bar([-3,19,0],[3,19,0],.16)
     list.add(px,19.6,pz,RED,.7,{mode:1,phase:random(),rate:.5})
   }
   mast(x-24,z+13,12)
 }
}

// The assigned lane, its bearing mast and a short approach. Solid parts go
// into the shared fixed plant. All of it is forward of the walking area.
export function approach(kit,list){
 const x=8.5,z=-64
 kit.finish('plinth').cyl(x,.3,z,1.5,.6,'y',24,undefined,.06)
 kit.finish('zinc').cyl(x,7.2,z,.34,13.2,'y',20,.24).finish('basalt').box(x+.42,1.5,z,.2,1,.44,.03)
 kit.finish('verd').box(x,12.1,z,4.5,4.5,.34,.07)
 kit.print(x,12.1,z+.176,4.1,4.1,kit.region.nine).print(x,12.1,z-.176,4.1,4.1,kit.region.nine,Math.PI)
 kit.finish('zinc').box(x,14.55,z+.5,4.5,.1,1.1,.02).lamp(0xfff0d4,lamp.steady,2.4).box(x,14.47,z+.84,3.9,.035,.14,.004)
 // Three stacked lanterns, aligned with the captain's forward picture.
 kit.finish('basalt').box(x,8.1,z+.34,.92,2.5,.3,.05)
 for(const [i,hex,channel] of [[0,0xff3b26,lamp.hold],[1,0xffa62d,lamp.service],[2,0x54e39a,lamp.clear]]){
   const y=8.84-i*.74
   kit.finish('basalt').turn(x,y,z+.49,[[.3,0],[.33,.02],[.33,.22],[.3,.22],[.28,.04]],20,'z')
   kit.lamp(hex,channel,3.4).cyl(x,y,z+.51,.255,.03,'z',20)
   list.add(x,y,z+.72,hex,.95,{channel})
 }
 for(let i=0;i<9;i++){
   const u=-44-i*14
   for(const s of i===0?[-9,-6,6,9]:[-9,9]){
     kit.finish('ochre').cyl(s,.05,u,.17,.1,'y',14)
     list.add(s,.24,u,i===0?0x6ee6a4:0xe9f2ff,.5)
   }
   kit.finish('ochre').cyl(0,.05,u,.17,.1,'y',14)
   list.add(0,.3,u,0xf4f8ff,.95,{channel:lamp.hold,mode:2,phase:i/9,rate:.9})
 }
}
export function makeSparks(list,finish,seconds){
 const view={value:405}
 const points=new T.Points(list.build(),new T.ShaderMaterial({vertexShader:sparkVertex,fragmentShader:sparkFragment,
   uniforms:{seconds,view,haze:finish.haze,portLamp:{value:finish.levels}},transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
 points.name='Caldera lights';points.frustumCulled=false;points.raycast=()=>{};points.renderOrder=6
 points.onBeforeRender=renderer=>{const target=renderer.getRenderTarget();view.value=.5*(target?target.height:renderer.domElement.height)}
 return points
}
