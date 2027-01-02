// Passive care fittings: autodoctor bay, both ensuites, the port locker
// flanks and the EVA rack line. Millimetres in a local face frame like the
// cabinet family (x along the surface, y up, z out), merged into at most
// three meshes per end of the ship. Nothing here is bound, moves or commands.
// Integration: import {fitCare} from './care-fittings.js' and call
// fitCare(hull,spec) once in stage.js after fitWorkshop and before
// fitMaterials. Meshes are named 'care fittings • <end> • <class>'.
//
// Clearances kept from the reference fit (medical_fit, habitat, cabin_kit,
// room_details, eva_bay) and the viewer's own volumes:
// - Couch stores stay under 1.02 m. The scan heads sweep from 1.38 m up and
//   the draw screen falls at S 37.68, 86 mm forward of the folded blanket.
// - Anything on a wall that borders a walking rectangle stands no more than
//   80 mm off the lining. Deeper parts sit inside an existing floor block.
// - Ensuite parts lie 0.58 m or more from each basin and head centreline,
//   outside every tap, key, lid and cassette volume in fixtures.js.
// - Rack stores hang on post fronts and on the after end post. No part
//   crosses a bay opening, a hose, a gauge or a suit, so each suit still
//   leaves with its wearer.
import * as T from 'three'
import {die} from './cabinet.js'

const NAME='care fittings • ',KIND=['alloy','polymer','cloth']
const inox=0xc3c5c1,satin=0x8e9591,gun=0x434b50,shade=0x0c1012,fix=0x9b9d99,
      white=0xe4e5df,ice=0xcbdcdf,slate=0x3f5563,rubber=0x15181a,amber=0xb4672a,herb=0x4c7d6a,
      ochre=0xd28a2e,water=0x2d7c98,tape=0xbd3b2f,paper=0xece8dd,rule=0x8d979b,carton=0xa8c3d6,
      linen=0xe0dbce,cream=0xd7d0bf,cot=0x9cc5b9,sage=0x8b9890,moss=0x7e8c85,web=0x35685c,
      sand=0xb09a72,khaki=0x968460,knit=0x263645,hide=0x8a5b37,wood=0xb7854f,bristle=0xdcd2b2,
      nitrile=0x4f7fb5,ink=0x1f2b36
// Bell, Okoro and Tan, then Sen, Costa and Varga. The same three marks as
// their towels, lockers and call board.
const OWN=[ochre,water,tape]

const ease=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}

// Socket screw, 12 sides. z is the seat.
function bolt(q,x,y,z,r){
 q.round(x,y,z+.1,r*1.5,.8,shade,12)
 q.round(x,y,z+.9,r,1.5,fix,12,'z',r*1.18)
 q.round(x,y,z+1.72,r*.5,.16,shade,6)
}

// Sewn and folded goods. Rows of points are skinned with shared normals, so
// a fold rolls over where a pressed plate would break.
function loom(){
 const p=[],n=[],c=[],tint=new T.Color(),e1=new T.Vector3(),e2=new T.Vector3(),f=new T.Vector3()
 const cross=(a,b,d)=>{
  e1.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);e2.set(d[0]-a[0],d[1]-a[1],d[2]-a[2])
  return f.crossVectors(e1,e2)
 }
 function put(q,m,colour){
  tint.set(colour)
  for(let k=0;k<3;k++){
   p.push(.001*q[k][0],.001*q[k][1],.001*q[k][2])
   n.push(m[k][0],m[k][1],m[k][2]);c.push(tint.r,tint.g,tint.b)
  }
 }
 // colour is one value or (row, column) of each quad. wrap closes every row
 // into a ring and ends fans the first and last ring shut.
 function skin(rows,colour,wrap=false,ends=false){
  const R=rows.length,K=rows[0].length,W=wrap?K:K-1,sum=new Float64Array(R*K*3)
  const at=i=>rows[(i-i%K)/K][i%K],cells=[]
  for(let i=0;i<R-1;i++)for(let j=0;j<W;j++){
   const j1=(j+1)%K,q=[i*K+j,i*K+j1,(i+1)*K+j1,(i+1)*K+j]
   cells.push([i,j,q])
   for(const t of [[0,1,2],[0,2,3]]){
    const v=cross(at(q[t[0]]),at(q[t[1]]),at(q[t[2]]))
    for(const k of t){sum[3*q[k]]+=v.x;sum[3*q[k]+1]+=v.y;sum[3*q[k]+2]+=v.z}
   }
  }
  const unit=i=>{
   const x=sum[3*i],y=sum[3*i+1],z=sum[3*i+2],l=Math.hypot(x,y,z)
   return l>1e-9?[x/l,y/l,z/l]:[0,0,1]
  }
  const tone=(i,j)=>typeof colour==='function'?colour(i,j):colour
  for(const [i,j,q] of cells){
   const col=tone(i,j)
   for(const t of [[0,1,2],[0,2,3]])put(t.map(k=>at(q[k])),t.map(k=>unit(q[k])),col)
  }
  if(!ends||!wrap)return
  for(const i of [0,R-1]){
   const ring=rows[i],m=[0,0,0]
   for(const q of ring)for(let k=0;k<3;k++)m[k]+=q[k]/K
   for(let j=0;j<K;j++){
    const a=ring[j],b=ring[(j+1)%K],v=cross(m,a,b),l=v.length()
    if(l<1e-9)continue
    const u=[v.x/l,v.y/l,v.z/l]
    put([m,a,b],[u,u,u],tone(i?R-2:0,j))
   }
  }
 }
 function build(){
  const g=new T.BufferGeometry()
  for(const [key,data] of [['position',p],['normal',n],['color',c]])g.setAttribute(key,new T.Float32BufferAttribute(data,3))
  return g
 }
 return {skin,build}
}

