import * as T from 'three'
import {die} from './cabinet.js'

// Upholstery and restraint for the six bridge flight seats, fitted over the
// pan, sling and anchor points of flight_station.bridge_seat. Seat axes are
// right, up and aft in metres from the bearing at deck level. Hardware is
// pressed in the cabinet die in millimetres and set down on a local frame.
const SEATS=[ // Seat, X, station, yaw, stem lift including the command dais.
 ['pilot',2.23,46.98,10,.040],['navigation',2.46,48.47,180,0],
 ['captain',0,48.04,0,.325],['systems',-3.26,46.75,-16,-.040],
 ['sensor',-2.23,46.98,-10,.040],['operations',3.26,46.75,16,-.040]]
const hide=0x2b3033,boxing=0x22272a,cloth=0x383f43,welt=0x4b5358,thread=0x9aa09e,
      web=0x5e6455,selv=0x42473c,line=0x8b8f7b,elastic=0x16191a,
      steel=0xb6b7b1,anod=0x50585d,gun=0x2e3437,poly=0x1d2123
const rad=Math.PI/180,tint=new T.Color()
const bin=()=>({p:[],n:[],c:[]})
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]}
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
const along=(a,b,t)=>[a[0]+b[0]*t,a[1]+b[1]*t,a[2]+b[2]*t]
const square=(o,t)=>unit(along(o,t,-dot(o,t)))
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}
const mm=q=>[q[0]*1e3,q[1]*1e3,q[2]*1e3]

function tri(B,a,b,c,na,nb,nc,col){
 tint.set(col)
 B.p.push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2])
 B.n.push(na[0],na[1],na[2],nb[0],nb[1],nb[2],nc[0],nc[1],nc[2])
 for(let k=0;k<3;k++)B.c.push(tint.r,tint.g,tint.b)
}

// Smooth lofted skin. Rows advance along the part and every ring runs
// clockwise seen from the far end. paint(row,column) returns the bin and
// colour of one quad, so a cover can change hide without a break in form.
function skin(rows,paint,open=false){
 const R=rows.length,N=rows[0].length,nm=[]
 for(let i=0;i<R;i++){
   const row=[]
   for(let j=0;j<N;j++){
     const u=sub(rows[Math.min(i+1,R-1)][j],rows[Math.max(i-1,0)][j])
     const v=sub(rows[i][open?Math.min(j+1,N-1):(j+1)%N],rows[i][open?Math.max(j-1,0):(j+N-1)%N])
     row.push(unit(cross(u,v)))
   }
   nm.push(row)
 }
 for(let i=0;i<R-1;i++)for(let j=0;j<(open?N-1:N);j++){
   const k=(j+1)%N,[B,col]=paint(i,j)
   tri(B,rows[i][j],rows[i+1][j],rows[i+1][k],nm[i][j],nm[i+1][j],nm[i+1][k],col)
   tri(B,rows[i][j],rows[i+1][k],rows[i][k],nm[i][j],nm[i+1][k],nm[i][k],col)
 }
 if(open)return
 for(const [i,s] of [[0,1],[R-1,-1]]){
   const ring=rows[i],mid=[0,0,0],[B,col]=paint(Math.min(i,R-2),-1)
   let flat=[0,0,0]
   for(const q of ring)for(let k=0;k<3;k++)mid[k]+=q[k]/N
   for(let j=0;j<N;j++)flat=along(flat,cross(sub(ring[j],mid),sub(ring[(j+1)%N],mid)),s)
   flat=unit(flat)
   for(let j=0;j<N;j++){
     const a=ring[j],b=ring[(j+1)%N]
     if(s>0)tri(B,mid,a,b,flat,flat,flat,col)
     else tri(B,mid,b,a,flat,flat,flat,col)
   }
 }
}

