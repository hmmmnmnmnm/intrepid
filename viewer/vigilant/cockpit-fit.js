// One face sheet for the Bridge control castings. Its coordinates are in
// millimetres at rest so the finish follows the actual moving solids. Unmarked
// faces use a blank texel. All materials keep their original cabin lighting.
import {BufferAttribute,CanvasTexture,SRGBColorSpace,Vector4} from 'three'
import {bridgeControls,thrustUnit} from './bridge-layout.js'

const black='#0f1112',white='#d9d8ce',ochre='#e2a846',shell='#282a2a'
const size=320
const smallPlate=()=>!!globalThis.matchMedia?.('(max-height: 540px), (max-width: 420px)').matches
function engraving(compact){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=1920
 const c=canvas.getContext('2d')
 c.scale(6,6)
 function fill(x,y,w,h,t,r=0){
   c.fillStyle=t;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
 }
 // Outlines print at half strength. The plate's relief cuts them as steps.
 function rule(x,y,w,h,t,k=.22,r=1){
   c.strokeStyle=t;c.lineWidth=k;c.globalAlpha=.5;c.beginPath();c.roundRect(x,y,w,h,r);c.stroke();c.globalAlpha=1
 }
 function label(s,x,y,h,t=white,width=90,align='center'){
   c.fillStyle=t;c.font='600 '+h*1.37+'px Arial, sans-serif'
   c.textBaseline='middle';c.textAlign=align;c.fillText(s,x,y+.1,width)
 }
 // Brush follows the direction of extrusion. Polish is strongest on raised
 // areas at the outside of a key, with a ring of powder coat in the well.
 let seed=317
 const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 function brushed(x,y,w,h,n,alpha){
   c.save()
   c.beginPath();c.rect(x,y,w,h);c.clip()
   for(let i=0;i<n;i++){
     c.globalAlpha=alpha*(.23+next()*.77)
     c.fillStyle=i%3?'#141514':'#dddacc'
     c.fillRect(x+next()*w*1.3-w*.3,y+next()*h,.8+next()*w*.47,.09+next()*.17)
   }
   c.restore()
 }
 function dish(w,h,skin,edge){
   const g=c.createLinearGradient(0,-h/2,0,h/2)
   for(const [v,t] of [[0,edge],[.09,skin],[.4,skin],[.81,skin],[1,edge]])g.addColorStop(v,t)
   fill(-w/2+1.5,-h/2+1.5,w-3,h-3,g,1.7)
   rule(-w/2+2.5,-h/2+2.5,w-5,h-5,'#1a1b19',.43,1.5)
   brushed(-w/2+2.3,-h/2+2.3,w-4.6,h-4.6,350,.11)
 }
 function fastener(x,y){
   for(const [r,t] of [[2.25,'#141614'],[1.9,'#606364'],[1.56,'#313536'],[.78,'#151616']]){
     c.fillStyle=t;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
   }
   fill(x-1.2,y-.22,2.4,.43,black)
 }
 // Thrust. Finger pads are separately keyed into the four moving skirts.
 // Keep the 70 mm glass, engraved headers, engine lens and safety bail clear.
 c.save();c.translate(49,4)
 fill(-46,-2,92,213,'#454744')
 brushed(-46,-2,92,213,2800,.14)
 rule(-39.5,5,79,200,'#787b79',.22,6.8)
 for(const [u,v] of [[-36,10],[36,10],[-36,153],[36,153]])fastener(u,v)
 for(const [u,v,w,h] of [[0,38,73,48],[0,108,74,82],[0,175,70,34]]){
   rule(u-w/2,v-h/2,w,h,'#101010',.65,2.5)
 }
 for(const sign of [-1,1]){
   fill(28*sign-4,151,8,.42,ochre)
   fill(28*sign-4,151.85,8,.42,ochre)
 }
 label('SCS   /   D01',0,201.6,2.2,'#a7a9a0',27)
 c.restore()
 // Alternate contact surfaces sit in the original four wells.
 c.save();c.translate(4,217)
 for(const [key,x,y] of [['LESS',16,18],['MORE',52,18],['COAST',34,55],['ENGINE',34,89]]){
   const {width,depth}=thrustUnit.keys.find(t=>t.label===key)
   const w=width*1000,h=depth*1000
   const stop=key==='ENGINE',idle=key==='COAST'
   c.save();c.translate(x,y)
   fill(-w/2,-h/2,w,h,'#171818')
   const tone=stop?'#65281b':idle?'#33403e':'#242726'
   dish(w,h,tone,stop?'#b46137':idle?'#77867b':'#676969')
   rule(-w/2+2,-h/2+2,w-4,h-4,stop?'#be602d':'#777973',.32,1.7)
   // Tactile codes are 2 px cuts on a 7 px pitch. A cut in a dish has a lit
   // flank one pixel wide. Raised marks take their ink where the model has them.
   if(stop){
     for(const side of [1,-1])for(let i=0;i<10;i++)fill(side*26-1,-5+i*7/6,2,1/3,ochre)
     for(const side of [1,-1])for(const d of [9.7,12.4])fill(-26,side*d-.7,52,1.4,'#492319')
   }else if(idle){
     if(!compact)rule(-16.8,-6.1,33.6,10.4,'#91998d',.24,.6)
     label('COAST',0,-.6,compact?8:3.8,white,compact?37:22)
     for(const sign of [-1,1])for(let i=0;i<9;i++){
       fill(sign*24-3,-7+i*1.75,6,.63,black)
       fill(sign*24-3,-6.37+i*1.75,6,1/6,'#66746c')
     }
     // The homing bar keeps the 14.4 by 2.2 mm footprint of the model's own
     // sheet, 1.1 mm aft of the old hairline, over a contact shadow.
     fill(-8.1,8.2,16.2,4,'rgba(0,0,0,.3)',1.5)
     fill(-7.7,8.6,15.4,3.2,'rgba(0,0,0,.45)',1.1)
     if(compact)fill(-7.25,9.05,14.5,2.3,white,.75)
     else{
       fill(-7,9.3,14,1.8,'#141a19',.5)
       fill(-5,9.7,10,1,'#b5baa4',.5)
     }
   }else{
     // Minus and plus are mouldings .75 mm proud of the dish, 11.9 by 3 mm
     // on the sheet. The ink registers on them and never moves them. Their
     // contact shadow is deepest in the inside corners of the cross.
     const more=key==='MORE'
     const arms=(a,b,t,r)=>{
       fill(-a,-b,2*a,2*b,t,r)
       if(more)fill(-b,-a,2*b,2*a,t,r)
     }
     arms(6.7,2.45,'rgba(0,0,0,.3)',1.5)
     arms(6.35,2,'rgba(0,0,0,.45)',1.1)
     if(compact){
       // A phone shows this cap 41 px wide. Ink the whole moulding to its
       // flanks, 16 px of symbol, below a word of nearly twice the height
       // in the clear band between the rim and the upper arm.
       arms(6,1.6,white,.85)
       label(more?'INCR':'DECR',0,-10.5,5.6,white,24)
     }else{
       arms(5.75,1.25,'#111312',.45)
       arms(4.4,.8,white,.25)
       label(more?'INCR':'DECR',0,-9.4,3,'#cbc8b9',15)
     }
     for(let i=-6;i<=6;i++){
       fill(i*7/6-1/6,10,1/3,2,black)
       fill(i*7/6+1/6,10,1/6,2,'#4b4e4d')
     }
   }
   c.restore()
 }
 c.restore()
 for(const side of [-1,1]){
   const voice=side<0
   c.save();c.translate(voice?147:243,110)
   fill(-46,-108,92,215,'#555649')
   brushed(-46,-108,92,215,3600,.14)
   fill(-38.3,-76.5,76.6,76.5,'#292c29',4)
   rule(-38.3,-76.5,76.6,76.5,'#151611',.85,4)
   brushed(-38,-76,76,76,1150,.13)
   for(const i of [-1,1])for(const y of [-72,-4.5])fastener(34*i,y)
   fill(-33,-96.5,66,14,'#252725',1.3)
   rule(-32.6,-96.1,65.2,13.2,'#b0a78e',.36,1.1)
   rule(-41.7,-102.2,83.4,204.4,'#7b7c75',.24,17)
   rule(-39,-99.5,78,199,'#171819',.45,15)
   for(const i of [-1,1])for(const j of [-1,1])fill(i*34.5-3.5,j*94.5-3.5,7,7,'#111211',3.5)
   const keys=voice?['ALL','BRG','AUX','NET']:['LINK','ACK','LOG','MAP']
   label(voice?'VOICE':'TACTICAL',-29,-89,compact?5:4.1,white,compact?34:31,'left')
   label(voice?'COM   01':'TAC   01',29,-89,compact?3.2:2.5,'#b2aa93',22,'right')
   fill(-31,-80,62,.37,'#a0a398')
   fill(-31,-80,8,1,ochre)
   for(let j=0;j<4;j++){
     const x=j%2?17:-17,y=j<2?-54:-22
     fill(x-14.6,y-12.6,29.2,25.2,black,3.8)
     rule(x-14.5,y-12.5,29,25,'#606361',.3,3.9)
     c.save();c.translate(x,y)
     dish(25,21,'#232624','#7c8179')
     c.restore()
     rule(x-10.75,y-8.75,21.5,17.5,'#7b7c70',.27,2)
     label(keys[j],x,y+1.4,compact?4.6:3.05,white,16.7)
     fill(x-5.9,y-6.7,11.8,3,black,.65)
   }
   for(let i=0;i<18;i++)fill(-16.5+i*1.9,84,.66,2.3,'#232520')
   fill(-33,-1,66,.34,'#969688')
   c.translate(0,45)
   fill(-39,-39,78,78,'#242521',39)
   for(let j=0;j<4;j++)rule(-32.2-j*.42,-32.2-j*.42,64.4+j*.84,64.4+j*.84,'#737468',.13,33)
   fill(-32,-32,64,64,'#121414',32)
   fill(-31.4,-31.4,62.8,62.8,'#282b2a',31.4)
   fill(-24.1,-24.1,48.2,48.2,'#0c0d0d',24.1)
   for(let i=-15;i<=15;i++){
     c.save();c.rotate(i*Math.PI/25)
     if(i%5)fill(-.18,-30,.36,2.1,'#999b95')
     else fill(-.55,-30,1.1,5.6,white)
     c.restore()
   }
   const ticks=voice?['MUTE','−8','−4','0','+4','+8','+12']:['PORT','STBD','BATT','COMM','BOW','CELL','PWR']
   ticks.forEach((value,i)=>{
     const a=(i-3)*Math.PI/5
     // Let longer legends follow the bezel. Keep every baseline upright.
     c.save()
     c.translate(37*Math.sin(a),-37*Math.cos(a))
     c.rotate(Math.abs(a)>Math.PI/2?a-Math.sign(a)*Math.PI:a)
     label(value,0,0,compact?4.4:3.1,white,compact?13:9)
     c.restore()
   })
   label(voice?'dB':'TAC',0,27,compact?3.6:2.8)
   fill(-18,41,36,8,'#252623',.75)
   label(voice?'RX    /    LEVEL':'SELECT',0,45,compact?3.3:2.65,'#c4c3b2',38)
   for(const i of [-1,1])fill(i*25-5,44.7,10,.4,'#b5b6a8')
   c.restore()
 }
 // Front shell, trigger, finger grip and aft control face.
 c.save();c.translate(110,278)
 fill(-29,-38,58,76,'#282827')
 for(const i of [-1,1]){
   fill(i*17.5-.36,-12,.72,24,'#161818',.3)
   for(let j=0;j<5;j++)fill(i*12-2.7,-17.2+j*1.15,5.4,.58,'#161618')
 }
 fill(-8,-15,16,1,'#bc924e')
 fill(-8,-13.4,16,.27,'#bc924e')
 fill(-15,-8,30,16,'#161718',3)
 rule(-13.7,-6.3,27.4,12.6,'#929382',.24,2.2)
 label('BRAKE',0,-1.5,3.15,white,15.5)
 label('RCS   /   01',0,3.1,1.6,'#ada794',13.5)
 c.restore()
 c.save();c.translate(153,266)
 fill(-10,-23,20,46,'#383937')
 fill(-4.6,-18,9.2,37,'#9b4223',1.2)
 for(let i=-9;i<=14;i++){
   fill(-3.5,i*7/6,7,1/3,'#63260f')
   fill(-3.5,i*7/6+1/3,7,1/6,'#bb5a35')
 }
 fill(-3.5,-15,7,.5,'#f6b859')
 c.restore()
 // Moulded stipple at a 1 mm pitch on the grip, in place of a 2 mm weave.
 fill(173,221,54,97,'#1b1c1b')
 for(let i=0;i<144;i++){
   for(let j=0;j<52;j++)fill(174+j+(i%2)/2,222+i/1.5,.5,1/3,'#2b2c2a')
 }
 fill(235,224,60,60,'#2c2d2a')
 label('TRIM',268,242,2.35,white,10)
 label('HAT',266,265,2.3,white,10)
 // The guarded release has a longer stroke and a different tactile code.
 fill(239,285,46,34,'#1d1714')
 fill(242,288,40,28,'#b36a27',2.6)
 rule(243,289,38,26,'#e89541',.45,2.5)
 fill(286,286,33,27,'#262522')
 fill(289,289,27,21,'#a5a59b',2)
 rule(290,290,25,19,'#dcd9be',.35,1.7)
 // Common button blank. The actual state window is a separate part.
 fill(284,232,34,28,'#161816')
 fill(287,235,28,22,'#393d39',2)
 rule(288,236,26,20,'#b7b4a2',.28,1.7)
 brushed(288,236,26,20,230,.1)
 for(const d of [-1,1])for(let j=0;j<7;j++)fill(300+10.6*d,244+j*1.33,2,.37,'#181919')
 brushed(243,289,38,26,270,.12)
 brushed(290,290,25,18,205,.12)
 const map=new CanvasTexture(canvas)
 map.flipY=false;map.colorSpace=SRGBColorSpace;map.anisotropy=4
 return map
}