// Stacked squircle rings: folded cloth, pouches, bags and bristle. place maps
// the ring plane (a, b) and the stacking axis c into the frame. levels are
// [c, scale]. warp may move a point before it is placed.
function pad(S,place,w,l,levels,colour,n=24,p=.5,warp){
 const rows=levels.map(([c,k],i)=>{
  const row=[]
  for(let j=0;j<n;j++){
   const t=2*Math.PI*j/n,ca=Math.cos(t),sa=Math.sin(t)
   let q=[w/2*k*Math.sign(ca)*Math.abs(ca)**p,l/2*k*Math.sign(sa)*Math.abs(sa)**p,c]
   if(warp)q=warp(q[0],q[1],q[2],k,i)
   row.push(place(q[0],q[1],q[2]))
  }
  return row
 })
 S.skin(rows,colour,true,true)
}

// Webbing, tape and hems. A flat section follows the path with dir across it.
function strap(S,pts,width,dir,thick,colour,smooth=0){
 let P=pts.map(q=>new T.Vector3(q[0],q[1],q[2]))
 if(smooth)P=new T.CatmullRomCurve3(P).getPoints(smooth)
 const D=new T.Vector3(dir[0],dir[1],dir[2]).normalize(),t=new T.Vector3(),m=new T.Vector3(),rows=[],a=width/2
 for(let i=0;i<P.length;i++){
  t.subVectors(P[Math.min(i+1,P.length-1)],P[Math.max(i-1,0)])
  m.crossVectors(t,D)
  if(m.lengthSq()<1e-9)m.set(0,0,1)
  m.normalize().multiplyScalar(thick/2)
  const q=P[i]
  rows.push([[q.x-a*D.x+m.x,q.y-a*D.y+m.y,q.z-a*D.z+m.z],[q.x+a*D.x+m.x,q.y+a*D.y+m.y,q.z+a*D.z+m.z],
             [q.x+a*D.x-m.x,q.y+a*D.y-m.y,q.z+a*D.z-m.z],[q.x-a*D.x-m.x,q.y-a*D.y-m.y,q.z-a*D.z-m.z]])
 }
 S.skin(rows,colour,true,true)
}

// Sheet over a peg or out of a slot: gathered at the top, loose at the hem.
// place takes (across, drop, out).
function drape(S,place,width,length,colour,folds=3,gather=.45,nu=13,nv=9){
 const rows=[]
 for(let j=0;j<nv;j++){
  const t=j/(nv-1),row=[]
  for(let i=0;i<nu;i++){
   const a=i/(nu-1)-.5,spread=gather+(1-gather)*ease(0,.55,t)
   row.push(place(width*a*spread,length*t*(1-.06*Math.sin(5*a+.6)),5*(1-.5*t)+3.5*Math.sin(2*Math.PI*folds*a+1.1)*(1-.35*t)))
  }
  rows.push(row)
 }
 S.skin(rows,colour)
}

// Blow-moulded pump bottle standing at y, on the axis (x, z).
function bottle(B,x,y,z,r,h,body,cap){
 B.round(x,y+h/2,z,r,h,body,20,'y')
 B.round(x,y+h+6,z,r*.42,12,body,20,'y',r)
 B.round(x,y+h+19,z,r*.48,14,cap,16,'y')
 B.round(x,y+h+32,z,3.2,12,cap,8,'y')
 B.plate(x,y+h+42,z+26,14,9,r+18,cap)
 B.plate(x,y+h+35,z+26,9,7,8,cap)
}

