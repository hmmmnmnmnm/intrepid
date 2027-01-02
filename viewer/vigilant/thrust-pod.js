import {CanvasTexture,DataTexture,SRGBColorSpace,Vector4} from 'three'
import {driveMode,throttle} from './bridge.js'
import {thrustUnit} from './bridge-layout.js'

// The caps, wells, guard, seals and screws are modelled in captain_thrust.py.
// This file only supplies ink and light. Print is ordinary base colour on the
// lit mouldings. The readout and the STOP / START lens are a separate emissive
// layer, so the legends stay legible and the glass goes dark without power.
// Both layers share the UVs and a single draw. model/face.py draws the same
// sheet for Blender. Keep the lettering and colours in step.
const ink='#0b151d',glass='#070d12',ivory='#e6eef0',plate='#16222c'
const ice='#e3f2fa',aqua='#91ffe3',gold='#ffc163',dim='#1d3340'
const body={LESS:'#172d42',MORE:'#172d42',COAST:'#2f5f64',ENGINE:'#cf8f33'}

// Pantograph lettering on a ten-unit cap height. Width, then strokes. A third
// number eases that corner by the given length along both of its sides. The
// figures share one width, so a changing reading never shifts its decimal.
const bowl='2.3,0 4.6,0,2.3 4.6,10,2.3 0,10,2.3 0,0,2.3 2.3,0'
const glyphs={
 A:[5.2,'0,10 2.6,0 5.2,10|1,6.9 4.2,6.9'],
 C:[4.6,'4.6,3 4.6,0,2.3 0,0,2.3 0,10,2.3 4.6,10,2.3 4.6,7'],
 E:[4,'4,0 0,0 0,10 4,10|0,5 3.4,5'],
 F:[4,'4,0 0,0 0,10|0,5 3.4,5'],
 G:[4.6,'4.6,3 4.6,0,2.3 0,0,2.3 0,10,2.3 4.6,10,2.3 4.6,5.3 2.7,5.3'],
 H:[4.6,'0,0 0,10|4.6,0 4.6,10|0,5 4.6,5'],
 I:[0,'0,0 0,10'],
 L:[3.9,'0,0 0,10 3.9,10'],
 M:[6,'0,10 0,0 3,6.2 6,0 6,10'],
 N:[4.8,'0,10 0,0 4.8,10 4.8,0'],
 O:[4.6,bowl],
 P:[4.6,'0,10 0,0 4.6,0,2.2 4.6,5.5,2.2 0,5.5'],
 R:[4.7,'0,10 0,0 4.6,0,2.2 4.6,5.3,2.2 0,5.3|2.6,5.3 4.7,10'],
 S:[4.6,'4.6,2.8 4.6,0,2.3 0,0,2.3 0,5,2.2 4.6,5,2.2 4.6,10,2.3 0,10,2.3 0,7.2'],
 T:[4.8,'0,0 4.8,0|2.4,0 2.4,10'],
 U:[4.6,'0,0 0,10,2.3 4.6,10,2.3 4.6,0'],
 0:[4.6,bowl],
 1:[4.6,'.9,1.9 3,0 3,10'],
 2:[4.6,'0,2.8 0,0,2.3 4.6,0,2.3 4.6,4.6,1.5 0,10 4.6,10'],
 3:[4.6,'0,2.7 0,0,2.3 4.6,0,2.3 4.6,4.8,2.1 1.7,4.8|1.7,4.8 4.6,4.8,2.1 4.6,10,2.3 0,10,2.3 0,7.3'],
 4:[4.6,'3.5,10 3.5,0 0,7.3 4.6,7.3'],
 5:[4.6,'4.3,0 .3,0 .1,4.3 4.6,4.3,2.2 4.6,10,2.3 0,10,2.3 0,7.5'],
 6:[4.6,'4.5,2.7 4.5,0,2.2 0,0,2.3 0,10,2.3 4.6,10,2.3 4.6,4.6,2.2 0,4.6'],
 7:[4.6,'0,0 4.6,0 1.7,10'],
 8:[4.6,'2.3,4.8 .1,4.8,2.1 .1,0,2.2 4.5,0,2.2 4.5,4.8,2.1 2.3,4.8 0,4.8,2.2 0,10,2.3 4.6,10,2.3 4.6,4.8,2.2 2.3,4.8'],
 9:[4.6,'.1,7.3 .1,10,2.2 4.6,10,2.3 4.6,0,2.3 0,0,2.3 0,5.4,2.2 4.6,5.4'],
 '.':[.5,'.25,9.6 .25,10'],
 g:[4.3,'4.3,3.4 4.3,12.7,2.1 .3,12.7|2.1,3.4 4.3,3.4,2.1 4.3,9.8,2.1 0,9.8,2.1 0,3.4,2.1 2.1,3.4'],
 ' ':[2.2,'']
}
for(const glyph of Object.values(glyphs)){
 glyph[1]=glyph[1].split('|').filter(Boolean).map(s=>s.split(' ').map(p=>p.split(',').map(Number)))
}

