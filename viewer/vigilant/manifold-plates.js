import * as T from 'three'
import {die} from './cabinet.js'

// One dry-transfer sheet for both hands. Keep identification independent
// of the tiny status window, which follows the SCS even in emergency light.
export function catalogue(){
 const {plate:P,round:C,screw:S,build}=die()
 P(0,281,41,1382,119,14,0x283234,8)
 P(0,281,43,1364,108,3,0x101112,6)
 for(const u of [-670,670])for(const v of [246,314])S(u,v,43,4.6)
 for(const u of [-502,502])for(const v of [106,-93]){
   // The printed index on the pad stays under the witness at both stops.
   C(u,v,62.45,51.6,.7,0x192023,40)
   C(u,v,63.05,44.7,.4,0x303734,40)
   for(const q of [-1,1]){
     P(u+q*42,v,63.59,9,1.6,.28,0xe4d8b7)
     P(u,v+q*42,63.59,1.6,9,.28,0xe4d8b7)
   }
 }
 const carrier=build(),count=16,cell=238
 let print=null
 if(typeof document!=='undefined'){
   const canvas=document.createElement('canvas')
   canvas.width=2048;canvas.height=count*cell
   const map=new T.CanvasTexture(canvas)
   map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
   print=new T.MeshStandardMaterial({map,roughness:.41,metalness:.12})
   print.name='Deck | ink'
 }
 let row=0
 return (group,id,z,metal)=>{
   group.add(new T.Mesh(carrier,metal))
   if(!print)return
   const c=print.map.image.getContext('2d')
   const salt='#d7d1c0',base='#272d2d',ink='#212529'
   const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
   const text=(str,x,y,px,col,max)=>{
     c.font='600 '+px+'px Helvetica,Arial,sans-serif'
     c.fillStyle=col;c.fillText(str,x,y,max)
   }
   const name=({B1:'FORWARD RESERVE',B6:'UPPER BED',B7:'FORE BED'})[id.slice(0,2)]||'WATER JACKET'
   const back=id.startsWith('B5')&&z>67
   c.save();c.translate(0,row*cell)
   rect(0,0,2048,cell,base)
   rect(0,9,1176,157,salt)
   rect(0,9,292,157,'#3b413e');rect(290,9,10,157,'#daaa58')
   text(id,38,115,76,salt,217)
   text('D2    /    PLANT',340,52,25,ink,323)
   text(id.endsWith('P')?'PORT':'STARBOARD',878,52,25,ink,259)
   rect(340,65,795,2,ink)
   text(name,337,134,56,ink,799)
   text('STATION    '+z.toFixed(2)+' m',1224,61,27,salt,393)
   rect(1224,78,757,2,'#888a80')
   text(back?'RETURN':'SUPPLY',1224,135,44,back?'#e1b071':'#abd1d6',333)
   text('PAIRED  /  IN + RT',1634,130,27,salt,360)
   // Smaller, separately registered markings on the two removable covers.
   for(let j=0;j<2;j++){
     const x=1666+j*183
     rect(x,178,168,53,'#353939')
     text(j?'RETURN':'INLET',x+7,215,28,salt,155)
   }
   c.restore()
   const p=[],uv=[],idx=[]
   function label(x,y,d,w,h,a,b,u,v){
     const i=p.length/3
     for(const [l,t] of [[0,1],[1,1],[1,0],[0,0]]){
       p.push((x+(l-.5)*w)*.001,(y+(.5-t)*h)*.001,d*.001)
       uv.push((a+u*l)/2048,1-(row+(b+v*t)/cell)/count)
     }
     idx.push(i,i+1,i+2,i,i+2,i+3)
   }
   label(0,281,43.65,1296,103,1,8,2046,160)
   for(let j=0;j<2;j++)label(-106,106-199*j,75.34,126,34,1666+j*183,178,168,53)
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(p,3))
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   g.setIndex(idx);g.computeVertexNormals()
   group.add(new T.Mesh(g,print))
   row++
 }
}