// Autodoctor couch, from above: x aft from the pad centre, y outboard, z up
// from the sole. A spare blanket is folded in three at the foot under one
// 38 mm web. Its red release faces the medic, like the two couch belts.
function couch(A,B,C,S){
 const u0=-757,v0=-18
 const fold=[[-12,.08],[-12,.55],[-12,.9],[-9,.965],[-3,1],[3,1],[9,.965],[12,.9],[12,.55],[12,.08]]
 const lay=[[0,0,.02],[5,-4,-.03],[-3,3,.015]]
 for(let k=0;k<3;k++){
  const [du,dv,turn]=lay[k],c=Math.cos(turn),s=Math.sin(turn)
  pad(S,(a,b,h)=>[u0+du+b*c-a*s,v0+dv+a*c+b*s,933+24.5*k+h],470-6*k,270-5*k,fold,k===1?0xcfc8b6:cream,28,.5)
 }
 // Two woven stripes near one end. They mark the issue, not the owner.
 for(const du of [94,109])strap(S,[[u0+du,v0-231,984],[u0+du,v0-221,993.5],[u0+du,v0-204,995.4],[u0+du,v0+204,995.4],
   [u0+du,v0+221,993.5],[u0+du,v0+231,984]],11,[1,0,0],1.4,water)
 const wu=u0+64
 strap(S,[[wu,-396,876],[wu,-392,906],[wu,-378,921],[wu,-285,925],[wu,-266,950],[wu,-257,985],[wu,-240,1002],
   [wu,-120,1004],[wu,60,1004],[wu,110,1000],[wu,195,997.5],[wu,221,985],[wu,230,950],[wu,250,925],[wu,378,921],
   [wu,392,906],[wu,396,876]],38,[1,0,0],3,web,48)
 A.plate(wu,-186,1008.5,44,50,4.5,inox,3,1)
 for(const e of [-1,1])A.plate(wu+e*20.5,-186,1010.5,3,46,7,inox)
 B.plate(wu,-173,1011.5,34,20,2.5,tape,2,.8)
}

// Observation chart under the web. Board 225 x 318, A4 sheets, one pen.
function chart(A,B,C){
 B.plate(0,0,4,225,318,4,slate,8,1.2)
 C.plate(1,-8,4.7,210,297,.7,paper)
 C.plate(-1.5,-9.5,5.3,210,297,.6,0xf3f0e7)
 C.plate(-1.5,118,5.5,186,20,.2,ice)
 for(let i=0;i<9;i++)C.plate(-1.5-(i%3===2?30:0),90-i*23,5.5,i%3===2?126:186,.9,.2,rule)
 C.plate(78,-122,5.5,13,13,.2,tape)
 A.plate(0,141,12,118,36,2.2,inox,4,1)
 A.round(0,151,8.6,4.2,112,satin,10,'x')
 A.plate(0,124,7.8,112,9,2.4,inox)
 B.round(-84,50,8.6,4.3,132,water,10,'y')
 B.round(-84,-20,8.6,4.3,8,gun,8,'y',1.2)
}