// A canvas that is addressed in millimetres of the print sheet.
function pen([left,top,width,depth],density){
 const canvas=document.createElement('canvas')
 canvas.width=Math.round(width*density);canvas.height=Math.round(depth*density)
 const ctx=canvas.getContext('2d')
 ctx.scale(canvas.width/width,canvas.height/depth)
 ctx.translate(-left,-top)
 ctx.lineCap=ctx.lineJoin='round'
 function box(x,y,w,d,color,r=0){
   ctx.fillStyle=color
   ctx.beginPath();ctx.roundRect(x,y,w,d,r);ctx.fill()
 }
 // Centred on x by default. Align -1 starts at x and 1 finishes there.
 function text(word,x,y,height,color,align=0,track=1.1,weight=1.2){
   const k=height/(10+weight)
   let width=-track
   for(const c of word)width+=glyphs[c][0]+weight+track
   x-=width*k*(align+1)/2
   ctx.strokeStyle=color;ctx.lineWidth=weight*k
   ctx.beginPath()
   for(const c of word){
     const [advance,strokes]=glyphs[c]
     const at=([u,v])=>[x+(u+weight/2)*k,y+(v+weight/2)*k]
     for(const points of strokes)points.forEach((p,i)=>{
       const [a,b]=at(p)
       if(!i)ctx.moveTo(a,b)
       else if(p.length<3||i===points.length-1)ctx.lineTo(a,b)
       else{
         const [s,e]=[points[i-1],points[i+1]].map(q=>{
           const t=p[2]/Math.hypot(q[0]-p[0],q[1]-p[1])
           return at([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])])
         })
         ctx.lineTo(...s);ctx.quadraticCurveTo(a,b,...e)
       }
     })
     x+=(advance+weight+track)*k
   }
   ctx.stroke()
 }
 return {canvas,box,text}
}

// Flat ink on each moulding. Patches bleed past their edges for filtering.
function drawPrint({box,text},face,compact){
 box(0,0,...face.sheet,ink)
 for(const [name,color] of Object.entries(body)){
   const [x,y,w,d]=face[name],u=x+w/2,v=y+d/2
   box(x-1.2,y-1.2,w+2.4,d+2.4,color)
   if(name==='COAST'){
     text(name,u,v-6.5,8.4,ivory)
     box(u-7.2,v+9.1,14.4,2.2,ivory,.7)
   }else if(name!=='ENGINE'){
     box(u-5.95,v-1.5,11.9,3,ivory,.8)
     if(name==='MORE')box(u-1.5,v-5.95,3,11.9,ivory,.8)
   }
 }
 // A phone shows the sheet at 1.3 px per mm. The short cut deepens both
 // header legends inside their strips, with the heavier pen of the readout.
 for(const [name,word,size,tall] of [['title','THRUST',4.2,5.6],['engines','ENGINES',3.3,4.4]]){
   const [x,y,w,d]=face[name],h=compact?tall:size
   box(x-1.2,y-1.2,w+2.4,d+2.4,plate)
   text(word,x+w/2,y+(d-h)/2,h,ivory,0,compact?2.6:3.4,compact?1.55:1.2)
 }
 box(...face.glow,glass)
}

