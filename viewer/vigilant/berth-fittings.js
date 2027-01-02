// Berth access ladders, lee rails and boarding sills for racks 01 to 06.
// Built in millimetres like the cabinet family and merged into two meshes.
// Rung heights, post stations, the ladder footprint and everything bound to
// the viewer stay where they were. Nothing here crosses the shutter leaves:
// every standoff lands on a rim face or the top header, outside their travel.
import * as T from 'three'
import {die} from './cabinet.js'

const alu=0xc1c3bf,slot=0x737a7d,inox=0xcfd1cd,gun=0x4b5155,fix=0x9b9d99,shade=0x0b0e10,
      poly=0x1b1e20,rub=0x121415,grip=0x2b3033,mark=0xc98531
const TIERS=[.10,.964,1.828]

// The tube ladder, its standoffs, the pipe lee rails and their stubs, as |X|,
// station and height above the deck. Stop short of the adjacent sole bolt
// at 36.7344 m and catch the full 28.8 mm radius of each original cap.
function legacy(){
 const b=[[6.38,6.468,36.285,36.7335,-.005,2.64],
          [6.41,6.553,36.29,36.742,.295,.371],[6.41,6.553,36.29,36.742,2.561,2.637]]
 for(const h of TIERS)b.push(
  [6.553,6.62,36.43,37.36,h+.105,h+.33],
  [6.52,6.62,36.45,36.53,h-.012,h+.30],[6.545,6.62,37.275,37.345,h-.012,h+.30],
  [6.52,6.632,36.466,36.508,h-.004,h+.036],[6.52,6.632,37.286,37.328,h-.004,h+.036])
 return b
}

// Collapse every triangle or edge that lies wholly inside one legacy volume.
// Counts, groups and node names are untouched, so nothing bound can move.
function strip(hull,deck){
 const gone=legacy(),m=new T.Matrix4(),v=new T.Vector3(),box=new T.Box3()
 const zone=new T.Box3(new T.Vector3(-6.64,deck-.02,36.27),new T.Vector3(6.64,deck+2.65,37.37))
 hull.updateWorldMatrix(true,true)
 const inv=hull.matrixWorld.clone().invert()
 hull.traverse(o=>{
  const g=o.geometry,p=g&&g.attributes&&g.attributes.position
  const step=o.isMesh?3:o.isLineSegments?2:0
  if(!p||!step||o.isInstancedMesh||o.isSkinnedMesh||o.isBatchedMesh)return
  if(!/^Deck \| (steel|ochre|rubber|frame)$/.test(o.material?.name))return
  m.multiplyMatrices(inv,o.matrixWorld)
  if(!g.boundingBox)g.computeBoundingBox()
  if(!box.copy(g.boundingBox).applyMatrix4(m).intersectsBox(zone))return
  const n=p.count,tag=new Uint32Array(n)
  let any=0,cut=0
  for(let i=0;i<n;i++){
   v.fromBufferAttribute(p,i).applyMatrix4(m)
   const a=Math.abs(v.x),h=v.y-deck,s=v.z
   if(a<6.38||a>6.632||s<36.285||s>37.36||h<-.012||h>2.64)continue
   // Preserve belt anchor ferrules next to each aft cap.
   if(s<37.281&&s>37.21&&a>=6.584&&a<=6.597&&TIERS.some(base=>h>base+.037&&h<base+.065))continue
   let t=0
   for(let j=0;j<gone.length;j++){
    const b=gone[j]
    if(a>=b[0]&&a<=b[1]&&s>=b[2]&&s<=b[3]&&h>=b[4]&&h<=b[5])t|=1<<j
   }
   any|=tag[i]=t
  }
  if(!any)return
  const ix=g.index
  if(ix){
   const a=ix.array
   for(let i=0;i+step<=a.length;i+=step){
    let t=tag[a[i]]
    for(let k=1;k<step;k++)t&=tag[a[i+k]]
    if(!t)continue
    for(let k=1;k<step;k++)a[i+k]=a[i]
    cut++
   }
   if(cut)ix.needsUpdate=true
  }else{
   for(let i=0;i+step<=n;i+=step){
    let t=tag[i]
    for(let k=1;k<step;k++)t&=tag[i+k]
    if(!t)continue
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    for(let k=1;k<step;k++)p.setXYZ(i+k,x,y,z)
    cut++
   }
   if(cut)p.needsUpdate=true
  }
 })
}

