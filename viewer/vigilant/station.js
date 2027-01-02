// The orbital berth around Vigilant's collar. Ship axes in metres, [starboard,
// height, station], exactly as in stage.js. All of it is fixed scenery except
// the ram, its two cable chains and the painted stroke scale. Those follow
// state.pose.station through the same two stages as the capture head, so the
// shaft stays one piece from the hull seat to the barrel.
//
// Plan: a keel truss carries the capture bay under the ship and runs aft to a
// hub. A crescent rises from the hub around the drive corridor and stays open
// to starboard, where Earth is. Nothing fixed stands above y -11 inside the
// ship's outline, and no scene lights are added: lamps are baked per vertex.
import * as T from 'three'
import {worlds} from './worlds.js'

const C=68.61,RAD=Math.PI/180
const sat=x=>Math.min(1,Math.max(0,x))
const ease=t=>{t=sat(t);return t*t*(3-2*t)}
const mix=(a,b,t)=>a+(b-a)*t
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]}
const span=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])
const dice=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,a|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}
// Right-handed axes with z along d.
function axes(d,up=[0,1,0]){
 const z=unit(d)
 if(Math.abs(dot(z,up))>.97)up=Math.abs(z[0])<.8?[1,0,0]:[0,0,1]
 const x=unit(cross(up,z))
 return [x,cross(z,x),z]
}
// A rectangle with its corners taken off, counter-clockwise.
const clip=(w,h,c)=>{const x=w/2,y=h/2;return [[x-c,-y],[x,-y+c],[x,y-c],[x-c,y],[-x+c,y],[-x,y-c],[-x,-y+c],[-x+c,-y]]}

// colour, roughness, metalness, plating, emission
const stock={
 bone:[0x9d998d,.62,.05,.9],ash:[0x70736f,.60,.12,.9],slate:[0x454b52,.56,.30,.7],tile:[0x26292c,.84,.04,.95],
 frame:[0x3f454b,.50,.50],steel:[0x8f959a,.36,.88],ram:[0xaab0b4,.21,.96],deck:[0x3e4244,.76,.28,.55],
 rubber:[0x141517,.86,0],yellow:[0xc98f27,.56,.06],oxide:[0x8f4529,.62,.10,.35],copper:[0x8a5d40,.42,.75],
 foil:[0xa98d5a,.38,.80],white:[0xc9c7be,.50,.03],glass:[0x0c1116,.10,.30],
 sign:[0x0b0e11,.50,.05,0,.36],warm:[0xffdcae,.5,0,0,1],cool:[0xdbe9ff,.5,0,0,.85],pane:[0xffc283,.3,0,0,.30],red:[0xff4a30,.5,0,0,.6],green:[0x3dff9a,.5,0,0,.6]
}
const lampTone={warm:[1,.70,.40],white:[1,.90,.76],cool:[.66,.82,1],red:[1,.09,.05],green:[.08,1,.42],amber:[1,.52,.10],arc:[.62,.80,1]}
// The berth is met at dusk and never turns against that sky, so what one part
// of it shades on another can be worked out once.
const SUN=worlds.dock.sun.toArray()

// Collects one draw call. Parts are written in local frames straight into
// typed arrays, with texture coordinates in metres.
class Fab{
 constructor(seed,lamps,letters,room=16384){
  this.rand=dice(seed);this.lamps=lamps;this.letters=letters;this.n=0;this.m=0
  this.pos=new Float32Array(room*3);this.nor=new Float32Array(room*3);this.uv=new Float32Array(room*2)
  this.ink=new Uint16Array(room*2);this.col=new Uint8Array(room*4);this.fin=new Uint8Array(room*4)
  this.idx=new Uint32Array(room*6)
  this.f=[1,0,0,0,1,0,0,0,1,0,0,0];this.flip=false;this.arc=null;this.t=new Float64Array(6)
  this.edge=0;this.shift();this.use('frame')
 }
 use(name,tone=1){
  const [hex,rough,metal,plate=0,glow=0]=stock[name],k=tone*(.95+.1*this.rand())
  this.r=Math.min(255,(hex>>16&255)*k);this.g=Math.min(255,(hex>>8&255)*k);this.b=Math.min(255,(hex&255)*k)
  this.ro=rough*255;this.me=metal*255;this.pl=plate*127;this.gl=Math.min(255,glow*255*(glow?tone:1))
  return this
 }
 shift(){this.du=this.rand()*64;this.dv=this.rand()*64}
 // Local point and normal to ship axes. A crescent frame bends x around the
 // ring, with y radial and z toward the ship, and stays right-handed.
 map(x,y,z,a,b,c){
  const f=this.f,t=this.t,g=this.arc
  const X=f[0]*x+f[3]*y+f[6]*z+f[9],Y=f[1]*x+f[4]*y+f[7]*z+f[10],Z=f[2]*x+f[5]*y+f[8]*z+f[11]
  const A=f[0]*a+f[3]*b+f[6]*c,B=f[1]*a+f[4]*b+f[7]*c,N=f[2]*a+f[5]*b+f[8]*c
  if(!g){t[0]=X;t[1]=Y;t[2]=Z;t[3]=A;t[4]=B;t[5]=N;return t}
  const q=g.from+X/g.R,k=Math.cos(q),s=Math.sin(q),r=g.R+Y
  t[0]=g.x+r*k;t[1]=g.y+r*s;t[2]=g.z-Z
  t[3]=B*k-A*s;t[4]=A*k+B*s;t[5]=-N
  return t
 }
 vert(x,y,z,a,b,c,u,v,iu=0,iv=0){
  const i=this.n
  if((i+1)*3>this.pos.length)for(const k of ['pos','nor','uv','ink','col','fin']){
   const old=this[k],big=new old.constructor(old.length*2);big.set(old);this[k]=big
  }
  const t=this.map(x,y,z,a,b,c),{pos,nor,uv,ink,col,fin}=this
  pos[3*i]=t[0];pos[3*i+1]=t[1];pos[3*i+2]=t[2];nor[3*i]=t[3];nor[3*i+1]=t[4];nor[3*i+2]=t[5]
  uv[2*i]=u;uv[2*i+1]=v;ink[2*i]=iu*65535;ink[2*i+1]=iv*65535
  col[4*i]=this.r;col[4*i+1]=this.g;col[4*i+2]=this.b;col[4*i+3]=255
  fin[4*i]=this.ro;fin[4*i+1]=this.me;fin[4*i+2]=this.gl;fin[4*i+3]=this.edge&&!this.gl?128+127*this.edge:this.pl
  return this.n++
 }
 tri(a,b,c){
  if(this.m+3>this.idx.length){const big=new Uint32Array(this.idx.length*2);big.set(this.idx);this.idx=big}
  const i=this.idx;i[this.m++]=a
  if(this.flip){i[this.m++]=c;i[this.m++]=b}else{i[this.m++]=b;i[this.m++]=c}
 }
 quad(a,b,c,d){this.tri(a,b,c);this.tri(a,c,d)}
 within(o,X,Y,Z,fn){
  const p=this.f,flip=this.flip,col=([a,b,c],w)=>[0,1,2].map(i=>p[i]*a+p[3+i]*b+p[6+i]*c+w*p[9+i])
  this.f=[...col(X,0),...col(Y,0),...col(Z,0),...col(o,1)]
  if(dot(cross(X,Y),Z)<0)this.flip=!flip
  fn();this.f=p;this.flip=flip
 }
 at(x,y,z,fn,yaw=0){
  const c=Math.cos(yaw*RAD),s=Math.sin(yaw*RAD)
  this.within([x,y,z],[c,0,-s],[0,1,0],[s,0,c],fn)
 }
 mirror(fn){this.within([0,0,0],[-1,0,0],[0,1,0],[0,0,1],fn)}
 // Four corners counter-clockwise from outside. Long faces are divided so the
 // baked lamps have somewhere to land.
 sheet(p,q,r,s,cell=3,ink){
  const n=unit(cross(add(r,p,-1),add(s,q,-1))),ax=Math.abs(n[0]),ay=Math.abs(n[1]),az=Math.abs(n[2])
  const I=Math.max(1,Math.min(40,Math.ceil(Math.max(span(p,q),span(s,r))/cell-.01)))
  const J=Math.max(1,Math.min(40,Math.ceil(Math.max(span(p,s),span(q,r))/cell-.01))),base=this.n
  for(let j=0;j<=J;j++)for(let i=0;i<=I;i++){
   const a=i/I,b=j/J,w0=(1-a)*(1-b),w1=a*(1-b),w2=a*b,w3=(1-a)*b
   const x=p[0]*w0+q[0]*w1+r[0]*w2+s[0]*w3,y=p[1]*w0+q[1]*w1+r[1]*w2+s[1]*w3,z=p[2]*w0+q[2]*w1+r[2]*w2+s[2]*w3
   this.vert(x,y,z,n[0],n[1],n[2],(ax>=ay&&ax>=az?z:x)+this.du,(ay>ax&&ay>=az?z:y)+this.dv,
    ink?mix(ink[0],ink[2],a):0,ink?mix(ink[1],ink[3],b):0)
  }
  for(let j=0;j<J;j++)for(let i=0;i<I;i++){const k=base+j*(I+1)+i;this.quad(k,k+1,k+I+2,k+I+1)}
 }
 patch(o,a,b,cell,ink){const q=add(o,a);this.sheet(o,q,add(q,b),add(o,b),cell,ink)}
 // Centre and size. Chamfers carry the normals of both faces, so a narrow
 // flat reads as a rolled edge, and they are where the paint wears first.
 box(x,y,z,w,h,d,e=Math.min(.05,.1*Math.min(w,h,d)),cell=3){
  this.shift();if(e<.006)e=0
  const H=[w/2,h/2,d/2],[X,Y,Z]=H,a=X-e,b=Y-e,c=Z-e,o=[x,y,z]
  this.patch(add(o,[X,-b,c]),[0,0,-2*c],[0,2*b,0],cell);this.patch(add(o,[-X,-b,-c]),[0,0,2*c],[0,2*b,0],cell)
  this.patch(add(o,[-a,Y,c]),[2*a,0,0],[0,0,-2*c],cell);this.patch(add(o,[-a,-Y,-c]),[2*a,0,0],[0,0,2*c],cell)
  this.patch(add(o,[-a,-b,Z]),[2*a,0,0],[0,2*b,0],cell);this.patch(add(o,[a,-b,-Z]),[-2*a,0,0],[0,2*b,0],cell)
  if(!e)return
  const base=this.n,id=(f,s)=>base+f*8+(s[0]>0?4:0)+(s[1]>0?2:0)+(s[2]>0?1:0)
  this.edge=1
  for(let f=0;f<3;f++)for(let k=0;k<8;k++){
   const s=[k&4?1:-1,k&2?1:-1,k&1?1:-1],p=s.map((v,i)=>o[i]+v*(i===f?H[i]:H[i]-e)),n=[0,0,0];n[f]=s[f]
   this.vert(...p,...n,(f?p[0]:p[2])+this.du,(f===1?p[2]:p[1])+this.dv)
  }
  this.edge=0
  for(let k=0;k<3;k++){
   const i=(k+1)%3,j=(k+2)%3
   for(const p of [-1,1])for(const q of [-1,1]){
    const s=[0,0,0],t=[0,0,0];s[i]=t[i]=p;s[j]=t[j]=q;s[k]=-1;t[k]=1
    const r=[id(i,s),id(i,t),id(j,t),id(j,s)]
    p*q>0?this.quad(r[3],r[2],r[1],r[0]):this.quad(...r)
   }
  }
  for(let k=0;k<8;k++){
   const s=[k&4?1:-1,k&2?1:-1,k&1?1:-1],r=[id(0,s),id(1,s),id(2,s)]
   s[0]*s[1]*s[2]>0?this.tri(r[0],r[1],r[2]):this.tri(r[0],r[2],r[1])
  }
 }
 // A section in local xy drawn along z. `cap` is 1 for the near end, 2 far.
 prism(pts,z0,z1,cap=3,worn=.09,cell=4){
  let area=0
  pts.forEach(([x,y],i)=>{const [u,v]=pts[(i+1)%pts.length];area+=x*v-u*y})
  if(area<0)pts=[...pts].reverse()
  this.shift()
  pts.forEach((p,i)=>{
   const q=pts[(i+1)%pts.length]
   this.edge=Math.hypot(q[0]-p[0],q[1]-p[1])<worn?1:0
   this.sheet([p[0],p[1],z0],[q[0],q[1],z0],[q[0],q[1],z1],[p[0],p[1],z1],cell)
  })
  this.edge=0
  if(!cap)return
  const faces=T.ShapeUtils.triangulateShape(pts.map(([x,y])=>new T.Vector2(x,y)),[])
  for(const [z,s,bit] of [[z0,-1,1],[z1,1,2]])if(cap&bit){
   const b=this.n
   for(const [x,y] of pts)this.vert(x,y,z,0,0,s,x+this.du,y+this.dv)
   for(const [i,j,k] of faces)s>0?this.tri(b+i,b+j,b+k):this.tri(b+i,b+k,b+j)
  }
 }
 beam(p,q,w,h=w,cap=0,up){
  const [X,Y,Z]=axes(add(q,p,-1),up),c=.13*Math.min(w,h)
  this.within(p,X,Y,Z,()=>this.prism(clip(w,h,c),0,span(p,q),cap,1.5*c,6))
 }
 // Turned about local y. Profile points [r,y] run up the outside.
 turn(rows,seg=32,a0=0,a1=360){
  this.shift()
  const A=a0*RAD,W=(a1-a0)*RAD,n=Math.max(3,Math.round(seg*Math.abs(W)/(2*Math.PI)))
  const side=rows.slice(1).map(([r,y],k)=>{const [p,q]=rows[k],l=Math.hypot(r-p,y-q)||1e-9;return [(y-q)/l,(p-r)/l,l]})
  // Domes shade round. Anything sharper than about 35 degrees stays an edge.
  const blend=(p,q)=>{
   if(!q||p[0]*q[0]+p[1]*q[1]<.82)return p
   const l=Math.hypot(p[0]+q[0],p[1]+q[1]);return [(p[0]+q[0])/l,(p[1]+q[1])/l]
  }
  let run=0
  side.forEach((m,k)=>{
   const l=m[2];if(l<1e-6)return
   const [r0,y0]=rows[k],[r1,y1]=rows[k+1],u=blend(m,side[k-1]),v=blend(m,side[k+1]),base=this.n,R=Math.max(r0,r1)
   this.edge=l<.045?1:0
   for(let i=0;i<=n;i++){
    const q=A+W*i/n,c=Math.cos(q),s=Math.sin(q)
    this.vert(r0*c,y0,r0*s,u[0]*c,u[1],u[0]*s,q*R+this.du,run+this.dv)
    this.vert(r1*c,y1,r1*s,v[0]*c,v[1],v[0]*s,q*R+this.du,run+l+this.dv)
   }
   for(let i=0;i<n;i++){const b=base+2*i;this.quad(b,b+1,b+3,b+2)}
   run+=l
  })
  this.edge=0
 }
 // Swept round section through points that already carry their tangents.
 sweep(path,r,seg,cap=0){
  this.shift()
  const base=this.n,[,,,a,b,c]=path[0]
  let N=axes([a,b,c])[0],run=0
  path.forEach((p,k)=>{
   const D=[p[3],p[4],p[5]]
   N=unit(add(N,D,-dot(N,D)));const B=cross(D,N)
   if(k)run+=span(p,path[k-1])
   for(let i=0;i<=seg;i++){
    const q=2*Math.PI*i/seg,u=Math.cos(q),v=Math.sin(q),x=N[0]*u+B[0]*v,y=N[1]*u+B[1]*v,z=N[2]*u+B[2]*v
    this.vert(p[0]+x*r,p[1]+y*r,p[2]+z*r,x,y,z,q*r+this.du,run+this.dv)
   }
  })
  for(let k=0;k<path.length-1;k++)for(let i=0;i<seg;i++){const j=base+k*(seg+1)+i;this.quad(j,j+1,j+seg+2,j+seg+1)}
  for(const [p,s,bit] of [[path[0],-1,1],[path.at(-1),1,2]])if(cap&bit){
   const D=[p[3]*s,p[4]*s,p[5]*s],from=base+(s<0?0:(path.length-1)*(seg+1)),o=this.vert(p[0],p[1],p[2],...D,0,0)
   for(let i=0;i<=seg;i++){const j=(from+i)*3,w=this.n;this.vert(p[0],p[1],p[2],...D,0,0);this.pos.copyWithin(w*3,j,j+3)}
   for(let i=1;i<=seg;i++)s>0?this.tri(o,o+i,o+i+1):this.tri(o,o+i+1,o+i)
  }
 }
 rod(p,q,r,seg=8,cap=0){
  const d=unit(add(q,p,-1)),n=Math.max(1,Math.ceil(span(p,q)/6)),path=[]
  for(let k=0;k<=n;k++)path.push([...add(p,add(q,p,-1),k/n),...d])
  this.sweep(path,r,seg,cap)
 }
 // A pipe run with drawn bends at its corners.
 pipe(points,r,seg=8,bend=3*r){
  const path=[]
  points.forEach((v,i)=>{
   const before=points[i-1],after=points[i+1]
   if(!before||!after){path.push([...v,...unit(before?add(v,before,-1):add(after,v,-1))]);return}
   const a=unit(add(v,before,-1)),b=unit(add(after,v,-1)),k=dot(a,b),turn=Math.acos(Math.max(-1,Math.min(1,k)))
   if(turn<.02){path.push([...v,...a]);return}
   const half=Math.tan(turn/2),t=Math.min(bend*half,.45*span(v,before),.45*span(v,after)),R=t/half
   const s=add(v,a,-t),n=unit(add(b,a,-k)),steps=Math.max(2,Math.ceil(turn/.42))
   for(let j=0;j<=steps;j++){
    const q=turn*j/steps,u=Math.sin(q),w=Math.cos(q)
    path.push([...add(add(s,a,R*u),n,R*(1-w)),...add([a[0]*w,a[1]*w,a[2]*w],n,u)])
   }
  })
  this.sweep(path,r,seg)
 }
 // Walking side guard, 1.1 m to the top rail. Deck points run a to b.
 guard(a,b,toe=true){
  const L=span(a,b),n=Math.max(1,Math.round(L/1.5)),up=(p,h)=>[p[0],p[1]+h,p[2]]
  this.use('steel',.8)
  for(let i=0;i<=n;i++){const p=add(a,add(b,a,-1),i/n);this.rod(p,up(p,1.1),.026,4)}
  this.use('yellow');this.rod(up(a,1.1),up(b,1.1),.032,6)
  this.use('steel',.8);this.rod(up(a,.58),up(b,.58),.02,4)
  if(toe){this.use('slate');this.beam(up(a,.09),up(b,.09),.022,.16)}
 }
 ladder(x,z,y0,y1,nx,nz){
  const tx=-nz,tz=nx
  this.use('yellow')
  for(const s of [-.24,.24])this.rod([x+tx*s,y0,z+tz*s],[x+tx*s,y1,z+tz*s],.028,5)
  this.use('steel')
  for(let y=y0+.3;y<y1;y+=.3)this.rod([x-tx*.24,y,z-tz*.24],[x+tx*.24,y,z+tz*.24],.016,4)
 }
 // Lettering is ink on the current stock, so it weathers with the plate.
 mark(text,at,right,up,h,style='white',px=72){
  const {rect,aspect}=this.letters.cell(text,style,px),w=h*aspect
  const pl=this.pl;this.pl=0
  this.patch(add(add(at,right,-w/2),up,-h/2),right.map(v=>v*w),up.map(v=>v*h),99,rect)
  this.pl=pl
  return w
 }
 lamp(p,d,{tone='warm',power=1,reach=9,wide=.15,glare=.5,beat}={}){
  const t=this.map(...p,...d)
  this.lamps.push({p:[t[0],t[1],t[2]],d:unit([t[3],t[4],t[5]]),c:lampTone[tone],power,reach,wide,glare,beat})
 }
 mesh(material,lit){
  const n=this.n,g=new T.BufferGeometry(),small=new Int8Array(n*4)
  for(let i=0;i<n;i++)for(let k=0;k<3;k++)small[4*i+k]=Math.round(127*this.nor[3*i+k])
  const put=(name,array,size,norm)=>g.setAttribute(name,new T.BufferAttribute(array,size,norm))
  put('position',this.pos.slice(0,n*3),3);put('normal',small,4,true);put('aMetre',this.uv.slice(0,n*2),2)
  put('aInk',this.ink.slice(0,n*2),2,true);put('aTint',this.col.slice(0,n*4),4,true)
  put('aFinish',this.fin.slice(0,n*4),4,true);put('aLamp',lit||new Uint8Array(n*4).fill(74).map((v,k)=>k%4===3?255:v),4,true)
  g.setIndex(new T.BufferAttribute(n<65536?new Uint16Array(this.idx.subarray(0,this.m)):this.idx.slice(0,this.m),1))
  g.computeBoundingSphere()
  return new T.Mesh(g,material)
 }
}