// Medic's wall between the couch head and the call station. x inboard from
// X 6.375 on the after lining, z forward. One stainless backing on four
// standoffs carries gloves, hand rub and the stethoscope. 80 mm overall.
function medic(A,B,C,S){
 A.plate(80,1440,15,380,640,3,inox,12,1.2)
 for(const u of [-92,252])for(const v of [1138,1742]){A.round(u,v,6,7,12,gun,12);bolt(A,u,v,15,2.6)}
 // Folded holder around one carton. A glove is left half drawn.
 const gu=-30,gv=1410
 A.plate(gu,gv-121,69,136,2.5,54,satin)
 for(const e of [-1,1]){
  A.plate(gu+e*61,gv,69,14,244,2,satin,1,.5)
  A.plate(gu+e*67,gv,67,2,244,52,satin)
  A.plate(gu,gv+e*107,69,136,30,2,satin,1,.5)
 }
 B.plate(gu,gv,66,122,236,50,carton,2,1)
 B.plate(gu,gv+72,66.4,122,38,.5,white)
 B.plate(gu,gv-4,66.5,66,26,.6,ink,12.9,.2)
 pad(S,(a,b,c)=>[gu+5+a,gv-4+b-.05*c*c,66.8+c],34,20,[[0,.9],[4,1],[9,.92],[12,.6],[13,.15]],nitrile,14,.8)
 // Hand rub in a cup and wire hoop.
 const su=100
 A.plate(su,1352,17.5,24,122,2.5,satin,2,.8)
 A.round(su,1299,45,29,4,satin,20,'y')
 A.wire(Array.from({length:17},(_,i)=>{const t=i/8*Math.PI;return [su+28.6*Math.sin(t),1396,45-28.6*Math.cos(t)]}),1.7,inox,24,6)
 bottle(B,su,1301,45,26,150,0xdfe7e3,water)
 // Stethoscope over its peg: chest piece to the right, binaurals to the left.
 const tu=200
 A.round(tu,1705,29,4,28,inox,12)
 A.round(tu,1705,45,6.5,4,inox,14,'z',5)
 B.wire([[tu+22,1262,40],[tu+21,1400,37],[tu+20,1560,37],[tu+16,1675,39],[tu+8,1708,41],[tu,1714,41],
   [tu-8,1706,41],[tu-13,1670,40],[tu-14,1610,40]],4.4,ink,40,8)
 A.round(tu-14,1600,40,6,20,satin,10,'y')
 for(const e of [-1,1]){
  A.wire([[tu-14+e*2,1592,40],[tu-14+e*9,1550,41],[tu-14+e*22,1500,42],[tu-14+e*26,1452,43],[tu-14+e*19,1424,46]],2.3,inox,18,6)
  B.round(tu-14+e*18,1418,47,5.2,10,white,10,'y')
 }
 A.round(tu+22,1276,40,3.6,26,inox,10,'y')
 A.round(tu+22,1246,42,22,10,inox,24)
 B.round(tu+22,1246,47.6,22.8,1.4,ink,24)
 B.round(tu+22,1246,48.4,19.5,.8,0xd9dcd7,24)
}

// Ensuite inboard wall. u is millimetres aft of S 36.0 and k mirrors it for
// the starboard cell. z is off the lining. The forward and after thirds lie
// in the head and basin floor blocks. The wash bags between them keep 62 mm.
function ensuite(A,B,C,S,k,side){
 const X=u=>k*u,port=side==='P'
 // Tissue at the seated hand, with one sheet started.
 const du=-380
 A.plate(X(du),760,92,172,150,90,satin,5,1.4)
 A.plate(X(du),801,92.6,172,1.2,.8,shade)
 A.round(X(du+62),816,92.8,4.5,1.6,gun,12)
 A.plate(X(du+62),816,93.9,6,1.2,.6,shade)
 A.plate(X(du),701,92.5,112,13,.7,shade,6.4,.2)
 drape(S,(a,d,w)=>[X(du)+a,701-d,92.8+.5*w],86,56,paper,1.5,.85,9,6)
 // Squeegee for the wet cell, hung by the eye in its handle.
 A.plate(X(du),1432,6,28,44,4,satin,3,1)
 bolt(A,X(du),1447,6,2.2)
 A.round(X(du),1424,17,3.6,22,inox,10)
 A.round(X(du),1424,29,5.5,3,inox,12,'z',4.5)
 B.plate(X(du),1340,22,26,180,13,slate,7,2)
 B.round(X(du),1424,22.3,6.5,.6,shade,14)
 A.plate(X(du),1243,25,252,20,15,satin,3,1)
 B.plate(X(du),1226,20,248,18,4.5,rubber)
 // Basin shelf with a fiddle rail: soap, lotion and the watch's brushes.
 const cu=960
 A.plate(X(cu),1150,3.5,252,64,2.5,inox,4,1)
 for(const e of [-1,1])bolt(A,X(cu+e*108),1150,3.5,2.4)
 A.plate(X(cu),1119,88,250,2.4,86,inox)
 A.round(X(cu),1160,86,2.4,246,inox,8,'x')
 for(const e of [-1,1]){
  A.round(X(cu+e*121),1140,86,2.4,40,inox,8,'y')
  A.round(X(cu+e*121),1160,45,2.4,84,inox,8)
 }
 bottle(B,X(887),1120.5,46,28,142,port?amber:herb,white)
 bottle(B,X(952),1120.5,44,25,118,port?0xdfe7e3:0xe9e3d2,port?water:ochre)
 const mu=1030
 A.round(X(mu),1164.5,46,31,88,satin,22,'y',28.5)
 B.round(X(mu),1208.8,46,28.6,.6,shade,22,'y')
 // Varga has not unpacked. Two brushes stand to starboard and three to port.
 for(let i=0;i<(port?3:2);i++){
  const lean=(i-1)*13,fore=[7,-5,3][i]
  B.wire([[X(mu+lean*.25),1132,46+fore*.3],[X(mu+lean),1300,46+fore]],2.9,OWN[i],6,8)
  B.plate(X(mu+lean*1.06),1312,51+fore,9,26,10,white,2,1)
 }
 if(!port)return
 // Three wash bags over pegs by a tape loop. The starboard ones hang at the bunks.
 const bags=[645,845,1045]
 for(let i=0;i<3;i++){
  const bu=bags[i],full=[50,45,40][i],slump=[12,-9,0][i],zu=[-20,34,70][i]
  A.round(X(bu),1606,16,3.6,26,inox,10)
  A.round(X(bu),1606,30,5.5,3,inox,12,'z',4.5)
  B.wire([[X(bu-72),1556+slump*.4,20],[X(bu-40),1588,24],[X(bu),1604,27],[X(bu+40),1588,24],[X(bu+72),1556-slump*.4,20]],2.4,web,16,6)
  pad(S,(a,b,c)=>[X(bu+a),1494+b+slump*a/92,6+full/2+c],186,136,
   [[-.5,.73],[-.43,.9],[-.27,.99],[.03,1],[.29,.985],[.405,.94],[.475,.81],[.5,.5],[.5,.06]].map(([z,r])=>[z*full,r]),
   [hide,cot,0x4b6b5f][i],22,.47)
  B.wire([[X(bu-84),1530+slump,6+.62*full],[X(bu-45),1540+.6*slump,6+.92*full],[X(bu),1543,6+.97*full],
   [X(bu+45),1540-.6*slump,6+.92*full],[X(bu+84),1530-slump,6+.62*full]],1.5,inox,16,5)
  B.wire([[X(bu+zu),1540,7+.93*full],[X(bu+zu+3),1524,8+.98*full],[X(bu+zu+1),1503,8+full]],1.9,OWN[i],6,6)
  C.plate(X(bu-6),1478,7.5+full,56,16,1,linen)
 }
}