// Socket screw at a third of the cabinet screw's triangles. z is the seat.
function bolt(q,x,y,z,r){
 q.round(x,y,z+.1,r*1.5,.8,shade,12)
 q.round(x,y,z+.9,r,1.5,fix,12,'z',r*1.18)
 q.round(x,y,z+1.72,r*.5,.16,shade,6)
}

// Ladder. x aft from the centreline of the rungs, y up from the deck, z out
// toward the aisle from the old rail axis. Two 38 x 19 slotted extrusions,
// eight 30 x 22 rungs at the original heights, 353 mm clear between stiles.
function ladder(A,B){
 const P=A.plate,C=A.round
 const stand=(x,y,f,R)=>{
  // Isolator, flange, 17 mm neck and a saddle on the back of the stile.
  B.round(x,y,f-1,R+2.2,7,rub,24)
  C(x,y,f+6.5,R-1.2,9,alu,24,'z',R)
  C(x,y,(f-8)/2,8.5,-30-f,alu,16)
  P(x,y,-19,19.6,44,6,gun,2.5,1.2)
  for(let j=0;j<3;j++){
   const t=(j/3+.25)*2*Math.PI
   bolt(A,x+(R-4.6)*Math.cos(t),y+(R-4.6)*Math.sin(t),f+11,2)
  }
  // The slot bolt sits below the lands, where a sleeve cannot catch it.
  bolt(A,x,y,16.4,3.1)
 }
 for(const k of [-1,1]){
  const x=186*k
  for(const e of [-1,1])P(x+7*e,1363,19,5,2698,38,alu,1.5,1)
  P(x,1363,16.4,9.6,2694,35,slot)
  B.plate(x,2716,19.6,20.2,12,39.2,poly,3,1.6)
  B.plate(x,10,24,28,20,48,rub,4,2.4)
  // One standoff per rim, 9 mm above its centre, and one on the top header.
  for(const h of TIERS)stand(x,1000*h+9,-123.5,20)
  stand(x,2659,-90,17)
 }
 for(let i=0;i<8;i++){
  // Ochre treads keep the old marking: the first rung and each step-off.
  const y=231+288*i,c=i%3?grip:mark
  P(0,y+1,15,357,22,30,alu,2.6,1.4)
  B.plate(0,y+12.6,11.5,332,1.6,23,c)
  for(let j=-2;j<3;j++)B.plate(0,y+13.75,4.4*j+.95,326,.9,1.9,c)
  for(const k of [-1,1]){
   B.plate(176*k,y+1,16.2,1.6,25.6,32.4,poly)
   C(196.2*k,y+1,0,k>0?3.4:4.3,1.5,fix,12,'x',k>0?4.3:3.4)
   C(197.03*k,y+1,0,1.7,.16,shade,6,'x')
  }
 }
}

// Lee rail. x aft from mid-span, y outboard, z up from the rim centre. One
// 22 mm tube bent at 46 mm, on two pedestals at the original post stations
// so both belts still reach their eyes. Top of tube 283 mm, 5 mm under the old.
function lee(A,B){
 const P=A.plate,C=A.round
 for(const k of [-1,1]){
  const x=410*k,arc=[[x,0,214],[x,0,226]]
  for(const t of [22.5,45,67.5]){
   const a=t*Math.PI/180
   arc.push([k*(364+46*Math.cos(a)),0,226+46*Math.sin(a)])
  }
  arc.push([364*k,0,272],[352*k,0,272])
  A.wire(arc,11,inox,10,18)
  C(x,0,137.5,11,153,inox,18)
  C(x,0,64,12.8,6,gun,20,'z',14.6)
  P(x,0,61,46,34,21,gun,6,2)
  B.plate(x,0,40.6,50,38,3.6,rub,7,.8)
  for(const e of [-1,1])for(const f of [-1,1])bolt(A,x+16.5*e,10.5*f,61,2.2)
 }
 C(0,0,272,11,704,inox,18,'x')
}

