import {MeshBasicMaterial} from 'three'
import {driveMode,throttle} from './bridge.js'

// Start with the GLB's printed fascia and preserve its UV transform. Only
// the readout and engine switch change while the watch is running.
export function bindThrustDisplay(mesh){
 const {map,name}=mesh.material
 if(!map)return // Geometry-only inspection.
 const canvas=document.createElement('canvas')
 canvas.width=map.image.width;canvas.height=map.image.height
 const ctx=canvas.getContext('2d')
 ctx.drawImage(map.image,0,0)
 ctx.scale(canvas.width/88,canvas.height/210)
 map.image=canvas
 map.anisotropy=4
 mesh.material=new MeshBasicMaterial({name,map,toneMapped:false})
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
}
