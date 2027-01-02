import * as T from 'three'
import {die} from './cabinet.js'
import {cutters,stow,weld} from './berth-fittings.js'

// D8 bench, mm from the first tool board centreline. X runs aft,
// Y is height above deck and Z projects into the shop from the wall.
const steel=0xa0a5a4, zinc=0xc5c1b4, gun=0x454f56, rubber=0x20272b, black=0x101416, ochre=0xc18539
function fittings(a,b){
 const {plate:P,round:C,screw:S}=a
 for(const x of [0,871,1742]){
  for(const side of [-1,1]){
   // Formed edge returns, with the original corner fasteners exposed.
   P(x+side*390,1578,34,10,564,12,gun,2)
   P(x+side*389,1578,35,3,549,2,steel)
   for(const y of [1320,1814]){
    P(x+side*382,y,36,24,29,13,gun,3)
    S(x+side*380,y,36,4)
   }
  }
 }
 // Socket rail. Each socket seats in a sprung collet, drive ends out.
 P(0,1305,34,664,62,12,gun,6)
 b.plate(0,1305,36,608,50,3,rubber,4)
 for(const d of [-1,1])S(d*318,1305,35,5)
 for(let i=0;i<13;i++){
  const x=46*(i-6),r=10+i*.78
  b.round(x,1305,40,22,9,black,16)
  C(x,1305,54,r,29,steel,16)
  C(x,1305,60,r+.4,4,i===6?ochre:gun,16)
  C(x,1305,73,r+1,10,zinc,16)
  C(x,1305,78,r*.8,1,gun,6)
  b.round(x,1305,78.6,r*.68,.5,black,6)
 }
 // Spring clips on the plier shanks, backing feet behind the pivot.
 for(const x of [645,871,1097]){
  P(x,1718,36,64,37,13,gun,5)
  for(const d of [-1,1]){
   P(x+26*d,1718,54,7,27,24,steel,2)
   C(x+26*d,1718,55,3,3,black,8)
  }
 }
 // Two bobbins of lacing cord. The supply end is tucked into the
 // rim keeper, leaving both handles of the crimper unobstructed.
 for(const d of [-1,1]){
  const x=871+d*115,y=1576
  C(x,y,29,58,11,gun,24)
  for(let j=0;j<7;j++)C(x,y,37+j*6,49,5.8,j%2?(d<0?0xbdb29a:0x54666e):(d<0?0xb2a78d:0x47575d),24)
  C(x,y,78,58,4,steel,24)
  C(x,y,80,54,3,gun,24)
  C(x,y,84,19,8,zinc,20)
  C(x,y,89,12,4,rubber,6)
  for(let k=0;k<6;k++){
   const t=k*Math.PI/3
   b.round(x+37*Math.cos(t),y+37*Math.sin(t),82,11,2,black,12)
  }
  a.wire([[x+d*37,y-30,48],[x+d*55,y-25,52],[x+d*58,y-13,67],[x+d*60,y,80],[x+d*51,y+12,84],[x+d*44,y+26,84]],2.7,d<0?zinc:steel,10,6)
  P(x+48*d,y+19,88,19,10,8,ochre,2)
 }
 // Spare extension bars retained above the belt. Heavy couplings
 // alternate ends so they can be removed without levering the clips.
 for(let i=0;i<3;i++){
  const y=1630+i*80,d=i===1?-1:1,x=1742
  C(x,y,59,10,524,steel,16,'x')
  C(x+250*d,y,59,21,70,gun,16,'x')
  C(x+273*d,y,59,22,18,zinc,16,'x')
  C(x+231*d,y,59,21.4,5,ochre,16,'x')
  C(x-250*d,y,59,15,46,gun,16,'x')
  P(x-283*d,y,68,22,18,18,steel,2)
  for(const j of [-1,1]){
   const p=x+160*j
   P(p,y,47,46,56,24,gun,4)
   b.round(p,y,59,17,32,rubber,14,'x')
   P(p,y,77,21,30,6,steel,3)
   for(const v of [-1,1])P(p,y+14*v,75,21,4,34,steel)
  }
 }
 // Inboard locker faces point the other way. The six ochre dogs are
 // stationary. Fit split collars and slotted inserts within the pull
 // projection, keeping both the webbing and ID strips clear.
 for(let j=0;j<6;j++){
  const x=-357+j*1153,y=1461
  P(x,y,1855,91,138,5,gun,7)
  for(const h of [y-55,y+55]){
   C(x,h,1849,5,4,steel,12)
   C(x,h,1847,2.5,1,black,6)
  }
  C(x,y,1846,39,11,steel,16)
  b.round(x,y,1836,35,12,black,16)
  C(x,y,1827,32,8,gun,16)
  C(x,y,1822,29,4,zinc,16)
  // Rubber barrel ends at 1810, amber rim remains as witness stripe.
  C(x,y,1818,26,6,rubber,16)
  C(x,y,1810,23,3,steel,16)
  C(x,y,1799,24,13,gun,16)
  C(x,y,1792.5,23,2,steel,16)
  C(x,y,1791.5,19,1,gun,16)
  b.plate(x,y,1791.5,23,5,1,black,1)
  P(x,y+15,1791.5,3,9,1,zinc)
  P(x,y+35,1849,4,14,10,ochre)
 }
 // Rigid stock insert on the existing leather pad. Bare parts stay
 // in their exported positions. A dividing fence keeps shafts captive.
 const mid=1258
 b.plate(mid,932,563,448,4,432,rubber)
 for(const z of [129,370,568]){
  P(mid,940,z,456,21,5,gun,3)
  P(mid,950,z+1,456,3,7,steel)
 }
 for(const x of [1032,1484]){
  P(x,940,568,5,21,443,gun)
  P(x,950,568,7,3,443,steel)
 }
 for(const x of [1116,1258,1400]){
  b.round(x,937,437,69,8,black,24,'y')
  C(x,1009,437,21,2,gun,20,'y')
  C(x,1011,437,19,3,zinc,20,'y')
  for(let i=0;i<5;i++){
   const t=i*Math.PI*.4,p=x+28*Math.cos(t),z=437+28*Math.sin(t)
   C(p,1009,z,6,2,gun,10,'y')
   C(p,1012,z,4,5,zinc,6,'y')
   b.round(p,1014.6,z,2,.4,black,6,'y')
  }
  for(const z of [230,306]){
   b.plate(x,940,z+13,61,14,26,black,3)
   a.wire([[x-26,945,z],[x-17,950,z],[x-10,961,z],[x,964,z],[x+10,961,z],[x+17,950,z],[x+26,945,z]],3,steel,12,6)
   for(const d of [-1,1])C(x+26*d,948,z,5,5,steel,6,'y')
  }
  P(x,935,550,114,3,31,gun,3)
  for(let i=0;i<6;i++)C(x-40+16*i,940,534,6,10,i===0?ochre:steel,6,'y')
 }
}

