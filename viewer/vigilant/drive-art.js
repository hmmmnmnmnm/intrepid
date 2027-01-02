import * as T from 'three'
import ratings from '../../docs/viewer/vigilant/guide/ratings.js'

// The annunciators fit over the old deck light guides. Dimensions in mm.
// Use one geometry for both castings. The lenses and socket heads share the
// plate's projection, so each cartridge costs a single draw.
const levels=[210,343,476]
function casting(){
 const pos=[],uv=[],rgb=[],faces=[]
 function rim(points,z,luma,prev){
   const first=pos.length/3,n=points.length
   for(let i=0;i<n;i++){
     const [x,y]=points[i],v=typeof luma==='number'?luma:luma(i,n)
     pos.push((x-167)*.001,(291.5-y)*.001,z*.001)
     uv.push(x/334,1-y/583);rgb.push(v,v,v)
     if(prev!==undefined){
       const j=(i+1)%n
       faces.push(prev+i,first+i,prev+j,prev+j,first+i,first+j)
     }
   }
   return first
 }
 function cap(first,n){
   for(let j=2;j<n;j++)faces.push(first,first+j,first+j-1)
 }
 let last
 for(const [d,z,l] of [[0,-37,.24],[0,-3,.38],[2,-.8,1],[3,0,1],[6,0,1],[7,-.8,.38],[8,-.8,1]]){
   const a=18+.4*d,w=334-d,h=583-d
   last=rim([[a,d],[334-a,d],[w,a],[w,583-a],[334-a,h],[a,h],[d,583-a],[d,a]],z,l,last)
 }
 cap(last,8)
 function turned(x,y,head){
   let prev
   const profile=head?[[5,-1],[4.8,.5],[4,1.3],[2.5,1.3],[2,.2]]:
     [[15,-1],[14.5,1],[13,1],[12.5,4],[11,5],[8,5],[7,3],[6,4],[4,4.6]]
   const n=head?12:32
   for(const [r,z] of profile){
     const pts=Array.from({length:n},(_,i)=>[x+r*Math.cos(2*Math.PI*i/n),y+r*Math.sin(2*Math.PI*i/n)])
     prev=rim(pts,z,r<=(head?2:7)?1:i=>.84-.55*Math.sin(2*Math.PI*i/n),prev)
   }
   cap(prev,n)
 }
 for(const y of levels)turned(261,y,false)
 for(const x of [22,312])for(const y of [22,291.5,561])turned(x,y,true)
 const g=new T.BufferGeometry()
 for(const [k,a,n] of [['position',pos,3],['color',rgb,3],['uv',uv,2]])g.setAttribute(k,new T.Float32BufferAttribute(a,n))
 g.setIndex(faces)
 return g
}