// Boarding sill. x aft, y outboard from the rim face, z up from the rim top.
// A let-in wear strip where knees and boots cross forward of the ladder.
function sill(A,B){
 A.plate(0,16.5,2.2,585,27,7,alu,5,1.1)
 for(const y of [7.5,12,21,25.5])B.plate(0,y,2.9,560,2.2,1.4,grip)
 for(const x of [-272,0,272])bolt(A,x,16.5,2.2,2.2)
}

// A mirrored frame turns every triangle over. Turn them back.
function rewind(g){
 for(const k of ['position','normal','color']){
  const a=g.attributes[k].array
  for(let i=0;i<a.length;i+=9)for(let j=3;j<6;j++){const t=a[i+j];a[i+j]=a[i+j+3];a[i+j+3]=t}
 }
}

export function weld(list){
 let n=0
 for(const g of list)n+=g.attributes.position.count
 const out=new T.BufferGeometry()
 for(const k of ['position','normal','color']){
  const a=new Float32Array(n*3)
  let at=0
  for(const g of list){a.set(g.attributes[k].array,at);at+=g.attributes[k].array.length}
  out.setAttribute(k,new T.BufferAttribute(a,3))
 }
 for(const g of list)g.dispose()
 out.computeBoundingBox();out.computeBoundingSphere()
 return out
}