// Watch jacket hung by its loop. Canvas body, knit collar, cuffs and hem.
// 320 wide over the sleeves and 64 mm off the lining.
function jacket(S,A,C,u0,owner){
 const back=12
 const body=[[1784,30,8],[1774,74,15],[1754,118,18],[1722,148,20],[1660,150,21],[1500,150,21],[1320,147,20],
   [1165,145,19],[1140,138,18],[1100,136,18],[1094,118,13]]
 S.skin(body.map(([v,a,b],i)=>{
  const row=[]
  for(let j=0;j<24;j++){
   const t=2*Math.PI*j/24,ca=Math.cos(t),sa=Math.sin(t)
   // The front hangs in folds, flat only along the zip.
   const fold=sa>0?3*Math.sin(5.2*ca+.9+.35*i)*sa*Math.min(1,3*Math.abs(ca))*Math.min(1,(1784-v)/90):0
   row.push([u0+a*Math.sign(ca)*Math.abs(ca)**.62,v,back+b+(b+fold)*Math.sign(sa)*Math.abs(sa)**.75])
  }
  return row
 }),i=>i>7?knit:sand,true,true)
 const arm=[[1716,104,30,12,42],[1690,116,38,13,46],[1560,120,39,13,49],[1400,122,38,13,50],[1250,123,37,12.5,50],
   [1180,123,36,12,49],[1172,123,31,11,49],[1128,123,30,11,49],[1124,123,22,8,49]]
 for(const e of [-1,1]){
  S.skin(arm.map(([v,du,a,b,wc],i)=>{
   const row=[]
   for(let j=0;j<14;j++){
    const t=2*Math.PI*j/14
    row.push([u0+e*du+a*Math.cos(t),v+3*Math.sin(2*t+i),wc+b*Math.sin(t)+1.5*Math.sin(3*t+1.7*i)])
   }
   return row
  }),i=>i>5?knit:sand,true,true)
  // Slanted pocket welt.
  strap(S,[[u0+e*96,1335,back+39.5],[u0+e*70,1258,back+40.5]],13,[.947,-.32*e,0],2,khaki)
 }
 const neck=[]
 for(let j=0;j<=18;j++){const t=2*Math.PI*j/18;neck.push([u0+68*Math.cos(t),1787-7*Math.sin(t),back+17+15*Math.sin(t)])}
 strap(S,neck,30,[0,1,0],8,knit)
 strap(S,[[u0-9,1791,back+3],[u0-6,1803,back+9],[u0,1808,back+13],[u0+6,1803,back+9],[u0+9,1791,back+3]],7,[0,0,1],1.8,owner,8)
 strap(S,[[u0+2,1770,back+31],[u0+2,1754,back+37.5],[u0+2,1722,back+41.5],[u0+2,1660,back+43.5],[u0+2,1500,back+43.5],
   [u0+2,1320,back+41.5],[u0+2,1165,back+39.5],[u0+2,1100,back+37.5]],9,[1,0,0],2.4,0x30363b)
 A.plate(u0+2,1604,back+46.5,6,16,1.6,inox,1,.4)
 C.plate(u0+2,1588,back+46.5,7,20,1.2,owner)
}