// Delivered thrust leads. The governor's order lights the detents below it,
// and a thin bar on the same scale shows how much of that order arrives.
const pitch=12.2
function delivered(g){
 const last=throttle.length-1
 for(let i=1;i<=last;i++)if(g<throttle[i])
   return Math.max(0,i-1+(g-throttle[i-1])/(throttle[i]-throttle[i-1]))
 return last
}
function drawLive({box,text:letter},face,d,mode,g,compact){
 // The 3 mm detent labels need three source pixels of ink at 8 px/mm.
 // Retain the heavier cut across the compact readout at phone resolutions.
 function text(word,x,y,height,color,align){
   const weight=compact?1.55:height===3?1.45:1.2
   letter(word,x,y,height,color,align,1.1,weight)
 }
 const tint=mode==='LIMIT'||!d.run?gold:aqua
 box(...face.glow,'#000')
 const [x,y,w,h]=face.glass
 box(x,y,w,h,glass)
 // On short and narrow displays spend the glass margins on larger labels.
 // Keep the delivered figure, key targets and camera position unchanged.
 const top=y+(compact?1.8:4),row=y+(compact?20.2:23.4),size=compact?8.2:5
 const scale=y+(compact?31.2:33),labels=y+(compact?36.7:39.3)
 text(g,x+47,top,14,tint,1)
 // The unit stands on the figure's baseline at three fifths of its height.
 text('g',x+49.5,top+5.6,8.4,tint,-1)
 if(!compact)box(x+5,y+20.9,60.2,.25,dim)
 text(mode,x+5,row,size,mode==='LIMIT'||!d.run?gold:ice,-1)
 if(d.setting)text(d.setting+' g',x+65,row,size,ice,1)
 throttle.forEach((detent,i)=>{
   box(x+5+i*pitch,scale,11.2,compact?2.6:2.8,d.run&&d.setting>=detent?tint:dim,.5)
   text(String(detent).replace(/^0\./,'.'),x+10.6+i*pitch,labels,compact?7:3,ice)
 })
 const length=pitch*delivered(d.g)
 if(length)box(x+16.2,y+(compact?34.5:36.7),length,1.2,ice)
 const [u,v,a,b]=face.lens,legend=compact?8.4:6
 box(u+.9,v+.9,a-1.8,b-1.8,d.run?gold:aqua,1.5)
 text(d.run?'STOP':'START',u+a/2,v+(b-legend)/2,legend,ink)
}

export function bindThrustDisplay(mesh,engrave){
 const {material}=mesh,{map}=material,{face}=thrustUnit
 if(!map||!face)return // Geometry-only inspection, or an export without a sheet.
 const [width,depth]=face.sheet,[left,top,w,d]=face.glow
 // One query keeps the printed and live layers in step across resizes.
 const small=globalThis.matchMedia?.('(max-height: 540px), (max-width: 420px)')
 const print=pen([0,0,width,depth],6),live=pen(face.glow,8)
 function printPanel(short){
   drawPrint(print,face,short)
   engrave?.(print.canvas,face,short)
   map.needsUpdate=true
 }
 printPanel(!!small?.matches)
 // Keep the GLB texture object. Its transform undoes the UV packing.
 map.image=print.canvas
 map.anisotropy=4
 map.needsUpdate=true

 const lamp=new CanvasTexture(live.canvas)
 lamp.name='Vigilant • Command thrust'
 lamp.colorSpace=SRGBColorSpace
 lamp.flipY=false
 lamp.anisotropy=4
 lamp.channel=map.channel
 // Crop the shared coordinates to the glow block. Its black border clamps
 // over the rest of the sheet, so none of the print can light up.
 lamp.repeat.set(map.repeat.x*width/w,map.repeat.y*depth/d)
 lamp.offset.set((map.offset.x*width-left)/w,(map.offset.y*depth-top)/d)

 // One texel per 2 mm. The glass is glossier than the satin mouldings.
 const cols=width/2,rows=depth/2,data=new Uint8Array(4*cols*rows).fill(255)
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   if(2*i>=left&&2*i<left+w&&2*j>=top&&2*j<top+d)data[4*(j*cols+i)+1]=64
 }
 const gloss=new DataTexture(data,cols,rows)
 gloss.channel=map.channel
 gloss.repeat.copy(map.repeat);gloss.offset.copy(map.offset)
 gloss.needsUpdate=true

 // The finish pass has already given this material the room's strip lights.
 // Retain them, with a fine moulded grain in place of scratched deck paint.
 const finish=material.onBeforeCompile
 material.onBeforeCompile=function(shader,renderer){
   finish.call(this,shader,renderer)
   if(shader.uniforms.coatType)shader.uniforms.coatType={value:new Vector4(0,0,0,.18)}
 }
 material.emissiveMap=lamp
 material.emissive.set(0xffffff)
 material.emissiveIntensity=1.35
 material.roughnessMap=gloss
 material.needsUpdate=true
 material.addEventListener('dispose',()=>{lamp.dispose();gloss.dispose()})

 // Paint only when a displayed value changes. The plant samples at 10 Hz and
 // an unchanged reading returns before anything is allocated.
 let raw,setting,mode,digits,compact=!!small?.matches
 map.updateWatch=({os:{drive}})=>{
   const next=driveMode(drive),short=!!small?.matches
   const same=next===mode&&drive.setting===setting&&short===compact
   if(same&&drive.g===raw)return
   raw=drive.g
   const g=raw.toFixed(2)
   if(same&&g===digits)return
   if(compact!==short)printPanel(short)
   mode=next;setting=drive.setting;digits=g;compact=short
   drawLive(live,face,drive,mode,g,compact)
   lamp.needsUpdate=true
 }
 // Engines on standby at coast, until the first sample arrives.
 map.updateWatch({os:{drive:{run:true,setting:0,g:0}}})
}
