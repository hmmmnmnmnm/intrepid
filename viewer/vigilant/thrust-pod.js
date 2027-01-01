import {BufferGeometry,Float32BufferAttribute,CanvasTexture,MeshBasicMaterial,Mesh,SRGBColorSpace} from 'three'
import {bridgeControls} from './bridge-layout.js'
import {driveMode,throttle} from './bridge.js'

// One instrument beside Voice. Work in mm from the forward port corner,
// with zero height at the surface of the unpressed keys.
const keys=bridgeControls.filter(c=>c.area==='thrust')
const [x,y,z]=keys.find(k=>k.label==='COAST').point
const left=x-.044,front=z-.129
function face(a){
 return [(a.point[0]-left)*1000,(a.point[2]-front)*1000,a.w*2000,a.d*2000]
}

function panel(){
 const canvas=document.createElement('canvas')
 canvas.width=352;canvas.height=840
 const ctx=canvas.getContext('2d')
 ctx.scale(4,4)
 const map=new CanvasTexture(canvas)
 map.colorSpace=SRGBColorSpace
 map.anisotropy=4
 function rect(x,y,w,h,color,r=0){
   ctx.fillStyle=color
   ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()
 }
 function label(text,x,y,size,color){
   ctx.fillStyle=color
   ctx.font='bold '+size+'px "Arial Narrow", Arial, sans-serif'
   ctx.textAlign='center';ctx.textBaseline='middle'
   ctx.fillText(text,x,y,62)
 }
 const ice='#e3f2fa',aqua='#91ffe3',gold='#ffc163',ink='#091722'
 rect(0,0,88,210,'#8299ac')
 rect(2,2,84,206,'#1c2e3f',9)
 for(const i of [8,80])for(const j of [8,202]){
   rect(i-2,j-2,4,4,'#98acbc',2)
   rect(i-1.4,j-.35,2.8,.7,ink)
 }
 label('T H R U S T',44,9,6.8,ice)
 rect(7,16,74,49,'#537088',4)
 rect(8,17,72,47,ink,3)
 for(const a of keys){
   const [u,v,w,d]=face(a)
   rect(u-w/2-1.4,v-d/2-1.4,w+2.8,d+2.8,'#070f18',4)
   if(a.label==='ENGINE')continue
   const coast=a.label==='COAST'
   rect(u-w/2,v-d/2,w,d,coast?'#284957':'#415d78',3)
   label(coast?'COAST':a.label==='MORE'?'+':'−',u,v+.7,coast?11:23,coast?aqua:ice)
 }
 label('E N G I N E S',44,153,5.5,ice)
 for(const i of [8,78])rect(i,160,2,28,'#c8d6e2',1)
 let last
 map.updateWatch=({os:{drive:d}})=>{
   const g=d.g.toFixed(2),mode=driveMode(d),stamp=mode+g+'/'+d.setting
   if(stamp===last)return
   last=stamp
   const tint=mode==='LIMIT'||!d.run?gold:aqua
   rect(9,18,70,45,ink,2)
   label(g+' g',44,32,16,tint)
   label(mode+(d.setting?'   '+d.setting+' g':''),44,47,7.5,ice)
   for(let i=0;i<throttle.length;i++)
     rect(13+i*12.7,56,11,3,d.run&&d.setting>=throttle[i]?tint:'#2a4151',.6)
   rect(13,159,62,30,d.run?'#e7a044':aqua,3)
   label(d.run?'STOP':'START',44,175,11,ink)
   map.needsUpdate=true
 }
 return map
}

// Batch the two mounting lugs, bevelled case, rim and caps. Only the
// vertices belonging to a key travel when its contact closes.
export function thrustPod(parts){
 const vertices=[],uv=[],color=[],index=[],caps=[]
 function solid(u,v,w,d,r,bottom,top,bevel){
   const start=vertices.length/3
   for(const [inset,h,shade] of [[0,bottom,.12],[0,top-bevel,.48],[bevel,top,1]]){
     const l=u-w/2+inset,t=v-d/2+inset,right=u+w/2-inset,b=v+d/2-inset
     const cut=r-inset*.55
     for(const [i,j] of [[l+cut,t],[right-cut,t],[right,t+cut],[right,b-cut],
       [right-cut,b],[l+cut,b],[l,b-cut],[l,t+cut]]){
       vertices.push(left+i/1000,y+h/1000,front+j/1000)
       uv.push(Math.min(i/88,1),1-j/210)
       color.push(shade,shade,shade)
     }
   }
   for(let k=0;k<16;k++){
     const i=start+k,j=k%8===7?i-7:i+1
     index.push(i,i+8,j,i+8,j+8,j)
   }
   for(let i=1;i<7;i++){
     index.push(start,start+i,start+i+1,start+16,start+17+i,start+16+i)
   }
   return start
 }
 for(const v of [43,165])solid(90,v,23,23,3,-44,-27,2)
 solid(44,105,88,210,10,-49,-12,2)
 solid(44,105,82,204,8,-12,-9,1)
 for(const a of keys)caps.push([a,solid(...face(a),4,-10,0,2)])
 const geometry=new BufferGeometry(),p=new Float32BufferAttribute(vertices,3)
 geometry.setAttribute('position',p)
 geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
 geometry.setAttribute('color',new Float32BufferAttribute(color,3))
 geometry.setIndex(index)
 geometry.computeVertexNormals()
 for(const [a,start] of caps){
   const indices=[],base=[]
   for(let i=start;i<start+24;i++){
     indices.push(i)
     base.push(p.getX(i)-a.point[0],p.getY(i)-a.point[1],p.getZ(i)-a.point[2])
   }
   parts.push({a,type:'press',k:3,value:0,shift:0,groups:[{p,indices,base}]})
 }
 const map=typeof document==='undefined'?null:panel()
 return new Mesh(geometry,new MeshBasicMaterial({map,vertexColors:true,toneMapped:false}))
}
