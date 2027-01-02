import {insertType,keepIndicator,instrumentParts,instrumentPrint} from './insert.js'
import * as T from 'three'
import {status} from './service-state.js'
import {drawService} from './lcd.js'

// All 101 D2 sockets use one service cassette. Dimensions below are mm
// relative to the bulkhead socket. +Z points toward the operator. Maximum
// projection is 142 mm including the controls and the pull in its boot.
const slides=new Set(['rail','rod','fixed','anchor','sled'])
function addresses(spec){
 const access=new Map(spec.access.map(a=>[a.id,a]))
 return spec.hull.map(f=>{
   const a=access.get(f.station),[x,y,z]=f.accessPoint
   return {x,y,z,dx:Math.sign(a.target[0]-x),dz:Math.sign(a.target[2]-z),f,a,type:insertType(f),slide:slides.has(f.kind)}
 })
}

// The compact export doubles as the motion rig. Retire its fixed casing,
// old reference trace, side latches and looms from both raster and pick
// indices. Keep the original moving parts at the resolution used by the
// control solver. No edits to shared vertices or to the other deck groups.
export function stripCabinets(root,panels){
 const bins=new Map()
 for(const p of panels)for(let k=Math.floor(p.z-.41);k<=p.z+.41;k++){
   if(!bins.has(k))bins.set(k,[])
   bins.get(k).push(p)
 }
 const cabinet=(i,j,k,p,mat)=>{
   const x=(p.getX(i)+p.getX(j)+p.getX(k))/3,y=(p.getY(i)+p.getY(j)+p.getY(k))/3,z=(p.getZ(i)+p.getZ(j)+p.getZ(k))/3
   for(const b of bins.get(Math.floor(z))||[]){
     const v=(y-b.y)*1000
     if(Math.abs(v)>325)continue
     const u=((x-b.x)*b.dz-(z-b.z)*b.dx)*1000,w=((x-b.x)*b.dx+(z-b.z)*b.dz)*1000
     if(Math.abs(u)>401||w< -119||w>143)continue
     // Isolation handle, index and amber tag lens.
     if(Math.abs(u)<26&&w>98&&v> -19&&v<31&&(mat==='ochre'||mat==='ink'))return true
     if(mat==='amber'&&Math.abs(u-13.5)<6&&Math.abs(v-69)<8&&w>92)return true
     // Guard plate and diagnostic link together have 120 mm of travel.
     if(Math.abs(u+150)<120&&Math.abs(v+156)<20){
       if(w>=74&&w<104&&['steel','rib','ink'].includes(mat))return true
       if(w>=64&&w<83&&Math.abs(u+150)<84&&Math.abs(v+156)<14&&['panel','ochre','rubber'].includes(mat))return true
     }
     if(!b.slide&&u< -18&&u> -281&&v> -136&&v<105&&w>=65)return keepIndicator(b.type,mat)
     return false
   }
   throw Error('Unregistered D2 station triangle')
 }
 let total=0,kept=0
 root.traverse(mesh=>{
   if(!mesh.isMesh)return
   const g=mesh.geometry,mat=mesh.material.name.replace(/^Deck *\| */,'').split('.')[0]
   const indices=g.index.array,p=g.getAttribute('position'),dst=new indices.constructor(indices.length)
   let n=0
   for(let i=0;i<indices.length;i+=3){
     const a=indices[i],b=indices[i+1],c=indices[i+2]
     if(cabinet(a,b,c,p,mat)){dst[n++]=a;dst[n++]=b;dst[n++]=c}
   }
   g.setIndex(new T.BufferAttribute(dst.slice(0,n),1))
   total+=indices.length/3;kept+=n/3
 })
 return {total,kept}
}

// A die is cut once in local coordinates and reused. Batch by finish
// rather than adding hundreds of draw calls for the small hardware.
const iron=0x3c4448,black=0x111516,shadow=0x080c0e,anod=0x697378,
      satin=0xb9b6aa,steel=0x989892,ivory=0xb8b5a5,amber=0xe3a143
export function die(){
 const p=[],n=[],colour=[],tint=new T.Color(),v=new T.Vector3()
 function add(g,x,y,z,color,axis='z'){
   if(axis==='z')g.rotateX(Math.PI/2)
   if(axis==='x')g.rotateZ(-Math.PI/2)
   const a=g.attributes.position,b=g.attributes.normal,idx=g.index
   tint.set(color)
   for(let j=0;j<(idx?idx.count:a.count);j++){
     const i=idx?idx.getX(j):j
     v.fromBufferAttribute(a,i)
     p.push(.001*(v.x+x),.001*(v.y+y),.001*(v.z+z))
     n.push(b.getX(i),b.getY(i),b.getZ(i));colour.push(tint.r,tint.g,tint.b)
   }
   g.dispose()
 }
 // A pressed rectangle with a short edge break, not a pillowed box.
 function plate(x,y,z,w,h,d,c,r=0,b=.65){
   if(r<.1){add(new T.BoxGeometry(w,h,d),x,y,z-d/2,c,'y');return}
   r=Math.min(w/2-.01,h/2-.01,r);b=Math.min(r*.7,b,d*.35)
   const a=w/2-b,t=h/2-b,q=r-b
   const shape=new T.Shape()
   shape.moveTo(-a+q,t);shape.lineTo(a-q,t);shape.lineTo(a,t-q);shape.lineTo(a,-t+q)
   shape.lineTo(a-q,-t);shape.lineTo(-a+q,-t);shape.lineTo(-a,-t+q);shape.lineTo(-a,t-q);shape.closePath()
   add(new T.ExtrudeGeometry(shape,{depth:d-2*b,steps:1,bevelThickness:b,bevelSize:b,bevelSegments:1}),x,y,z-d+b,c,'y')
 }
 function round(x,y,z,r,d,c,s=24,axis='z',rear=r){
   add(new T.CylinderGeometry(r,rear,d,s),x,y,z,c,axis)
 }
 function wire(pts,r,c,k=14,m=10){
   const path=new T.CatmullRomCurve3(pts.map(q=>new T.Vector3(...q)))
   add(new T.TubeGeometry(path,k,r,m),0,0,0,c,'y')
 }
 function screw(x,y,z,r=5){
   round(x,y,z,r*1.42,1.2,shadow,16)
   round(x,y,z+.8,r*1.13,.6,steel,16)
   round(x,y,z+1.55,r*.83,1.35,iron,16,'z',r)
   round(x,y,z+2.29,r*.38,.22,black,6)
 }
 function build(){
   const g=new T.BufferGeometry()
   for(const [key,data] of [['position',p],['normal',n],['color',colour]])g.setAttribute(key,new T.Float32BufferAttribute(data,3))
   g.computeBoundingSphere()
   return g
 }
 return {plate,round,wire,screw,build}
}