// Set a pressed part on its frame: origin, then the along and outward axes.
function put(B,g,o,y,z){
 const x=cross(y,z)
 g.applyMatrix4(new T.Matrix4().makeBasis(new T.Vector3(...x),new T.Vector3(...y),new T.Vector3(...z)).setPosition(o[0],o[1],o[2]))
 for(const [key,to] of [['position',B.p],['normal',B.n],['color',B.c]]){
   const a=g.attributes[key].array
   for(let i=0;i<a.length;i++)to.push(a[i])
 }
 g.dispose()
}
function join(A,B){
 for(const key of ['p','n','c']){const a=A[key],b=B[key];for(let i=0;i<b.length;i++)a.push(b[i])}
}
// Port hand copy of a starboard fitting, rewound to keep its faces outward.
function mirrored(B){
 const M=bin()
 for(const [a,b,f] of [[B.p,M.p,-1],[B.n,M.n,-1],[B.c,M.c,1]])
   for(let i=0;i<a.length;i+=9)for(const v of [0,6,3])b.push(a[i+v]*f,a[i+v+1],a[i+v+2])
 return M
}

// Lock stitches, 3.2 mm long at 4.6 mm pitch, laid just proud of the cover.
function dash(B,a,b,n){
 const e=unit(cross(n,sub(b,a))),q=.00045
 const a1=along(a,e,-q),a2=along(a,e,q),b1=along(b,e,-q),b2=along(b,e,q)
 tri(B,a1,b2,a2,n,n,n,thread)
 tri(B,a1,b1,b2,n,n,n,thread)
}
function run(B,a,b,n,lift=.0004){
 const m=Math.max(1,Math.round(Math.hypot(...sub(b,a))/.0046))
 a=along(a,n,lift);b=along(b,n,lift)
 for(let i=0;i<m;i++)dash(B,mix(a,b,(i+.15)/m),mix(a,b,(i+.85)/m),n)
}

// Woven webbing on a fair curve through its fittings. Each station gives a
// point on the back of the ply and the way its face looks, so one strap can
// lie on the chest, turn over a bar and drop behind the shoulders. Selvedge
// and two tracer ends are woven in. The frames are kept for later fittings.
function strap(B,ctrl,wide=.048,ply=.0026){
 const curve=new T.CatmullRomCurve3(ctrl.map(q=>new T.Vector3(q[0],q[1],q[2])),false,'centripetal')
 const len=curve.getLength(),n=Math.max(4,Math.ceil(len/.008)),h=wide/2,F=[],rows=[]
 const tones=[selv,web,line,web,line,web,selv]
 for(let i=0;i<=n;i++){
   const u=i/n,f=curve.getUtoTmapping(u)*(ctrl.length-1),k=Math.min(Math.floor(f),ctrl.length-2)
   const p=curve.getPointAt(u).toArray(),t=curve.getTangentAt(u).toArray()
   const o=square(mix(ctrl[k].slice(3),ctrl[k+1].slice(3),f-k),t),w=cross(o,t)
   const at=(a,b)=>along(along(p,w,a),o,b)
   F.push({p,t,o,w})
   rows.push([...[-.958,-.854,-.479,-.404,.404,.479,.854,.958].map(a=>at(a*h,ply)),
     at(h,ply*.5),at(h*.958,0),at(-h*.958,0),at(-h,ply*.5)])
 }
 skin(rows,(i,j)=>[B,j<0||j>6?selv:tones[j]])
 F.len=len
 F.at=s=>{
   const x=Math.max(0,Math.min(n-1e-6,s/len*n)),i=Math.floor(x),a=F[i]
   return {p:mix(a.p,F[i+1].p,x-i),t:a.t,o:a.o,w:a.w}
 }
 F.rise=y=>F.findIndex(f=>f.p[1]>=y)*len/n
 return F
}
// Stitching on a strap, as a path of distance along and offset across it.
function sew(B,F,path,lift){
 for(let k=0;k+1<path.length;k++){
   const [s0,a0]=path[k],[s1,a1]=path[k+1],m=Math.max(1,Math.round(Math.hypot(s1-s0,a1-a0)/.0046))
   const at=q=>{const f=F.at(s0+(s1-s0)*q);return along(along(f.p,f.w,a0+(a1-a0)*q),f.o,lift)}
   for(let i=0;i<m;i++)dash(B,at((i+.15)/m),at((i+.85)/m),F.at(s0+(s1-s0)*(i+.5)/m).o)
 }
}