// Painted words, rulers and targets share one sheet. Red, green and blue are
// coverage of enamel white, black and signal yellow, not colours.
function lettering(){
 const W=2048,H=1024,canvas=document.createElement('canvas'),cells=new Map()
 canvas.width=W;canvas.height=H
 const g=canvas.getContext('2d'),white='#f00',black='#0f0',yellow='#00f'
 let x=24,y=12,row=0
 g.fillStyle='#000';g.fillRect(0,0,W,H)
 function room(w,h){
  if(x+w>W-8){x=12;y+=row+10;row=0}
  const at=[x,y];x+=w+10;row=Math.max(row,h);return at
 }
 const drawn={
  // One metre of stroke, read upward. Long ticks fall on the half metres.
  ruler:[32,256,(a,b)=>{g.fillStyle=black;for(let i=0;i<20;i++)g.fillRect(a,b+256-i*12.8-2,i%10?i%2?10:17:32,i%10?2:4)}],
  hazard:[512,64,(a,b,w,h)=>{
   g.save();g.beginPath();g.rect(a,b,w,h);g.clip();g.fillStyle=yellow;g.fillRect(a,b,w,h);g.fillStyle=black
   for(let i=-1;i<9;i++){g.beginPath();g.moveTo(a+i*64,b+h);g.lineTo(a+i*64+32,b+h);g.lineTo(a+i*64+96,b);g.lineTo(a+i*64+64,b);g.fill()}
   g.restore()}],
  // Alignment target, sighted down the keel line.
  target:[256,256,(a,b)=>{
   g.fillStyle=white;g.fillRect(a,b,256,256);g.fillStyle=black
   g.beginPath();g.arc(a+128,b+128,104,0,7);g.fill();g.fillStyle=white
   g.beginPath();g.arc(a+128,b+128,84,0,7);g.fill();g.fillStyle=black
   g.fillRect(a+118,b+8,20,240);g.fillRect(a+8,b+118,240,20)
   for(const [u,v] of [[128,44],[44,128],[212,128],[128,212]]){g.beginPath();g.arc(a+u,b+v,15,0,7);g.fill()}}]
 }
 function cell(text,style,px){
  const key=style+(style==='art'?'':px)+text,old=cells.get(key)
  if(old)return old
  let w,h,at
  const art=style==='art'&&drawn[text]
  if(art){
   [w,h]=art;at=room(w,h);art[2](...at,w,h)
  }else{
   px=Math.round(.55*px) // every word on the berth fits one sheet with a fifth to spare
   g.font='700 '+px+'px "Barlow Condensed","Arial Narrow",Arial,sans-serif'
   g.textAlign='center';g.textBaseline='middle'
   const plate=style==='plate'
   w=Math.ceil(g.measureText(text).width+px*(plate?.8:.16));h=Math.ceil(px*(plate?1.5:1.08));at=room(w,h)
   if(plate){g.fillStyle=yellow;g.fillRect(...at,w,h)}
   g.fillStyle=style==='white'?white:style==='yellow'?yellow:black
   g.fillText(text,at[0]+w/2,at[1]+h/2+px*.05)
  }
  const made={rect:[at[0]/W,(at[1]+h)/H,(at[0]+w)/W,at[1]/H],aspect:w/h}
  cells.set(key,made);return made
 }
 for(const art of Object.keys(drawn))cell(art,'art',0) // the tall ones share the first row
 return {cell,texture(){const t=new T.CanvasTexture(canvas);t.flipY=false;t.anisotropy=8;return t}}
}

const tiled=(data,size)=>{
 const t=new T.DataTexture(data,size,size,T.RGBAFormat,T.UnsignedByteType)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter
 t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true
 return t
}
// Eight metres of cladding at 128 px/m: seams, fasteners, access covers and
// louvres. xy is the surface normal, z the seam cavity, w the plate's batch.
function platework(rand){
 const S=1024,H=new Float32Array(S*S),tone=new Uint8Array(S*S),hole=new Uint8Array(S*S)
 const px=(x,y)=>(y&1023)*S+(x&1023)
 function plate(x0,y0,w,h){
  const batch=70+rand()*116|0,bow=(rand()-.5)*6,kind=rand()
  const hw=w*(.34+.2*rand())|0,hh=h*.46|0,hx=(w-hw)*(.2+.6*rand())|0,hy=(h-hh)/2|0
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const ex=Math.min(x,w-1-x),ey=Math.min(y,h-1-y),d=Math.min(ex,ey),i=px(x0+x,y0+y)
   let z=bow*Math.sin(Math.PI*x/w)*Math.sin(Math.PI*y/h),c=255
   if(d<2){z-=5;c=36}else if(d<4){z-=1.6;c=168}
   else if(d>7&&d<14){const s=(ex<ey?y:x)%26-13,t=d-10.5;if(s*s+t*t<6){z+=1.6;c=196}}
   if(kind<.44){
    const u=x-hx,v=y-hy
    if(u>=0&&v>=0&&u<hw&&v<hh){
     const e=Math.min(u,v,hw-1-u,hh-1-v)
     if(e<2){z-=3.6;c=62}
     else if(kind<.15&&e>6){if(v%14<6){z-=3;c=84}else z+=.9}
     else if(e>5&&e<11&&(u%40-20)**2+(v%40-20)**2<9){z+=1.4;c=190}
    }
   }
   H[i]=z;tone[i]=batch;hole[i]=c
  }
 }
 let y=0
 for(const h of [128,192,256,128,192,128]){
  let x=rand()*S|0,left=S
  while(left){let w=[128,192,256,320][rand()*4|0];if(left-w<128)w=left;plate(x,y,w,h);x+=w;left-=w}
  y+=h
 }
 const out=new Uint8Array(S*S*4)
 for(let y=0;y<S;y++)for(let x=0;x<S;x++){
  const i=px(x,y),u=.17*(H[px(x+1,y)]-H[px(x-1,y)]),v=.17*(H[px(x,y+1)]-H[px(x,y-1)]),l=127/Math.hypot(u,v,1)
  out[4*i]=128-u*l;out[4*i+1]=128-v*l;out[4*i+2]=hole[i];out[4*i+3]=tone[i]
 }
 return tiled(out,S)
}
// Service history: x is soot and outgassing film, y where coating has lifted,
// z fine roughness. There is no gravity here, so nothing runs downward.
function history(rand){
 const S=512,n=S*S
 const noise=cells=>{
  const g=Float32Array.from({length:cells*cells},()=>rand()),o=new Float32Array(n)
  for(let y=0;y<S;y++){
   const v=y*cells/S,j=v|0,q=v-j,b=q*q*(3-2*q),r=j*cells,s=(j+1)%cells*cells
   for(let x=0;x<S;x++){
    const u=x*cells/S,i=u|0,p=u-i,a=p*p*(3-2*p),k=(i+1)%cells
    o[y*S+x]=(g[r+i]*(1-a)+g[r+k]*a)*(1-b)+(g[s+i]*(1-a)+g[s+k]*a)*b
   }
  }
  return o
 }
 const a=noise(5),b=noise(11),c=noise(23),d=noise(61),e=noise(127),f=noise(251),out=new Uint8Array(4*n)
 for(let i=0;i<n;i++){
  out[4*i]=255*(.34*a[i]+.28*b[i]+.20*c[i]+.11*d[i]+.07*e[i])
  out[4*i+1]=255*(.34*c[i]+.36*d[i]+.30*e[i]);out[4*i+2]=255*(.5*f[i]+.28*e[i]+.22*b[i]);out[4*i+3]=255
 }
 for(let k=0;k<240;k++){ // tool and tether scuffs
  let x=rand()*S,y=rand()*S
  const q=(rand()<.5?0:Math.PI/2)+(rand()-.5)*.5,l=24+rand()*120,w=18+rand()*34
  for(let s=0;s<l;s++){const i=4*(((y|0)&511)*S+((x|0)&511))+1;out[i]=Math.min(255,out[i]+w);x+=Math.cos(q);y+=Math.sin(q)}
 }
 return tiled(out,S)
}