// Plate depths are the front surfaces. The large folded tray and its
// two inset bays stay behind the hand controls throughout their stroke.
function tray(){
 const {plate:P,round:C,screw:S,build}=die()
 P(0,0,4,794,644,114,iron,30,3)
 P(0,0,10,764,615,8,shadow,22)
 P(0,0,18,751,604,10,anod,16,2)
 P(0,0,20,687,565,4,black,10)
 P(0,-6,24,675,541,5,iron,6)
 P(0,206,30,649,107,9,black,4)
 // Top ID. A bare label rail carries two riveted plates at hand scale, not a placard.
 P(-57,206,34,522,98,5,satin,3,1.6)
 P(-22.5,206,35.8,302.4,70,1.8,ivory,1.5,.5);P(-210.5,206,35.8,63.4,70,1.8,iron,1.5,.5)
 P(265,206,34,116,98,5,anod,3)
 P(0,135,30,656,16,10,black,2)
 P(0,138,52,658,5,28,steel,1.2)
 P(0,-64,29,647,363,6,shadow,8)
 // Bays and housings break at 2 mm to catch the key light. Envelopes are unchanged.
 P(-151,-59,49,280,343,24,anod,6,2.2)
 P(-151,-61,55,271,335,8,black,4)
 P(-151,-58,64,257,325,11,iron,3)
 P(-151,-24,65,241,234,2,black)
 P(154,-52,48,273,331,22,iron,5,2)
 P(157,53,57,269,128,13,black,5)
 P(157,53,61,262,120,6,anod,4,1.6)
 P(157,53,66,254,111,7,shadow,3)
 P(157,-63,49,250,94,5,shadow,5)
 P(157,-68,50,243,75,3,black,3)
 P(157,-165,63,262,92,20,anod,6,2.2)
 P(157,-165,65,250,82,4,iron,3)
 // Recessed selector boss. Guard and lens stay outside the pick volume.
 P(0,8,80,49,190,54,black,5)
 P(0,8,89,44,184,10,anod,4)
 P(0,8,91,41,172,3,iron,3)
 C(0,6,93,28,9,black,40)
 C(0,6,97,24.9,4,satin,40,'z',25.6)
 C(0,6,100,24,4,shadow,40)
 P(13.5,69,92.2,16.4,19.4,2,satin,1.5,.5)
 P(13.5,69,93,14,17,3,black,1)
 for(const q of [-1,1]){
   P(q*358,0,23,25,532,7,iron,4)
   P(q*358,0,24,6,440,3,shadow,1)
   P(q*315,-43,38,41,343,11,anod,6,2)
   P(q*315,-42,40,34,273,4,black,3)
   P(q*315,-42,44,30,150,5,iron,3)
   P(q*315,-42,45,11,117,3,shadow,1)
   P(q*315,-42,48,6,99,6,steel,1)
   // Slotted quarter-turn studs, 12 mm over the collar.
   for(const y of [-191,91]){
     C(q*315,y,39,6,4,black)
     C(q*315,y,42.5,4.6,4,steel,20,'z',5.4)
     P(q*315,y,45,7.4,1.3,1,shadow)
   }
   P(-150+q*124,-179,80,8,146,19,shadow,2)
   P(-150+q*124,-179,81,3,132,3,steel)
   S(q*358,245,23,5);S(q*358,-245,23,5)
   // T-slots through the rail screws, then a proud LCD bezel lapping 2 mm of dead glass.
   P(-57,206+q*41,34.4,514,1.4,.8,shadow)
   P(157+q*122.5,53,70.5,9,93,4.5,iron,1);P(157,53+q*51,70.5,254,9,4.5,iron,1)
 }
 return build()
}