// Upright cushion that wraps a drawn pad and its side rolls: a fluted cloth
// insert, a welt round it and hide wings that stand forward of the face.
// zf, zw and zb are the insert face, wing crest and back from the pad datum.
function pad(H,W,D,yc,t,zc,lean,X,xi,xc,zf,zw,zb,nf){
 const hh=t/2+.0035,Re=.014,zone=hh-Re-.005,zm=(zf+zb)/2,vs=[]
 for(const a of [90,62,36,14,0])vs.push([-(hh-Re)-Re*Math.sin(a*rad),Re*(1-Math.cos(a*rad)),0])
 for(let k=0;k<nf;k++)for(const f of [0,.1,.32,.68,.9])vs.push([zone*(2*(k+f)/nf-1),0,Math.sin(Math.PI*f)**.5])
 vs.push([zone,0,0])
 for(const a of [0,14,36,62,90])vs.push([hh-Re+Re*Math.sin(a*rad),Re*(1-Math.cos(a*rad)),0])
 const rows=vs.map(([v,q,g])=>{
   const zi=zf-.0035*g,pts=[[0,zi],[xi*.55,zi],[xi-.005,zi],[xi,zf+.0015]]
   for(const f of [.3,.65,1])pts.push([xi+(xc-xi)*f,zf+.001+(zw-zf-.001)*ease(f)])
   for(const a of [30,60,90])pts.push([xc+(X-xc)*Math.sin(a*rad),zw+.03*(1-Math.cos(a*rad))])
   pts.push([X,zb-.03],[X,zb-.013],[X-.0035,zb-.0045],[X-.012,zb],[xi*.6,zb],[0,zb])
   const sx=1-q/X,sz=1-2*q/(zb-zf)
   const at=([x,z],s)=>[s*x*sx,yc+v,zc+lean*v/hh+zm+(z-zm)*sz]
   return [...pts.map(p=>at(p,1)),...pts.slice(1,15).reverse().map(p=>at(p,-1))]
 })
 const lo=5,hi=5+5*nf
 skin(rows,(i,j)=>i>=lo&&i<hi&&(j>=0&&j<3||j>26)?[W,cloth]:j>8&&j<21?[H,boxing]:[H,hide])
 const loop=[rows[lo][0]]
 for(let i=lo;i<=hi;i++)loop.push(rows[i][3])
 loop.push(rows[hi][0])
 for(let i=hi;i>=lo;i--)loop.push(rows[i][27])
 loop.push(rows[lo][0])
 D.wire(loop.map(q=>[q[0]*1e3,q[1]*1e3,q[2]*1e3-1]),2.1,welt,Math.round(loop.length*1.5),5)
 // Twin-needle seam on each wing, 6 mm outside the welt.
 const f=.006/((xc-xi)*.3)
 for(const [a,b,s] of [[3,4,1],[27,26,-1]])for(let i=lo;i<hi;i++){
   const p=mix(rows[i][a],rows[i][b],f),q=mix(rows[i+1][a],rows[i+1][b],f)
   run(W,p,q,unit(cross(sub(q,p),sub(rows[i][b],rows[i][a]))).map(c=>c*s))
 }
}