// ------------------------------------------------------------- hand tools
// What the boards have no outline for. A magnet bar on the bare lining above
// the parts tray takes the files, hammer, brush, rule and scribe. The rag is
// on its hook beside them and the apron on a peg forward of jig 01. All of it
// lies within 60 mm of the wall, inside X 3.36, so the handover case still
// lands, and below the boards, so no tool outline or legend is covered.
const WHITE=0xffffff,bright=0xf0f0ee,cut=0x7d8284
const ease=(p,q,x)=>{const t=Math.min(1,Math.max(0,(x-p)/(q-p)));return t*t*(3-2*t)}

// Cloth over a peg: gathered at the top, loose and uneven at the hem.
function hang(S,key,x,y,w,l,folds,o={}){
 S(key).sheet(15,12,(u,v)=>{
  const a=u-.5,spread=.42+.58*ease(0,.55,v)
  return [x+w*a*spread,y-l*v*(1-.06*Math.sin(5*a+.6))+4.8*(1-4*a*a)*(1-v),
          8+11*(1-.55*v)+7.5*Math.sin(2*Math.PI*folds*a+1.1)*(1-.35*v)]
 },{flip:true,gain:.14,...o})
}

function handTools(q,S){
 const {plate:P,round:C,screw:W}=q,ash=S('oat.ash'),hide=S('leather.tan'),M=S('alloy')
 P(1270,1197,14,650,22,10,gun,3)
 P(1270,1197,15.5,642,7,1.5,bright,1)
 for(const x of [958,1582])W(x,1197,14,3.5)
 // A hide thong through each handle drops over a peg on the bar.
 const thong=(x,top,z)=>{
  C(x,1197,21,2.4,14,bright,8)
  hide.tube([[x-4,top-3,z],[x-6,top+12,z],[x-3,1199,z],[x,1201.5,z],[x+3,1199,z],[x+6,top+12,z],[x+4,top-3,z]],1.7,6)
 }
 // Three files: flat, hand and rat-tail. Turned ash, a ferrule, cut steel.
 const file=(x,len,w,rat)=>{
  const top=1172,z=22
  thong(x,top,z)
  ash.lathe(x,top,z,[[0,4],[-6,10.5],[-26,13],[-62,12.2],[-88,9.5],[-94,6.5]],12,{axis:'y'})
  C(x,top-100,z,7,13,zinc,12,'y')
  if(rat)C(x,top-106-len/2,z,w/2,len,cut,8,'y',w/4)
  else P(x,top-106-len/2,z+2,w,len,4,cut,1.5)
 }
 file(980,165,21);file(1040,150,15);file(1094,140,7,true)
 // Ball-peen hammer, head up across two pegs. The face is the bright end.
 C(1170,1168,26,12,74,steel,14,'x')
 C(1129,1168,26,13.5,8,bright,14,'x')
 M.lathe(1207,1168,26,[[0,9],[7,11.5],[15,9.5],[20,1]],12,{axis:'x'})
 for(const x of [1150,1190])C(x,1152,17,3,24,bright,8)
 ash.lathe(1170,1158,26,[[0,7],[-8,9],[-110,9.5],[-200,11.5],[-238,10.5],[-245,4]],12,{axis:'y'})
 // Bench brush, a 300 mm rule on the magnet, a scribe and a roll of tape.
 thong(1262,1176,26)
 ash.plate(1262,1076,34,30,200,16,WHITE,8,2)
 S('blanket.char').slab(1262,1012,34,36,92,20,0,{square:.6})
 P(1330,1039,9,25,290,1.2,bright,2)
 C(1330,1176,10,2,6,gun,8)
 C(1375,1100,10,2.2,170,bright,8,'y',.5)
 C(1375,1150,10,3.4,36,gun,10,'y')
 S('linen.cream').lathe(1432,1150,4,[[0,20],[0,38],[19,38],[19,20]],20)
 C(1432,1166,14,4,28,bright,8)
 // The rag has wiped two hubs since it was last washed.
 const stain=p=>1-.36*Math.exp(-((p[0]-1508)**2+(p[1]-1060)**2)/1500)-.28*Math.exp(-((p[0]-1556)**2+(p[1]-1005)**2)/900)
 C(1530,1193,14,3,28,bright,8)
 hang(S,'linen.cream',1530,1190,170,235,2.7,{dim:stain})
 // Apron by its neck loop, short of the dock lead and the bench top.
 C(195,1216,14,3.5,28,bright,8)
 hang(S,'blanket.char',195,1212,120,285,2.4)
 hide.tube([[180,1205,12],[172,1222,12],[195,1232,14],[218,1222,12],[210,1205,12]],2.2,6)
}