// ---------------------------------------------------------------- soft goods
// Cloth, bags and turned vessels, cut in millimetres like a die. A loom only
// shades: white where the cloth lies open, grey down in a fold. The finish
// pass hands that to the lights as occlusion, so colour belongs to the
// material. The first word of each name picks its weave in stock.js.
export const STOW={
 'linen.cream':0xd6d0bd,'linen.navy':0x2a3850,'blanket.ochre':0xb47d2c,'blanket.char':0x3b4043,
 'leather.tan':0x8b5b37,'oat.ash':0xc29a63,'carrot.fresh':0xd56d27,'ice.enamel':0xe2ded0
}
export function loom(){
 const P=[],N=[],C=[]
 const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
 const unit=v=>{const l=Math.hypot(v[0],v[1],v[2]);return l>1e-9?[v[0]/l,v[1]/l,v[2]/l]:[0,0,1]}
 const put=(p,n,s)=>{P.push(p[0]*.001,p[1]*.001,p[2]*.001);N.push(n[0],n[1],n[2]);C.push(s,s,s)}
 const quad=(p,n,s)=>{for(const k of [0,1,2,0,2,3])put(p[k],n[k],s[k])}
 // rows[i][j] is a point. loop closes each row into a ring and turns the
 // skin outward. back gives a sheet its other side and a hem all round.
 function skin(rows,o={}){
  const R=rows.length,M=rows[0].length,loop=!!o.loop,t=o.back||0,gain=o.gain??.1,base=o.base??.95,tone=o.tone??1
  const W=loop?M:M-1,sum=rows.map(r=>r.map(()=>[0,0,0])),mid=[0,0,0]
  for(const r of rows)for(const p of r)for(let k=0;k<3;k++)mid[k]+=p[k]/(R*M)
  let vol=0
  for(let i=0;i<R-1;i++)for(let j=0;j<W;j++){
   const j1=(j+1)%M,a=rows[i][j],b=rows[i][j1],c=rows[i+1][j1],d=rows[i+1][j],n=cross(sub(c,a),sub(d,b))
   vol+=dot(n,sub([(a[0]+c[0])/2,(a[1]+c[1])/2,(a[2]+c[2])/2],mid))
   for(const q of [sum[i][j],sum[i][j1],sum[i+1][j1],sum[i+1][j]])for(let k=0;k<3;k++)q[k]+=n[k]
  }
  const flip=o.flip??(loop&&vol<0),sg=flip?-1:1,nor=[],rear=[],fs=[],bs=[]
  for(let i=0;i<R;i++){
   nor.push([]);rear.push([]);fs.push([]);bs.push([])
   for(let j=0;j<M;j++){
    const p=rows[i][j],n=unit(sum[i][j]).map(v=>v*sg)
    const jl=loop?(j+M-1)%M:Math.max(0,j-1),jr=loop?(j+1)%M:Math.min(M-1,j+1)
    // How far the neighbours stand proud of this point: a fold's depth.
    let h=0
    for(const e of [rows[Math.max(0,i-1)][j],rows[Math.min(R-1,i+1)][j],rows[i][jl],rows[i][jr]])h+=dot(sub(e,p),n)/4
    const dim=tone*(o.dim?o.dim(p,i,j):1)
    nor[i].push(n);rear[i].push([p[0]-n[0]*t,p[1]-n[1]*t,p[2]-n[2]*t])
    fs[i].push(dim*Math.min(1,Math.max(.45,base-gain*h)));bs[i].push(dim*Math.min(1,Math.max(.45,base+gain*h)))
   }
  }
  for(let i=0;i<R-1;i++)for(let j=0;j<W;j++){
   const j1=(j+1)%M,k=[[i,j],[i,j1],[i+1,j1],[i+1,j]]
   if(flip)k.reverse()
   quad(k.map(([a,b])=>rows[a][b]),k.map(([a,b])=>nor[a][b]),k.map(([a,b])=>fs[a][b]))
   if(!t)continue
   k.reverse()
   quad(k.map(([a,b])=>rear[a][b]),k.map(([a,b])=>nor[a][b].map(v=>-v)),k.map(([a,b])=>bs[a][b]))
  }
  if(!t)return
  const edge=(u,v,q)=>{
   const p0=rows[u[0]][u[1]],p1=rows[v[0]][v[1]],p2=rear[v[0]][v[1]],p3=rear[u[0]][u[1]]
   let m=unit(cross(sub(p1,p0),sub(p3,p0)))
   const s=.9*Math.min(fs[u[0]][u[1]],fs[v[0]][v[1]]),out=dot(m,sub(p0,rows[q[0]][q[1]]))>=0
   if(!out)m=m.map(x=>-x)
   quad(out?[p0,p1,p2,p3]:[p0,p3,p2,p1],[m,m,m,m],[s,s,s,s])
  }
  for(let j=0;j<W;j++){const j1=(j+1)%M;edge([0,j],[0,j1],[1,j]);edge([R-1,j],[R-1,j1],[R-2,j])}
  if(!loop)for(let i=0;i<R-1;i++){edge([i,0],[i+1,0],[i,1]);edge([i,M-1],[i+1,M-1],[i,M-2])}
 }
 // f(u,v) over the unit square. u runs across the cloth, v along it.
 const sheet=(nu,nv,f,o={})=>skin(Array.from({length:nv},(_,i)=>Array.from({length:nu},(_,j)=>f(j/(nu-1),i/(nv-1)))),{back:2.5,...o})
 // (height, radius) pairs turned about an axis through x, y, z.
 function lathe(x,y,z,profile,n=20,o={}){
  const ax=o.axis||'z'
  skin(profile.map(([h,r])=>Array.from({length:n},(_,j)=>{
   const a=2*Math.PI*j/n,c=r*Math.cos(a),s=r*Math.sin(a)
   return ax==='x'?[x+h,y+c,z+s]:ax==='y'?[x+s,y+h,z+c]:[x+c,y+s,z+h]
  })),{loop:true,gain:.03,...o})
 }
 // Folded cloth or a filled case: a full rounded edge, w by l, t thick,
 // standing on z. Its foot is shaded where it bears on what is under it.
 function slab(x,y,z,w,l,t,turn=0,o={}){
  const n=o.n||24,c=Math.cos(turn),s=Math.sin(turn),pw=o.square??.42,lump=o.lump||(()=>0)
  const k=a=>Math.sign(a)*Math.pow(Math.abs(a),pw)
  const ring=(f,g,q)=>Array.from({length:n},(_,j)=>{
   const a=2*Math.PI*j/n,u=(w/2+g)*f*k(Math.cos(a)),v=(l/2+g)*f*k(Math.sin(a))
   return [x+u*c-v*s,y+u*s+v*c,z+q*t+(q>.9?lump(u,v):0)]
  })
  skin([ring(.02,-9,0),ring(.8,-9,0),ring(1,-9,.02),ring(1,-2,.16),ring(1,0,.5),ring(1,-2,.84),ring(1,-9,.98),
        ring(.8,-9,1),ring(.45,-9,1),ring(.02,-9,1)],{loop:true,gain:.05,dim:p=>p[2]<z+.1*t?.6:1,...o})
 }
 // Webbing along a path, with its width lying along `across`.
 function band(path,width,t,across=[1,0,0],o={}){
  const A=unit(across).map(v=>v*width/2)
  skin(path.map((p,i)=>{
   const d=unit(sub(path[Math.min(path.length-1,i+1)],path[Math.max(0,i-1)])),m=unit(cross(d,A)).map(v=>v*t/2)
   return [[1,1],[-1,1],[-1,-1],[1,-1]].map(([e,f])=>[p[0]+e*A[0]+f*m[0],p[1]+e*A[1]+f*m[1],p[2]+e*A[2]+f*m[2]])
  }),{loop:true,gain:0,...o})
 }
 // Round stock through points, with one radius or one for each point.
 function tube(path,r,n=10,o={}){
  let a=null
  skin(path.map((p,i)=>{
   const d=unit(sub(path[Math.min(path.length-1,i+1)],path[Math.max(0,i-1)]))
   a=a?unit(sub(a,d.map(v=>v*dot(a,d)))):unit(cross(d,Math.abs(d[2])<.9?[0,0,1]:[1,0,0]))
   const b=cross(d,a),q=Array.isArray(r)?r[i]:r
   return Array.from({length:n},(_,j)=>{
    const w=2*Math.PI*j/n,c=q*Math.cos(w),s=q*Math.sin(w)
    return [p[0]+a[0]*c+b[0]*s,p[1]+a[1]*c+b[1]*s,p[2]+a[2]*c+b[2]*s]
   })
  }),{loop:true,gain:.03,...o})
 }
 function build(){
  const g=new T.BufferGeometry()
  for(const [key,data] of [['position',P],['normal',N],['color',C]])g.setAttribute(key,new T.Float32BufferAttribute(data,3))
  return g
 }
 return {skin,sheet,lathe,slab,band,tube,build}
}