// Seat cushion over the forged pan. Five cross flutes in a cloth centre,
// thigh bolsters that rise into hip guards round the arm trunnions, a
// waterfall front and a welted boxing band. Rings run from front to back.
function cushion(H,W,D){
 const zF=-.287,zR=.183,rw=.045,rr=.016,yb=.424,zA=-.238,zB=.125,nf=5,st=[]
 for(const a of [0,20,42,64,82,90])st.push([zF+rw*(1-Math.cos(a*rad)),rw*(1-Math.sin(a*rad)),0])
 for(let k=0;k<nf;k++)for(const f of [0,.1,.32,.68,.9])st.push([zA+(zB-zA)*(k+f)/nf,0,Math.sin(Math.PI*f)**.5])
 st.push([zB,0,0],[.152,0,0])
 for(const a of [64,36,10,0])st.push([zR-rr*(1-Math.cos(a*rad)),rr*(1-Math.sin(a*rad)),0])
 const xs=[0,.05,.1,.138,.15,.156,.164,.176,.19,.205,.22,.232,.239,.243]
 const top=(x,z,g)=>{
   const C=.5075+.009*ease((z+.12)/.19),dr=.014-.009*ease((z+.02)/.09)
   return x<=.15?.4905+.0035*g*Math.min(1,(.15-x)/.012):x<=.156?.4905-(x-.15)/6:
     x<=.205?.4895+(C-.4895)*ease((x-.156)/.049):C-dr*(1-Math.sqrt(Math.max(0,1-((x-.205)/.038)**2)))
 }
 const plan=z=>{
   const a=Math.max(0,zF+.05-z),b=Math.max(0,z-zR+.03)
   return 1-(.08-Math.sqrt(Math.max(0,.0025-a*a))-Math.sqrt(Math.max(0,.0009-b*b)))/.243
 }
 const rows=st.map(([z,drop,g])=>{
   const s=plan(z),ring=[[-.2405*s,yb,z],[-.243*s,yb+.012,z]]
   for(let j=-13;j<=13;j++)ring.push([Math.sign(j)*xs[Math.abs(j)]*s,top(xs[Math.abs(j)],z,g)-drop,z])
   ring.push([.243*s,yb+.012,z],[.2405*s,yb,z])
   return ring
 })
 const lo=6,hi=6+5*nf
 skin(rows,(i,j)=>j<2||j>27?[H,boxing]:i>=lo&&i<hi&&j>10&&j<19?[W,cloth]:[H,hide])
 const edge=[],seam=[]
 for(let i=rows.length-1;i>0;i--)edge.push(rows[i][2])
 for(let j=2;j<=28;j+=2)edge.push(rows[0][j])
 for(let i=1;i<rows.length;i++)edge.push(rows[i][28])
 D.wire(edge.map(mm),2.3,welt,Math.round(edge.length*1.5),5)
 for(let i=hi;i>=lo;i--)seam.push(rows[i][11])
 for(let j=12;j<19;j++)seam.push(rows[lo][j])
 for(let i=lo;i<=hi;i++)seam.push(rows[i][19])
 D.wire(seam.map(q=>[q[0]*1e3,q[1]*1e3+.9,q[2]*1e3]),2,welt,Math.round(seam.length*1.5),5)
 for(const j of [9,21])for(let i=lo;i<hi;i++){
   const p=rows[i][j],q=rows[i+1][j]
   run(W,p,q,unit(cross(sub(q,p),sub(rows[i][j+1],rows[i][j-1]))))
 }
 // Each hip guard closes on a bushing where the arm trunnion leaves it.
 for(const s of [-1,1])D.round(s*246,471,119,44,5,poly,32,'x')
}
// Four-point harness, die-cut slide and adjustment web. All dimensions
// follow the trunnions and shoulder anchors in the packed chair.
function restraint(W,M){
 const b=bin(),metal=bin()
 const F=strap(b,[
   [.010,.544,-.012,0,0,-1],[.067,.607,.009,0,0,-1],
   [.113,.734,.013,0,0,-1],[.117,.850,.029,0,0,-1],
   [.111,.988,.039,0,0,-1],[.094,1.101,.070,0,0,-1],
   [.093,1.127,.110,0,1,0],[.094,1.130,.172,0,1,0],
   [.095,1.115,.215,0,.7,.7],[.097,1.063,.234,0,0,1]
 ])
 const lap=strap(b,[[.023,.547,-.017,0,0,-1],[.150,.525,.005,0,0,-1],
   [.210,.507,.056,.42,.76,-.5],[.221,.476,.106,1,0,0]],.046)
 for(const s of [1,-1]){
   sew(b,F,[[.023,s*.021],[.602,s*.021]],.0033)
   sew(b,lap,[[.020,s*.019],[.192,s*.019]],.0033)
 }
 const y=F.rise(.935),{p,t,o}=F.at(y)
 // A pressed steel ladder lock with a fluted tension roller and two
 // retaining cheeks. The original stepped fitting sits in the recess.
 const d=die(),{round:C,plate:P}=d
 P(0,0,1,57,35,3.6,gun,3)
 for(const s of [-1,1]){
   P(s*27,0,7,5,38,13,anod,1.6)
   P(0,s*17,7,55,4,6,steel,1.25)
   for(const k of [-1,1])d.screw(s*27,k*15,7,1.4)
   P(s*23,0,6,4,30,4,poly,1)
 }
 C(0,0,7,4,52,steel,16,'x')
 for(let i=-9;i<=9;i++)C(i*2.3,0,7,4.14,.68,anod,12,'x')
 put(metal,d.build(),p,t,o)
 const q=F.at(y-.042),keeper=die()
 keeper.plate(0,0,6.4,50,16,8,elastic,2)
 for(let j=-2;j<=2;j++)keeper.plate(0,j*2.4,6.9,46,1,1,gun)
 put(metal,keeper.build(),q.p,q.t,q.o)
 for(const a of [.025,y-.122]){
   const z=a+.048,w=.015
   sew(b,F,[[a,-w],[z,-w],[z,w],[a,w],[a,-w],[z,w]],.0035)
   sew(b,F,[[a,w],[z,-w]],.0035)
 }
 // The webbing disappears into a stamped tongue, captured under the
 // original rotary buckle. A rolled lip protects each folded edge.
 const tongue=die(),bottom=F.at(.033)
 tongue.plate(0,0,4,53,17,7,anod,3)
 tongue.plate(0,4,4.3,45,5,1,poly,1)
 tongue.round(0,8,4.6,1.7,49,steel,10,'x')
 for(const sign of [-1,1])tongue.screw(21*sign,-3,4,1.7)
 put(metal,tongue.build(),bottom.p,bottom.t,bottom.o)
 join(W,b);join(W,mirrored(b))
 join(M,metal);join(M,mirrored(metal))
}