// Bench frame: x toward the wall, y forward, z up from the steel, in the gap
// between jig 01 and the parts tray. A notebook and pencil, and a mug in its
// landing ring with the ear turned to the aisle.
function benchTop(S){
 const E=S('ice.enamel')
 S('linen.cream').plate(49,0,12,142,90,10,WHITE,1.5)
 for(const z of [2.2,14])S('linen.navy').plate(46,0,z,148,96,2.2,WHITE,3)
 S('oat.ash').lathe(-22,22,17.7,[[0,.6],[13,3.6],[138,3.6],[140,2.4]],6,{axis:'x'})
 S('blanket.char').lathe(-130,0,0,[[0,36],[3,40],[9,40],[12.5,37],[12.5,32],[4.5,29.5]],20)
 E.lathe(-130,0,5,[[0,25.5],[2,28.5],[6.5,28.5],[9,26.5],[12.5,28.5],[30,34.2],[60,37.8],[91,39.8],[94.5,41],[98,41],
   [100,39.6],[98.5,38],[93,36.8],[60,34.7],[30,31.1],[15.5,25.8],[13.5,1]],20)
 E.tube([[-166,0,84],[-184,0,79],[-191,0,58],[-185,0,38],[-165,0,31]],4.5,8)
 S('leather.tan').lathe(-130,0,5,[[70,35],[70.6,1]],16)
}