// The standard physical material, so sun, rim, fill and reflected sky match
// the ship. Plating, wear, ink, occlusion and baked lamps come from one pass
// over four texture reads.
function weathered(uniforms){
 const m=new T.MeshStandardMaterial({color:0xffffff,roughness:1,metalness:1,fog:false})
 m.name='Berth | weathered'
 m.customProgramCacheKey=()=>'vigilant-berth-2'
 m.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms)
  shader.vertexShader=`attribute vec2 aMetre,aInk;attribute vec4 aTint,aFinish,aLamp;
   varying vec2 vMetre,vInk;varying vec4 vTint,vFinish;varying vec3 vLamp;varying float vSun;\n`+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vMetre=aMetre;vInk=aInk;vFinish=aFinish;
   vTint=vec4(pow(aTint.rgb,vec3(2.2)),aTint.a);
   vLamp=aLamp.rgb*aLamp.rgb*3.;vSun=aLamp.a;
  `)
  const after=(chunk,code)=>{shader.fragmentShader=shader.fragmentShader.replace('#include <'+chunk+'>','#include <'+chunk+'>\n'+code)}
  after('map_fragment',`
   vec4 bPlate=texture2D(uPlate,vMetre*.125),bWear=texture2D(uWear,vMetre*.21),bFar=texture2D(uWear,vMetre.yx*.031+.5);
   vec3 bInk=texture2D(uInk,vInk).rgb;
   float bPanel=vFinish.w<.5?vFinish.w*2.:0.,bEdge=vFinish.w<.5?0.:vFinish.w*2.-1.;
   float bDull=1.-step(.01,vFinish.z);
   float bGrime=bDull*smoothstep(.40,.78,.55*bWear.r+.55*bFar.r);
   float bChip=bDull*(1.-.7*vFinish.y)*smoothstep(.60,.72,bWear.g+.17*bEdge+.07*bPanel*(1.-bPlate.b));
   bInk*=1.-.8*bDull*smoothstep(.57,.68,bWear.g);
   vec3 bBase=vTint.rgb*(1.+bPanel*(bPlate.a-.5)*.46);
   bBase=mix(bBase,vec3(.64,.64,.60),bInk.r);
   bBase=mix(bBase,vec3(.012,.013,.015),bInk.g);
   bBase=mix(bBase,vec3(.60,.29,.025),bInk.b);
   bBase=mix(bBase,vec3(.27,.28,.29),bChip);
   diffuseColor.rgb=bBase*mix(1.,.30+.70*bPlate.b,bPanel)*(1.-.45*bGrime);
  `)
  after('roughnessmap_fragment',`roughnessFactor=clamp(vFinish.x+.34*(bWear.b-.5)+.16*bGrime-.18*bChip,.07,1.);`)
  after('metalnessmap_fragment',`metalnessFactor=mix(vFinish.y,.85,bChip)*(1.-max(bInk.r,max(bInk.g,bInk.b)));`)
  after('normal_fragment_maps',`{
   vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);
   vec2 s0=dFdx(vMetre),s1=dFdy(vMetre);
   vec3 a=cross(q1,normal),b=cross(normal,q0),tu=a*s0.x+b*s1.x,tv=a*s0.y+b*s1.y;
   float k=max(dot(tu,tu),dot(tv,tv));
   vec2 tilt=(bPlate.xy*2.-1.)*bPanel;
   normal=normalize(normal+(k>0.?inversesqrt(k):0.)*(tu*tilt.x+tv*tilt.y));
  }`)
  after('emissivemap_fragment',`totalEmissiveRadiance=diffuseColor.rgb*(vec3(vFinish.z*6.)+vLamp*(1.-.45*metalnessFactor));`)
  // Trusses and recesses outside the ship's shadow map still shut out sun.
  after('aomap_fragment',`
   reflectedLight.indirectDiffuse*=vTint.a;reflectedLight.indirectSpecular*=vTint.a*vTint.a;
   reflectedLight.directDiffuse*=smoothstep(.06,.46,vTint.a)*vSun;reflectedLight.directSpecular*=smoothstep(.10,.55,vTint.a)*vSun;
  `)
  shader.fragmentShader=`uniform sampler2D uPlate,uWear,uInk;
   varying vec2 vMetre,vInk;varying vec4 vTint,vFinish;varying vec3 vLamp;varying float vSun;\n`+shader.fragmentShader
 }
 return m
}

// Lamp faces seen end on. One draw, sized in metres, nearly gone off axis.
function glareOf(lamps){
 const shown=lamps.filter(l=>l.glare),n=shown.length,g=new T.BufferGeometry()
 const pos=new Float32Array(3*n),face=new Float32Array(3*n),glow=new Float32Array(4*n)
 shown.forEach((l,i)=>{pos.set(add(l.p,l.d,.05),3*i);face.set(l.d,3*i);glow.set([...l.c,l.glare],4*i)})
 g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('aFace',new T.BufferAttribute(face,3))
 g.setAttribute('aGlow',new T.BufferAttribute(glow,4));g.computeBoundingSphere()
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{lens:{value:800}},
  vertexShader:`attribute vec4 aGlow;attribute vec3 aFace;uniform float lens;varying vec3 vGlow;
   void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    float look=smoothstep(-.1,.9,dot(normalize(normalMatrix*aFace),normalize(-p.xyz)));
    gl_Position=projectionMatrix*p;
    gl_PointSize=clamp(2.*aGlow.w*lens/max(.1,-p.z),1.5,110.);
    vGlow=aGlow.rgb*(.10+.90*look);
   }`,
  fragmentShader:`varying vec3 vGlow;
   void main(){
    vec2 q=gl_PointCoord*2.-1.;float c=1.-dot(q,q);
    if(c<=0.)discard;
    gl_FragColor=vec4(vGlow*(.11*c*c*c+.55*pow(c,22.)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`})
 const points=new T.Points(g,m),size=new T.Vector2()
 points.onBeforeRender=(renderer,scene,camera)=>{
  m.uniforms.lens.value=renderer.getDrawingBufferSize(size).y*camera.projectionMatrix.elements[5]*.5
  m.uniformsNeedUpdate=true
 }
 points.renderOrder=4
 return points
}

// Occlusion and lamplight, computed once. Surfaces are splatted into a 1.5 m
// occupancy grid and read back through three widening steps along the normal.
// The ship is entered too, so the deck below her is rightly short of sky.
function occupancy(fabs){
 const lo=[-108,-118,-10],nx=116,ny=128,nz=140,step=1.5,base=new Float32Array(nx*ny*nz)
 const splat=(x,y,z,w)=>{
  const i=(x-lo[0])/step|0,j=(y-lo[1])/step|0,k=(z-lo[2])/step|0
  if(i>=0&&j>=0&&k>=0&&i<nx&&j<ny&&k<nz)base[i+nx*(j+ny*k)]+=w
 }
 for(const {pos,idx,m} of fabs)for(let t=0;t<m;t+=3){
  const a=idx[t]*3,b=idx[t+1]*3,c=idx[t+2]*3,x=pos[a],y=pos[a+1],z=pos[a+2]
  const ux=pos[b]-x,uy=pos[b+1]-y,uz=pos[b+2]-z,vx=pos[c]-x,vy=pos[c+1]-y,vz=pos[c+2]-z
  const area=.5*Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)
  const n=Math.min(8,Math.ceil(Math.sqrt(Math.max(ux*ux+uy*uy+uz*uz,vx*vx+vy*vy+vz*vz))/1.4)),w=2*area/(n*(n+1)*step*step)
  for(let i=0;i<n;i++)for(let j=0;j<n-i;j++){const p=(i+.33)/n,q=(j+.33)/n;splat(x+ux*p+vx*q,y+uy*p+vy*q,z+uz*p+vz*q,w)}
 }
 for(let z=2;z<95;z+=step)for(let y=-4;y<1.5;y+=step)for(let x=-18;x<=18;x+=step)if(Math.abs(x)<5+.16*z)splat(x,y,z,1)
 for(let i=0;i<base.length;i++)base[i]=Math.min(1,base[i])
 const levels=[{a:base,n:[nx,ny,nz],s:step}]
 for(let l=0;l<2;l++){
  const {a,n:[X,Y,Z],s}=levels[l],p=X>>1,q=Y>>1,r=Z>>1,o=new Float32Array(p*q*r)
  for(let z=0;z<2*r;z++)for(let y=0;y<2*q;y++)for(let x=0;x<2*p;x++)o[(x>>1)+p*((y>>1)+q*(z>>1))]+=a[x+X*(y+Y*z)]/8
  levels.push({a:o,n:[p,q,r],s:2*s})
 }
 return (l,x,y,z)=>{
  const {a,n:[X,Y,Z],s}=levels[l],u=(x-lo[0])/s-.5,v=(y-lo[1])/s-.5,w=(z-lo[2])/s-.5
  const i=Math.floor(u),j=Math.floor(v),k=Math.floor(w)
  if(i<0||j<0||k<0||i>X-2||j>Y-2||k>Z-2)return 0
  const p=u-i,q=v-j,r=w-k,o=i+X*(j+Y*k),f=X*Y
  const near=(a[o]*(1-p)+a[o+1]*p)*(1-q)+(a[o+X]*(1-p)+a[o+X+1]*p)*q
  const far=(a[o+f]*(1-p)+a[o+f+1]*p)*(1-q)+(a[o+f+X]*(1-p)+a[o+f+X+1]*p)*q
  return near*(1-r)+far*r
 }
}
const bin=(x,y,z)=>(Math.floor(x/12)+32)<<12|(Math.floor(y/12)+32)<<6|Math.floor(z/12)+32
function lampBins(lamps){
 const bins=new Map()
 for(const l of lamps){
  const [x,y,z]=l.p,r=l.reach
  for(let i=Math.floor((x-r)/12);i<=Math.floor((x+r)/12);i++)for(let j=Math.floor((y-r)/12);j<=Math.floor((y+r)/12);j++)
   for(let k=Math.floor((z-r)/12);k<=Math.floor((z+r)/12);k++){
    const key=bin(i*12,j*12,k*12),list=bins.get(key)
    list?list.push(l):bins.set(key,[l])
   }
 }
 return bins
}
// With `sun`, each lit plate is also sighted toward it through the coarser
// grid, so the hub shades its own bay and the crescent its own corridor. The
// work is handed back in slices like the rest of the build.
function* expose(fab,solid,bins,sun){
 const {n,pos,nor,col}=fab,lit=new Uint8Array(4*n)
 for(let i=0;i<n;i++){
  const x=pos[3*i],y=pos[3*i+1],z=pos[3*i+2],a=nor[3*i],b=nor[3*i+1],c=nor[3*i+2]
  col[4*i+3]=255*(1-.55*sat(solid(0,x+2*a,y+2*b,z+2*c)))*(1-.55*sat(1.2*solid(1,x+4.2*a,y+4.2*b,z+4.2*c)))*(1-.50*sat(1.5*solid(2,x+9*a,y+9*b,z+9*c)))
  let r=0,g=0,h=0
  for(const l of bins.get(bin(x,y,z))||[]){
   const dx=l.p[0]-x,dy=l.p[1]-y,dz=l.p[2]-z,d2=dx*dx+dy*dy+dz*dz,far=d2/(l.reach*l.reach)
   if(far>=1)continue
   const d=Math.sqrt(d2)+.001,facing=(dx*a+dy*b+dz*c)/d
   if(facing<=-.05)continue
   const cone=ease((-(dx*l.d[0]+dy*l.d[1]+dz*l.d[2])/d-l.wide)/.5)
   if(!cone)continue
   const k=l.power*cone*(.08+.92*Math.max(0,facing))*(1-far)*(1-far)/(1+.10*d2)
   r+=k*l.c[0];g+=k*l.c[1];h+=k*l.c[2]
  }
  let clear=1
  if(sun&&a*sun[0]+b*sun[1]+c*sun[2]>0){
   const px=x+3.4*a,py=y+3.4*b,pz=z+3.4*c
   for(let k=1;k<=30&&clear>.03;k++){const d=3.2*k;clear*=1-sat(2.4*solid(1,px+d*sun[0],py+d*sun[1],pz+d*sun[2])-.1)}
  }
  lit[4*i]=255*Math.sqrt(sat(r/3));lit[4*i+1]=255*Math.sqrt(sat(g/3));lit[4*i+2]=255*Math.sqrt(sat(h/3));lit[4*i+3]=255*clear
  if((i&2047)===2047)yield
 }
 return lit
}

const UP=[0,1,0],AFT=[0,0,1],FORE=[0,0,-1],STBD=[1,0,0],PORT=[-1,0,0]
const DECK=-15,GLAND=-12.78,VIEW=-47 // bearing of the stroke scale, toward the capture camera
// A bearing about the shaft: local x points outboard along (cos, sin) in x, z.
const round=(F,deg,fn)=>F.at(0,0,0,fn,-deg)

// Everything that rises with the head, drawn at its parked height. The head's
// eight feet stop at -12.3675 and close on the top of this adapter.
function ram(F){
 F.at(0,0,C,()=>{
  F.use('slate',1.2);F.turn([[.97,-12.57],[1.10,-12.57],[1.29,-12.48],[1.33,-12.45],[1.33,-12.37],[1.30,-12.336],[.60,-12.332]],72)
  F.use('ram');F.turn([[.96,-18.6],[.96,-16.6],[.96,-14.6],[.96,-12.57]],96)
  F.use('rubber');for(let m=0;m<5;m++)F.turn([[.9615,GLAND-m-.007],[.9615,GLAND-m+.007]],96)
  for(let i=0;i<16;i++)round(F,11+22.5*i,()=>{F.use('steel');F.rod([1.2,-12.565,0],[1.2,-12.5,0],.027,6,1)})
  for(const q of [0,90,180,270])round(F,q,()=>{
   F.use('steel',.85);F.box(.968,-15.6,0,.05,5.9,.17,.006,9)
   if(q%180===0){F.use('steel',.6);for(let y=-18.4;y<-12.8;y+=.1)F.box(1.008,y,0,.036,.052,.135,0)}
  })
  for(const q of [-25,65,155,245])round(F,q,()=>{
   F.use('slate');F.prism([[.955,-12.755],[1.24,-12.56],[1.24,-12.50],[.955,-12.56]],-.02,.02,3,0)
  })
  // Painted stroke. At the index on the gland it reads the travel itself.
  round(F,VIEW,()=>{
   F.use('white');F.box(.958,-14.84,0,.016,4.28,.30,0,9)
   for(let m=0;m<4;m++)F.mark('ruler',[.970,GLAND-m-.5,.08],FORE,UP,1,'art')
   for(let m=0;m<9;m++)F.mark((m/2).toFixed(1),[.970,GLAND-m/2+(m?0:-.07),-.07],FORE,UP,.105,'black')
  })
  for(const q of [43,223])round(F,q,()=>{
   F.use('yellow');F.box(1.57,-12.47,0,.62,.095,.36)
   F.use('slate');for(const s of [-1,1])F.box(1.53,-12.57,.155*s,.50,.11,.03,0)
   F.use('rubber');for(const s of [-.09,0,.09])F.pipe([[1.16,-12.56,s],[1.34,-12.62,s],[1.60,-12.60,s],[1.70,-12.66,s]],.022,6)
  })
 })
}
// One pitch of cable chain, along local y.
const PITCH=.12,LINKS=80
function chainLink(F){
 F.use('slate',1.1);for(const s of [-1,1])F.box(0,0,.15*s,.15,.126,.022,0)
 F.use('frame');for(const s of [-1,1])F.box(.066*s,0,0,.014,.056,.28,0)
 F.use('steel');F.rod([0,.06,-.168],[0,.06,.168],.02,6,3)
}
// The loop keeps its length. Half the stroke goes into the bend.
function chainAt(i,top,q,out){
 const r=1.72,b=.3,fixed=-16.2,low=(top+fixed+Math.PI*b-LINKS*PITCH)/2,run=top-low,s=(i+.5)*PITCH
 let x=r,y,u=0,v=-1
 if(s<run)y=top-s
 else if(s<run+Math.PI*b){const a=(s-run)/b;x=r+b-b*Math.cos(a);y=low-b*Math.sin(a);u=Math.sin(a);v=-Math.cos(a)}
 else{x=r+2*b;y=low+s-run-Math.PI*b;v=1}
 const c=Math.cos(q*RAD),z=Math.sin(q*RAD) // link axes: y along the run, z across it
 out.set(v*c,u*c,-z,x*c, -u,v,0,y, v*z,u*z,c,C+x*z, 0,0,0,1)
}

// Fixed half of the capture gear: gland, drives, barrel and the open well.
function captureBay(F){
 F.at(0,0,C,()=>{
  F.use('ash');F.turn([[1,-14.7],[1.28,-14.7],[1.28,-13.79],[1.60,-13.79],[1.625,-13.765],[1.625,-13.585],[1.60,-13.56],[1.33,-13.50],[1.33,-12.99],[1.21,-12.83],[1.055,-12.805],[1.055,-13.3]],72)
  F.use('rubber');F.turn([[1.104,-12.83],[1.104,-12.785],[1.040,-12.78],[1.040,-12.83]],72)
  F.use('yellow');F.turn([[1.334,-13.33],[1.334,-13.25]],72)
  for(let i=0;i<20;i++)round(F,9+18*i,()=>{F.use('steel');F.rod([1.48,-13.57,0],[1.48,-13.49,0],.032,6,2)})
  for(const q of [20,110,200,290])round(F,q,()=>{ // park stops
   F.use('steel');F.rod([1.07,-12.84,0],[1.07,-12.70,0],.095,14,2);F.use('rubber');F.rod([1.07,-12.72,0],[1.07,-12.577,0],.07,14,2)
  })
  round(F,VIEW,()=>{F.use('yellow');F.box(1.10,-12.775,0,.22,.03,.036,.006)})
  for(const q of [0,90,180,270])round(F,q,()=>{
   if(q%180){ // rod brakes
    F.use('oxide');F.box(1.52,-13.16,0,.36,.46,.54,.03);F.use('steel');for(const s of [-.17,.17])F.rod([1.6,-13.16,s],[1.86,-13.16,s],.06,10,2)
   }else{ // rack pinions
    F.use('slate',1.25);F.box(1.59,-13.13,0,.50,.56,.60,.035);F.use('ash')
    for(const s of [-1,1]){F.rod([1.62,-13.1,.28*s],[1.62,-13.1,.86*s],.165,18,3);F.rod([1.62,-13.1,.80*s],[1.62,-13.1,.92*s],.185,18,3)}
    F.use('rubber');F.pipe([[1.62,-13.26,.7],[1.85,-13.6,.7],[2.1,-14.2,.5],[2.9,-14.9,.35]],.035,6)
   }
   F.use('frame');F.beam([1.24,-14.22,0],[3.4,-15.24,0],.34,.5);F.use('frame',1.2);F.beam([1.06,-16.5,0],[3.35,-15.5,0],.2)
   F.use('steel');F.box(1.36,-14.25,0,.09,.72,.56)
  })
  const rows=[[1.08,-19.2]]
  for(let y=-18.9;y<-15;y+=1.15)rows.push([1.08,y],[1.22,y+.03],[1.22,y+.16],[1.08,y+.19])
  F.use('bone',.8);F.turn([...rows,[1.08,-14.7]],48)
  for(const q of [43,223])round(F,q,()=>{ // chain anchorage and guide
   F.use('yellow');F.box(3.55,-16.1,0,2.3,.14,.36);F.use('slate');F.box(2.47,-17.65,0,.04,3.3,.52,.006)
   for(const s of [-1,1])F.box(2.1,-17.65,.25*s,.72,3.3,.03,.006)
   F.use('frame');F.beam([2.48,-18.15,0],[4.66,-18.15,0],.16)
  })
  F.use('frame');for(const s of [-1,1]){
   F.box(3.32*s,-15.26,0,.24,.52,6.88);F.box(0,-15.26,3.32*s,6.4,.52,.24)
   // The cage below the deck. Its lower ring clears the top of the walk.
   for(const t of [-1,1])F.beam([3.32*s,-15.4,3.32*t],[3.32*s,-18.3,3.32*t],.24)
   F.beam([3.32*s,-18.15,-3.32],[3.32*s,-18.15,3.32],.2);F.beam([-3.32,-18.15,3.32*s],[3.32,-18.15,3.32*s],.2)
  }
  for(const s of [-1,1]){
   F.use('frame');for(const t of [-1,1])F.beam([3.38*s,-15.32,3.32*t],[4.42*s,-15.42,3.32*t],.24)
   F.use('yellow');for(let i=-1;i<=1;i++){
    F.mark('hazard',[2.2*i,DECK+.025,3.6*s],STBD,FORE,.275,'art');F.mark('hazard',[3.6*s,DECK+.025,2.2*i],AFT,STBD,.275,'art')
   }
   F.guard([-3.35,DECK,3.35*s],[3.35,DECK,3.35*s]);F.guard([3.35*s,DECK,-3.35],[3.35*s,DECK,3.35])
   for(const t of [-1,1]){
    F.use('slate');F.box(3.08*s,-14.90,3.08*t,.3,.24,.3);F.use('warm');F.box(2.89*s,-14.86,2.89*t,.17,.13,.17)
    F.lamp([2.8*s,-14.72,2.8*t],[-.62*s,.28,-.62*t],{tone:'white',power:2.6,reach:8,glare:.3,wide:.1})
    F.lamp([2.9*s,-15.7,2.9*t],[-.45*s,-.8,-.45*t],{power:2.4,reach:9,glare:0,wide:-.1})
   }
  }
  // Read by someone walking aft to the guard, then by someone coming forward.
  F.use('deck');F.mark('KEEP CLEAR',[0,DECK+.025,-4.35],PORT,AFT,.5,'yellow',96);F.mark('CAPTURE HEAD',[0,DECK+.025,4.35],STBD,FORE,.5,'white',96)
 })
}

// Seven-metre keel truss. Bays are six metres and start from the collar, so a
// node, a lamp pair and the ship's own stations all come off one datum.
const LOW=-22.3
function keel(F){
 const floor=(x0,x1,z0,z1)=>{F.use('deck');F.box((x0+x1)/2,DECK-.05,(z0+z1)/2,x1-x0-.03,.1,z1-z0-.03,.014,1.5)}
 const top=-15.45
 for(let k=-3;k<16;k++){
  const a=C+6*k,b=a+6,well=k===-1||k===0
  for(const s of [-1,1]){
   const t=[4.5*s,top,a],u=[2.6*s,LOW,a]
   F.use('frame');F.beam(t,[4.5*s,top,b],.42);F.beam(u,[2.6*s,LOW,b],.36);F.beam(t,u,.28)
   F.use('frame',1.2);k&1?F.rod(t,[2.6*s,LOW,b],.11,8):F.rod(u,[4.5*s,top,b],.11,8)
   F.use('slate');F.beam([4.47*s,-15.12,a],[4.47*s,-15.12,b],.2,.26)
   F.box(4.5*s,-15.82,a,.47,.34,1.1,.02);F.box(2.64*s,-21.98,a,.42,.32,1,.02)
   F.use('steel');for(const d of [-.36,.36])F.rod([4.5*s,-15.82,a+d],[4.78*s,-15.82,a+d],.045,6,2)
  }
  if(k){F.use('frame');F.beam([-4.5,top,a],[4.5,top,a],.26,.38)}
  F.use('frame');F.beam([-2.6,LOW,a],[2.6,LOW,a],.22);F.rod([-2.6,LOW,a],[2.6,LOW,b],.07,6)
  F.use('frame',.8);for(const x of [-3,-1.5,1.5,3])if(!well)F.beam([x,-15.2,a],[x,-15.2,b],.1,.2)
  if(!well)for(const z of [a,a+3]){floor(-4.4,-1.5,z,z+3);floor(-1.5,1.5,z,z+3);floor(1.5,4.4,z,z+3)}
  if(!well){F.use('yellow');for(const s of [-1.44,1.44])F.box(s,DECK+.004,a+3,.07,.012,5.96,0,9)}
  if(k>=1&&k<15){F.use('steel');for(const x of [2.3,3.9]){F.box(x,DECK+.02,a+3,.2,.04,6,0,9);F.box(x,DECK+.08,a+3,.07,.12,6,.008,9)}}
  if(k&1&&!well){
   F.use('warm',.5);F.box(0,-15.13,a+3,.16,.06,1.1,0);F.lamp([0,-15.3,a+3],[0,-1,0],{power:2.2,reach:9,glare:0,wide:-.2})
  }
 }
 for(const s of [-1,1]){floor(3.45*s-(s<0?.95:0),3.45*s+(s<0?0:.95),C-3.4,C+3.4)}
 for(const [p,q] of [[-6,-3.44],[3.44,6]])for(const [x,y] of [[-4.4,-1.5],[-1.5,1.5],[1.5,4.4]])floor(x,y,C+p,C+q)
 F.guard([4.42,DECK,C-18],[4.42,DECK,C+96]);F.guard([-4.42,DECK,C-18],[-4.42,DECK,C+21.4]);F.guard([-4.42,DECK,C+26.6],[-4.42,DECK,C+96])
 F.guard([-4.42,DECK,C-18],[4.42,DECK,C-18])

 // Pressurised walk to the hub, hung inside the truss under the barrel.
 F.within([0,-20.1,C],STBD,AFT,[0,-1,0],()=>{
  F.use('bone',.85);F.turn([[.02,-3.5],[.6,-3.38],[1.1,-3.05],[1.42,-2.55],[1.55,-2]],24)
  for(let k=0;k<16;k++){const y=6*k-(k?0:2);F.use('bone',.85);F.turn([[1.55,y],[1.55,6*k+1.4],[1.68,6*k+1.43],[1.68,6*k+1.6],[1.55,6*k+1.63],[1.55,6*k+4.4],[1.68,6*k+4.43],[1.68,6*k+4.6],[1.55,6*k+4.63],[1.55,6*k+6]],24)}
 })
 for(let k=1;k<16;k++)for(const s of [-1,1]){
  const z=C+6*k+3
  F.within([1.50*s,-19.86,z],[0,0,-s],UP,[s,0,0],()=>{ // ports look out between the diagonals
   F.use('slate');F.prism(clip(1.5,.62,.16),0,.12,2,0);F.use('glass');F.prism(clip(1.3,.46,.12),.10,.15,2,0)
   if(F.rand()<.8){F.use('pane',.5+.9*F.rand());F.prism(clip(1.22,.38,.1),.12,.18,2,0)}
  })
 }
 // Services to the capture bay. Port carries fluids, starboard the cables.
 const runs=[[-16.45,.17,'bone','WATER'],[-16.95,.13,'copper'],[-17.55,.24,'slate','CARBON'],[-18.15,.14,'ash','OXYGEN']]
 for(const [y,r,name,word] of runs){
  F.use(name);F.pipe([[-5.05,y,C+95],[-5.05,y,C+3.4],[-4.2,y-.3,C+1.9],[-.9,y-.3,C+.5]],r,10,.7)
  for(let z=C+9;z<C+94;z+=12){F.use('steel',.8);F.rod([-5.05,y,z-.09],[-5.05,y,z+.09],r*1.5,12,3)}
  if(word)for(const z of [C+14,C+50]){F.use('white');F.rod([-5.05,y,z-.9],[-5.05,y,z+.9],r+.006,10);F.mark('‹ '+word,[-5.07-r,y,z],AFT,UP,Math.min(.24,r*1.1),'black')}
 }
 for(let k=1;k<16;k++){
  F.use('slate');F.box(-4.92,-17.3,C+6*k,.14,2.5,.16,.02);F.use('frame');F.beam([-4.5,-15.7,C+6*k],[-4.95,-16.1,C+6*k],.14)
  F.use('slate');F.box(4.70,-16.51,C+6*k,.96,.07,.14,0);F.box(4.94,-16.7,C+6*k,.05,.56,.1,0)
 }
 for(const [y,w] of [[-16.42,.42],[-16.9,.3]]){
  F.use('ash',.8);F.box(4.94,y-.05,C+49,w,.03,92,0,6);for(const s of [-1,1])F.box(4.94+s*w/2,y,C+49,.02,.12,92,0,6)
  F.use('rubber');for(const s of [-1,0,1])F.rod([4.94+s*w*.28,y+.02,C+3],[4.94+s*w*.28,y+.02,C+95],.045,6)
 }
 // Lamp standards alternate across the deck and turn their backs to the ship.
 for(const [s,z] of [[-1,10],[1,16],[1,34],[-1,40],[1,52],[-1,58],[1,70],[-1,76],[1,88]])F.at(4.22*s,0,C+z,()=>{
  F.use('slate');F.box(0,DECK+.06,0,.3,.12,.3);F.rod([0,DECK,0],[0,-12.1,0],.05,8);F.rod([0,-12.1,0],[-.95*s,-11.92,0],.04,8)
  F.box(-1*s,-11.88,0,.95,.11,.3,.02);F.use('warm');F.box(-1*s,-11.945,0,.8,.02,.2,0)
  F.lamp([-1*s,-11.97,0],[0,-1,0],{power:3.4,reach:10,glare:.42,wide:.02})
 })
}

// The ship's own stations, every ten metres from her bow. Steady lights only.
function datum(F){
 const plate=(x,y,z,s,n)=>{
  F.use('slate');F.box(x,y,z,.06,.66,1.15);F.mark(String(n).padStart(2,'0'),[x+.045*s,y-.02,z],s>0?FORE:AFT,UP,.5,'white',96)
  F.use('cool');F.box(x+.04*s,y+.355,z,.1,.07,1.1,0);F.lamp([x+.1*s,y+.355,z],[s,.25,0],{tone:'cool',power:1.1,reach:4,glare:.55,wide:-.3})
 }
 for(const s of [-1,1])for(let n=60;n<=100;n+=10)plate(4.735*s,-15.42,n,s,n)
 // A three-chord boom sights the keel line under the forward half.
 const y=-17,tip=-3,root=C-18
 const at=i=>root+(tip-root)*i/18,leg=(z)=>[[-.75,y,z],[.75,y,z],[0,y-1.15,z]]
 for(let i=0;i<18;i++){
  const a=leg(at(i)),b=leg(at(i+1))
  for(let j=0;j<3;j++){
   F.use('frame',1.3);F.rod(a[j],b[j],.07,6);F.use('frame',1.1);F.rod(a[j],b[(j+1)%3],.035,5);F.rod(a[j],a[(j+1)%3],.035,5)
  }
 }
 F.use('frame');for(const s of [-1,1])F.beam([.75*s,y,root],[2.5*s,LOW+.3,root],.16)
 for(const s of [-1,1])F.beam([.75*s,y,root],[3.6*s,-15.6,root],.16)
 for(let n=0;n<=50;n+=10)for(const s of [-1,1])plate(.84*s,y-.33,n,s,n)
 F.use('slate');F.box(0,y-.45,tip-.05,2.1,2.1,.12);F.use('white',.3)
 F.mark('target',[0,y-.45,tip-.14],PORT,UP,1.9,'art');F.mark('target',[0,y-.45,tip+.04],STBD,UP,1.9,'art')
}

// A lit direction board over a walkway. Arrows are true for whoever faces it.
function board(F,z,half,fore,aft){
 F.at(0,0,z,()=>{
  F.use('slate')
  for(const s of [-1,1]){F.beam([half*s,DECK,0],[half*s,-11.72,0],.12);F.box(half*s,DECK+.04,0,.34,.08,.34,.01)}
  F.beam([-half-.06,-11.72,0],[half+.06,-11.72,0],.14);F.box(0,-12.08,0,2*half-.1,.62,.14,.02)
  F.use('sign');F.mark(fore,[0,-12.08,-.10],PORT,UP,.34,'white',96);F.mark(aft,[0,-12.08,.10],STBD,UP,.34,'white',96)
 })
}

// Capture control: two seats with a clear sight of the head. No readouts are
// drawn here, since nothing on the station reports to SCS.
function control(F,G){
 const here=[-2.95,DECK,C+17.5]
 F.at(...here,()=>{
  F.use('slate');F.box(0,.13,0,2.74,.26,4.7)
  F.use('bone');F.box(-1.3,1.32,0,.12,2.2,4.6,.02,1.1);F.box(0,1.32,2.24,2.5,2.2,.12,.02,1.1)
  F.box(1.3,.62,0,.12,.76,4.6,.02,1.1);F.box(0,.62,-2.24,2.5,.76,.12,.02,1.1)
  F.use('slate')
  for(const x of [-1.3,-.43,.43,1.3])F.beam([x,.98,-2.26],[x,2.44,-2.5],.075)
  for(const z of [-1.15,0,1.15,2.24])F.beam([1.31,.98,z],[1.31,2.44,z],.075)
  F.use('bone');F.box(0,2.54,-.12,3.1,.24,5.15,.05,1.3);F.use('slate');F.box(0,2.5,-2.82,3.1,.07,.34,.01)
  F.use('deck');F.box(0,.28,0,2.5,.06,4.4,0,.9)
  for(const z of [-1.25,-.1,1.05]){ // equipment racks on the port wall
   F.use('ash');F.box(-1.06,1.25,z,.36,1.8,1.05,.02,.8);F.use('slate')
   for(let i=0;i<4;i++)F.box(-.87,.65+.4*i,z,.02,.34,.9,0);F.use('steel');F.rod([-.84,.6,z+.4],[-.84,1.95,z+.4],.014,5)
  }
  F.use('slate');F.box(.1,.9,-1.84,2.2,.07,.62,.015,.8);F.box(.1,.6,-1.98,2,.56,.28,.015);F.box(1,.9,.15,.46,.07,2.9,.015,.8)
  for(const x of [-.35,.62]){F.use('rubber');F.box(x,.74,-1.12,.48,.11,.48,.03);F.box(x,1.14,-.87,.46,.68,.09,.03);F.use('steel');F.rod([x,.3,-1.1],[x,.7,-1.1],.05,10)}
  F.use('warm',.7);F.box(0,2.39,-.2,.16,.06,3.5,0)
  for(const z of [-1.4,.7])F.lamp([0,2.33,z],[0,-1,0],{tone:'white',power:2.6,reach:3.6,glare:0,wide:-.25})
  F.use('bone');F.mark('CONTROL',[1.38,.63,.1],FORE,UP,.30,'black');F.mark('CAPTURE CONTROL',[0,.63,-2.325],PORT,UP,.22,'black')
  F.use('slate');F.box(.25,1.30,2.33,.98,2.06,.07,.02);F.use('yellow');F.box(.25,2.4,2.34,1.1,.06,.09,0);F.use('steel');F.box(.58,1.3,2.39,.05,.3,.05,.01)
  F.use('ash');F.box(-.55,2.88,1.1,1.1,.44,1.5,.04);F.use('slate');for(let i=0;i<6;i++)F.box(-.55,2.78+.05*i,1.87,.95,.02,.05,0)
  F.use('steel');F.rod([1.25,2.66,1.9],[1.25,3.9,1.9],.018,5);F.rod([1.05,2.66,1.9],[1.05,3.5,1.9],.014,5);F.rod([.6,2.66,.6],[.6,2.95,.6],.05,8);F.use('white');F.rod([.6,2.95,.6],[.6,3.05,.6],.34,20,3)
  for(const x of [-1.15,1.15]){ // work lights trained on the shaft
   F.use('slate');F.rod([x,2.66,-2.2],[x,2.84,-2.2],.03,6);F.box(x,2.92,-2.25,.36,.2,.2,.02);F.use('warm');F.box(x,2.92,-2.36,.30,.14,.02,0)
   F.lamp([x,2.92,-2.4],[.2,-.06,-1],{tone:'white',power:120,reach:24,glare:.42,wide:.8})
  }
 })
 G.at(...here,()=>{
  G.sheet([1.32,1,2.24],[1.32,1,-2.26],[1.32,2.4,-2.5],[1.32,2.4,2.24],9);G.sheet([1.3,1,-2.28],[-1.3,1,-2.28],[-1.3,2.4,-2.52],[1.3,2.4,-2.52],9)
 })
}

// Mooring arm for deeper hulls, folded on its transit lock. Drawn to starboard.
function cradle(F){
 const S=[6.1,-14.75,0],E=[19.4,-13.2,0],W=[9.2,-12.16,0]
 const boom=(p,q,draw)=>{const X=unit(add(q,p,-1));F.within(p,X,[-X[1],X[0],0],AFT,()=>draw(span(p,q)))}
 const inset=(x,y,w,h,z)=>{for(const [a,b] of [[z,z+.03],[-z-.03,-z]])F.prism(clip(w,h,.16).map(([u,v])=>[u+x,v+y]),a,b,3,0)}
 F.use('ash');F.box(5.5,-17.1,0,1.9,3.2,2.8,.08,1.6);F.use('slate');F.box(5.64,-17.25,0,1.9,1.5,1.8,.05,1.6)
 F.use('frame');for(const s of [-1,1])F.beam([4.7,-18.3,1.1*s],[3.2,-19.7,1.1*s],.22)
 F.use('steel');F.rod([5.7,-15.55,0],[5.7,-15.2,0],.98,32,2)
 F.use('slate',1.2);for(const z of [.46,-.62])F.prism([[4.95,-15.24],[7,-15.24],[6.5,-14.34],[5.7,-14.34]],z,z+.16,3,0)
 F.use('steel');F.rod([6.1,-14.75,-.72],[6.1,-14.75,.72],.24,18,3)
 boom(S,E,L=>{
  F.use('bone');F.prism([[-.35,-.42],[.6,-.5],[5,-.78],[L-1,-.44],[L+.3,-.40],[L+.3,.40],[L-1,.46],[4,.60],[-.35,.44]],-.40,.40,3,0,3)
  F.use('frame',.75);for(const [x,w,h] of [[2.4,2.3,.60],[5.3,2.7,.80],[8.5,2.7,.64],[11.1,1.5,.46]])inset(x,-.07,w,h,.40)
  F.use('yellow');F.box(L-1.35,0,0,.46,.98,.85,.012)
  for(const s of [-.56,.56]){
   F.use('slate');F.rod([.2,-1,s],[3.6,-.84,s],.15,14,3);F.use('steel');F.rod([3.6,-.84,s],[5.6,-.62,s],.09,12);F.use('slate');F.box(5.6,-.6,.87*s,.4,.36,.30,.02)
  }
  F.use('rubber');for(const s of [-.14,0,.14])F.pipe([[-.4,.5,s],[1,.64,s],[4,.70,s],[L-1.2,.57,s],[L+.05,.72,s],[L+.8,.3,s]],.045,6,.4)
  F.use('steel');for(const x of [1.6,4,6.6,9.4])F.box(x,.62-.02*Math.abs(x-4),0,.09,.16,.44,0)
 })
 F.use('steel');F.rod(add(E,AFT,-.66),add(E,AFT,.66),.60,28,3);F.use('yellow');F.rod(add(E,AFT,-.71),add(E,AFT,.71),.42,24,3);F.use('slate');F.rod(add(E,AFT,-.76),add(E,AFT,.76),.2,12,3)
 boom(E,W,L=>{
  F.use('ash');F.prism([[-.3,-.38],[2.4,-.52],[L,-.30],[L+.25,-.2],[L+.25,.2],[L,.30],[2.4,.42],[-.3,.38]],-.30,.30,3,0,3)
  F.use('frame',.75);for(const [x,w,h] of [[2.3,2,.52],[4.9,2.2,.48],[7.4,1.9,.38]])inset(x,-.03,w,h,.30)
 })
 F.use('steel');F.rod(add(W,AFT,-.42),add(W,AFT,.42),.33,20,3);F.rod(W,[9.2,-11.7,0],.2,14)
 F.use('slate');F.box(9.2,-11.66,0,1.5,.16,2.3,.03);F.use('rubber');for(const i of [-1,0,1])for(const j of [-1,0,1])F.box(9.2+.45*i,-11.53,.72*j,.38,.12,.6,.03)
 F.use('yellow');F.beam([10.1,-13.85,0],[10.1,-12.45,0],.2)
}

function crate(F,x,y,z,paint,word){
 F.at(x,y,z,()=>{
  F.use(paint);F.box(0,1.3,0,2.32,2.5,5.94,.02,2)
  for(const s of [-1,1]){
   for(let i=0;i<19;i++)F.box(1.18*s,1.3,-2.7+.3*i,.05,2.3,.14,0)
   F.box(1.205*s,1.72,.7,.03,.76,2.9,0);F.mark(word,[1.235*s,1.72,.7],s>0?FORE:AFT,UP,.56,paint==='bone'?'black':'white',96)
  }
  F.use('slate')
  for(const s of [-1,1]){for(const t of [-1,1])F.box(1.17*s,1.3,2.98*t,.16,2.6,.16,.012);for(const h of [.07,2.53])F.box(1.17*s,h,0,.16,.14,5.8,0)}
  F.use('steel',.8);for(const t of [-1,1])for(const u of [-.75,-.3,.3,.75])F.rod([u,.2,3*t],[u,2.4,3*t],.026,5)
 })
}

// Stores pier, sixty metres to port. Local z runs outboard from the keel, so
// local x is aft and the ship lies on the negative side.
const PIER=C+24
function stores(F){
 F.within([-4.5,0,PIER],AFT,UP,PORT,()=>{
  const top=-15.4,low=-19
  for(let i=0;i<10;i++){
   const a=6*i,b=a+6
   for(const s of [-1,1]){
    F.use('frame');F.beam([2.5*s,top,a],[2.5*s,top,b],.34);F.beam([2.5*s,top,a],[0,low,a],.2);F.beam([2.45*s,-15.11,a],[2.45*s,-15.11,b],.2,.26)
    F.use('frame',1.2);F.rod([2.5*s,top,a],[0,low,b],.09,8);F.use('slate');F.box(2.5*s,-15.72,a,.38,.3,.9,.02)
    for(const z of [a,a+3]){F.use('deck');F.box(1.19*s,DECK-.05,z+1.5,2.34,.1,2.97,.014,1.5)}
   }
   F.use('frame');F.beam([0,low,a],[0,low,b],.38);F.beam([-2.5,top,a],[2.5,top,a],.2,.3);F.beam([-2.5,top,a],[2.5,top,b],.12)
  }
  for(const s of [-1,1])F.guard([2.42*s,DECK,.4],[2.42*s,DECK,60]);F.guard([-2.42,DECK,60],[2.42,DECK,60])
  F.use('yellow');F.box(-.42,DECK+.004,31,.07,.012,54,0,6)
  board(F,1.7,1.9,'STORES','← CAPTURE   HUB →')
  const load=[[8.4,'bone','FILTERS'],[14.8,'oxide','SPARES'],[21.2,'slate','TOOLS'],[27.6,'bone','STORES'],[43.5,'oxide','WATER'],[49.9,'ash','SPARES']]
  for(const [z,paint,word] of load)crate(F,1.02,DECK,z,paint,word)
  crate(F,1.02,DECK+2.62,27.6,'oxide','CARBON');crate(F,1.02,DECK+2.62,46.6,'bone','FILTERS')

  // Slung tanks. Their sizes are storage for the berth, not the ship's count.
  for(const [z,word,paint] of [[16,'WATER','bone'],[31,'CARBON','slate'],[46,'OXYGEN','ash']]){
   F.within([0,-22.05,z],STBD,AFT,[0,-1,0],()=>{
    const r=2.5,h=2.9,rows=[]
    for(let q=-90;q<=90;q+=15)rows.push([Math.max(.02,r*Math.cos(q*RAD)),(q<0?-h:h)+r*Math.sin(q*RAD)*.8]);rows.splice(6,0,[r,-h],[r,0])
    F.use(paint);F.turn(rows,40);F.use('steel');for(const y of [-2.1,2.1])F.turn([[2.5,y-.14],[2.56,y-.12],[2.56,y+.12],[2.5,y+.14]],40)
    F.use('copper');F.pipe([[0,h+1.9,0],[0,h+2.7,0],[0,h+2.7,-3]],.11,10)
   })
   F.use('frame');for(const t of [-2.1,2.1])for(const s of [-1,1])F.beam([.15*s,low,z+t],[1.5*s,-20.1,z+t],.16)
   F.use(paint);F.mark(word,[-2.535,-22.05,z],AFT,UP,.95,paint==='slate'?'white':'black',140)
  }

  // Portal crane, parked clear of the load.
  F.at(0,0,35.5,()=>{
   for(const s of [-1,1]){
    for(const t of [-1,1]){F.use('yellow');F.beam([2.2*s,DECK+.3,1.7*t],[2*s,-8.1,.7*t],.26);F.use('slate');F.box(2.2*s,DECK+.17,1.7*t,.3,.34,.8,.03)}
    F.use('yellow');F.beam([2.12*s,-12.2,-1.3],[2.12*s,-12.2,1.3],.16);F.beam([-2.5,-7.95,.7*s],[6.4,-7.95,.7*s],.26,.5,3)
   }
   for(const x of [-2.4,0,2.4,6.3])F.beam([x,-7.95,-.7],[x,-7.95,.7],.18,.3)
   F.use('slate');F.box(4.3,-7.62,0,1.2,.5,1.8,.04);F.use('steel',.7);for(const [x,z] of [[-.3,-.4],[.3,-.4],[-.3,.4],[.3,.4]])F.rod([4.3+x,-7.8,z],[4.3+x,-11.9,z],.022,4)
   F.use('yellow');F.box(4.3,-12,0,1.5,.2,2.4,.03);F.use('bone');F.box(-2,-9.03,0,1.1,1.7,1.2,.05);F.use('glass');F.box(-2.02,-8.9,0,1.15,.7,1.02,0);F.box(-2,-8.9,0,.98,.7,1.25,0)
   F.use('warm');F.box(2.4,-8.13,0,.3,.07,.9,0);F.lamp([2.4,-8.2,0],[0,-1,0],{tone:'white',power:12,reach:13,glare:.5,wide:.2})
  })

  // Lighting mast at the head of the pier. It stands outboard of her beam.
  F.at(-1.4,0,57,()=>{
   const ring=y=>[0,120,240].map(q=>[.55*Math.cos(q*RAD),y,.55*Math.sin(q*RAD)])
   for(let y=DECK;y<7;y+=2){
    const a=ring(y),b=ring(y+2)
    for(let j=0;j<3;j++){F.use('frame',1.3);F.rod(a[j],b[j],.055,6);F.use('frame',1.1);F.rod(a[j],b[(j+1)%3],.03,5);F.rod(b[j],b[(j+1)%3],.03,5)}
   }
   F.use('slate');F.turn([[.3,7],[1.25,7],[1.3,7.06],[1.25,7.14],[.02,7.16]],24);F.ladder(.62,0,DECK,7.1,1,0)
   for(const [x,z,d] of [[-.9,-.5,[-.06,-.62,-.78]],[.9,-.5,[.10,-.70,-.70]],[0,-1.1,[0,-.45,-.9]]]){
    F.use('slate');F.box(x,6.78,z,.62,.44,.34,.03);F.use('warm');F.box(x,6.66,z-.17,.52,.28,.05,0)
    F.lamp([x,6.6,z-.25],unit(d),{tone:'white',power:95,reach:40,glare:1.1,wide:.5})
   }
   F.use('steel');F.rod([.3,7.1,.4],[.3,9.4,.4],.03,6);F.rod([-.3,7.1,.5],[-.3,8.6,.5],.02,5);F.use('white');F.within([.1,7.9,.6],STBD,[0,.5,.866],[0,-.866,.5],()=>F.turn([[.05,-.16],[.42,-.05],[.66,.12],[.63,.13],[.40,-.02],[.05,-.12]],24))
  })

  // Tug berth on the end node.
  F.use('ash');F.box(0,-17,61,3.2,3.6,2.3,.1,1.6);F.use('slate');F.box(0,-17,62.1,2.9,2.9,.3,.06)
  F.within([0,-17,62.2],STBD,AFT,[0,-1,0],()=>{
   // Leave a lined slot in the aft side of the rim for the shore line.
   const rim=[[1.28,0],[1.28,.42],[1.14,.56],[.86,.56],[.86,.05]]
   F.use('steel');F.turn(rim,36,0,346)
   for(const q of [0,346*RAD])lid(F,rim.map(([r,y])=>[r*Math.cos(q),y,r*Math.sin(q)]),q===0)
  })
  // Shore socket on the berth plate, facing aft through the rim.
  F.use('steel');F.box(-.13,-16.9,62.48,.24,.24,.46,.018)
  F.use('ash');F.mark('TUGS',[-1.66,-16.4,61],AFT,UP,.8,'black',140);F.use('red');F.box(0,-15.12,62,.3,.2,.2,0)
 })
}

const loft=(F,a,b,cell=3)=>{F.shift();a.forEach((p,i)=>{const j=(i+1)%a.length;F.sheet(p,a[j],b[j],b[i],cell)})}
// Close a counter-clockwise outline, facing the way it was drawn or back.
const lid=(F,p,back,cell=4)=>{
 const c=[0,1,2].map(k=>p.reduce((n,v)=>n+v[k],0)/p.length)
 F.shift();p.forEach((a,i)=>{const b=p[(i+1)%p.length];back?F.sheet(b,a,c,c,cell):F.sheet(a,b,c,c,cell)})
}
// A window on a face whose normal is local z. Some rooms are dark.
function port(F,x,y,z,w=1.2,h=.6,lit=.68){
 F.at(x,y,z,()=>{
  F.use('slate');F.prism(clip(w+.3,h+.3,.16),-.06,.10,2,0);F.use('glass');F.prism(clip(w+.04,h+.04,.11),.04,.15,2,0)
  if(F.rand()<lit){F.use('pane',.4+1.1*F.rand()*F.rand());F.prism(clip(w-.1,h-.1,.08),.1,.20,2,0)}
 })
}

// The crescent: two hundred and ten degrees of ring, thickest where it meets
// the hub and drawn out fine toward the port tip. Local x runs along it.
const RING={x:-12,y:10,z:180,R:50,from:112*RAD},ARC=210*RAD*50,BAYS=30,STEP=ARC/BAYS
const girth=s=>{const t=sat(s/ARC);return mix(.42,1,ease(t/.55))*mix(.5,1,ease((1-t)/.22))}
const section=(s,less=0)=>{const g=girth(s),w=13*g-less;return clip(9*g-less,w,.17*w).map(([u,v])=>[s,u,v])}
function crescent(F){
 F.arc=RING
 const open=new Set([3,8,13,25,27,28])
 for(let k=0;k<=BAYS;k++){
  if(k>20&&k<25)continue // the hub stands here, with an open bay inside it
  const s=k*STEP,h0=9*girth(s),w0=13*girth(s)
  F.use(k%3?'slate':'bone');loft(F,section(s-.42),section(s+.42));loft(F,section(s+.42),section(s+.42,.95));loft(F,section(s-.42,.95),section(s-.42))
  F.use('frame');F.box(s,h0/2+.24,0,.34,.56,.55*w0,.02)
  // A steady marker on every rib lets the eye count the structure's length.
  F.use('warm');F.box(s,.24*h0,w0/2+.05,.34,.22,.14,0);F.lamp([s,.24*h0,w0/2+.14],[0,0,1],{tone:'white',power:1.2,reach:5,glare:.55,wide:-.3})
  if(k%3===1){
   F.use('frame');F.beam([s,-.2*h0,w0/2-.1],[s,-.30*h0,w0/2+1.9],.16);F.use('slate');F.box(s,-.30*h0,w0/2+1.9,1.1,.34,.5,.03)
   F.use('warm');F.box(s,-.30*h0+.18,w0/2+1.82,.95,.04,.34,0);F.lamp([s,-.30*h0+.25,w0/2+1.8],[0,.60,-.80],{power:16,reach:16,glare:.7,wide:.05})
  }
  if(k===BAYS)break
  const a=s+.42,b=s+STEP-.42,m=s+STEP/2,g=girth(m),h=9*g,w=13*g,A=section(a,.95),B=section(b,.95)
  if(open.has(k)){
   F.use('slate',.8);lid(F,section(s+.4,.95),0);lid(F,section(s+STEP-.4,.95),1)
   A.forEach((p,i)=>{
    const j=(i+1)%8
    F.use('frame');F.beam(p,B[i],.32);F.use('frame',1.2);i&1?F.rod(p,B[j],.1,7):F.rod(A[j],B[i],.1,7)
   })
   F.use('bone');F.rod([a-.3,0,.12*w],[b+.3,0,.12*w],1.6*g,22);F.use('foil');F.rod([a+.3,.1*h,-.24*w],[b-.3,.1*h,-.24*w],1.15*g,18,3)
   F.use('copper');for(const u of [-.24,-.18,-.12])F.rod([a-.3,u*h,.34*w],[b+.3,u*h,.34*w],.09,7)
   F.use('warm',.6);F.box(a+.1,.26*h,0,.1,.3,.9,0);F.lamp([a+.2,.26*h,0],[.9,-.45,0],{power:16,reach:9,glare:0,wide:-.2})
  }else{
   F.use(k%4===1?'ash':'bone',.92);loft(F,A,B,2.7)
   const face=(w-.95)/2,out=(h-.95)/2
   for(const u of g>.72?[-1.3,1.3]:[0])for(let i=-1;i<2;i++)port(F,m+1.62*i,u,face)
   if(k&1)for(let i=-1;i<2;i++)F.within([m+1.6*i,out,.14*w],STBD,FORE,UP,()=>port(F,0,0,0,1,.5))
   F.use('slate');F.box(m-1.5,(g>.72?2.05:1)*g,face+.14,1.5,.34,.34,.02);F.box(m+1.3,-.05*h-(g>.72?0:.9),face+.1,1.9,.2,.26,.02)
   F.use('ash');F.box(m+(F.rand()-.5)*2,out+.2,-.2*w,1.7,.5,1.5,.05);F.use('steel');F.box(m+1.8,out+.15,.33*w,.6,.34,.6,.04)
  }
  // Ablative liner on the corridor side. It overlaps the ribs, plate to plate.
  F.use('tile',.8+.4*F.rand());F.box(m,-h/2-.05,0,STEP-.22,.72,.86*w,.09,3)
  const g1=girth(s+STEP);F.use('tile',1.5);F.beam([s+.11,-h0/2-.2,.43*w0+.1],[s+STEP-.11,-4.5*g1-.2,5.59*g1+.1],.5,1.05,3)
 }
 const nodes=(u,v)=>Array.from({length:BAYS+1},(_,k)=>{const g=girth(k*STEP);return [k*STEP,4.5*g+u,13*g*v]})
 for(const [u,v,r,paint] of [[.72,-.19,.26,'bone'],[.64,-.10,.16,'copper'],[.66,.0,.18,'slate'],[.60,.08,.12,'ash']]){F.use(paint);F.pipe(nodes(u,v),r,9,1)}
 F.use('slate');lid(F,section(-.42),1);lid(F,section(ARC+.42),0)
 // Traffic lantern at the port tip, glazed all round above the whole yard.
 F.within([-.4,0,0],UP,PORT,AFT,()=>{
  F.use('bone');F.turn([[1.2,-.1],[2.1,-.1],[2.35,.3],[2.35,.9],[2,1.1]],28);F.use('pane',.85);F.turn([[1.95,1.1],[1.95,2.6]],28)
  F.use('slate');for(let i=0;i<14;i++)round(F,i*360/14,()=>F.box(1.98,1.85,0,.12,1.5,.09,0))
  F.use('bone');F.turn([[1.9,2.55],[2.5,2.55],[2.55,2.62],[2.5,2.95],[1.3,3.5],[.02,3.6]],28)
  F.use('steel');F.rod([0,3.5,0],[0,15,0],.11,8);F.rod([0,15,0],[0,21,0],.05,6);F.use('frame',1.3)
  for(const [y,r] of [[6,1.6],[9,1.3],[12,1],[15,.7]])for(const q of [0,60,120])round(F,q,()=>F.rod([-r,y,0],[r,y,0],.035,5))
  F.use('white');F.turn([[.1,4.9],[.9,5.1],[1.3,5.6],[1.26,5.62],[.86,5.16],[.1,4.98]],24)
 })
 // Starboard tip: reserve sphere in a cradle ring.
 F.use('foil');F.within([ARC+3.9,0,0],UP,STBD,FORE,()=>F.turn(Array.from({length:13},(_,i)=>{const q=(15*i-90)*RAD;return [Math.max(.02,3*Math.cos(q)),3*Math.sin(q)]}),32))
 F.use('steel');F.within([ARC+1.2,0,0],UP,STBD,FORE,()=>F.turn([[1.5,-1],[1.9,-1],[2,.2],[1.7,.9],[1.5,.9]],28))
 F.arc=null
}

// The hub closes the keel and the crescent. The brow shades its windows and
// takes what reaches this far down the drive corridor.
function hub(F){
 const flat=(p,z)=>p.map(([x,y])=>[x,y,z])
 F.at(-12,0,0,()=>{
  const outer=clip(30,26,5).map(([x,y])=>[x,y-33]),door=clip(18,9,1.5).map(([x,y])=>[x,y-36])
  F.use('ash');loft(F,flat(outer,167),flat(outer,193),3);lid(F,flat(outer,193),0);loft(F,flat(door,167),flat(outer,167),2.4)
  F.use('bone',.8);loft(F,flat(door,183),flat(door,167),2);lid(F,flat(door,183),1,2.5)
  F.use('yellow');for(const [a,b] of door.map((p,i)=>[p,door[(i+1)%8]]))F.beam([...a,166.95],[...b,166.95],.4,.4,3)
  F.within([0,0,0],AFT,UP,PORT,()=>{F.use('bone');F.prism([[163,-18.6],[167,-20.4],[191,-20.4],[191,-17],[187,-12.6],[171,-12.6],[163,-15.6]],-18,16,3,0,3.2)}) // over both keel chords
  F.use('frame');for(const x of [-15.4,-7.7,0,7.7,15.4])F.beam([x,-15.5,163.3],[x,-12.5,171.2],.3,.9,3)
  for(let j=0;j<7;j++){
   const z=163.7+1.15*j,q=39*RAD
   F.use('tile',.9+.5*F.rand());F.within([0,-15.35+.375*(z-163),z],STBD,[0,Math.cos(q),-Math.sin(q)],[0,Math.sin(q),Math.cos(q)],()=>F.box(0,0,0,31.4,.15,1.15,.03,3.5))
  }
  F.use('bone');F.mark('BERTH',[-7.4,-17.1,162.93],PORT,UP,2.1,'black',200)
  // Where the keel lands, with a door for the people who walk it.
  F.use('slate');F.box(12,-20.6,165.9,10.4,5.6,3.2,.1,1.8);F.use('bone');F.box(12,-13.6,164.5,3.7,2.8,3.6,.08,1.2)
  F.use('slate');F.box(12,-13.86,162.68,1.7,2.28,.12,.03);F.use('ash');F.box(12,-13.9,162.63,1.3,2.1,.1,.03)
  F.use('sign');F.mark('HUB',[12,-12.5,162.66],PORT,UP,.42,'white',96);F.use('warm');F.box(12,-12.17,162.8,1.8,.08,.3,0)
  F.lamp([12,-12.25,162.4],[0,-.9,-.35],{power:9,reach:10,glare:.5,wide:0})
  for(const s of [-1,1]){
   F.use('slate');F.box(17.2*s,-31,180,5.8,15,19,.3,2.6);F.use('frame');for(const z of [172,180,188])F.box(20.1*s,-31,z,.5,15.6,.8,.05)
   for(const y of [-26.2,-29.2,-32.2,-35.2]){
    // The crescent leaves through this wall and covers the lower rows.
    if(y>-31)for(const z of [174.2,176.4,178.3,181.9,184,186])F.within([20.06*s,y,z],s<0?AFT:FORE,UP,[s,0,0],()=>port(F,0,0,0,1.15,.6))
    F.within([17.2*s,y,170.5],PORT,UP,FORE,()=>{for(const x of [-1.5,.1,1.7])port(F,x,0,0,1,.6)})
   }
  }
  for(const y of [-23,-26.2])for(let x=-12;x<=12;x+=2)if(y<-24||x<5)F.within([x,y,167],PORT,UP,FORE,()=>port(F,0,0,0,1.25,.66,.75))
  // Gallery across the front, then the open tug bay under it.
  F.use('deck');F.box(0,-29.4,166.1,23,.14,1.8,.02,1.5);F.guard([-11.4,-29.33,165.3],[11.4,-29.33,165.3]);F.use('frame');for(let x=-11;x<=11;x+=2.75)F.beam([x,-29.5,165.4],[x,-31,167],.12)
  F.use('slate');F.box(-9.6,-28.24,166.96,1.3,2.18,.12,.03);F.use('yellow');F.box(-9.6,-27.1,166.94,1.4,.07,.14,0)
  const sole=-40.5
  F.use('yellow');for(const x of [-5,5])F.box(x,sole+.03,174.5,.16,.02,14,0,5);for(const x of [-4.8,0,4.8])F.mark('hazard',[x,sole+.04,167.8],PORT,AFT,.6,'art')
  for(const z of [170,174.5,179])for(const x of [-4.6,4.6]){F.use('warm');F.box(x,-31.56,z,.36,.1,2.8,0);F.lamp([x,-31.7,z],[0,-1,-.12],{power:18,reach:15,glare:.8,wide:-.1})}
  F.use('steel');for(const x of [-7.3,7.3])F.beam([x,-31.73,167.4],[x,-31.73,182.9],.3,.5);F.use('yellow');F.beam([-7.3,-32.2,176.6],[7.3,-32.2,176.6],.5,.6);F.use('slate');F.box(-2.2,-32.7,176.6,1.3,.6,1.1,.04)
  F.use('deck');F.box(0,-36.3,182.2,17.6,.14,1.7,.02,1.5);F.guard([-8.7,-36.23,181.45],[8.7,-36.23,181.45])
  F.use('slate');for(const x of [-6,0,6]){F.box(x,-35.2,182.96,1.3,2.1,.1,.02);F.box(x,-39.3,182.96,2.6,2.4,.12,.03)}
  F.use('bone',.8);F.mark('TUG BAY',[0,-33.6,182.92],PORT,UP,1.1,'black',140)
  crate(F,-6.1,sole,177.7,'oxide','SPARES');crate(F,-3.5,sole,177.7,'slate','TOOLS');crate(F,-6.1,sole+2.62,177.7,'bone','FILTERS');crate(F,6.1,sole,177.7,'ash','SPARES')
  for(const x of [-13.4,-7,-.6]){F.use('slate');F.box(x,-19.6,165,1.3,.5,.6,.04);F.use('warm');F.box(x,-19.88,165,1.1,.06,.42,0);F.lamp([x,-20,165],[0,-.93,.36],{power:26,reach:28,glare:.9,wide:.1})}
  // Plant deck and the two radiator wings below.
  F.use('slate');F.prism([[-9,-54],[9,-54],[12.5,-45.6],[-12.5,-45.6]],171,189,3,0,3)
  F.use('frame');for(const z of [173,180,187])F.box(0,-50,z,22.4,1,.7,.06)
  for(const s of [-1,1]){
   const x=8.2*s
   F.use('frame');F.beam([x,-53.5,180],[x,-110,180],.8,.8,2);F.beam([x,-53.5,186],[x,-66,180.3],.35)
   for(let j=0;j<8;j++)for(const t of [-1,1]){
    const y=-59.4-6.5*j,u=x+2.32*t
    F.use('white',.66);F.box(u,y,180,3.9,6.1,.12,.03,3.2);F.use('steel',.85);for(let i=-2;i<3;i++)F.rod([u-1.95,y+1.2*i,179.9],[u+1.95,y+1.2*i,179.9],.07,5)
    F.use('frame');F.box(u+1.98*t,y,180,.14,6.4,.3,.02);F.box(u,y+3.18,180,4,.13,.28,0)
   }
   F.use('warm');F.box(x,-54.2,177.4,2.4,.12,.5,0);F.lamp([x,-54.4,177.3],[0,-.985,.17],{tone:'white',power:200,reach:52,glare:.8,wide:.84})
  }
  F.use('frame');for(const y of [-66,-86,-108])F.beam([-8.2,y,180.5],[8.2,y,180.5],.3)
  F.use('copper');for(const x of [-7.5,-7.2,7.2,7.5])F.rod([x,-53.8,179.3],[x,-110,179.3],.09,7)
 })
}

// Yard tug, nose along local z. Red is on her own port side.
function tug(F){
 const along=fn=>F.within([0,0,0],STBD,AFT,[0,-1,0],fn) // turn about the keel line
 F.use('oxide',1.1);F.prism(clip(2.3,1.9,.45),-1.7,.7,3,.02,1.3);F.use('bone');F.box(0,.98,-.6,1.5,.14,2,.03);F.box(0,-.98,-.6,1.5,.14,2,.03)
 F.use('bone');F.within([0,0,0],AFT,UP,PORT,()=>F.prism([[.65,-.75],[1.45,-.7],[1.6,.2],[1.95,.38],[1.72,1.05],[1.3,1.42],[.65,1.42]],-.85,.85,3,0))
 // The screen looks out over the docking ring.
 F.use('glass');F.sheet([-.72,.42,1.965],[.72,.42,1.965],[.72,.98,1.773],[-.72,.98,1.773],2)
 for(const s of [-1,1])F.within([.86*s,.75,1.18],s<0?AFT:FORE,UP,[s,0,0],()=>{F.use('glass');F.prism(clip(.62,.5,.12),0,.03,2,0)})
 F.use('steel');along(()=>{F.turn([[.5,1.5],[.62,2.3],[.84,2.36],[.84,2.6],[.62,2.6],[.56,2.2]],28)})
 for(const q of [30,150,270])F.within([0,0,0],[Math.cos(q*RAD),Math.sin(q*RAD),0],[-Math.sin(q*RAD),Math.cos(q*RAD),0],AFT,()=>{
  F.use('yellow');F.beam([1.05,0,.4],[1.35,0,1.6],.16);F.beam([1.35,0,1.6],[.95,0,2.5],.12);F.use('rubber');F.box(.92,0,2.52,.16,.34,.2,.02)
 })
 F.use('frame');F.box(0,0,-2.25,1.1,1.1,1.2,.04);for(const s of [-1,1])for(const t of [-1,1])F.beam([.9*s,.7*t,-1.7],[.55*s,.45*t,-3],.11)
 for(const s of [-1,1])for(const t of [-1,1]){
  F.within([1.02*s,.72*t,-2.3],STBD,UP,AFT,()=>{F.use('foil');F.turn(Array.from({length:9},(_,i)=>{const q=(22.5*i-90)*RAD;return [Math.max(.01,.58*Math.cos(q)),.58*Math.sin(q)]}),16)})
  F.use('slate');F.box(1.32*s,.82*t,-.9,.5,.22,.3,.02);F.use('frame') // attitude jets, one fore and aft pair a corner
  for(const d of [-1,1])F.rod([1.5*s,.82*t,-.9+.14*d],[1.5*s,.82*t,-.9+.32*d],.07,8)
 }
 for(const s of [-1,1]){
  F.within([.42*s,0,0],STBD,AFT,[0,-1,0],()=>{F.use('frame',.8);F.turn([[.34,-3.55],[.38,-3.55],[.17,-2.9],[.2,-2.7]],18);F.use('rubber');F.turn([[.15,-2.92],[.34,-3.54]],18)})
  F.use('steel');F.beam([.8*s,-1.3,-1.5],[.8*s,-1.3,.9],.1);for(const z of [-1.2,.5])F.beam([.8*s,-.9,z],[.8*s,-1.3,z],.08)
  F.use('slate');F.box(.6*s,1.5,1.1,.26,.2,.24,.02);F.use('warm');F.box(.6*s,1.5,1.23,.2,.14,.02,0)
  F.use(s>0?'red':'green');F.box(1.17*s,.35,.3,.07,.1,.16,0)
  F.use('oxide',1.1);F.within([1.175*s,.05,-.62],s<0?AFT:FORE,UP,[s,0,0],()=>F.mark('TUG',[0,0,0],STBD,UP,.52,'white',96))
 }
}
// Deck trolley on the starboard rails, tools aft, mast folded.
function trolley(F){
 F.use('slate');F.box(0,.52,0,1.76,.3,3.3,.03);F.use('steel',.8)
 for(const s of [-.8,.8])for(const z of [-1.2,1.2]){F.rod([s-.07,.3,z],[s+.07,.3,z],.17,16,3);F.box(s*.92,.42,z,.1,.3,.36,.01)}
 F.use('yellow');F.box(0,.98,-1,1.5,.62,1.1,.05);F.box(0,.7,1.68,1.76,.14,.06,.01);F.box(0,.7,-1.68,1.76,.14,.06,.01)
 F.use('ash');F.box(-.3,.92,.75,1,.5,1.4,.03);F.use('oxide');F.box(-.3,1.3,.5,.7,.26,.7,.03)
 F.use('steel');F.rod([.55,.67,.3],[.55,1.55,.3],.11,14,2);F.use('yellow');F.beam([.55,1.5,.3],[.55,1.72,-1.3],.14);F.beam([.55,1.72,-1.3],[.55,1.5,1.2],.1)
 F.use('slate');F.box(0,1.36,-1.5,.9,.16,.14,.01);F.use('warm');F.box(0,1.36,-1.585,.8,.1,.02,0)
}
// Suited rigger, feet at the origin and facing local z.
function rigger(F){
 const cap=(y,z,r,bow,a0=0,a1=360)=>F.at(0,y,z,()=>F.turn(bow.map(q=>[Math.max(.004,r*Math.cos(q*RAD)),r*Math.sin(q*RAD)]),16,a0,a1))
 for(const s of [-1,1]){
  F.use('slate');F.box(.12*s,.07,.04,.15,.14,.33,.03);F.use('bone',1.15)
  F.rod([.12*s,.12,0],[.125*s,.52,.02],.085,9);F.rod([.125*s,.5,.02],[.10*s,.98,0],.105,9)
  F.rod([.25*s,1.47,-.02],[.35*s,1.18,.03],.078,9);F.rod([.35*s,1.2,.03],[.27*s,1.06,.28],.066,9,2);F.use('oxide');F.rod([.28*s,1.38,-.01],[.30*s,1.32,0],.083,9)
  F.use('rubber');F.box(.265*s,1.05,.33,.09,.09,.13,.02)
 }
 F.use('bone',1.15);F.turn([[.05,.88],[.19,.94],[.215,1.08],[.235,1.3],[.235,1.44],[.16,1.55],[.12,1.58]],18)
 F.use('slate');F.turn([[.218,1.0],[.226,1.0],[.228,1.07],[.22,1.07]],18);F.use('steel');F.turn([[.12,1.55],[.155,1.56],[.155,1.6],[.12,1.61]],16)
 F.use('white');cap(1.75,0,.165,[-90,-65,-40,-15,10,35,60,90]);F.use('glass');cap(1.755,.008,.172,[-38,-16,6,28,48],28,152)
 F.use('bone');F.box(0,1.28,-.28,.44,.7,.24,.04);F.use('oxide');F.box(0,1.45,-.405,.3,.1,.02,0)
}

// A stores lighter lying in the roads off the pier head, drives cold and part
// of her load already worked ashore. The outboard tug circles her.
const ROADS=[-90,.5,110]
function roads(F){
 F.at(...ROADS,()=>{
  F.use('slate');F.box(0,0,0,2.1,3,33,.06,3)
  for(let k=0;k<=5;k++){F.use('frame');F.box(0,0,-15.75+6.3*k,7.8,6.3,.32,.03)}
  const load=[['oxide','SPARES'],['bone','FILTERS'],['slate','TOOLS'],['ash','STORES'],['oxide','WATER'],['bone','CARBON']]
  for(let k=0;k<5;k++)for(const s of [-1,1])for(const y of [-2.95,.12])if(F.rand()>.3)crate(F,2.42*s,y,-12.6+6.3*k,...load[F.rand()*6|0])
  // The cab looks aft along the pier.
  F.use('bone');F.prism(clip(6.4,4.6,1.1),16.1,19.6,3,.09,3);F.prism(clip(4.4,3,1).map(([x,y])=>[x,y+.35]),19.6,22.3,2,.09,3)
  F.use('glass');F.box(0,1.3,22.2,3.4,.7,.5,.02)
  for(const s of [-1,1]){
   F.within([3.2*s,.7,17.9],s<0?AFT:FORE,UP,[s,0,0],()=>port(F,0,0,0,1.3,.6))
   F.use('bone');F.mark('KESTREL 4',[3.235*s,-.9,17.85],s>0?FORE:AFT,UP,.62,'black',96)
   F.use(s>0?'red':'green');F.box(3.3*s,1.9,19.2,.12,.16,.3,0)
   F.use('white',.7);F.box(4.9*s,2.5,-18.9,4,.1,3.6,.02,2)
   F.within([1.45*s,0,-21.1],STBD,AFT,[0,-1,0],()=>{F.use('frame',.7);F.turn([[.66,0],[.72,-.5],[1.25,-2.5],[1.17,-2.5],[.62,-.45]],24)})
  }
  F.use('slate');F.prism(clip(5.6,4.6,1),-21.1,-16.1,3,.09,3)
  F.use('steel');F.rod([.6,2.3,18],[.6,5.4,17.6],.05,6)
  F.use('white');F.within([-.8,2.9,18.2],STBD,[0,.5,.866],[0,-.866,.5],()=>F.turn([[.05,-.16],[.42,-.05],[.66,.12],[.63,.13],[.40,-.02],[.05,-.12]],24))
  F.use('slate');F.box(0,3.35,15.6,1.2,.3,.5,.03);F.use('warm');F.box(0,3.3,15.33,1,.16,.04,0)
  F.lamp([0,3.3,15.2],[0,-.42,-.91],{tone:'white',power:70,reach:34,glare:.8,wide:.45})
  // Downward socket on the spine between the cargo racks.
  F.use('steel');F.box(1.117,-1.485,-12.6,.134,.43,.14,.003)
  // Lead aft through the berth rim, then under the lighter's cargo. The
  // armoured sheath ends at a ferrule below the gap beside the spine.
  F.use('rubber');F.pipe([[22.9,-17.4,-17.4],[22.9,-17.4,-14.35],[19,-16.6,-14.1],[8.5,-7.5,-14.6],[1.11,-4.8,-12.6],[1.11,-3.18,-12.6]],.07,6,2)
  F.use('steel');F.at(1.11,-3.18,-12.6,()=>F.turn([[.07,0],[.09,.02],[.09,.13],[.03,.22]],10))
  F.use('rubber');F.sweep([[1.11,-2.96,-12.6,0,1,0],[1.15,-1.7,-12.6,0,1,0]],.03,8)
 })
}
// Crew taxi. Four seats under glass, a ring on the roof, jets at the corners.
function taxi(F){
 F.use('bone');F.prism(clip(2.1,1.9,.5),-1.5,1.1,3,.05,1.2)
 F.use('glass');F.prism(clip(1.74,1,.3).map(([x,y])=>[x,y+.3]),1.1,1.72,2,0)
 F.use('yellow');F.box(0,-1,-.2,1.5,.12,2.3,.02);F.box(0,.98,-1.05,2.16,.1,.5,.02)
 F.use('steel');F.turn([[.46,.95],[.6,.95],[.6,1.22],[.46,1.22]],20)
 for(const s of [-1,1]){
  for(const t of [-1,1]){
   F.use('slate');F.box(1.12*s,.62*t,-1,.3,.24,.36,.02)
   F.use('frame');for(const d of [-1,1])F.rod([1.27*s,.62*t,-1+.12*d],[1.27*s,.62*t,-1+.3*d],.055,8)
  }
  F.within([1.06*s,.2,-.1],s<0?AFT:FORE,UP,[s,0,0],()=>{F.use('glass');F.prism(clip(1.5,.7,.16),0,.03,2,0)})
  F.use('bone');F.within([1.062*s,-.45,-.2],s<0?AFT:FORE,UP,[s,0,0],()=>F.mark('TAXI',[0,0,0],STBD,UP,.34,'black',96))
 }
 F.use('warm');F.box(0,-.55,1.74,1,.1,.03,0)
 F.use('frame');F.box(0,0,-1.7,1.3,1.1,.4,.04)
 F.use('foil');F.within([0,0,-2.15],STBD,UP,AFT,()=>F.turn(Array.from({length:9},(_,i)=>{const q=(22.5*i-90)*RAD;return [Math.max(.01,.5*Math.cos(q)),.5*Math.sin(q)]}),16))
}
// Lights that say where the berth ends and which way in. None of them lights
// a plate: period, lit fraction, phase and size in metres go to the shader.
function beacons(F){
 const lit=(p,tone,every,on,phase,size=.5)=>F.lamp(p,UP,{tone,power:0,reach:.1,glare:0,beat:[every,on,phase,size]})
 lit([-9.6,60.4,180],'red',1.6,.3,0,.7) // head of the traffic lantern's mast
 lit([32.6,-19.6,180],'green',1.6,.3,.5,.6) // reserve sphere on the starboard tip
 for(const [x,t] of [[-20.2,0],[-3.8,.5]])lit([x,-110.9,180],'red',2.4,.5,t,.6) // foot of each radiator wing
 for(const t of [0,.09])lit([-12,-12.2,184],'white',2.8,.04,t,.9) // double flash on the hub
 for(let k=0;k<7;k++)lit([-12,-40.32,167.6+2.2*k],'amber',1.4,.12,-k/9,.32) // run-in along the bay sole
 lit([-21.3,-36,166.7],'red',1,1,0,.4);lit([-2.7,-36,166.7],'green',1,1,0,.4) // bay door jambs
 lit([-61.9,9.6,91.5],'red',1.6,.3,.25,.5) // pier mast
 lit([-67.4,-14.8,92.6],'amber',3.2,.5,0,.4) // tug berth
 lit([0,-16.1,-3.1],'amber',1.1,.12,0,.42) // tip of the sighting boom
 lit([-65.7,18.05,176.6],'arc',-3.7,.55,0,.75) // an arc at work in the open crescent bay
 for(const s of [-1,1])lit([ROADS[0]+3.45*s,ROADS[1]+1.9,ROADS[2]+19.2],s>0?'red':'green',1,1,0,.38)
 lit([ROADS[0]+.6,ROADS[1]+5.6,ROADS[2]+17.6],'white',2.2,.05,.4,.6)
}
// Those lights in one draw. The fixed ones keep time in the shader. The last
// few have no place of their own: they ride with the yard craft.
function signalsOf(fixed,riding){
 const all=[...fixed,...riding],n=all.length,g=new T.BufferGeometry()
 const pos=new Float32Array(3*n),glow=new Float32Array(4*n),beat=new Float32Array(3*n)
 all.forEach(({p=[0,0,0],c,beat:[every,on,phase,size]},i)=>{pos.set(p,3*i);glow.set([...c,size],4*i);beat.set([every,on,phase],3*i)})
 const at=new T.BufferAttribute(pos,3);at.setUsage(T.DynamicDrawUsage)
 g.setAttribute('position',at);g.setAttribute('aGlow',new T.BufferAttribute(glow,4));g.setAttribute('aBeat',new T.BufferAttribute(beat,3))
 g.boundingSphere=new T.Sphere(new T.Vector3(-30,-25,120),240)
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{lens:{value:800},seconds:{value:0}},
  vertexShader:`attribute vec4 aGlow;attribute vec3 aBeat;uniform float lens,seconds;varying vec3 vGlow;
   void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    float t=fract(seconds/abs(aBeat.x)+aBeat.z),on=aBeat.y>.99?1.:smoothstep(0.,.02,t)*(1.-smoothstep(aBeat.y,aBeat.y+.04,t));
    // A negative period is an arc, struck and lost many times a second.
    if(aBeat.x<0.)on*=step(.45,fract(sin(floor(seconds*19.)*12.9898)*43758.5453));
    gl_Position=projectionMatrix*p;
    gl_PointSize=clamp(2.*aGlow.w*lens/max(.1,-p.z),2.,90.);
    vGlow=aGlow.rgb*on;
   }`,
  fragmentShader:`varying vec3 vGlow;
   void main(){
    vec2 q=gl_PointCoord*2.-1.;float c=1.-dot(q,q);
    if(c<=0.)discard;
    gl_FragColor=vec4(vGlow*(.14*c*c*c+.7*pow(c,22.)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`})
 const points=new T.Points(g,m),size=new T.Vector2()
 points.onBeforeRender=(renderer,scene,camera)=>{
  m.uniforms.lens.value=renderer.getDrawingBufferSize(size).y*camera.projectionMatrix.elements[5]*.5
  m.uniformsNeedUpdate=true
 }
 points.renderOrder=4
 return {points,first:fixed.length,put(i,v){pos[3*i]=v.x;pos[3*i+1]=v.y;pos[3*i+2]=v.z},tick(clock){m.uniforms.seconds.value=clock;at.needsUpdate=true}}
}

// Three working circuits, each about two minutes at a walking pace. All stay
// aft or outboard of the pier, clear of the ship and of her drive corridor.
const CIRCUITS=[
 {seconds:128,phase:.12,points:[[-60,-12,106],[-74,-4,124],[-72,4,150],[-52,-4,163],[-30,-20,157],[-17,-27,140],[-20,-24,118],[-40,-20,109]]},
 {seconds:118,phase:.60,points:[[-90,-7,78],[-94.5,-6.7,79.2],[-97.8,-5.9,82.5],[-99,-4.9,87],[-99,.5,110],[-99,5.9,133],[-97.8,6.9,137.5],[-94.5,7.7,140.8],[-90,8,142],[-85.5,7.7,140.8],[-82.2,6.9,137.5],[-81,5.9,133],[-81,.5,110],[-81,-4.9,87],[-82.2,-5.9,82.5],[-85.5,-6.7,79.2]]},
 // A third goes down round the port radiator wing and back, below everything.
 {seconds:150,phase:.30,points:[[-34,-60,170],[-36,-84,168],[-30,-104,172],[-27,-114,182],[-30,-100,192],[-36,-78,192],[-36,-60,188],[-38,-52,178]]}
]
// The crew taxi plies under the keel to starboard, between the hub gallery and
// the pier. It stays aft of the pier too, 38 m or more from the collar.
const TAXI={seconds:110,phase:.15,points:[[8,-27,158],[11,-25,138],[12,-24,114],[14,-25,102],[20,-27,104],[22,-29,122],[20,-30,144],[13,-29,158]]}
// Where each carries its lights, in its own axes: red to port, green to
// starboard and a strobe over the cab. The taxi shows a beacon and a headlamp.
const TUG_LIGHTS=[[1.24,.35,.3],[-1.24,.35,.3],[0,1.7,1.1]],TAXI_LIGHTS=[[0,1.34,0],[0,-.55,1.8]]
// Feet, heading in degrees from aft toward starboard.
const RIGGERS=[[-.75,DECK,C+22.5,172],[.35,DECK,C+23.4,-20],[1,DECK,C+33,0],[-.9,DECK,C+52,180],[-17,DECK,PIER-1.35,-90],[-33.4,DECK,PIER-1.5,60],
 [-2.75,DECK+.31,C+17.1,178],[-17.2,-29.33,166,176],[-8.4,-29.33,165.9,205],[-13,-40.5,171.4,186],[-14.3,-40.5,172.3,120],
 [-90.9,3.65,106.85,150],[-88.9,3.65,119.45,-35]] // two more on the lighter's rack frames

// update(state,clock,place,cut) after the axes are set. `place` is 'earth' at
// the collar, so the dock is read from state.environment. Hidden, this returns
// at once. The first dock cut builds the berth in slices of a few milliseconds,
// then shows it whole.
export function makeStation(scene,spec){
 const collar=spec?.collar||{},own=[]
 const stages=Object.values(spec?.groups||{}).find(g=>g.gate==='station'&&Array.isArray(g.move))?.move||[[0,.84,0,3.935,0],[.84,1,0,.065,0]]
 const travel=t=>stages.reduce((y,[from,to,,rise])=>y+rise*ease((t-from)/(to-from)),0)
 const at=new T.Matrix4(),x=new T.Vector3(),y=new T.Vector3(),z=new T.Vector3(),p=new T.Vector3()
 let group,shaft,chain,tugs,pod,signals,car,tracks,steps,ready=false,off=false,stroke=NaN,stale=true

 // Nose along d, decks toward local up.
 function pose(mesh,i,px,py,pz,dx,dy,dz){
  z.set(dx,dy,dz).normalize();x.set(0,1,0).cross(z).normalize();y.crossVectors(z,x)
  mesh.setMatrixAt(i,at.makeBasis(x,y,z).setPosition(px,py,pz))
 }
 function* build(){
  const lamps=[],letters=lettering(),uniforms={uPlate:{value:platework(dice(11))}}
  own.push(uniforms.uPlate.value);yield
  uniforms.uWear={value:history(dice(12))};own.push(uniforms.uWear.value);yield
  const fab=(seed,...parts)=>{const f=new Fab(seed,lamps,letters);for(const draw of parts)draw(f);return f}
  const panes=fab(20)
  const bay=fab(21,captureBay,f=>control(f,panes),f=>{
   board(f,C+8,1.72,'HUB ↑   STORES →','CAPTURE HEAD ↑');board(f,C+30,1.72,'HUB ↑','← STORES   CAPTURE ↑')
   for(const s of [8,-15])f.at(0,0,C+s,()=>{cradle(f);f.mirror(()=>cradle(f))})
  });yield
  const run=fab(22,keel,datum);yield
  const pier=fab(23,stores);yield
  const ring=fab(24,crescent);yield
  const base=fab(25,hub,beacons);yield
  const moored=fab(31,roads);yield
  const rising=fab(26,ram),link=fab(27,chainLink),yard=fab(28,tug),cart=fab(29,trolley),crew=fab(30,rigger),cab=fab(32,taxi);yield
  const fixed=[bay,run,pier,ring,base,moored],solid=occupancy(fixed),bins=lampBins(lamps);yield
  const ink=letters.texture(),skin=weathered(uniforms);uniforms.uInk={value:ink};own.push(ink,skin)
  const body=new T.Group();body.name='Berth station'
  const still=mesh=>{mesh.layers.enable(1);mesh.matrixAutoUpdate=false;mesh.raycast=()=>{};body.add(mesh);return mesh}
  for(const [i,f] of fixed.entries()){
   const mesh=still(f.mesh(skin,yield* expose(f,solid,bins,i>2&&SUN)))
   mesh.name='Berth / '+['capture bay','keel','stores pier','crescent','hub','lighter in the roads'][i]
   // Only structure below the ship casts. It can never put her in shade.
   mesh.castShadow=i<3;mesh.receiveShadow=i<3
   yield
  }
  // The ship's shadow map was last drawn without the berth. Ask for one more.
  body.children[0].onBeforeRender=renderer=>{if(stale){stale=false;renderer.shadowMap.needsUpdate=true}}
  const glass=new T.MeshStandardMaterial({color:0x1b2a33,roughness:.05,metalness:0,transparent:true,opacity:.24,depthWrite:false,fog:false})
  own.push(glass);still(panes.mesh(glass)).name='Berth / control glazing'
  const many=(f,n,name,centre,r)=>{
   const mesh=still(new T.InstancedMesh(f.mesh(skin).geometry,skin,n))
   mesh.name='Berth / '+name;mesh.boundingSphere=new T.Sphere(new T.Vector3(...centre),r);return mesh
  }
  shaft=still(rising.mesh(skin));shaft.name='Berth / ram';shaft.receiveShadow=true
  chain=many(link,2*LINKS,'cable chains',[0,-14.5,C],9);chain.receiveShadow=true
  tugs=many(yard,CIRCUITS.length+2,'tugs',[-55,-52,135],104)
  pod=many(cab,1,'crew taxi',[15,-27,130],40)
  pose(tugs,CIRCUITS.length,-69.9,-17,PIER,1,0,0);pose(tugs,CIRCUITS.length+1,-9.6,-39.0723,172.6,0,0,-1)
  const people=many(crew,RIGGERS.length,'riggers',[-30,-20,125],90);people.receiveShadow=true
  RIGGERS.forEach(([a,b,c,q],i)=>pose(people,i,a,b,c,Math.sin(q*RAD),0,Math.cos(q*RAD)))
  car=still(cart.mesh(skin));car.name='Berth / deck trolley';car.receiveShadow=true
  const glare=still(glareOf(lamps));glare.name='Berth / lamp faces';own.push(glare.material)
  const ride=(tone,every,on,phase,size)=>({c:lampTone[tone],beat:[every,on,phase,size]})
  signals=signalsOf(lamps.filter(l=>l.beat),[
   ...CIRCUITS.flatMap((c,i)=>[ride('red',1,1,0,.3),ride('green',1,1,0,.3),ride('white',1.7,.06,.31*i,.5)]),
   ride('amber',.9,.5,0,.4),ride('white',1,1,0,.3)])
  still(signals.points).name='Berth / navigation lights';own.push(signals.points.material)
  tracks=[...CIRCUITS,TAXI].map(c=>new T.CatmullRomCurve3(c.points.map(v=>new T.Vector3(...v)),true))
  for(const t of tracks)t.getLengths()
  // Follow the collar if a later refit moves it. At present this is zero.
  body.position.set(collar.x||0,(collar.z??-4.57)+4.57,(collar.s??C)-C);body.updateMatrix();body.matrixAutoUpdate=false
  let triangles=0
  for(const m of body.children)if(m.isMesh)triangles+=m.geometry.index.count/3*(m.count||1)
  body.userData.budget={draws:body.children.length,triangles,lamps:lamps.length}
  group=body
 }
 function lift(t){
  if(t===stroke)return
  stroke=t
  const rise=travel(t)
  shaft.position.y=rise;shaft.updateMatrix();shaft.matrixWorldNeedsUpdate=true
  for(let i=0;i<LINKS;i++){chainAt(i,-12.6+rise,43,at);chain.setMatrixAt(i,at);chainAt(i,-12.6+rise,223,at);chain.setMatrixAt(LINKS+i,at)}
  chain.instanceMatrix.needsUpdate=true
 }
 function traffic(clock){
  tracks.forEach((track,i)=>{
   const mine=i<CIRCUITS.length,c=mine?CIRCUITS[i]:TAXI,u=((clock/c.seconds+c.phase)%1+1)%1
   track.getPointAt(u,p);const px=p.x,py=p.y,pz=p.z
   track.getTangentAt(u,p);pose(mine?tugs:pod,mine?i:0,px,py,pz,p.x,.45*p.y,p.z)
   // pose leaves the craft's own axes in x, y and z. Its lights ride on them.
   ;(mine?TUG_LIGHTS:TAXI_LIGHTS).forEach(([a,b,d],j)=>signals.put(signals.first+3*i+j,p.set(px,py,pz).addScaledVector(x,a).addScaledVector(y,b).addScaledVector(z,d)))
  })
  tugs.instanceMatrix.needsUpdate=pod.instanceMatrix.needsUpdate=true
  signals.tick(clock)
  // Out along the rails, wait, back, wait.
  const s=((clock+40)%420+420)%420,far=s<190?ease(s/190):s<210?1:s<400?1-ease((s-210)/190):0
  car.position.set(3.1,DECK,C+13+72*far);car.updateMatrix();car.matrixWorldNeedsUpdate=true
 }
 function update(state,clock,place,cut){
  if(off)return
  if(state.environment!=='dock'||cut){
   if(group?.visible){group.visible=false;stale=true}
   return
  }
  if(!ready){
   steps??=build()
   const until=performance.now()+6
   // Scenery may fail. The ship and her watch must not stop with it.
   try{do{ready=steps.next().done}while(!ready&&performance.now()<until)}
   catch(err){off=true;console.error('Berth station',err);return}
   if(!ready)return
   scene.add(group)
  }
  group.visible=true
  lift(state.pose?.station||0);traffic(clock)
 }
 function dispose(){
  off=true;steps?.return()
  if(group){scene.remove(group);group.traverse(o=>{o.geometry?.dispose();if(o.isInstancedMesh)o.dispose()})}
  for(const o of own.splice(0))o.dispose()
  group=shaft=chain=tugs=pod=signals=car=tracks=null
 }
 return {update,dispose,get visible(){return !!group?.visible}}
}