// Thermal ink on the four moving keys, aligned to their packed patches.
// The glass portion of this sheet is permanently unlit. The live instrument
// and the STOP/START lens continue to use their own, power-switched layer.
function transfer(plate,sheet,face){
 const c=sheet.getContext('2d')
 for(const [key,x,y] of [['LESS',16,18],['MORE',52,18],['COAST',34,55],['ENGINE',34,89]]){
   const [u,v,w,h]=face[key]
   c.fillStyle='#171818';c.fillRect(u-1,v-1,w+2,h+2)
   c.drawImage(plate,(4+x-w/2)*6,(217+y-h/2)*6,w*6,h*6,u,v,w,h)
 }
 // No printed graticule. Its 3 mm ticks never indexed the 12.2 mm detents.
}

// Apply the new ferrules before the motion survey, so each rigid component
// still moves about the same pin, with its print and seals on board.
export function fitCockpit(node){
 let compact=smallPlate()
 const map=typeof document!=='undefined'?engraving(compact):null
 const grip=bridgeControls.find(a=>a.label==='STICK')
 const release=bridgeControls.find(a=>a.id==='captain.right.RELEASE')
 const hold=bridgeControls.find(a=>a.id==='captain.right.HOLD')
 const keys=bridgeControls.filter(a=>a.kind==='key'&&['left','right'].includes(a.area))
 const [gx,gy,gz]=grip.point
 for(const m of node.children){
   if(!m.isMesh||m.userData.seatTrim)continue
   const k=m.material.name.replace(/^Deck *\| */,'')
   const geo=m.geometry,p=geo.attributes.position
   if(k==='CommandThrust'){
     // A narrower contact shelf over the original skirt. Preserve the lip
     // at the seal, the engraved tactile marks and the full 3 mm travel.
     for(let i=0;i<p.count;i++){
       const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
       for(const {point:[u,h,v],width,depth,label} of thrustUnit.keys){
         const a=x-u,b=z-v
         if(Math.abs(a)>width/2||Math.abs(b)>depth/2||label==='ENGINE')continue
         const w=Math.max(0,Math.min(1,(y-h+.0025)/.0023))
         p.setXYZ(i,x-w*.0012*a/(width/2),y,z-w*.0012*b/(depth/2))
       }
     }
     continue
   }
   if(k==='webbing'){
     const material=m.material
     m.material=material.clone()
     m.material.customProgramCacheKey=material.customProgramCacheKey
     m.material.onBeforeCompile=material.onBeforeCompile
     m.material.color.setHex(0x393933)
     continue
   }
   if(!['frame','rib','ink','ice','steel','ochre','carbon','panel','seam'].includes(k))continue
   let used=false
   const uv=map?new Float32Array(2*p.count):null
   function set(i,x,y){
     if(!uv)return
     used=true;uv[i*2]=x/size;uv[i*2+1]=y/size
   }
   for(let i=0;i<p.count;i++){
     let x=p.getX(i),y=p.getY(i),z=p.getZ(i)
     // Keep the engraved names attached to the moving caps. Side arms
     // are rotated into the local frame of each desk, including the chart desk.
     if((k==='ink'||k==='frame'||k==='seam')&&z>45.7&&z<49.5){
       let changed=false
       for(const a of keys){
         const {point:[cx,cy,cz],c,s}=a
         const dy=(y-cy)*1000
         if(dy< -11.6||dy>1||Math.abs(x-cx)>.029||Math.abs(z-cz)>.029)continue
         const u=1000*((x-cx)*c-(z-cz)*s),v=1000*((x-cx)*s+(z-cz)*c)
         const special=a===release||a===hold
         if(Math.abs(u)>a.w*1000||Math.abs(v)>a.d*1000)continue
         if(k==='frame'&&!special&&Math.abs(u)<15.6&&Math.abs(v)<12.6){
           set(i,301+u,246+v)
           changed=true
         }
         if(dy>.175&&(!special&&k==='ink'||special&&k==='seam'&&(a===release?v<2.5:v>0))){
           const du=-.24*u,dv=-.35*(v-(a===release?-3:a===hold?4:2.8))
           p.setXYZ(i,x+.001*(c*du+s*dv),y,z+.001*(c*dv-s*du))
           changed=true
         }
         if(changed)break
       }
       if(changed)continue
     }
     if(y< -2.05||y> -1.72)continue
     if(k==='ochre'||k==='panel'){
       const stop=k==='ochre'
       const [a,b,d]=(stop?release:hold).point
       const u=1000*(x-a),v=1000*(z-d)
       if(Math.abs(u)<(stop?22.5:15.5)&&Math.abs(v)<(stop?16.5:12.5)&&Math.abs(y-b)<.015){
         set(i,(stop?262:302.5)+u,(stop?302:299.5)+v)
         continue
       }
     }
     if(z>47.69&&z<47.95){
       const u=(Math.abs(x)-.284)*1000,v=(z-47.816)*1000,h=(y+1.785)*1000
       if(Math.abs(u)<44.5&&Math.abs(v)<105.5&&h>-12.1&&h<19){
         if(k==='frame'||k==='rib')set(i,(x<0?147:243)+Math.sign(x)*u,110+v)
         // The packed outlines of small glyphs are nearly one millimetre
         // apart. Sink those in the key and print the same legends at 6 px/mm.
         if((k==='ice'||k==='ink')&&h>-.1)p.setY(i,y-.003)
       }else if(k==='frame'&&Math.abs(x+.376)<.042&&y> -1.787&&z>47.712&&z<47.920){
         set(i,49+(x+.376)*1000,4+(z-47.712)*1000)
       }
       continue
     }
     if(Math.abs(x-gx)>.06||Math.abs(z-gz)>.07)continue
     const u=1000*((x-gx)*grip.c-(z-gz)*grip.s)
     const v=1000*((x-gx)*grip.s+(z-gz)*grip.c)-9,h=(y-gy)*1000+219.5
     if(Math.abs(u)>29||Math.abs(v)>47||h<40||h>222)continue
     // Resculpt in mm about the stick axis, inside the swept envelope. The
     // cheeks flare out of the neck ahead of the thumb case in place of a
     // drum shoulder. The blade narrows and hooks forward to its tip. The
     // cord wraps sink to parting lines. Channel, pin, stop and caps stay.
     const cheek=Math.max(0,Math.abs(u)-16)*Math.max(0,Math.min(1,(h-168)/12,(202-h)/22,(14-v)/8))
     const tip=k==='ochre'?Math.max(0,(176-h)/28):0,wrap=k==='seam'&&h<160?.12:0
     const du=-.8*cheek*Math.sign(u)-(.16*tip+wrap)*u,dv=-1.6*tip*tip-wrap*v
     if(du||dv){
       x+=.001*(grip.c*du+grip.s*dv);z+=.001*(grip.c*dv-grip.s*du)
       p.setXYZ(i,x,y,z)
     }
     if(k==='frame'&&h>165){
       set(i,110-u,278+199.5-h)
       // Taper the crown above the thumb case. The bearing and channel
       // below it retain their section, including the hard trigger stop.
       const inset=-.11*u*Math.max(0,(h-209)/10.5)*.001
       p.setXYZ(i,x+grip.c*inset,y,z-grip.s*inset)
     }else if(k==='rib'&&v< -32)set(i,110-u,278+199.5-h)
     else if(k==='steel'&&Math.abs(u)<8.8&&v< -36&&Math.abs(h-199.5)<3){
       p.setXYZ(i,x+.003*grip.s,y,z+.003*grip.c)
     }else if(k==='ochre')set(i,153-u,266+166-h)
     else if(k==='carbon'){
       // One front projection per finger swell, with the pitch in mm.
       set(i,200-u,270+Math.max(-46,Math.min(46,(100-h)*.64)))
     }else if(k==='rib'){
       set(i,265+u,254+(195.5-h)*.9135+(v-18.1)*.4067)
     }
   }
   if(!used)continue
   // The atlas is sampled before vertex AO and the shared finish shader.
   // No new mesh, new hit or extra pass is introduced.
   geo.setAttribute('fitUV',new BufferAttribute(uv,2))
   const source=m.material
   m.material=source.clone()
   m.material.customProgramCacheKey=()=>source.customProgramCacheKey()+'-cockpit'
   m.material.onBeforeCompile=function(shader,renderer){
     source.onBeforeCompile.call(this,shader,renderer)
     shader.uniforms.fitPlate={value:map}
     // Painted castings take the pod's fine moulded grain, not deck scratches.
     if(shader.uniforms.coatType&&/frame|rib/.test(k))shader.uniforms.coatType={value:new Vector4(0,0,0,.18)}
     shader.vertexShader='attribute vec2 fitUV; varying vec2 vFit;\n'+shader.vertexShader
       .replace('#include <uv_vertex>','#include <uv_vertex>\nvFit=fitUV;')
     shader.fragmentShader='uniform sampler2D fitPlate; varying vec2 vFit;\n'+shader.fragmentShader
       .replace('#include <map_fragment>',`
         #include <map_fragment>
         vec4 transfer=texture2D(fitPlate,vFit);
         diffuseColor.rgb=mix(diffuseColor.rgb,transfer.rgb,transfer.a);
       `)
       .replace('#include <roughnessmap_fragment>',`
         #include <roughnessmap_fragment>
         // Black elastomer and open wells stay matt. Paint and ink are satin.
         float fitTone=dot(transfer.rgb,vec3(.3333));
         roughnessFactor=mix(roughnessFactor,mix(.86,.47,smoothstep(.008,.024,fitTone)),transfer.a);
       `)
       .replace('#include <normal_fragment_maps>',`
         #include <normal_fragment_maps>
         // Filled engraving from the same plate, 0.12 mm deep at full tone.
         vec2 fitCut=vec2(dot(texture2D(fitPlate,vFit+dFdx(vFit)).rgb,vec3(.3333)),
           dot(texture2D(fitPlate,vFit+dFdy(vFit)).rgb,vec3(.3333)))-fitTone;
         vec3 fitX=dFdx(-vViewPosition),fitY=dFdy(-vViewPosition);
         vec3 fitP=cross(fitY,normal),fitQ=cross(normal,fitX);
         float fitArea=dot(fitX,fitP);
         fitArea=abs(fitArea)<1.e-12?1.e-12:fitArea;
         normal=normalize(normal+.00012*transfer.a*(fitCut.x*fitP+fitCut.y*fitQ)/fitArea);
       `)
   }
 }
 if(!map)return
 node.children.find(m=>m.material?.name===thrustUnit.material).material
   .addEventListener('dispose',()=>map.dispose())
 return (canvas,face,short=smallPlate())=>{
   if(compact!==short){
     compact=short
     const next=engraving(compact)
     map.image=next.image
     map.needsUpdate=true
     next.dispose()
   }
   transfer(map.image,canvas,face)
 }
}