// Removable harness. The cable jackets terminate in metal ferrules, never
// in the painted face. Small colour sleeves distinguish the four circuits.
function fittings(){
 const {plate:P,round:C,screw:S,wire:W,build}=die()
 for(const q of [-1,1]){
   for(const y of [-283,282])for(const x of [105,313])S(q*x,y,18,4.7)
   for(const y of [168,244])for(const x of [217,312])if(q>0)S(x,y,34,3.5)
   for(const x of [-307,193])S(x,206+q*41,34,3.5)
   for(let i=0;i<2;i++){
     const y=q*114+i*32
     if(q<0&&i===1)continue
     S(q*358,y,24,3.5)
   }
   for(const y of [83,-215])S(-151+q*132,y,55,1.9)
   for(const y of [104,2])S(157+q*122.5,y,70.5,2.4)
   for(const y of [85,-73])S(0,y,91,2.9)
   P(q*331,0,20,2,534,2,shadow)
   for(let i=0;i<6;i++)P(q*315,4+i*6,44.5,14,1.7,1,steel)
 }
 // Four rivets per ID plate, then the cassette's bonding jumper to the bulkhead flange.
 for(const [x,w] of [[-210.5,63.4],[-22.5,302.4]])for(const e of [-1,1])for(const t of [-1,1])S(x+e*(w/2-5),206+t*30,35.8,2)
 for(const [y,z] of [[293,18],[313.5,4]]){C(232,y,z+.8,4.6,1.6,satin,14);S(232,y,z+1.6,2.2)}
 W([[232,296.5,19],[232,299.5,25],[232,305,25.5],[232,309.5,15],[232,310.5,5]],2.1,0xa9aaa0,10,8)
 // The bay beside the ID rail belongs to the family module. See family() below.
 for(let i=0;i<4;i++){
   const x=[56,111,199,257][i],y=i<2?-43:-47,r=[5,3.1,6.3,6.3][i]
   const mark=[0xba603e,0xe4cf99,0x307996,0x96512c][i],tail=x+(i<2?18:-19)
   const casing=i<2?0x262528:0x2f3434
   C(x,y,51,r+12,3,shadow)
   C(x,y,54,r+9,6,anod,6)
   C(x,y,58,r+7,3,black)
   C(x,y,63,r+6,9,satin,32,'z',r+7)
   for(let j=0;j<3;j++)C(x,y,61+j*2.6,r+6.4,.9,iron,32)
   C(x,y,70,r+4,5,steel,12)
   C(x,y,74,r+2,5,black)
   const mid=(x+tail)*.5
   W([[x,y,74],[x,y,84],[x+1,y-6,94],[mid,y-21,100],[tail,-87,93],[tail,-101,80],[tail,-107,57]],r,casing)
   C(x,y,79,r+1.1,6,mark)
   for(let j=0;j<4;j++)C(x,y,73+j*1.6,r+1.35,.7,black,16)
   C(tail,-106,57,r+4,13,anod,16)
   C(tail,-106,65,r+2,6,black,16)
 }
 P(155,-65,53,12,86,5,iron,2);S(155,-65,53,3)
 // Gloved pull: 29 mm dia and 44 mm free behind it.
 for(const x of [57,257]){
   C(x,-161,68,17,7,black,32)
   C(x,-161,73,13,8,steel,32,'z',16)
   C(x,-161,82,8,14,iron)
 }
 W([[57,-161,74],[57,-161,99],[59,-161,112],[66,-161,120],[79,-161,123.5],[235,-161,123.5],[248,-161,120],[255,-161,112],[257,-161,99],[257,-161,74]],8,steel,38,16)
 C(157,-161,123.5,14.5,142,0x292927,40,'x')
 for(let i=-15;i<=15;i++)C(157+i*4.25,-161,123.5,14.7,.9,black,32,'x')
 for(const q of [-1,1]){
   C(157+q*72,-161,123.5,14.8,4,steel,32,'x')
   C(157+q*75,-161,123.5,11,2,black,32,'x')
 }
 return build()
}