// One cutter for each finish: a loom for soft shapes, a die for square ones.
// Die parts cut for a stowage material are white. The material colours them.
export function cutters(){
 const made=new Map()
 const cut=key=>{
  if(!made.has(key)){
   const l=loom(),q=die()
   made.set(key,{...l,plate:q.plate,round:q.round,wire:q.wire,parts:[l.build,q.build]})
  }
  return made.get(key)
 }
 cut.each=fn=>{
  for(const [key,c] of made)for(const part of c.parts){
   const g=part()
   if(g.attributes.position.count)fn(key,g)
   else g.dispose()
  }
 }
 return cut
}

// Hang soft goods on a deck root, one mesh for each material aboard. A later
// fitting joins the same mesh. Every geometry arrives in the root's frame.
export function stow(root,like,soft){
 for(const [key,list] of soft){
  if(!list.length)continue
  const name='stowage • '+key,old=root.getObjectByName(name)
  if(old){old.geometry=weld([old.geometry,...list]);continue}
  const mesh=new T.Mesh(weld(list),new T.MeshStandardMaterial({color:STOW[key]??0x8a8a86,vertexColors:true,metalness:0,roughness:.86}))
  mesh.name=name;mesh.material.name=key
  if(like){
   mesh.castShadow=like.castShadow;mesh.receiveShadow=like.receiveShadow
   mesh.layers.mask=like.layers.mask
  }
  root.add(mesh)
 }
}