export function fitSeats(hull,spec){
 const root=hull.children.find(o=>spec.groups[o.name]?.system==='consoles')
 if(!root||root.getObjectByName('Flight seat / pilot / leather'))return
 const H=bin(),W=bin(),D=die(),M=bin()
 cushion(H,W,D)
 for(const [yc,zc,w,t,count] of [[.627,.089,.283,.181,4],[.851,.113,.251,.119,3],[.962,.124,.302,.097,2],[1.053,.143,.318,.083,2]]){
   pad(H,W,D,yc,t,zc,.005,w/2+.029,w/2-.029,w/2+.007,-.043,-.06,.044,count)
 }
 restraint(W,M)
 put(M,D.build(),[0,0,0],[0,1,0],[0,0,1])
 for(const [name,src] of [['leather',H],['webbing',W],['machined',M]]){
   const g=new T.BufferGeometry()
   for(const [k,arr] of [['position',src.p],['normal',src.n],['color',src.c]])g.setAttribute(k,new T.Float32BufferAttribute(arr,3))
   const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.46,metalness:name==='machined'?.39:0})
   m.name='Deck | '+name
   for(const [seat,x,z,a,dy] of SEATS){
     const o=new T.Mesh(g,m)
     o.name='Flight seat / '+seat+' / '+name
     o.position.set(x,spec.deck+dy,z);o.rotation.y=rad*a
     o.userData.seatTrim=true;o.matrixAutoUpdate=false;o.updateMatrix();root.add(o)
   }
 }
}