// Fixed reference samples for the five sliding families. Each is the part
// its own task card sends the worker to check: a sectioned linear bearing,
// a rod transfer cage, breech contacts, a pawl and ratchet or the recovery
// drum. All are passive and stay above the moving shutter. The coarse cut
// keeps the same masses in view down the passage.
function reference({plate:P,round:C,screw:S,wire:W},kind,lo){
 P(-150,-22,69,232,223,5,0x31373b,5)
 // Loom channel common to the five: three conductors under three keepers.
 P(-62,-21,74,6,202,7,anod,1)
 if(!lo){
   for(let i=0;i<3;i++){
     const x=-54+5*i
     W([[x,70,71],[x,62,77],[x,-85,78],[x,-99,72]],2.2,i===1?0x9a5236:0x171717,9,8)
   }
   for(const v of [65,-18,-91]){P(-49,v,82,22,6,14,steel,1);S(-56,v,82,2)}
   for(const x of [-257,-43])for(const v of [-121,79])S(x,v,69,3)
 }
 const n=lo?8:28
 if(kind==='rod'){
   // Diamond rod transfer. The carrier runs in a banded cage between two limit switches, over the blanking cap.
   for(const q of [-1,1])C(-175+q*27,-14,88,4,150,steel,lo?6:12,'y')
   C(-175,-14,85,14.5,148,satin,n,'y')
   for(const v of [-70,-14,42])P(-175,v,102,66,9,12,anod,2)
   C(-175,66,85,19,12,anod,n,'y');C(-175,75,85,24,6,steel,n,'y')
   C(-175,-94,85,25,8,steel,n,'y');C(-175,-104,85,19,12,anod,n,'y')
   for(const v of [46,-74]){
     P(-126,v,90,32,24,21,anod,2.5)
     if(lo)continue
     P(-149,v,82,14,4,4,steel,1);C(-157,v,80,3.5,6,black,16)
     C(-110,v,84,4.5,6,steel,10,'x');S(-126,v,90,2.6)
     W([[-107,v,84],[-99,v,85],[-92,v-6,82],[-86,v-16,78],[-67,v-20,76]],1.8,0x202122,8,6)
   }
   if(!lo){
     W([[-187,-110,85],[-187,-120,87],[-175,-126,88],[-163,-120,87],[-163,-110,85]],2.2,steel,10,6)
     for(let j=0;j<5;j++)C(-175,-52+j*19,85,15.2,2.2,iron,28,'y')
   }
   return
 }
 if(kind==='fixed'){
   // Breech contacts. Two bus bars on shedded insulators, each with its finger cluster and a braided shunt.
   for(const v of [34,-66]){
     P(-170,v,80,158,32,11,ivory,4,1.5)
     for(const x of [-232,-108]){
       C(x,v,88,10,16,ivory,lo?8:20)
       if(!lo)for(let j=0;j<3;j++)C(x,v,83.5+j*4.2,13,1.5,ivory,20)
     }
     P(-170,v,101,150,15,5,satin,2,1)
     if(lo)continue
     for(const x of [-232,-108])S(x,v,101,3.2)
     for(let i=0;i<7;i++)P(-188+i*6,v+17,103,4,24,9,steel,1)
     P(-170,v+30,100,52,5,8,anod,1)
     W([[-96,v-4,99],[-90,v-10,97],[-87,v-20,90],[-90,v-28,80],[-96,v-30,72]],3,0xa9aaa0,10,8)
     C(-96,v-31,72,5.5,4,steel,12)
   }
   return
 }
 if(kind==='anchor'){
   // Cradle anchor. Ratchet, retention pawl on its spring, the proof bolt and a shackle of the tether pattern.
   C(-182,-26,80,50,10,anod,lo?16:40)
   C(-182,-26,88,16,7,steel,lo?8:24)
   C(-98,40,81,12,24,anod,lo?8:20)
   W([[-98,40,88],[-112,30,88],[-124,18,88],[-133,8,88]],6,satin,lo?4:8,lo?5:8)
   C(-92,-84,80,15,22,anod,lo?8:24)
   if(lo)return
   for(let i=0;i<20;i++){const a=i*Math.PI/10;C(-182+52*Math.cos(a),-26+52*Math.sin(a),80,5.5,10,steel,3)}
   C(-182,-26,93.5,9,5,iron,6)
   for(let i=0;i<6;i++){const a=i*Math.PI/3;C(-182+33*Math.cos(a),-26+33*Math.sin(a),85.2,6,.5,shadow,16)}
   S(-98,40,93,3.4)
   for(let j=0;j<3;j++)C(-98,40,72+j*2.6,15,1.3,steel,20)
   W([[-84,46,76],[-80,56,78],[-84,66,76]],1.3,steel,6,5)
   C(-84,67,75,3,12,iron,10)
   C(-92,-84,93,10.5,5,satin,6);C(-92,-84,96.5,4,3,steel,12)
   for(let j=0;j<3;j++)C(-92,-84,72+j*3,17.5,1.6,steel,24)
   W([[-232,-108,74],[-232,-92,90],[-216,-84,96],[-200,-92,90],[-200,-108,74]],4.2,steel,12,8)
   for(const x of [-232,-200])C(x,-110,74,7,10,iron,6)
   return
 }
 if(kind==='sled'){
   // Recovery receiver. The drum with its lay of line, a capture dog at each flange and the alignment harness below.
   for(const x of [-232,-100])P(x,-4,88,14,64,19,iron,3)
   C(-166,-4,90,25,112,anod,lo?10:32,'x')
   for(const x of [-224,-108])C(x,-4,90,32,5,steel,lo?10:32,'x')
   for(const q of [-1,1]){
     const x=-166+q*38
     C(x,52,82,9,26,steel,lo?8:20)
     W([[x,52,90],[x-q*10,44,92],[x-q*14,34,95],[x-q*8,27,96]],4.5,satin,lo?4:8,lo?5:8)
     if(lo)continue
     S(x,52,95,3)
     W([[x+q*8,58,80],[x+q*20,62,80],[x+q*30,56,78]],1.2,steel,6,5)
     C(x+q*31,55,75,2.6,12,iron,8)
   }
   if(lo)return
   for(let i=0;i<13;i++)C(-215+i*8.2,-4,90,26.6,6.6,i%2?0x6f726d:0x85877f,24,'x')
   W([[-252,-66,74],[-214,-74,76],[-166,-76,76],[-118,-74,76],[-84,-66,74]],2.6,0x1c1d1e,12,6)
   for(const x of [-214,-166,-118]){P(x,-75,79.5,8,12,2.5,steel,1);S(x,-85,69,1.8)}
   P(-166,-108,74,150,14,5,anod,2)
   for(let i=0;i<13;i++)P(-226+i*10,-108,74.5,1.2,i%3?6:10,.5,ivory)
   return
 }
 if(lo){
   for(const q of [-1,1]){
     const x=-170+q*48
     P(x,-21,76,23,198,5,anod,2);C(x,-22,87,5.7,181,satin,8,'y');P(x,-33,100,27,42,23,iron,3)
     for(const e of [-1,1])P(x,-22+e*84,97,30,22,22,anod,3)
   }
   P(-170,-22,83,51,156,11,0x272a2a);P(-170,-33,103,114,18,15,steel,2);P(-83,-20,74,30,196,7,black,1)
   return
 }
 P(-170,-22,71,142,210,3,shadow,2)
 P(-169,-22,73,106,202,3,iron,2)
 for(const q of [-1,1]){
   const x=-170+q*48
   P(x,-21,76,23,198,5,anod,2)
   C(x,-22,87,5.7,181,satin,24,'y')
   for(const e of [-1,1]){
     P(x,-22+e*84,97,30,22,22,anod,3)
     S(x,-22+e*84,97,3.6)
     C(x,-33+e*27,87,11,7,black,24,'y')
     C(x,-33+e*22,87,11.8,4,steel,24,'y')
   }
   P(x,-33,100,27,42,23,iron,3)
   for(const v of [-46,-20])S(x,v,100,3.2)
 }
 // Bellows lie behind the yoke. It bears no simulated motion indication.
 for(let i=0;i<39;i++){
   P(-170,54-i*4,83,51,3.7,11,i%2?0x191b1b:0x353837,1)
   P(-170,55.6-i*4,83.2,50,.45,.8,anod)
 }
 P(-170,-33,103,114,18,15,steel,2)
 P(-170,-33,105,105,12,5,iron,1)
 P(-170,-33,105.5,35,3,1,satin)
 P(-111,-33,107,14,4,7,amber,1)
 P(-83,-20,74,30,196,7,black,1)
 for(let i=0;i<41;i++){
   const long=i%5===0
   P(-92+(long?3:0),66-i*4.3,74.6,long?14:6,long?1.35:.68,1,ivory)
 }
}