// ------------------------------------------------------------ what they left
// Bed frame: x aft from the middle of the mattress, y outboard, z up from the
// rim. The cover is the one crew_fit lays, slept in or squared away, so what
// rests on it neither floats nor cuts it. Bunk five is stripped to the foam.
const SLEPT=[.35,1,0,0,-1,.35],WHITE=0xffffff
const ease=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
const bump=(x,w)=>Math.exp(-(x/w)*(x/w))
function cover(d,n){
 const am=SLEPT[n-1]
 return (x,y)=>{
  if(am<0)return 147
  const u=d*y*.001,s=36.531+x*.001,inb=Math.min(1,Math.max(0,.5-.5*y/445))
  let q=.168-.024*ease(.392,.447,Math.abs(u))-.013*ease(.35,1,2*inb-1)*bump(s-36.52,.24)
  const start=36.03+.10*am,loose=am*(1-ease(start,start+.45,s))
  const wave=.5+.5*Math.sin(2*Math.PI*(s+.21*u*d)/.094+1.5*Math.sin(8.3*u+1))
  q+=.021*loose*wave*wave*(.35+.65*inb)+.004*am*Math.sin(17*u+3.1)*bump(s-36.66,.13)
  q+=.034*am*am*bump(s-36.325+.02*Math.sin(6*u),.033)*(.3+.7*inb)
  for(const b of [36.40,37.25]){
   q-=(.011+.007*am)*bump(s-b,.031)
   q+=(.005+.005*am)*(bump(s-b-.072,.033)+bump(s-b+.072,.033))
  }
  return q*1000
 }
}

// Something thrown over the lee rail from the bunk. The tube is 22 mm at
// y -467, z 272. It hangs L down the aisle side, 17 mm inside the rim face
// and 24 mm from the nearest shutter leaf, then falls back across the cover.
function drape(S,key,Z,x0,w,L,B,ph,o={}){
 const yr=-467,zr=272,R=14.5,land=yr+R+70
 const at=(u,v)=>{
  const x=x0+(u-.5)*w*(1+.03*Math.sin(7*v+ph))+(o.skew||0)*Math.max(0,1-v/.38)
  let y,z
  if(v<.38){
   const q=1-v/.38,fold=Math.sin(2*Math.PI*(o.folds||3.2)*u+ph+1.3*Math.sin(3*u+ph))
   y=yr-R-(3+5*(.5+.5*fold))*Math.pow(q,.6)-(o.rib&&q>.88?.8*Math.sin(u*w*.9):0)
   z=zr-(L+14*Math.sin(4.4*u+2*ph)*q)*q
  }else if(v<.5){
   const a=Math.PI*(v-.38)/.12
   y=yr-R*Math.cos(a);z=zr+R*Math.sin(a)
  }else if(v<.66){
   const q=(v-.5)/.16
   y=yr+R+70*q*q;z=zr+(Z(x,land)+5-zr)*(1-(1-q)*(1-q))
  }else{
   const q=(v-.66)/.34
   y=land+B*(1+.2*Math.sin(3.3*u+ph))*q;z=Z(x,y)+5+1.6*Math.sin(.05*x+9*q+ph)*q
  }
  return [x,y,z]
 }
 S(key).sheet(Math.max(6,Math.round(w/15)),36,at,{gain:.12})
 return at
}

// A bound book lying shut. The boards stand proud of a paler block.
function book(S,key,x,y,z,w,l,t){
 S('linen.cream').plate(x+3,y,z+t-2,w-6,l-5,t-4,WHITE,1.5)
 for(const q of [2.2,t])S(key).plate(x,y,z+q,w,l,2.2,WHITE,3)
}