function pen(c){
 const rect=(x,y,w,h,tone)=>{c.fillStyle=tone;c.fillRect(x,y,w,h)}
 const disc=(x,y,r,tone)=>{c.fillStyle=tone;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
 const type=(s,x,y,size,tone,mono=false,align='left')=>{
   c.fillStyle=tone;c.textAlign=align
   c.font=mono?'500 '+size+'px Menlo, monospace':'600 '+size+'px Helvetica, Arial, sans-serif'
   c.fillText(s,x,y)
 }
 return {rect,disc,type}
}
const ink='#d2dad7',grey='#8b9ca4',rule='#50616a',voids='#0a1116',brass='#c69c5a'
function plate(c,field,online){
 const {rect,disc,type}=pen(c)
 rect(0,0,334,583,'#77858b');rect(3,3,328,577,'#303c44')
 rect(6,6,322,571,voids);rect(9,9,316,565,'#202b32')
 for(let i=0;i<560;i+=2)rect(10,10+i,314,1,'rgba(235,246,255,'+(.015+.009*Math.sin(i*42))+')')
 for(const x of [22,312])for(const y of [22,291.5,561]){
   disc(x,y,7,voids);disc(x,y,4.9,'#99a6a9');disc(x,y,2.4,'#13181d')
 }
 rect(44,22,246,1,rule);rect(44,22,36,2,brass)
 type('D1   /   PROPULSION',44,51,12,grey,true)
 type(field?'FIELD':'JUMP',42,98,40,ink)
 type(field?'P  02':'S  01',291,96,17,brass,true,'right')
 rect(44,114,246,1,rule)
 type('DRIVE   /   STATUS',44,136,11,grey,true)
 rect(46,183,1,294,rule)
 for(const [i,y] of levels.entries()){
   const lit=online&&i!==2
   rect(46,y,19,1,rule);disc(46,y,3.5,rule);disc(46,y,2,voids)
   rect(74,y-34,217,1,rule);rect(74,y+34,217,1,rule)
   type(['BUS','LINK','TEST'][i],74,y+1,24,ink)
   type(['DRIVE POWER','RUN ENABLE','LAMP CHECK'][i],75,y+21,11,grey,true)
   rect(210,y,25,1.3,rule)
   disc(261,y,20,'#10171c');disc(261,y,17,'#3c4b52');disc(261,y,15.5,voids)
   disc(261,y,13,'#67777d');disc(261,y,11,'#abb2af');disc(261,y,8.5,voids)
   disc(261,y,7,lit?'#52a994':'#314047');disc(261,y,5.8,lit?'#9df7da':'#10191f')
   disc(260,y-2,3.2,lit?'#e2fff1':'#354650')
   for(let j=0;j<3;j++)rect(76+j*9,y+46,6,1.4,rule)
 }
 rect(44,537,246,1,rule)
 type(field?'D1  /  FLD   ·   02':'D1  /  JMP   ·   01',44,558,11,grey,true)
 for(let j=0;j<10;j++)rect(235+j*5,548,j%3===1?3:1,10,grey)
}

export function driveRepeaters(root,deck){
 const geometry=casting()
 const parts=[-1,1].map(side=>{
   const sheet=document.createElement('canvas')
   sheet.width=668;sheet.height=1166
   const c=sheet.getContext('2d');c.scale(2,2)
   const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
   const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({map,vertexColors:true,toneMapped:false}))
   mesh.name=side<0?'FIELD drive repeater':'JUMP drive repeater'
   mesh.rotation.y=Math.PI;mesh.position.set(side*.585,deck+1.433,71.772)
   root.add(mesh)
   return {mesh,map,c,side}
 })
 let last
 return (visible,run)=>{
   for(const {mesh,map,c,side} of parts){
     mesh.visible=visible
     if(visible&&last!==!!run){plate(c,side<0,!!run);map.needsUpdate=true}
   }
   if(visible)last=!!run
 }
}

// The membrane occupies the original SCS contact. The bar is delivered
// thrust against full rated scale, independent of the requested detent.
export function drawTorch(c,run,level){
 const {rect,disc,type}=pen(c),signal=run?'#88dac8':'#dfb678',key=run?'#dd8b74':'#89cebc'
 rect(0,0,640,256,'#172027');rect(4,4,632,248,'#53626b');rect(6,6,628,244,'#26343d')
 rect(21,25,342,206,'#45555d');rect(23,27,338,202,voids)
 for(const x of [14,626])for(const y of [14,242]){disc(x,y,5,'#899799');disc(x,y,2.3,voids)}
 type('TORCHES',40,62,24,ink)
 type(!run?'OFFLINE':level?'FIRING':'IDLE',337,62,21,signal,true,'right')
 rect(41,75,298,1,rule)
 type(level<0?'<0.1':(level/10).toFixed(1),260,143,62,'#e2ede7',true,'right')
 type('MN',338,143,30,grey,true,'right')
 const max=ratings.profiles.r11.mn
 rect(42,160,296,8,'#25343c');rect(42,160,296*Math.min(1,Math.max(0,level)/(10*max)),8,signal)
 for(let j=0;j<=16;j++){
   const x=42+j*18.5
   rect(x,174,1.5,j%4?5:10,grey)
   if(j%4===0)type(String(j*max/16),x,207,16,grey,true,'center')
 }
 rect(377,30,232,196,'#53606a');rect(378,31,230,194,voids)
 rect(380,33,226,190,'#37454b');rect(382,35,222,186,'#1d272d')
 rect(391,44,204,168,key);rect(393,46,200,164,'#20292f')
 rect(410,61,166,4,key)
 if(run)rect(478,87,30,30,key)
 else {c.fillStyle=key;c.beginPath();c.moveTo(481,83);c.lineTo(513,102);c.lineTo(481,121);c.fill()}
 type(run?'STOP':'START',493,164,39,ink,false,'center')
 type('LOCAL   /   D1',493,192,15,grey,true,'center')
}