// All silk-screening is part of a physical carrier. At the packed mesh's
// millimetre precision sub-mm type was being quantised out of existence.
function artwork(c,{a,f,type}){
 instrumentPrint(c,f,type)
 const ink='#232728',paper='#d4d1c1',light='#d6d5c9',gold='#e6b261'
 function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
 function text(t,x,y,size,color=ink,width=1600,weight=600){
   c.font=weight+' '+size+'px Helvetica,Arial,sans-serif'
   c.fillStyle=color;c.fillText(t,x,y,width)
 }
 rect(0,0,2048,384,paper)
 rect(0,0,346,384,'#333a3b')
 rect(322,0,12,384,gold)
 const side=a.panelSide==='P'?'PORT':'STBD'
 text('D2',77,196,124,light,209,700)
 text(side,82,272,53,light,193)
 text('SERVICE  /  '+a.kind.toUpperCase(),405,87,40,ink,760)
 rect(405,111,1584,4,ink)
 text(f.name.toUpperCase(),398,221,97,ink,1584,700)
 rect(405,253,1584,3,ink)
 text('PANEL    S '+Number(a.panelStation.toFixed(3))+' m',405,319,46,ink,673)
 text('HULL    S '+Number(f.p[2].toFixed(3))+' m',1191,319,46,ink,687)
 text(f.id,1191,87,44,ink,301)
 // Engraver's keylines in place of the locator stripes. Their corners sit under the rivets.
 for(const [x,w,k] of [[10,302,light],[362,1676,ink]]){rect(x,10,w,3,k);rect(x,367,w,3,k);rect(x,10,3,360,k);rect(x+w-3,10,3,360,k)}
 rect(0,384,2048,256,'#333939')
 // Legends at 6 mm caps, centred on the connector or selector they name.
 c.textAlign='center'
 for(const [i,label] of ['PWR','DATA','IN','RTN'].entries())text(label,[88,307,659,890][i],433,33,light,128)
 text('ISO',86,608,42,light,149)
 c.textAlign='left'
 text('TAG',12,528,40,light,97)
 text('01    ISOLATE',1103,456,39,gold,342)
 text('02    WITHDRAW LINK',1103,514,39,light,777)
 text('03    RESEAT  /  RESTORE  /  TEST',1103,573,39,light,864)
 text('D2    /    '+f.station.slice(3).toUpperCase(),270,581,42,light,610)
 rect(266,599,676,4,gold)
 // Slightly variable print transfer and machining striations. Seeded
 // with the individual hull address so adjacent covers are not twins.
 let seed=Math.round(f.p[2]*1000)+(f.p[0]>0?1:97)
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)>>>8)/16777216
 for(let i=0;i<8200;i++){
   c.globalAlpha=rnd()*.07
   rect(rnd()*2048,rnd()*640,rnd()*85,1,rnd()<.5?'#090b0a':'#fffff9')
 }
 c.globalAlpha=1
}
function legends(card=false){
 const p=[],uv=[],indices=[]
 function sheet(x,y,z,w,h,u,v,a,b){
   const i=p.length/3
   for(const [s,t] of [[0,0],[1,0],[1,1],[0,1]]){
     p.push((x+w*(s-.5))*.001,(y+h*(t-.5))*.001,z*.001)
     uv.push((u+s*a)/2048,1-(v+(1-t)*b)/1520)
   }
   indices.push(i,i+1,i+2,i+2,i+3,i)
 }
 if(card)sheet(-150,-23,76.6,232,216,48,648,928,864)
 sheet(-22.5,206,36.2,300,67.2,352,0,1696,380)
 sheet(-210.5,206,36.2,60,67.2,0,0,340,380)
 sheet(157,-21,50.6,246,18,0,385,982,73)
 sheet(-6.5,69,91.5,26,14,0,480,119,60)
 sheet(0,-39,91.5,35,16,0,555,173,76)
 sheet(157,-193,65.5,191,28,1061,401,959,197)
 sheet(265,174,35,89,14,237,527,752,91)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals()
 return g
}

function sheetMaterial(w,h,lit){
 const c=document.createElement('canvas')
 c.width=w;c.height=h
 const map=new T.CanvasTexture(c)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 const m=lit?new T.MeshStandardMaterial({map,color:0x202629,emissive:0xffffff,emissiveMap:map,emissiveIntensity:1.13,roughness:.29,metalness:.18}):
   new T.MeshStandardMaterial({map,roughness:.45,metalness:.12})
 m.name=lit?'Maintenance LCD':'Deck | ink'
 return m
}
// Keep the pull, terminal glands and four cable runs at passage scale.
// At normal working distance the machined assembly takes their place.
function passageFittings({round:C,wire:W}){
 for(let i=0;i<4;i++){
   const x=[56,111,199,257][i],y=i<2?-43:-47,r=[5,3.1,6.3,6.3][i]
   const tail=x+(i<2?18:-19)
   C(x,y,62,r+8,24,anod,8)
   W([[x,y,74],[x,y-6,94],[tail,-87,93],[tail,-107,57]],r,0x2f3434,6,5)
 }
 W([[57,-161,69],[61,-161,117],[84,-161,123.5],[231,-161,123.5],[253,-161,117],[257,-161,69]],8,steel,12,6)
 C(157,-161,123.5,14.5,142,0x292927,10,'x')
}

// What the task card at each fitting asks the worker to bring to it: one
// stowed part per duty, clipped to a tray under the pull. A discharge
// stick for the mounts, a driver puller, a lock pin with its streamer, a
// draw rod, a header blank, a bypass jumper, parked line caps, a seal pack
// or a dog gauge. None is a control and none carries a reading.
const stowed={beam:'stick',rail:'stick',fixed:'stick',magazine:'puller',em:'puller',decoy:'pin',picket:'pin',gear:'pin',lift:'pin',dock:'pin',
 anchor:'gauge',sled:'gauge',tracker:'rod',range:'rod',sight:'rod',purge:'rod',scoop:'rod',vent:'blank',thermal:'blank',rod:'blank',
 cool:'jumper',fin:'caps',torch:'caps',hatch:'caps',transom:'caps',trunk:'caps',fuel:'pack',intake:'pack'}