// Six people, six ways of leaving a bunk. Everything aft of the ladder, clear
// of both belts, the folded spare blanket, the lamps and the call keys.
function dress(B,S,d,n){
 const Z=cover(d,n)
 if(n===1){
  // Bell. Her towel on the rail, the throw she knitted and the book she is in.
  const at=drape(S,'linen.cream',Z,250,380,200,170,.4)
  for(const v of [.04,.075])S('blanket.ochre').sheet(26,2,(u,q)=>{const p=at(u,v+.014*q);return [p[0],p[1]-1.4,p[2]]},{back:0,gain:0})
  const z=Z(215,150)-4
  S('blanket.ochre').slab(215,150,z,310,250,34,.05,{lump:u=>3*Math.sin(.05*u)})
  S('blanket.ochre').slab(222,156,z+31,296,238,30,.03,{lump:u=>3*Math.sin(.045*u+1)})
  book(S,'linen.navy',200,150,z+62,132,186,24)
 }else if(n===2){
  // Okoro has just gone on watch. The jersey went over the rail on the way.
  drape(S,'linen.navy',Z,300,350,186,210,1.7,{rib:true})
  drape(S,'linen.navy',Z,528,92,205,46,.3,{rib:true,folds:1.4,skew:26})
  // Chart tube under two loops against the lining, and yesterday's shirt.
  const zc=Z(350,392)+28
  S('oat.ash').lathe(40,392,zc,[[0,29],[0,31],[620,31],[620,29]],18,{axis:'x'})
  for(const x of [34,666])B.round(x,392,zc,33,12,0x141618,20,'x')
  for(const x of [160,520])S('blanket.char').lathe(x,392,zc,[[0,31.6],[0,33.2],[22,33.2],[22,31.6]],18,{axis:'x'})
  S('linen.cream').slab(150,60,Z(150,60)-3,250,205,24,.32,{lump:(u,v)=>2.5*Math.sin(.06*u+.04*v)})
 }else if(n===3){
  // Tan squares it away: coverall, two shirts, cap and the service book.
  const z=Z(200,0)-4
  S('blanket.char').slab(200,0,z,330,262,36)
  S('linen.cream').slab(200,0,z+34,318,250,24)
  S('linen.cream').slab(200,0,z+56,318,250,22)
  S('linen.navy').slab(128,0,z+77,150,92,34,0,{square:.55})
  book(S,'blanket.char',284,0,z+77,132,186,20)
 }else if(n===4){
  // Sen. Work shirt on the rail, the canvas roll and a pair of hide gloves.
  drape(S,'blanket.char',Z,225,330,198,150,2.6)
  drape(S,'blanket.char',Z,440,88,182,40,1.1,{folds:1.3,skew:22})
  const zr=Z(240,170)+43
  S('oat.ash').lathe(70,170,zr,[[0,2],[3,40],[12,46],[170,47.5],[328,46],[337,40],[340,2]],20,{axis:'x'})
  for(const x of [150,300])S('leather.tan').lathe(x,170,zr,[[0,47.8],[0,49.6],[15,49.6],[15,47.8]],20,{axis:'x'})
  const zg=Z(250,-20)-3
  S('leather.tan').slab(235,-10,zg,205,96,24,.42,{square:.55})
  S('leather.tan').slab(262,-36,zg+17,205,96,24,-.12,{square:.55})
 }else if(n===5){
  // Costa's linen is in the wash. The sack came back before the sheets did.
  const r=[6,62,86,90,80,62,30,24,31]
  S('linen.cream').tube([[150,96],[180,92],[262,74],[360,40],[455,4],[535,-28],[588,-50],[612,-60],[640,-72]]
    .map(([x,y],i)=>[x,y,139+r[i]]),r,14,{gain:.05})
  S('linen.navy').tube([[606,-52,186],[600,-84,176],[622,-112,153],[664,-126,150],[706,-108,150]],2.6,6)
  S('linen.navy').tube([[612,-66,186],[640,-100,168],[630,-140,152],[596,-168,150]],2.6,6)
  // Her camera case rides under its own strap against the footboard.
  S('blanket.char').slab(835,180,143,130,210,118,0,{square:.6})
  S('leather.tan').band([[835,64,140],[835,70,200],[835,90,258],[835,180,264],[835,270,258],[835,290,200],[835,296,140]],30,3)
 }else{
  // Varga has not unpacked. The kit bag rides where the agent strapped it.
  const x0=-10,len=450,zc=Z(215,20)+41,rows=[]
  for(const [t,e] of [[0,.03],[.03,.55],[.08,.86],[.18,.98],[.35,1],[.5,1.03],[.65,1],[.82,.98],[.92,.86],[.97,.55],[1,.03]]){
   rows.push(Array.from({length:18},(_,j)=>{
    const a=2*Math.PI*j/18,s=Math.sin(a),k=e*(1+.03*Math.sin(9*t+2*a))
    return [x0+len*t,20+135*k*Math.cos(a),zc+(s>0?104:47)*k*s-(s>0?7*bump(t-.5,.3):0)]
   }))
  }
  S('blanket.char').skin(rows,{loop:true,gain:.05})
  B.plate(x0+len/2,20,zc+103,len*.62,9,4,0x0d0e10,2)
  for(const k of [-1,1]){
   S('leather.tan').tube([[x0+120,20+70*k,zc+86],[x0+146,20+50*k,zc+104],[x0+len/2,20+15*k,zc+112],
     [x0+len-146,20+50*k,zc+104],[x0+len-120,20+70*k,zc+86]],6.5,8)
  }
  S('linen.cream').plate(x0+len/2+70,-12,zc+106,64,36,1.6,WHITE,3)
  const strap=[[x0+310,-134,zc-44]]
  for(let i=0;i<=12;i++){
   const a=Math.PI+.3-(Math.PI+.6)*i/12,s=Math.sin(a)
   strap.push([x0+310,20+140*Math.cos(a),zc+(s>0?107:50)*s])
  }
  strap.push([x0+310,174,zc-44])
  S('leather.tan').band(strap,32,3)
 }
}