// One enamel sheet atlas. Peg pitch follows the cast 130 mm slots.
// The rules sit on the vertical apron below the work surface.
function enamel(){
 const canvas=document.createElement('canvas')
 canvas.width=2048;canvas.height=1024
 const c=canvas.getContext('2d'),pos=[],uv=[]
 const patch=(x,y,z,w,h,u,v,sw,sh)=>{
  for(const [i,j] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
   pos.push((x+w*i)/1000,(y+h*j)/1000,z/1000)
   uv.push((u+sw*i)/2048,(v+sh*(1-j))/1024)
  }
 }
 c.fillStyle='#a5aaa4';c.fillRect(0,0,1200,990)
 c.fillStyle='#c1c3b8';c.fillRect(7,7,1186,976)
 for(let x=15;x<1200;x+=39)for(let y=64;y<976;y+=43.5){
  for(const [dy,color,r] of [[2,'#e1e0ce',5],[0,'#767975',5],[-.5,'#34383a',3.8]]){
   c.fillStyle=color;c.beginPath();c.arc(x,y+dy,r,0,Math.PI*2);c.fill()
  }
 }
 for(let i=0;i<3;i++){
  const x=871*i
  patch(x-400,1248,23.75,800,660,1,1,1198,988)
  const y=i*100
  c.fillStyle='#394247';c.fillRect(1220,y,800,92)
  c.fillStyle='#ddaa5b';c.fillRect(1220,y,12,92)
  c.fillStyle='#d4d4c8';c.font='500 40px monospace'
  c.fillText(['01  /  SOCKETS','02  /  LACING','03  /  EXTENSIONS'][i],1260,y+60)
  patch(x+96,1863,25.6,247,28,1221,y+1,798,90)
 }
 c.fillStyle='#aaafa8';c.fillRect(1220,350,812,150)
 c.fillStyle='#202b30';c.font='600 36px monospace'
 for(let i=0;i<50;i++){
  c.fillRect(1226+16*i,353,3,i%10===0?66:i%5===0?44:26)
  if(i%10===0)c.fillText(String(i*10),1226+16*i,472)
 }
 for(let i=0;i<10;i++)patch(-500+i*500,834,645.5,500,40,1224,352,800,144)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals()
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace;map.flipY=false;map.anisotropy=4
 return new T.Mesh(g,new T.MeshStandardMaterial({map,roughness:.63}))
}

export function fitWorkshop(hull,spec){
 const root=hull.children.find(o=>o.name==='inside_86'&&spec.groups[o.name]?.system==='deck'&&!spec.groups[o.name].gate&&!spec.groups[o.name].screen)
 if(!root||root.getObjectByName('workshop • alloy'))return
 let like=null
 root.traverse(o=>{if(!like&&o.isMesh)like=o})
 if(root.matrixAutoUpdate)root.updateMatrix()
 const home=root.matrix.clone().invert()
 const m=home.clone().multiply(new T.Matrix4().set(0,0,-1,3.572,0,1,0,spec.deck,1,0,0,63.590,0,0,0,1))
 // Level frame on the bench top between jig 01 and the parts tray.
 const level=home.clone().multiply(new T.Matrix4().set(1,0,0,3.272,0,0,1,spec.deck+.890,0,-1,0,64.551,0,0,0,1))
 const a=die(),b=die(),S=cutters(),L=cutters(),alloy=[],soft=new Map()
 fittings(a,b)
 handTools(a,S)
 benchTop(L)
 const keep=(key,g)=>{
  if(!soft.has(key))soft.set(key,[])
  soft.get(key).push(g)
 }
 // Bright loom parts join the alloy mesh in its own frame. The rest is stowage.
 S.each((key,g)=>key==='alloy'?alloy.push(g):keep(key,g.applyMatrix4(m)))
 L.each((key,g)=>keep(key,g.applyMatrix4(level)))
 stow(root,like,soft)
 const meshes=[weld([a.build(),...alloy]),b.build()].map((g,i)=>new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,metalness:i?0:.55,roughness:i?.72:.38})))
 if(typeof document!=='undefined')meshes.push(enamel())
 meshes.forEach((o,i)=>{
  o.name=o.material.name='workshop • '+['alloy','polymer','enamel'][i]
  o.applyMatrix4(m)
  if(like){o.layers.mask=like.layers.mask;o.castShadow=like.castShadow;o.receiveShadow=like.receiveShadow}
  root.add(o)
 })
}