function stow({plate:P,round:C,screw:S,wire:W},kind,lo){
 const tool=stowed[kind]||'caps',y=-250,seg=lo?8:20
 P(157,y,31.5,246,40,7.5,anod,3,1)
 // Spring clip: two jaws off a saddle, sprung 1.2 mm clear of the part.
 const clip=(x,r,z)=>{
   const f=z+.45*r
   for(const e of [-1,1])P(x,y+e*(r+1.2),f,9,2.2,f-31.5,steel,.8)
   P(x,y,32.6,9,2*r+4.6,1.1,steel)
 }
 const ring=(x,v,z,R,r,c)=>W(Array.from({length:17},(_,i)=>{const a=i*Math.PI/8;return [x+R*Math.cos(a),v+R*Math.sin(a),z]}),r,c,32,6)
 if(tool==='stick'){
   C(127,y,41,7,150,0xc79a3c,seg,'x');C(205,y,41,12,3,black,seg,'x');C(226,y,41,4.2,40,ivory,lo?6:12,'x')
   if(lo)return
   for(let i=0;i<5;i++)C(64+i*9,y,41,7.6,2,0x8d6c2a,seg,'x')
   W([[246,y,41],[255,y,41],[262,y+4,41],[264,y+11,41],[258,y+16,41],[251,y+13,41]],2.6,steel,12,8)
   W([[52,y,41],[45,y-1,41],[40,y-6,38],[39,y-12,34]],2.4,0x1b1b1c,8,6)
   S(39,y-13,31.5,2.6);clip(92,7,41);clip(180,7,41)
 }else if(tool==='puller'){
   C(150,y,40,3.2,150,steel,lo?6:12,'x');C(72,y,40,6.5,34,black,seg,'y');P(233,y,44,16,22,8,satin,2)
   if(lo)return
   for(const e of [-1,1]){P(246,y+e*8,44,12,4,8,satin,1);C(250,y+e*8,40,2.2,10,steel,8,'y')}
   for(let j=0;j<4;j++)C(72,y-12+j*8,40,7,2.4,0x232425,seg,'y')
   clip(110,3.2,40);clip(196,3.2,40)
 }else if(tool==='pin'){
   C(152,y,41,6,124,satin,seg,'x');C(218,y,41,3.4,8,satin,seg,'x',6);C(86,y,41,9.5,8,steel,seg,'x')
   P(124,y-15,32.4,104,8,.9,amber,1)
   if(lo)return
   ring(66,y,41,15,1.8,steel)
   W([[58,y-13,41],[70,y-17,37],[80,y-16,33]],1,0x8c8e89,8,5)
   C(204,y+5.6,41,1.8,2.4,steel,8,'y')
   clip(120,6,41);clip(190,6,41)
 }else if(tool==='rod'){
   C(160,y,46,3.6,190,steel,lo?6:12,'x');C(60,y,46,13,10,black,seg,'x');C(67,y,46,9,4,steel,seg,'x');C(122,y,46,7,8,anod,seg,'x')
   if(lo)return
   for(let i=0;i<7;i++)C(236+i*2.8,y,46,4.3,1.1,iron,12,'x')
   for(let i=0;i<8;i++){const a=i*Math.PI/4;C(60,y+13*Math.sin(a),46+13*Math.cos(a),1.6,10,0x232425,8,'x')}
   clip(100,3.6,46);clip(200,3.6,46)
 }else if(tool==='blank'){
   C(214,y,34.6,18.5,3.2,satin,lo?12:32);P(128,y,36.2,150,14,3.2,satin,2,1)
   if(lo)return
   ring(214,y,36.4,13.5,1.4,black)
   C(66,y,36.3,4.2,.4,shadow,16);S(214,y,36.2,3);S(104,y,36.2,2.6)
   for(const x of [150,160,170])P(x,y,36.5,1.2,8,.4,shadow)
 }else if(tool==='jumper'){
   W([[74,y+2,42],[108,y-7,43],[157,y-10,44],[206,y-7,43],[240,y+2,42]],6.5,0x2b2e31,lo?8:18,lo?6:10)
   for(const q of [-1,1]){
     const x=157+q*93
     C(x,y+2,42,9.5,22,steel,seg,'x')
     if(lo)continue
     C(x+q*13,y+2,42,10.5,4,0x2c93ad,seg,'x');C(x+q*17.5,y+2,42,8.5,5,black,seg,'x')
     for(let j=0;j<3;j++)C(x-q*(2+j*3.4),y+2,42,10,1,iron,seg,'x')
     clip(x-q*22,6.5,42)
   }
 }else if(tool==='caps'){
   for(const q of [-1,1]){
     const x=157+q*45
     C(x,y,36,9,9,anod,seg);C(x,y,45,12,10,steel,seg)
     if(lo)continue
     for(let j=0;j<3;j++)C(x,y,42+j*2.6,12.6,.9,iron,24)
     C(x,y,50.3,8,.6,shadow,20)
     W([[x-q*11,y-4,44],[x-q*20,y-11,40],[x-q*32,y-13,35],[157,y-13,33.5]],1,0x8c8e89,10,5)
   }
   if(!lo)S(157,y-13,31.5,2.2)
 }else if(tool==='pack'){
   C(148,y,47,14,124,ivory,seg,'x');C(216,y,47,15.5,12,black,seg,'x');C(83,y,47,14,6,ivory,seg,'x',10)
   for(const x of [112,184])C(x,y,47,14.7,9,steel,seg,'x')
   if(lo)return
   for(let j=0;j<5;j++)C(212+j*2.2,y,47,16,.8,0x1d1e1f,seg,'x')
   for(const x of [112,184])for(const e of [-1,1])P(x,y+e*17,45,12,6,13.5,steel,1)
 }else{
   P(150,y,35.4,176,27,3.4,satin,3,1)
   if(lo)return
   for(const [x,w] of [[92,24],[128,18],[160,13],[188,9]])P(x,y+9.6,35.7,w,8,.5,shadow)
   C(226,y,35.6,5.5,.5,shadow,16);S(76,y-3,35.4,2.6);S(212,y-3,35.4,2.6)
   for(let i=0;i<9;i++)P(96+i*12,y-9,35.7,1,i%2?4:6,.4,shadow)
 }
}