// Port cabin, after lining either side of the locker bank. x to port from
// the bank centre, z forward from the lining. Every part is within 80 mm.
function quarters(A,B,C,S){
 // Three pegs on a rail between the bank and the call station. Tan's jacket
 // hangs square on the middle one. The other two are free.
 const ju=-910
 A.plate(ju,1800,10,392,40,4,satin,4,1.2)
 for(const e of [-1,1]){A.round(ju+e*150,1800,3,7,6,gun,12);bolt(A,ju+e*184,1800,10,2.6)}
 for(const e of [-1,0,1]){
  A.round(ju+e*140,1800,27,4.5,34,inox,12)
  A.round(ju+e*140,1800,46.5,7.5,5,inox,14,'z',6)
 }
 jacket(S,A,C,ju,tape)
 // Brush and pan in spring clips, beside the galley end of the bank.
 const bu=962
 A.plate(bu,1290,8,300,360,3,satin,8,1.2)
 for(const a of [-1,1])for(const b of [-1,1])bolt(A,bu+a*136,1290+b*166,8,2.6)
 for(const [cu,half] of [[842,11.5],[985,17]]){
  A.plate(cu,1412,12,2*half+12,22,4,inox,2,1)
  for(const e of [-1,1])A.plate(cu+e*half,1412,30,3,18,18,inox)
 }
 B.round(842,1335,24,9,150,wood,12,'y',11.5)
 B.plate(842,1206,36,34,112,22,wood,6,2)
 pad(S,(a,b,c)=>[842+a,1206+b,36+c],30,106,[[0,.5],[0,.92],[8,.97],[20,1.04],[27,1.1],[29,1.02],[29,.4]],bristle,16,.6)
 B.plate(985,1372,30,30,112,16,slate,7,2)
 B.plate(985,1226,17,222,186,3,slate,5,1)
 for(const e of [-1,1])B.plate(985+e*109.5,1226,52,3,186,35,slate)
 B.plate(985,1317.5,52,222,3,35,slate)
 B.plate(985,1131,19,224,7,5,rubber)
}

// After end post of rack 06, facing the rescue bottles. x inboard from the
// post centre, z aft. A canvas valet with one gusseted pocket per suit, 65 mm
// deep in a 117 mm gap. Caps are in four. 05 is out with its suit under
// check and 06 still holds Varga's sealed pack.
function valet(A,B,C,S){
 C.plate(0,1230,7,440,940,4,sage,10,1.5)
 for(const e of [-1,1]){
  C.plate(0,1230+e*461,9.5,446,24,6,web,3,1.2)
  C.plate(e*211,1230,9.5,24,946,6,web,3,1.2)
 }
 for(const a of [-1,1])for(const b of [-1,1]){
  A.round(a*200,1230+b*450,11,8.5,3,inox,16)
  A.round(a*200,1230+b*450,12.8,3,1,shade,8)
 }
 const fill=[52,46,50,44,13,30]
 for(let i=0;i<6;i++){
  const pu=(i%2?1:-1)*105,pv=1530-300*Math.floor(i/2),full=fill[i],cap=i<4
  pad(S,(a,b,c)=>[pu+a,pv+b,7+c],190,244,[[0,1],[.22,1.01],[.58,.98],[.85,.9],[1,.66],[1,.1]].map(([z,r])=>[z*full,r]),moss,22,.42,
   (a,b,c,r,row)=>{
    // The load settles to the bottom of the pocket. Ear cups show through.
    let z=c*(.72+.28*Math.min(1,Math.max(0,(90-b)/190)))
    if(cap&&row>1)z+=9*Math.exp(-((Math.abs(a)-46)**2+(b+26)**2)/700)
    return [a,b,z]
   })
  C.plate(pu,pv+118,9.5+.74*full,188,14,3.5,web,2,1)
  C.plate(pu-68,pv+137,9.5,28,12,2,OWN[i%3])
  if(i===0||i===3){
   const z=7+full
   strap(S,[[pu+38,pv+120,9+.5*full],[pu+42,pv+112,z+1],[pu+45,pv+70,z+3.5],[pu+44,pv+22,z+2.5]],15,[1,0,0],2.2,knit,10)
   A.round(pu+44,pv+27,z+4.8,5.5,2.4,inox,12)
  }
  if(i===5)C.plate(pu+20,pv+138,20,120,44,1.2,paper)
 }
}