export function fitBerths(hull,spec){
 const deck=spec&&Number.isFinite(spec.deck)?spec.deck:-2.86
 const root=hull.children.find(o=>spec.groups[o.name]?.system==='deck'&&!spec.groups[o.name].gate&&!spec.groups[o.name].screen&&o.name==='inside_86')
 if(!root||root.getObjectByName('berth fittings • alloy'))return
 strip(root,deck)
 // Blender x, station, height to the hull: X = x, Y = deck + h, Z = s.
 // face: x aft, y up, z inboard. top: x aft, y outboard, z up. Metres.
 const face=(d,x,s,h)=>new T.Matrix4().set(0,0,-d,d*x, 0,1,0,deck+h, 1,0,0,s, 0,0,0,1)
 const top=(d,x,s,h)=>new T.Matrix4().set(0,d,0,d*x, 0,0,1,deck+h, 1,0,0,s, 0,0,0,1)
 let like=null
 root.traverse(o=>{if(!like&&o.isMesh)like=o})
 if(root.matrixAutoUpdate)root.updateMatrix()
 const home=root===hull?new T.Matrix4():root.matrix.clone().invert()
 const bins=[[],[]],soft=new Map()
 const make=(m,fn)=>{
  const q=[die(),die()],S=cutters(),turned=m.determinant()<0
  fn(q[0],q[1],S)
  const place=g=>{g.applyMatrix4(m);if(turned)rewind(g);return g}
  q.forEach((t,i)=>{
   const g=t.build()
   if(g.attributes.position.count)bins[i].push(place(g))
   else g.dispose()
  })
  // Soft goods go to the root's shared stowage meshes, already in its frame.
  S.each((key,g)=>{
   if(!soft.has(key))soft.set(key,[])
   soft.get(key).push(place(g).applyMatrix4(home))
  })
 }
 for(const d of [-1,1]){
  make(face(d,6.425,36.516,0),ladder)
  TIERS.forEach((h,i)=>{
   make(top(d,6.589,36.897,h),lee)
   make(top(d,6.5485,35.9925,h+.039),sill)
   make(top(d,7.056,36.531,h),(A,B,S)=>dress(B,S,d,i+1+(d>0?3:0)))
  })
 }
 stow(root,like,soft)
 const finish=[['berth fittings • alloy',.55,.38],['berth fittings • polymer',0,.7]]
 finish.forEach(([name,metalness,roughness],i)=>{
  const mesh=new T.Mesh(weld(bins[i]),new T.MeshStandardMaterial({vertexColors:true,metalness,roughness}))
  mesh.name=mesh.material.name=name
  mesh.applyMatrix4(home)
  if(like){
   mesh.castShadow=like.castShadow;mesh.receiveShadow=like.receiveShadow
   mesh.layers.mask=like.layers.mask
  }
  root.add(mesh)
 })
}