// Family module beside the ID rail, and the dress each family gives the
// four common leads. Ordnance bleeds its bus through a vitreous resistor
// over the louvre and bonds a booted power lead. Protection filters and
// overbraids. Detection breathes through a desiccant cartridge and keeps
// a fibre service loop on a bend limiter. Handling has a four-point
// lubricator. Plant carries an accumulator and lags the coolant pair.
function family({plate:P,round:C,screw:S,wire:W},fam,lo){
 const seg=lo?8:24,k=lo?6:12,m=lo?6:10
 const lead=i=>{
   const x=[56,111,199,257][i],y=i<2?-43:-47,tail=x+(i<2?18:-19)
   return [[x+1,y-6,94],[(x+tail)/2,y-21,100],[tail,-87,93],[tail,-101,80]]
 }
 if(fam==='Ordnance'){
   if(!lo)for(let i=0;i<21;i++){const x=218+4.7*i;P(x,211,35,2.8,51,2,black,1);P(x+1.55,211,35.3,.7,51,1,satin)}
   for(const q of [-1,1])P(265+q*40,211,47,7,20,13,steel,1.5)
   C(265,211,49,9.5,74,0x4f5d4c,seg,'x')
   W(lead(0),7.4,0x19191b,k,m)
   if(lo)return
   for(let i=0;i<10;i++)C(236+i*6.4,211,49,10.5,1.7,0x3a463a,24,'x')
   for(const q of [-1,1]){
     C(265+q*39,211,49,5,6,satin,12,'x')
     W([[265+q*42,211,49],[265+q*49,207,46],[265+q*50,199,40],[265+q*50,194,35]],1.5,satin,8,6)
   }
   W([[42,-46,60],[36,-56,64],[35,-74,60],[40,-90,53]],2.2,0xa9aaa0,8,6)
   C(43,-45,58.5,4,3,satin,10);C(40,-92,51,4.4,1.6,satin,12);S(40,-92,51.6,2.2)
 }else if(fam==='Protection'){
   P(265,211,36,104,34,2,steel,2);P(265,211,52,84,28,16,satin,4,1.5)
   for(const q of [-1,1]){
     C(265+q*24,211,56.5,6.5,9,ivory,seg)
     if(lo)continue
     C(265+q*24,211,62.5,2.6,3,steel,12);C(265+q*24,211,57,8,1.2,ivory,seg);S(265+q*47,211,36,2.4)
   }
   for(const i of [0,1])W(lead(i),[6.6,4.7][i],0x8a8d88,k,m)
   if(lo)return
   P(265,236,35.2,46,6,1.2,0xa9aaa0,1);S(244,236,35.2,1.8);S(286,236,35.2,1.8)
 }else if(fam==='Detection'){
   P(265,208,40,94,26,6,iron,3)
   C(262,208,53,13,70,ivory,seg,'x');C(303,208,53,14.5,12,black,seg,'x');C(223,208,53,8.5,8,steel,6,'x')
   for(const q of [-1,1])C(262+q*22,208,53,13.8,5,steel,seg,'x')
   C(155,-66,57,15,8,anod,seg)
   if(lo)return
   for(let j=0;j<5;j++)C(299+j*2.2,208,53,15,.8,0x1d1e1f,24,'x')
   C(228,237,37,4.5,6,steel,12);C(228,237,42,5.6,5,black,12)
   W([[233,237,41],[240,233,39],[246,228,35]],.9,0x8c8e89,6,5);S(247,227,34,1.6)
   C(155,-66,61.6,17.5,1.2,steel,seg);S(155,-66,62.2,2.4)
   W(Array.from({length:17},(_,i)=>{const a=i*Math.PI/8;return [155+16.4*Math.cos(a),-66+16.4*Math.sin(a),56.4+i*.12]}),1.3,0xd8c23a,32,6)
   W([[111,-43,80],[116,-46,86],[128,-52,80],[138,-58,62],[142,-61,57.5]],1.3,0xd8c23a,12,6)
   W([[166,-74,58],[168,-84,58],[163,-93,57],[157,-97,55]],1.3,0xd8c23a,10,6);C(156,-98,54,3.2,3,black,10)
 }else if(fam==='Handling'){
   P(265,214,47,88,24,13,steel,3,1.2)
   for(let i=0;i<4;i++){
     const x=232+i*22
     C(x,214,50.5,3.2,7,satin,6)
     if(lo)continue
     C(x,214,55,2.2,2.5,satin,12,'z',3)
     W([[x,203,41],[x,197,41],[x+2,191,38.5],[x+2,187,35]],1.5,0x9a8f78,8,6)
     C(x+2,186.5,35,2.6,2,black,10)
   }
   if(!lo){S(226,222,47,1.8);S(304,222,47,1.8)}
 }else{
   P(265,209,41,72,30,7,iron,3)
   C(265,209,57,17,58,0x5d6a70,seg,'x');C(298,209,57,11,8,0x5d6a70,seg,'x',17);C(232,209,57,17,8,0x5d6a70,seg,'x',11)
   for(const q of [-1,1])C(265+q*17,209,57,17.8,6,steel,seg,'x')
   for(const i of [2,3])W(lead(i),9.4,0x9ba19b,k,m)
   if(lo)return
   C(305,209,57,4,7,steel,12,'x');C(310.5,209,57,5.2,5,black,12,'x')
   W([[228,209,57],[220,209,55],[216,203,47],[216,197,37]],3,steel,8,8);C(216,196,36,5,4,anod,6)
 }
}

// One geometry per fitting kind: its bay hardware, family module, dressed
// leads and stowed part. The coarse cut also carries the passage harness.
function serviceKit(b,lo){
 const t=die()
 if(b.slide)reference(t,b.f.kind,lo)
 else if(b.type)instrumentParts(b.type,t,b.f.kind,lo)
 if(lo)passageFittings(t)
 family(t,b.a.kind,lo)
 stow(t,b.f.kind,lo)
 return t.build()
}

