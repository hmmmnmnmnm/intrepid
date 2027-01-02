import * as T from 'three'
import {die} from './cabinet.js'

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
 const a=die(),b=die()
 fittings(a,b)
 const meshes=[a,b].map((q,i)=>new T.Mesh(q.build(),new T.MeshStandardMaterial({vertexColors:true,metalness:i?0:.55,roughness:i?.72:.38})))
 if(typeof document!=='undefined')meshes.push(enamel())
 let like=null
 root.traverse(o=>{if(!like&&o.isMesh)like=o})
 if(root.matrixAutoUpdate)root.updateMatrix()
 const m=root.matrix.clone().invert().multiply(new T.Matrix4().set(0,0,-1,3.572,0,1,0,spec.deck,1,0,0,63.590,0,0,0,1))
 meshes.forEach((o,i)=>{
  o.name=o.material.name='workshop • '+['alloy','polymer','enamel'][i]
  o.applyMatrix4(m)
  if(like){o.layers.mask=like.layers.mask;o.castShadow=like.castShadow;o.receiveShadow=like.receiveShadow}
  root.add(o)
 })
}