// One rack, on the front of its free post above the stowed waist strap.
// x forward from the bay centre, z toward the aisle. A track stud and snap
// hook at the 1830 hole carry the wearer's waist tether. 103 mm wide, so it
// clears the next bay's riser by 17 mm, and 33 mm deep.
function tether(A,B,C,S,i){
 const u=354,v=1830,cy=v-84
 A.round(u,v,224.2,12,2.4,gun,16)
 A.round(u,v,229,8.5,7.2,inox,16,'z',9.5)
 A.wire([[u-1,v-1,233.5],[u-6,v-17,234.5],[u-4,v-31,234.5],[u+4,v-31,234.5],[u+6,v-17,234.5],[u+1,v-1,233.5]],1.7,inox,18,6)
 // Suit 05 is held for its hose check. Costa's tether went with the checker.
 if(i===4)return
 const col=OWN[i%3],loops=[4,5,5,4,0,5][i],loose=[5,1.5,0,4,0,.6][i]
 for(let k=0;k<loops;k++){
  const R=47+loose*Math.sin(2.4*k+i),ox=.5*loose*Math.cos(1.7*k+i),z=239+(k-(loops-1)/2)*5.2,pts=[]
  for(let j=0;j<=20;j++){
   const t=2*Math.PI*j/20+Math.PI/2
   pts.push([u+ox+R*Math.cos(t),cy+(R+.6*loose*Math.sin(3*t+k))*Math.sin(t),z+1.2*Math.sin(2*t+k)])
  }
  B.wire(pts,3.3,col,22,6)
 }
 B.plate(u,cy-47,255.5,17,15,31,shade,2,1)
 A.wire([[u+20,cy-40,246],[u+27,cy-48,246],[u+27,cy-68,246],[u+20,cy-76,246],[u+13,cy-68,246],[u+13,cy-48,246],[u+20,cy-40,246]],2,inox,20,6)
 if(i===0){
  // Bell's is coiled in a hurry, with the tail left out.
  B.wire([[u+6,cy-50,241],[u+9,cy-84,243],[u+5,cy-118,242]],3.3,col,8,6)
  B.round(u+5,cy-122,242,3.8,8,shade,8,'y')
 }
 if(i===3){
  // Sen keeps a short tool lanyard on the same hook.
  const pts=[]
  for(let j=0;j<=16;j++){const t=2*Math.PI*j/16+Math.PI/2;pts.push([u-5+25*Math.cos(t),cy-76+27*Math.sin(t),242+Math.sin(2*t)])}
  B.wire(pts,2.2,tape,18,6)
 }
 if(i===5){
  // Varga's is still in the maker's band.
  C.plate(u,cy+6,256,28,88,32,paper,3,1)
  C.plate(u,cy+30,256.3,28,10,.4,water)
 }
}