export function installCabinets(hull,spec){
 const root=hull.children.find(o=>spec.groups[o.name]?.system==='stations')
 const panels=addresses(spec)
 stripCabinets(root,panels)
 const base=tray(),fit=fittings(),print=legends(),card=legends(true),coarse=new Map(),kits=new Map(),window=new T.PlaneGeometry(.240,.097)
 // Stands in for a working kit nobody has walked up to yet. It holds no triangles.
 const blank=new T.BufferGeometry()
 blank.setAttribute('position',new T.Float32BufferAttribute([],3))
 const metal=new T.MeshStandardMaterial({vertexColors:true,metalness:.43,roughness:.4})
 metal.name='Deck | machined'
 // One draw call, three finishes. Die colour selects black oxide and rubber, enamel or bare
 // metal. Wipe marks follow cassette millimetres and fade out before they can alias.
 metal.onBeforeCompile=s=>{
   // Each cassette also carries an age from its own socket, so neighbours along a run are never twins.
   s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vDie;\nvarying float vDieAge;').replace('#include <begin_vertex>','#include <begin_vertex>\nvDie=position*1000.;\nvDieAge=fract(sin(dot(modelMatrix[3].xyz,vec3(12.9898,78.233,37.719)))*43758.5453);')
   s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vDie;
varying float vDieAge;
float dieHash(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
float dieNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(dieHash(i),dieHash(i+vec3(1,0,0)),f.x),mix(dieHash(i+vec3(0,1,0)),dieHash(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(dieHash(i+vec3(0,0,1)),dieHash(i+vec3(1,0,1)),f.x),mix(dieHash(i+vec3(0,1,1)),dieHash(i+vec3(1,1,1)),f.x),f.y),f.z);}`).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
{vec3 k=diffuseColor.rgb;float tone=dot(k,vec3(.3,.6,.1)),chroma=max(k.r,max(k.g,k.b))-min(k.r,min(k.g,k.b));
 float bare=smoothstep(.09,.26,tone)*(1.-smoothstep(.1,.3,chroma));
 float foot=length(fwidth(vDie));
 float wipe=(.65*dieNoise(vDie*vec3(.045,.13,.07))+.35*dieNoise(vDie*vec3(.17,.31,.23))-.5)*clamp(3.-foot,0.,1.);
 // Service patina in cassette millimetres. Gloves burnish the pull, the selector boss and the four
 // latch studs. Dust beds along the sill, and coolant weeps dry below the IN and RTN couplings.
 float age=.45+.55*vDieAge,fine=clamp(2.-.12*foot,0.,1.);
 float grit=mix(.5,dieNoise(vDie*vec3(.08,.06,.07)+37.*vDieAge),fine);
 vec2 stud=vec2(abs(vDie.x)-315.,abs(vDie.y+50.)-141.);
 float hand=(1.-smoothstep(34.,84.,length((vDie.xy-vec2(157.,-161.))*vec2(.55,1.))))*step(40.,vDie.z);
 hand=max(hand,1.-smoothstep(9.,34.,length(stud)));
 hand=max(hand,(1.-smoothstep(27.,66.,length(vDie.xy-vec2(0.,6.))))*step(70.,vDie.z));
 float rubbed=age*hand*(.45+.9*grit);
 float soil=age*(1.-smoothstep(24.5,31.5,vDie.z))*(1.-smoothstep(-296.,-222.,vDie.y))*(.5+.5*grit);
 float weep=(1.-smoothstep(7.,19.,abs(abs(vDie.x-228.)-29.)))*smoothstep(-126.,-110.,vDie.y)*(1.-smoothstep(-76.,-62.,vDie.y))*(1.-smoothstep(51.,57.,vDie.z));
 float bloom=age*weep*smoothstep(.38,.66,dieNoise(vec3(vDie.x*.45+91.*vDieAge,vDie.y*.022,3.7)))*fine;
 metalnessFactor=mix(.1,.5,bare);
 roughnessFactor=clamp(mix(mix(.52,.45,smoothstep(.006,.03,tone)),.34,bare)+.14*wipe+.2*soil-.12*rubbed+.14*bloom,.08,.95);
 diffuseColor.rgb*=(1.04+.12*wipe)*(.97+.07*vDieAge)*(1.+.16*rubbed-.2*soil)*(1.+vec3(.3,.36,.33)*bloom);}`)
 }
 const slots=Array.from({length:4},()=>({plate:sheetMaterial(2048,1520,false),lcd:sheetMaterial(960,388,true)}))
 // Every pooled material must pass through fitMaterials at least once.
 for(const [i,b] of panels.entries()){
   const slot=slots[i%slots.length]
   const r=new T.Group()
   r.name='D2 / '+b.f.station
   r.position.set(b.x,b.y,b.z);r.rotation.y=Math.atan2(b.dx,b.dz)
   b.r=r;root.add(r)
   r.add(new T.Mesh(base,metal))
   // The passage form is cut per family and fitting at load. The working kit waits for a first visit.
   b.key=[b.a.kind,b.f.kind,b.type].join('/')
   if(!coarse.has(b.key))coarse.set(b.key,serviceKit(b,true))
   b.passage=new T.Mesh(coarse.get(b.key),metal)
   r.add(b.passage)
   const detail=new T.Group()
   b.kit=new T.Mesh(blank,metal)
   b.detail=detail;r.add(detail);detail.add(new T.Mesh(fit,metal),b.kit)
   b.plate=new T.Mesh(b.type?card:print,slot.plate)
   b.lcd=new T.Mesh(window,slot.lcd);b.lcd.position.set(.157,.053,.0665)
   detail.add(b.plate,b.lcd);detail.visible=false
 }
 const near=[]
 function update(camera,state){
   if(!root.visible||!state.os)return
   const {x,y,z}=camera.position
   near.length=0
   for(const b of panels){
     b.detail.visible=false
     const u=x-b.x,v=y-b.y,w=z-b.z
     b.d=u*u+v*v+w*w
     const facing=u*b.dx+w*b.dz>0
     b.passage.visible=b.d<144&&facing
     if(b.d<20&&facing)near.push(b)
   }
   near.sort((a,b)=>a.d-b.d)
   let cut=false
   for(const b of near.slice(0,slots.length)){
     if(b.kit.geometry===blank){
       // One die per frame. The passage form stands in until this cabinet's own kit is cut.
       if(!kits.has(b.key)){
         if(cut)continue
         cut=true;kits.set(b.key,serviceKit(b,false))
       }
       b.kit.geometry=kits.get(b.key)
     }
     let slot=slots.find(t=>t.b===b)
     if(!slot){
       slot=slots.find(t=>!t.b||!near.slice(0,slots.length).includes(t.b))
       slot.b=b;slot.key=null
       artwork(slot.plate.map.image.getContext('2d'),b)
       slot.plate.map.needsUpdate=true
     }
     b.passage.visible=false;b.detail.visible=true
     b.plate.material=slot.plate;b.lcd.material=slot.lcd
     const r=status(state.os,b.f,state.order),stroke=state.os.service.tags[b.f.station]?.stroke||0
     const key=[r.supply,r.back,r.state,r.available,stroke].join('|')
     if(key!==slot.key){
       slot.key=key
       const c=slot.lcd.map.image.getContext('2d')
       c.save();drawService(c,b.f.id,r,stroke);c.restore()
       slot.lcd.map.needsUpdate=true
     }
   }
 }
 update.dispose=()=>{
   for(const s of slots)for(const m of [s.plate,s.lcd]){m.map.dispose();m.dispose()}
   for(const g of [...coarse.values(),...kits.values(),blank])g.dispose()
 }
 return update
}