function weld(list){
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

export function fitCare(hull,spec){
 const deck=spec&&Number.isFinite(spec.deck)?spec.deck:-2.86
 const root=hull.children.find(o=>o.name==='inside_86'&&spec.groups?.[o.name]?.system==='deck'&&
   !spec.groups[o.name].gate&&!spec.groups[o.name].screen)
 if(!root||root.getObjectByName(NAME+'port • alloy'))return
 // Blender x, station and height to the hull: X = x, Y = deck + h, Z = s.
 // Each frame is a proper rotation, so no triangle needs turning over.
 const M=(...r)=>new T.Matrix4().set(...r,0,0,0,1)
 const F={
  px:(x,s)=>M(0,0,1,x, 0,1,0,deck, -1,0,0,s),   // faces +X, x forward
  nx:(x,s)=>M(0,0,-1,x, 0,1,0,deck, 1,0,0,s),   // faces -X, x aft
  ps:(x,s)=>M(1,0,0,x, 0,1,0,deck, 0,0,1,s),    // faces aft, x to starboard
  ns:(x,s)=>M(-1,0,0,x, 0,1,0,deck, 0,0,-1,s),  // faces forward, x to port
  top:(x,s)=>M(0,1,0,x, 0,0,1,deck, 1,0,0,s)    // x aft, y to starboard, z up
 }
 const bins={}
 const make=(area,m,fn)=>{
  const q=[die(),die(),die()],S=loom()
  fn(q[0],q[1],q[2],S)
  const part=[q[0].build(),q[1].build(),weld([q[2].build(),S.build()])]
  part.forEach((g,i)=>{
   if(!g.attributes.position.count){g.dispose();return}
   g.applyMatrix4(m)
   const key=area+' • '+KIND[i]
   if(!bins[key])bins[key]={i,list:[]}
   bins[key].list.push(g)
  })
 }
 make('starboard',F.top(6.966,38.668),couch)
 make('starboard',F.top(6.966,38.668).multiply(new T.Matrix4().makeTranslation(-.777,-.078,.9945))
   .multiply(new T.Matrix4().makeRotationZ(.09)),chart)
 make('starboard',F.ns(6.375,39.69),medic)
 make('starboard',F.px(4.001,36),(A,B,C,S)=>ensuite(A,B,C,S,-1,'S'))
 make('port',F.nx(-4.001,36),(A,B,C,S)=>ensuite(A,B,C,S,1,'P'))
 make('port',F.ns(-5.785,39.69),quarters)
 make('after',F.ps(-3.442,67.7195),valet)
 for(let i=0;i<6;i++)make('after',F.px(-3.384,63.349+.798*i),(A,B,C,S)=>tether(A,B,C,S,i))

 // The finish pass reads a vertex colour as baked shade and divides it out of
 // the paint, which would leave a blanket, a jacket and a tether one grey.
 // Colour rides on a shared swatch row instead: one texel per colour, read
 // unfiltered through a constant UV. The builders' colour attribute is only
 // the carrier and is dropped here.
 const swatch=new Map(),parts=[]
 for(const key of Object.keys(bins)){
  const {i,list}=bins[key],geo=weld(list),c=geo.attributes.color,id=new Uint16Array(c.count)
  for(let j=0;j<c.count;j++){
   const r=c.getX(j),g=c.getY(j),b=c.getZ(j)
   const code=Math.round(r*1023)*1048576+Math.round(g*1023)*1024+Math.round(b*1023)
   if(!swatch.has(code))swatch.set(code,[swatch.size,r,g,b])
   id[j]=swatch.get(code)[0]
  }
  parts.push({key,i,geo,id})
 }
 const N=Math.max(1,swatch.size),texel=new Uint8Array(4*N)
 const srgb=v=>Math.round(255*Math.min(1,Math.max(0,v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055)))
 for(const [at,r,g,b] of swatch.values())texel.set([srgb(r),srgb(g),srgb(b),255],4*at)
 const map=new T.DataTexture(texel,N,1)
 map.colorSpace=T.SRGBColorSpace
 map.magFilter=map.minFilter=T.NearestFilter
 map.generateMipmaps=false
 map.needsUpdate=true
 const finish=[
  new T.MeshStandardMaterial({map,metalness:.58,roughness:.36}),
  new T.MeshStandardMaterial({map,metalness:0,roughness:.58}),
  // Sheets and open hems are seen from both sides.
  new T.MeshStandardMaterial({map,metalness:0,roughness:.9,side:T.DoubleSide})
 ]
 // stock.js takes the process from the name: rolled stock for the alloy, a
 // quiet coat for the polymer and, by the key before the stop, the plain
 // woven recipe for cloth. None of the three is a Deck material, so the
 // machinery index never scans them and no ply offset applies.
 finish.forEach((m,i)=>{m.name=(i<2?'':'linen.')+NAME+KIND[i]})
 let like=null
 root.traverse(o=>{if(!like&&o.isMesh)like=o})
 if(root.matrixAutoUpdate)root.updateMatrix()
 const home=root.matrix.clone().invert()
 for(const {key,i,geo,id} of parts){
  const uv=new Float32Array(2*id.length)
  for(let j=0;j<id.length;j++){uv[2*j]=(id[j]+.5)/N;uv[2*j+1]=.5}
  geo.setAttribute('uv',new T.BufferAttribute(uv,2))
  geo.deleteAttribute('color')
  geo.applyMatrix4(home)
  const mesh=new T.Mesh(geo,finish[i])
  mesh.name=NAME+key
  mesh.userData.passive=true
  if(like){
   mesh.castShadow=like.castShadow;mesh.receiveShadow=like.receiveShadow
   mesh.layers.mask=like.layers.mask
  }
  root.add(mesh)
 }
}
