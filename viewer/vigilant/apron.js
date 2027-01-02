// Caldera Harbour's ground works and the small fabrication kit that the rest
// of the port shares. Every solid part lands in one of a few merged buffers:
// position, normal, paint, finish and a place on a single printed sheet.
// Dimensions are metres, x starboard, z aft, with y=0 at the concrete.
import * as T from 'three'
import {houseShift,boomSite,yard,yardBays} from './port-blocks.js'

export const lampCount=24
// Lamp channels. One uniform array drives every state light in the port, so a
// coupling or a door never uploads geometry and never adds a scene light.
export const lamp={
 steady:0,waterOn:1,waterOff:2,carbonOn:3,carbonOff:4,
 // Six consecutive seals each, in the order of the shore board. OPEN lights
 // only at proved full travel and SHUT only when sealed. Both stay dim while
 // a seal is requested, in transit or closing, as on the coupling faces.
 open:5,shut:11,
 // Mast is the battery flasher on the works barriers. It is scenery.
 tug:17,rod:18,mast:19,hold:20,clear:21,wand:22,service:23
}

// A repeatable sequence. The port looks the same on every visit.
export function sequence(seed){
 let a=seed|0
 return ()=>{
   a=a+0x6D2B79F5|0
   let t=Math.imul(a^a>>>15,1|a)
   t=t+Math.imul(t^t>>>7,61|t)^t
   return ((t^t>>>14)>>>0)/4294967296
 }
}

// sRGB colour, roughness, metalness and how readily the part holds grit.
// Port steel is verdigris and bone. Vehicles are bought in and mustard. The
// ship keeps navy, ivory, oxide red and the clipped corner to herself.
const coats={
 cast:[0x83868a,.92,0,1],plinth:[0x5f6366,.94,0,1],bone:[0xc6c2b3,.57,0,1],verd:[0x2b625a,.5,.04,1],
 deep:[0x17302e,.6,.04,.9],basalt:[0x2a2e32,.66,.08,1],zinc:[0x979fa1,.45,.5,.75],bright:[0xc6cbcc,.25,.8,.2],
 mustard:[0xc8921b,.47,.03,.9],rubber:[0x17191b,.88,0,.85],seal:[0x0b0c0d,.95,0,.25],glass:[0x0c161b,.08,.05,.12],
 hose:[0x254c69,.54,.3,.6],duct:[0x3a3e40,.74,.04,.8],ochre:[0xb37428,.56,0,.8],oxide:[0x8d3a2b,.56,0,.8],
 white:[0xe0ded3,.52,0,.7],ply:[0x86694a,.82,0,.7],fabric:[0x39443f,.95,0,.5],webbing:[0xa9843c,.9,0,.5],
 inner:[0x8d8a80,.84,0,.35],rock:[0x4c4641,.95,0,.3]
}
const tone=new T.Color()
const blank=[16/1024,1-16/1024]

// Accumulates parts in the current frame. A box costs 24 vertices, rounded
// edges included: each face keeps its own normal and the narrow bevel blends
// between them, which is how a folded or cast edge catches light.
export function fabricate(skinned=false){
 const pos=[],nor=[],tint=[],coat=[],uv=[],index=[],joints=[],weights=[]
 const frame=new T.Matrix4(),stack=[],step=new T.Matrix4(),angle=new T.Euler(),p=new T.Vector3(),n=new T.Vector3()
 let paint=[1,1,1,1],surface=[.5,0,0,0],bone=[0,0,0]
 const kit={index,pos,
   get count(){return pos.length/3},
   finish(name,channel=0,level=0){
     const [hex,rough,metal,grime]=Array.isArray(name)?name:coats[name]
     tone.set(hex)
     paint=[tone.r,tone.g,tone.b,grime];surface=[rough,metal,channel/255,level/4]
     return kit
   },
   // An emitting face. Level 1 is a lit surface, 3 is a lamp seen directly.
   lamp(hex,channel=0,level=2){
     tone.set(hex)
     paint=[tone.r,tone.g,tone.b,0];surface=[.4,0,channel/255,level/4]
     return kit
   },
   // Ground paint stores coverage in place of grime.
   marking(hex,cover){tone.set(hex);paint=[tone.r,tone.g,tone.b,cover];surface=[.74,0,0,0];return kit},
   bone(a,b=a,w=0){bone=[a,b,w];return kit},
   push(x=0,y=0,z=0,ry=0,rx=0,rz=0){
     stack.push(frame.clone())
     frame.multiply(step.makeRotationFromEuler(angle.set(rx,ry,rz,'YXZ')).setPosition(x,y,z))
     return kit
   },
   pop(){frame.copy(stack.pop());return kit},
   vertex(x,y,z,a,b,c,u=blank[0],v=blank[1]){
     p.set(x,y,z).applyMatrix4(frame);n.set(a,b,c).transformDirection(frame)
     pos.push(p.x,p.y,p.z);nor.push(n.x,n.y,n.z);uv.push(u,v)
     tint.push(...paint);coat.push(...surface)
     if(skinned){joints.push(bone[0],bone[1],0,0);weights.push(1-bone[2],bone[2],0,0)}
     return pos.length/3-1
   },
   quad(a,b,c,d){index.push(a,b,c,a,c,d)},
   box(x,y,z,w,h,d,r=.012){
     const half=[w/2,h/2,d/2],at=[0,0,0],c=[x,y,z],base=kit.count
     r=Math.min(r,.45*Math.min(w,h,d))
     for(let k=0;k<3;k++)for(let s=0;s<8;s++){
       for(let j=0;j<3;j++)at[j]=c[j]+(s>>j&1?1:-1)*(j===k?half[j]:half[j]-r)
       const f=s>>k&1?1:-1
       kit.vertex(at[0],at[1],at[2],k===0?f:0,k===1?f:0,k===2?f:0)
     }
     const id=(k,s)=>base+k*8+s
     for(let k=0;k<3;k++){
       const u=(k+1)%3,v=(k+2)%3
       for(const f of [0,1]){
         const a=f<<k,ring=[id(k,a),id(k,a|1<<u),id(k,a|1<<u|1<<v),id(k,a|1<<v)]
         if(!f)ring.reverse()
         kit.quad(...ring)
         if(r)for(const g of [0,1]){
           const s=f<<k|g<<u,A=id(k,s),B=id(k,s|1<<v),C=id(u,s|1<<v),D=id(u,s)
           if(f===g)kit.quad(A,D,C,B)
           else kit.quad(A,B,C,D)
         }
       }
     }
     if(r)for(let s=0;s<8;s++){
       const positive=(s&1)+(s>>1&1)+(s>>2&1),a=id(0,s),b=id(1,s),d1=id(2,s)
       if(positive%2)index.push(a,b,d1)
       else index.push(a,d1,b)
     }
     return kit
   },
   // Turned work. Shoulders stay crisp and the barrel stays round.
   turn(x,y,z,profile,seg=20,axis='y',arc=Math.PI*2,start=0){
     for(let i=1;i<profile.length;i++){
       const a=profile[i-1],b=profile[i],len=Math.hypot(b[0]-a[0],b[1]-a[1])||1
       const nr=(b[1]-a[1])/len,nh=(a[0]-b[0])/len,base=kit.count
       for(let j=0;j<=seg;j++){
         const t=start+arc*j/seg,c=Math.cos(t),s=Math.sin(t)
         for(const [r,h] of [a,b]){
           if(axis==='y')kit.vertex(x+r*c,y+h,z+r*s,nr*c,nh,nr*s)
           else if(axis==='x')kit.vertex(x+h,y+r*s,z+r*c,nh,nr*s,nr*c)
           else kit.vertex(x+r*s,y+r*c,z+h,nr*s,nr*c,nh)
         }
       }
       for(let j=0;j<seg;j++){const k=base+j*2;index.push(k,k+1,k+3,k,k+3,k+2)}
     }
     return kit
   },
   cyl(x,y,z,r,h,axis='y',seg=20,top=r,edge=.01){
     const e=Math.min(edge,r*.4,h*.4)
     return kit.turn(x,y,z,[[0,-h/2],[r-e,-h/2],[r,e-h/2],[top,h/2-e],[Math.max(0,top-e),h/2],[0,h/2]],seg,axis)
   },
   // A bar between two points, for rails, stays and pipe.
   rod(ax,ay,az,bx,by,bz,r=.021,seg=8){
     const d=new T.Vector3(bx-ax,by-ay,bz-az).normalize()
     const u=new T.Vector3(Math.abs(d.y)>.9?1:0,Math.abs(d.y)>.9?0:1,0).cross(d).normalize(),v=new T.Vector3().crossVectors(d,u)
     const base=kit.count
     for(let j=0;j<=seg;j++){
       const t=2*Math.PI*j/seg,c=Math.cos(t),s=Math.sin(t)
       const a=u.x*c+v.x*s,b=u.y*c+v.y*s,e=u.z*c+v.z*s
       kit.vertex(ax+r*a,ay+r*b,az+r*e,a,b,e);kit.vertex(bx+r*a,by+r*b,bz+r*e,a,b,e)
     }
     for(let j=0;j<seg;j++){const k=base+j*2;index.push(k,k+2,k+3,k,k+3,k+1)}
     return kit
   },
   path(points,r=.021,seg=8){
     for(let i=1;i<points.length;i++)kit.rod(...points[i-1],...points[i],r,seg)
     return kit
   },
   // A hose or bent tube through the listed points.
   tube(points,r,steps=40,seg=12){
     return kit.add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(q=>new T.Vector3(...q))),steps,r,seg,false))
   },
   add(geometry){
     const a=geometry.getAttribute('position'),b=geometry.getAttribute('normal'),base=kit.count
     for(let i=0;i<a.count;i++)kit.vertex(a.getX(i),a.getY(i),a.getZ(i),b.getX(i),b.getY(i),b.getZ(i))
     if(geometry.index)for(const i of geometry.index.array)index.push(base+i)
     else for(let i=0;i<a.count;i++)index.push(base+i)
     geometry.dispose()
     return kit
   },
   // A cut plate in the local xy plane, centred on z, with a broken edge.
   plate(points,depth,r=.008){
     let area=0
     points.forEach(([a,b],i)=>{const [c,d]=points[(i+1)%points.length];area+=a*d-c*b})
     if(area<0)points=[...points].reverse()
     const k=points.length,z=depth/2
     r=Math.min(r,z*.8)
     const edge=points.map(([a,b],i)=>{const [c,d]=points[(i+1)%k],l=Math.hypot(c-a,d-b)||1;return [(c-a)/l,(d-b)/l]})
     const inset=points.map(([a,b],i)=>{
       const [c,d]=edge[(i+k-1)%k],[e,f]=edge[i],s=r/Math.max(.3,1+c*e+d*f)
       return [a-(d+f)*s,b+(c+e)*s]
     })
     const front=inset.map(([a,b])=>kit.vertex(a,b,z,0,0,1)),back=inset.map(([a,b])=>kit.vertex(a,b,-z,0,0,-1))
     for(const [a,b,c] of T.ShapeUtils.triangulateShape(inset.map(q=>new T.Vector2(...q)),[])){
       index.push(front[a],front[b],front[c],back[a],back[c],back[b])
     }
     for(let i=0;i<k;i++){
       const j=(i+1)%k,[c,d]=edge[i],[a,b]=points[i],[e,f]=points[j]
       const q=[[a,b,r-z],[e,f,r-z],[e,f,z-r],[a,b,z-r]].map(v=>kit.vertex(...v,d,-c,0))
       kit.quad(...q);kit.quad(q[3],q[2],front[j],front[i]);kit.quad(back[i],back[j],q[1],q[0])
     }
     return kit
   },
   // A printed face. Paint shows through wherever the sheet is unprinted.
   print(x,y,z,w,h,region,ry=0,rx=0){
     const [a,b,c,d]=region
     kit.push(x,y,z,ry,rx)
     kit.quad(kit.vertex(-w/2,-h/2,0,0,0,1,a,b),kit.vertex(w/2,-h/2,0,0,0,1,c,b),
       kit.vertex(w/2,h/2,0,0,0,1,c,d),kit.vertex(-w/2,h/2,0,0,0,1,a,d))
     return kit.pop()
   },
   // The same on the ground. Text reads from the +z side before the turn.
   stencil(x,z,w,d,region,ry=0){return kit.print(x,.003,z,w,d,region,ry,-Math.PI/2)},
   stripe(ax,az,bx,bz,w=.1){
     const l=Math.hypot(bx-ax,bz-az)||1,u=(bz-az)/l*w/2,v=-(bx-ax)/l*w/2
     kit.quad(kit.vertex(ax+u,.003,az+v,0,1,0),kit.vertex(ax-u,.003,az-v,0,1,0),
       kit.vertex(bx-u,.003,bz-v,0,1,0),kit.vertex(bx+u,.003,bz+v,0,1,0))
     return kit
   },
   build(){
     const g=new T.BufferGeometry(),bytes=(list,scale)=>Uint8Array.from(list,v=>Math.round(Math.min(1,Math.max(0,v))*scale))
     g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
     g.setAttribute('normal',new T.BufferAttribute(Int8Array.from(nor,v=>Math.round(v*127)),3,true))
     g.setAttribute('tint',new T.BufferAttribute(bytes(tint,255),4,true))
     g.setAttribute('coat',new T.BufferAttribute(bytes(coat,255),4,true))
     g.setAttribute('uv',new T.BufferAttribute(Uint16Array.from(uv,v=>Math.round(v*65535)),2,true))
     if(skinned){
       g.setAttribute('skinIndex',new T.BufferAttribute(Uint8Array.from(joints),4))
       g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
     }
     g.setIndex(new T.BufferAttribute(pos.length/3>65535?new Uint32Array(index):new Uint16Array(index),1))
     return g
   }
 }
 return kit
}

// Four independent fields in one small tile: broad stain, fine grain, runs
// down a vertical face and speckle. Nothing here is an authored photograph.
function weatherTile(size=128){
 const random=sequence(0x2c9a71),data=new Uint8Array(size*size*4)
 const ease=t=>t*t*(3-2*t)
 function field(fx,fy){
   const knots=Float32Array.from({length:fx*fy},random)
   return (x,y)=>{
     const u=x/size*fx,v=y/size*fy,i=Math.floor(u),j=Math.floor(v),s=ease(u-i),t=ease(v-j)
     const at=(a,b)=>knots[(a%fx)+(b%fy)*fx]
     return (at(i,j)*(1-s)+at(i+1,j)*s)*(1-t)+(at(i,j+1)*(1-s)+at(i+1,j+1)*s)*t
   }
 }
 const broad=[field(4,4),field(9,9),field(23,23)],fine=[field(17,17),field(53,53)],runs=[field(41,3),field(19,2)],speck=field(64,64)
 const spread=v=>Math.round(255*Math.min(1,Math.max(0,(v-.5)*1.7+.5)))
 for(let y=0,i=0;y<size;y++)for(let x=0;x<size;x++,i+=4){
   data[i]=spread(.5*broad[0](x,y)+.31*broad[1](x,y)+.19*broad[2](x,y))
   data[i+1]=spread(.55*fine[0](x,y)+.45*fine[1](x,y))
   data[i+2]=spread(.64*runs[0](x,y)+.36*runs[1](x,y))
   data[i+3]=spread(speck(x,y))
 }
 const tile=new T.DataTexture(data,size,size)
 tile.wrapS=tile.wrapT=T.RepeatWrapping
 tile.magFilter=T.LinearFilter;tile.minFilter=T.LinearMipmapLinearFilter
 tile.generateMipmaps=true;tile.anisotropy=4;tile.needsUpdate=true
 return tile
}

// The harbour writes in a condensed sans with its broken ring. Suppliers sign
// their own goods. All of it shares one sheet, printed once.
export const board={width:1.68,height:1.024,rows:[84,113,142,171,200,229].map(y=>.512-y*.004),shut:.34,open:.62}
export function printSheet(){
 const size=1024,canvas=document.createElement('canvas')
 canvas.width=canvas.height=size
 const ctx=canvas.getContext('2d'),region={}
 const ivory='#e4dfd0',verd='#1f5149',ink='#15191b',gold='#d29a22',face='"Arial Narrow","Roboto Condensed","Helvetica Neue",Arial,sans-serif'
 let x=40,y=0,row=34
 function sheet(name,w,h,draw){
   if(x+w+2>size){x=2;y+=row+4;row=0}
   ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.translate(x,y)
   draw(w,h)
   ctx.restore()
   region[name]=[(x+.5)/size,1-(y+h-.5)/size,(x+w-.5)/size,1-(y+.5)/size]
   x+=w+4;row=Math.max(row,h)
 }
 const fill=(w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(0,0,w,h)}
 function words(text,cx,cy,h,limit,color,weight=700,align='center'){
   ctx.font=weight+' '+h+'px '+face
   ctx.save();ctx.translate(cx,cy);ctx.scale(Math.min(1,limit/(ctx.measureText(text).width||1)),1)
   ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(text,0,h*.04)
   ctx.restore()
 }
 // A caldera rim open to the sea, with the relay mast standing inside it.
 function mark(cx,cy,r,color){
   ctx.strokeStyle=color;ctx.lineWidth=r*.2;ctx.lineCap='butt'
   ctx.beginPath();ctx.arc(cx,cy,r,.72,5.62);ctx.stroke()
   ctx.lineWidth=r*.13;ctx.beginPath();ctx.arc(cx,cy,r*.62,1.3,4.9);ctx.stroke()
   ctx.fillStyle=color;ctx.fillRect(cx-r*.07,cy-r*.42,r*.14,r*.95)
 }
 sheet('nine',256,256,(w,h)=>{fill(w,h,verd);words('09',w/2,h*.56,212,222,ivory);ctx.fillStyle=gold;ctx.fillRect(18,18,w-36,7);ctx.fillRect(18,h-25,w-36,7)})
 sheet('board',420,256,(w,h)=>{
   fill(w,h,'#1a2022');ctx.fillStyle=verd;ctx.fillRect(0,0,w,50)
   mark(28,25,15,ivory);words('BERTH 09',52,26,31,170,ivory,700,'left')
   words('SHUT',295,62,17,60,ivory);words('OPEN',365,62,17,60,ivory)
   ;['CARBON   PORT','WATER   STBD','ROD   FP','ROD   AP','ROD   FS','ROD   AS'].forEach((t,i)=>{
     words(t,22,84+i*29,22,210,ivory,600,'left')
     ctx.fillStyle='#39464a';ctx.fillRect(18,98+i*29,w-36,1)
   })
 })
 sheet('caseTag',256,160,(w,h)=>{
   fill(w,h,ivory);ctx.fillStyle=verd;ctx.fillRect(0,0,w,34);words('STORES  ·  BERTH 09',w/2,17,20,230,ivory)
   words('351-7',w/2,73,64,226,ink);words('VIGILANT  ·  D2  ·  R1P LINK',w/2,126,23,232,ink,600)
 })
 sheet('harbour',560,112,(w,h)=>{mark(54,h/2,38,ivory);words('CALDERA HARBOUR',108,h*.54,74,436,ivory,700,'left')})
 sheet('mark',160,160,(w,h)=>mark(w/2,h/2,62,ivory))
 sheet('speed',128,128,(w,h)=>{
   ctx.fillStyle=ivory;ctx.beginPath();ctx.arc(64,64,60,0,7);ctx.fill()
   ctx.strokeStyle='#9c3327';ctx.lineWidth=12;ctx.beginPath();ctx.arc(64,64,52,0,7);ctx.stroke();words('10',64,66,64,76,ink)
 })
 sheet('two',128,128,(w,h)=>{fill(w,h,verd);words('2',w/2,h*.54,116,90,ivory)})
 sheet('walk',96,128,()=>{
   ctx.strokeStyle='#fff';ctx.fillStyle='#fff';ctx.lineWidth=11;ctx.lineCap='round';ctx.lineJoin='round'
   ctx.beginPath();ctx.arc(52,17,10,0,7);ctx.fill()
   ctx.beginPath();ctx.moveTo(50,38);ctx.lineTo(46,72);ctx.lineTo(66,92);ctx.lineTo(70,118);ctx.moveTo(46,72);ctx.lineTo(37,96);ctx.lineTo(20,115);ctx.stroke()
   ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(50,41);ctx.lineTo(72,58);ctx.lineTo(84,55);ctx.moveTo(50,41);ctx.lineTo(28,52);ctx.lineTo(23,70);ctx.stroke()
 })
 sheet('arrow',128,128,()=>{ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(64,8);ctx.lineTo(112,62);ctx.lineTo(80,62);ctx.lineTo(80,120);ctx.lineTo(48,120);ctx.lineTo(48,62);ctx.lineTo(16,62);ctx.fill()})
 sheet('hazard',384,48,(w,h)=>{
   fill(w,h,gold);ctx.fillStyle=ink
   for(let i=-1;i<9;i++){const a=i*48;ctx.beginPath();ctx.moveTo(a,h);ctx.lineTo(a+24,h);ctx.lineTo(a+24+h,0);ctx.lineTo(a+h,0);ctx.fill()}
 })
 sheet('three',96,128,(w,h)=>{fill(w,h,verd);words('3',w/2,h*.54,116,76,ivory)})
 sheet('vest',256,72,(w,h)=>words('HARBOUR',w/2,h/2,62,236,ivory))
 for(const [id,t,c] of [['water','WATER',ivory],['carbon','DRY CARBON',ivory]])sheet(id,256,96,(w,h)=>{
   fill(w,h,id==='water'?'#245068':'#3a3e40');words(t,w/2,38,48,236,c);words('BOND BEFORE COUPLING',w/2,78,20,230,gold,600)
 })
 // Tarn builds the vehicles, Ostrey the hoses. Neither uses harbour type.
 sheet('tarn',256,96,(w,h)=>{
   ctx.fillStyle=ink;ctx.font='italic 800 72px Georgia,"Times New Roman",serif';ctx.textAlign='center';ctx.textBaseline='middle'
   ctx.fillText('tarn',w/2-10,42);ctx.fillRect(30,82,196,6)
 })
 sheet('fleet',220,72,(w,h)=>{fill(w,h,ink);words('C9 · 14',w/2,h/2,52,190,ivory)})
 sheet('ostrey',256,52,(w,h)=>{
   fill(w,h,'#b9bdb7');ctx.fillStyle='#213d4c';ctx.font='600 30px Verdana,Geneva,sans-serif';ctx.textBaseline='middle';ctx.fillText('ostrey',14,26)
   ctx.font='600 18px Verdana,Geneva,sans-serif';ctx.fillText('DN 200',160,27)
 })
 sheet('keep',420,72,(w,h)=>{fill(w,h,gold);words('KEEP BEHIND LINE',w/2,h/2,54,390,ink)})
 sheet('hold',300,72,(w,h)=>words('WAIT FOR LIFT',w/2,h/2,58,290,'#fff'))
 sheet('bay',256,80,(w,h)=>words('CHARGE',w/2,h/2,72,246,'#fff'))
 sheet('lane',300,80,(w,h)=>words('SERVICE 10',w/2,h/2,72,290,'#fff'))
 sheet('crew',200,80,(w,h)=>words('CREW',w/2,h/2,74,190,'#fff'))
 // One shift sheet, filled in by hand.
 sheet('shift',232,150,(w,h)=>{
   fill(w,h,'#d8d2bf');ctx.fillStyle=verd;ctx.fillRect(0,0,w,26);words('BERTH 09  ·  DUTY',w/2,13,17,210,ivory)
   ctx.fillStyle='#24344a';ctx.font='italic 17px "Bradley Hand","Segoe Print",cursive';ctx.textBaseline='alphabetic'
   ;['case 351-7 to lift, sign back','hose 2 new seal, watch it','tug 14 pulls left','tea at the turn'].forEach((t,i)=>{
     ctx.save();ctx.translate(12,51+i*25);ctx.rotate(-.012+.008*(i%3));ctx.fillText(t,0,0);ctx.restore()
     ctx.globalAlpha=.25;ctx.fillRect(10,56+i*25,w-20,1);ctx.globalAlpha=1
   })
 })
 // Ten stencil figures in one strip. Wall panels, bays, lockers and cases
 // take their numbers from it one glyph at a time.
 sheet('digits',400,60,(w,h)=>{for(let i=0;i<10;i++)words(String(i),20+i*40,h/2,56,34,'#fff')})
 sheet('gse',280,60,(w,h)=>words('GSE STORE',w/2,h/2,52,268,'#fff'))
 sheet('cure',300,60,(w,h)=>{fill(w,h,gold);words('SLAB CURING · KEEP OFF',w/2,h/2,38,284,ink)})
 sheet('fire',220,60,(w,h)=>{fill(w,h,'#9c3327');words('FIRE POINT',w/2,h/2,46,204,ivory)})
 sheet('stores',300,60,(w,h)=>words('STORES LAYDOWN',w/2,h/2,50,288,'#fff'))
 sheet('hose2',256,60,(w,h)=>{fill(w,h,ivory);words('HOSE 2 · SEAL OUT · DO NOT FIT',w/2,h/2,30,240,ink,600)})
 const texture=new T.CanvasTexture(canvas)
 texture.colorSpace=T.SRGBColorSpace;texture.premultiplyAlpha=true;texture.anisotropy=4
 return {texture,region}
}

const vertexParts=`
 attribute vec4 tint,coat;
 uniform float portLamp[${lampCount}];
 varying vec4 vTint;
 varying vec3 vCoat,vPortPoint,vPortNormal;
 varying vec2 vPrint;
`
const vertexFit=`
 #include <begin_vertex>
 vTint=tint;vPrint=uv;vPortPoint=position;vPortNormal=normal;
 vCoat=vec3(coat.xy,coat.w*4.*portLamp[int(coat.z*255.+.5)]);
`
const fragmentParts=`
 uniform sampler2D portPrint,portNoise;
 varying vec4 vTint;
 varying vec3 vCoat,vPortPoint,vPortNormal;
 varying vec2 vPrint;
`
// Grit settles on ledges and banks against the lowest half metre. Runs start
// at an upper edge and fade. Broad vertical faces otherwise stay quiet.
const coating=`
 #include <map_fragment>
 vec3 portN=normalize(vPortNormal),portA=abs(portN);
 vec2 portUV=portA.y>max(portA.x,portA.z)?vPortPoint.xz:portA.x>portA.z?vPortPoint.zy:vPortPoint.xy;
 vec4 portBroad=texture2D(portNoise,portUV*.17),portFine=texture2D(portNoise,portUV*1.63+.37);
 vec4 portMark=texture2D(portPrint,vPrint);
 vec3 portCoat=vTint.rgb*(1.-portMark.a)+portMark.rgb;
 float portLow=exp(-max(vPortPoint.y,0.)*3.4);
 float portGrit=vTint.a*clamp(portLow*(.18+.75*portBroad.r)*(.5+.7*portFine.g)+smoothstep(.7,1.,portN.y)*.2*portBroad.g,0.,.72);
 float portRun=vTint.a*(1.-portA.y)*smoothstep(.6,.92,texture2D(portNoise,vec2(portUV.x*.43,portUV.y*.05)).b)*.2;
 portCoat*=(1.+vTint.a*(.15*(portBroad.r-.5)+.1*(portFine.g-.5)))*(1.-portRun);
 portCoat=mix(portCoat,vec3(.118,.096,.081),portGrit);
 diffuseColor.rgb*=portCoat;
`
const marking=`
 #include <map_fragment>
 vec4 portWear=texture2D(portNoise,vPortPoint.xz*.31),portChip=texture2D(portNoise,vPortPoint.xz*2.9);
 diffuseColor.rgb*=vTint.rgb;
 diffuseColor.a*=max(vTint.a,texture2D(portPrint,vPrint).a)*(.93-.4*smoothstep(.48,.86,portWear.r))*smoothstep(.1,.3,.55*portChip.g+.45*portWear.g);
`
function patch(material,paint,uniforms,key){
 material.customProgramCacheKey=()=>key
 material.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,uniforms)
   shader.vertexShader=vertexParts+shader.vertexShader.replace('#include <begin_vertex>',vertexFit)
   shader.fragmentShader=fragmentParts+shader.fragmentShader.replace('#include <map_fragment>',paint)
     .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=vCoat.x;')
     .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=vCoat.y;')
   if(paint!==coating)return
   shader.fragmentShader=shader.fragmentShader
     .replace('roughnessFactor=vCoat.x;','roughnessFactor=clamp(vCoat.x+.24*portGrit+vTint.a*(.1*(portBroad.r-.5)+.07*(portFine.g-.5)),.06,1.);')
     .replace('metalnessFactor=vCoat.y;','metalnessFactor=vCoat.y*(1.-portGrit);')
     .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=portCoat*vCoat.z;')
 }
 return material
}

// Joints, damp, grit, contact shade, tyre marks and pools of lamplight share
// one thin film over the existing floor. Premultiplied output can darken and
// light in the same draw. Kinds: 0 slabs, 1 contact, 2 pool, 3 tyres,
// 4 repair, 5 soft shade, 6 spill, 7 recast bay.
const filmVertex=`
 attribute vec4 spot;
 attribute vec3 tone;
 uniform float portLamp[${lampCount}];
 varying vec4 vSpot;
 varying vec3 vTone;
 varying vec2 vGround;
 varying float vReach;
 void main(){
   vec4 p=vec4(position,1.);
   #ifdef USE_INSTANCING
     p=instanceMatrix*p;
   #endif
   vec4 world=modelMatrix*p,eye=viewMatrix*world;
   float channel=floor(spot.w);
   vGround=world.xz;vTone=tone;vReach=-eye.z;
   vSpot=vec4(spot.xyz,(spot.w-channel)*portLamp[int(channel)]);
   gl_Position=projectionMatrix*eye;
 }
`
const filmFragment=`
 uniform sampler2D portNoise;
 uniform float haze;
 varying vec4 vSpot;
 varying vec3 vTone;
 varying vec2 vGround;
 varying float vReach;
 void main(){
   vec2 q=vSpot.xy,wide=max(fwidth(vGround),vec2(.0015));
   vec4 broad=texture2D(portNoise,vGround*.021),fine=texture2D(portNoise,vGround*.47);
   float kind=vSpot.z,k=vSpot.w,dark=0.,r2=dot(q,q);
   vec3 add=vec3(0.);
   if(kind<.5){
     vec2 slab=vec2(7.5,6.),cell=floor(vGround/slab),rim=(.5-abs(fract(vGround/slab)-.5))*slab;
     vec2 joint=(1.-smoothstep(vec2(.007),vec2(.009)+wide,rim))*min(vec2(1.),.02/wide);
     float slabTint=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
     float damp=smoothstep(.54,.86,broad.r)*(.55+.45*fine.g);
     float grit=.17*smoothstep(.5,.9,.5*broad.g+.5*broad.r)*smoothstep(.35,.8,fine.r)+.16*exp(-5.5*rim.y)*fine.r;
     dark=.1+.5*max(joint.x,joint.y)+.08*slabTint+.2*damp+grit;
     add=vec3(.235,.205,.183)*grit;
     float fade=k*(1.-smoothstep(.74,1.,max(abs(q.x),abs(q.y))));
     dark*=fade;add*=fade;
   }else if(kind<1.5){
     float d=length(max(abs(q)-vTone.xy,0.));
     dark=k*(.66*exp(-5.*d)+.3*exp(-1.25*d))*(1.-smoothstep(.4*vTone.z,vTone.z,d));
   }else if(kind<2.5){
     add=vTone*k*exp(-3.1*r2)*max(0.,1.-r2)*(.8+.4*fine.g);
   }else if(kind<3.5){
     float band=1.-smoothstep(.7*vTone.y,vTone.y,abs(abs(q.x)-vTone.x));
     dark=k*vTone.z*band*(.25+.75*fine.r)*(.55+.45*broad.g);
   }else if(kind<4.5){
     vec2 e=(1.-abs(q))*vTone.xy;
     float m=min(e.x,e.y);
     dark=k*(vTone.z+.5*(1.-smoothstep(.014,.022+wide.x,m)))*smoothstep(0.,.01+wide.x,m)*(.84+.3*fine.g);
   }else if(kind<5.5){
     dark=k*exp(-2.6*r2)*max(0.,1.-r2);
   }else if(kind<6.5){
     dark=k*(1.-smoothstep(.42,.86,sqrt(r2)+.55*(fine.r-.5)+.4*(broad.g-.5)));
   }else{
     // A bay cast later than its neighbours: paler, with a sealed saw cut.
     vec2 e=(1.-abs(q))*vTone.xy;
     float m=min(e.x,e.y),body=smoothstep(0.,.012+wide.x,m);
     dark=.5*k*body*(1.-smoothstep(.016,.026+wide.x,m));
     add=vec3(.055,.052,.047)*k*vTone.z*body*(.7+.5*fine.g)*(.82+.36*broad.r);
   }
   float clear=exp(-haze*haze*vReach*vReach);
   gl_FragColor=vec4(add,min(.86,dark))*clear;
 }
`
export function portFinish(){
 const {texture,region}=printSheet(),noise=weatherTile(),levels=new Float32Array(lampCount)
 levels[lamp.steady]=1
 const uniforms={portLamp:{value:levels},portPrint:{value:texture},portNoise:{value:noise}}
 const haze={value:.00365}
 const solid=patch(new T.MeshStandardMaterial(),coating,uniforms,'caldera-solid')
 const paint=patch(new T.MeshStandardMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),marking,uniforms,'caldera-paint')
 const film=new T.ShaderMaterial({vertexShader:filmVertex,fragmentShader:filmFragment,uniforms:{portNoise:uniforms.portNoise,portLamp:uniforms.portLamp,haze},
   transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,
   blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
 return {solid,paint,film,haze,levels,region,dispose(){for(const o of [solid,paint,film,texture,noise])o.dispose()}}
}

// Flat film pieces, all facing up.
export function filmStock(){
 const pos=[],spot=[],tone=[],index=[]
 const stock={
   rect(x,z,w,d,kind,strength,t=[0,0,0],{turn=0,channel=0,metres=false}={}){
     const c=Math.cos(turn),s=Math.sin(turn),base=pos.length/3
     for(const [a,b] of [[-1,1],[1,1],[1,-1],[-1,-1]]){
       const u=a*w/2,v=b*d/2
       pos.push(x+u*c+v*s,0,z-u*s+v*c)
       spot.push(metres?u:a,metres?v:b,kind,channel+Math.min(.99,strength))
       tone.push(...t)
     }
     index.push(base,base+1,base+2,base,base+2,base+3)
     return stock
   },
   contact(x,z,w,d,strength=.75,margin=1.4,turn=0){
     return stock.rect(x,z,w+2*margin,d+2*margin,1,strength,[w/2,d/2,margin],{turn,metres:true})
   },
   pool(x,z,r,hex,strength=.5,channel=0,d=r){
     const c=new T.Color(hex)
     return stock.rect(x,z,2*r,2*d,2,strength,[c.r,c.g,c.b],{channel})
   },
   // Kind 7. A recast bay, lighter by the given gain and cut at its edge.
   fresh(x,z,w,d,strength=.9,gain=1){
     return stock.rect(x,z,w,d,7,strength,[w/2,d/2,gain])
   },
   // Two wheel marks along a route, dying away towards both ends.
   tyres(points,track=1.12,width=.2,strength=.5,closed=false){
     const half=track/2+width,base=pos.length/3,last=points.length-1
     let run=0
     points.forEach(([x,z],i)=>{
       const a=points[closed?(i+last)%last:Math.max(0,i-1)],b=points[closed?(i+1)%last:Math.min(last,i+1)]
       const l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,u=(b[1]-a[1])/l,v=-(b[0]-a[0])/l
       if(i)run+=Math.hypot(x-points[i-1][0],z-points[i-1][1])
       const fade=closed?1:Math.min(1,i/4,(last-i)/2)
       for(const side of [1,-1]){
         pos.push(x+u*half*side,0,z+v*half*side);spot.push(half*side,run,3,strength);tone.push(track/2,width/2,fade)
       }
       if(i){const k=base+i*2;index.push(k-2,k-1,k+1,k-2,k+1,k)}
     })
     return stock
   },
   build(){
     const g=new T.BufferGeometry()
     g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
     g.setAttribute('spot',new T.Float32BufferAttribute(spot,4))
     g.setAttribute('tone',new T.Float32BufferAttribute(tone,3))
     g.setIndex(index)
     return g
   }
 }
 return stock
}

// Working positions, [starboard, station]. These sit in the clear strips
// between the terminal's own containers, bollards, tanks and painted berth.
// The stage's shore hose ends at [25,-8.86,46]. Everything wet starts there.
export const sites={
 hoseEnd:[25,46],hydrant:[30.2,45.8],board:[28.2,50.6],carbon:[-33.6,43.37],carbonEnd:[-30.2,43.37],
 boom:boomSite,basket:[24.35,69.5],hold:[-3.9,58.15],lift:[-2.1,61.65],rod:[19.6,57.4],
 shelter:[32.8,63.2],towers:[[31.9,53.4],[-31.7,47.6]],tripod:[10.4,71.2],house:[43+houseShift,-13,54+houseShift,5]
}
// Exactly the connector's published run, and its dry carbon counterpart.
export const waterRun=[[6.5,-4.65,43.37],[6.5,-5.58,43.37],[6.64,-7.77,43.61],[7,-8.57,44.05],[7.93,-8.86,44.92],[12,-8.86,47.55],[25,-8.86,46]]
export const carbonRun=[[-6.5,-4.65,43.37],[-6.5,-5.66,43.37],[-6.72,-7.62,43.3],[-7.3,-8.5,43.1],[-8.6,-8.82,42.8],[-15,-8.82,41.9],[-24,-8.82,42.9],[-26,-8.775,43.08],[-30.2,-8.82,43.37]]
export function crossing(run,x){
 const curve=new T.CatmullRomCurve3(run.map(p=>new T.Vector3(...p))),p=new T.Vector3(),q=new T.Vector3()
 let best=1
 for(let i=0;i<=240;i++)if(Math.abs(curve.getPoint(i/240,p).x-x)<Math.abs(curve.getPoint(best,q).x-x))best=i/240
 curve.getPoint(best,p);curve.getTangent(best,q)
 return {z:p.z,turn:Math.atan2(-q.z,q.x)}
}

// Paint, shade and wear. The berth's existing numerals, drains and lead-in
// lines stay as they are. New marks only explain a route, a stop or a hazard.
export function layApron({region},spec,track){
 const kit=fabricate(),film=filmStock(),route=0x8fb3a4,chalk=0xd9d6c9,warn=0xc08a2c
 const dash=(points,w,on,off)=>{
   for(let i=1;i<points.length;i++){
     const [a,b]=points[i-1],[c,d]=points[i],n=Math.max(1,Math.round(Math.hypot(c-a,d-b)/(on+off))),f=on/(on+off)
     for(let j=0;j<n;j++){
       const s=(j+.5*(1-f))/n,t=(j+.5*(1+f))/n
       kit.stripe(a+(c-a)*s,b+(d-b)*s,a+(c-a)*t,b+(d-b)*t,w)
     }
   }
 }
 const line=(points,w)=>{for(let i=1;i<points.length;i++)kit.stripe(...points[i-1],...points[i],w)}
 const corners=(x,z,w,d,arm=.9,t=.09)=>{
   for(const a of [-1,1])for(const b of [-1,1]){
     const u=x+a*w/2,v=z+b*d/2
     kit.stripe(u,v,u-a*arm,v,t);kit.stripe(u,v,u,v-b*arm,t)
   }
 }
 // Tug 14's lane. Broken edges outside the hull line, only arrows beneath it.
 kit.marking(route,1)
 const n=track.length-1
 for(let i=0;i<n;i+=10){
   const a=track[i],b=track[(i+5)%n],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,u=(b[1]-a[1])/l,v=-(b[0]-a[0])/l
   if(a[0]<16.5&&a[1]>-4)continue
   for(const s of [-1.42,1.42])kit.stripe(a[0]+u*s,a[1]+v*s,b[0]+u*s,b[1]+v*s,.1)
 }
 kit.marking(route,0)
 for(const f of [.12,.3,.52,.64,.78,.93]){
   const i=Math.floor(f*n),a=track[i],b=track[(i+3)%n]
   kit.stencil(a[0],a[1],.8,1.05,region.arrow,Math.atan2(a[0]-b[0],a[1]-b[1]))
 }
 kit.stencil(28.6,-13.5,2.5,.67,region.lane,-Math.PI/2)
 kit.stencil(41.6+houseShift,-10,2.3,.72,region.bay,-Math.PI/2)
 // A person on foot has their own route, a hose bridge and a stop line.
 const walk=[[42+houseShift,2.4],[24.3,2.4],[24.3,38.2],[17.4,42.2],[17.4,58.9],[3.4,60.1]]
 kit.marking(chalk,1)
 for(const s of [-.66,.66]){
   const side=walk.map(([x,z],i)=>{
     const a=walk[Math.max(0,i-1)],b=walk[Math.min(walk.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])
     return [x+(b[1]-a[1])/l*s,z-(b[0]-a[0])/l*s]
   })
   line(side,.07)
 }
 kit.marking(chalk,0)
 for(const [x,z,turn] of [[31,2.4,Math.PI/2],[24.3,12,Math.PI],[24.3,29,Math.PI],[17.4,53.6,Math.PI],[9.6,59.5,Math.PI/2]])kit.stencil(x,z,.68,.91,region.walk,turn)
 kit.stencil(36.6,2.4,1.15,.46,region.crew,Math.PI/2)
 kit.marking(chalk,1).stripe(-5.3,59.55,-2.5,59.55,.12)
 kit.marking(chalk,0).stencil(-3.9,59.98,1.7,.41,region.hold,Math.PI)
 // Service envelopes. Ochre means keep out while it works.
 kit.marking(warn,1)
 dash([[13.4,45.1],[24.3,44.6]],.09,.8,.8);dash([[13.4,49.2],[24.3,47.6]],.09,.8,.8)
 dash([[-9.8,40.5],[-24,41.2],[-29,41.9]],.09,.8,.8);dash([[-9.8,44.4],[-24,44.6],[-29,45]],.09,.8,.8)
 corners(30.2,45.8,5.1,3.3);corners(-34.3,43.4,7.1,3.7);corners(...sites.boom,4.1,5.6)
 dash([[22.9,66.9],[26.2,66.9],[26.2,72.6],[22.9,72.6],[22.9,66.9]],.08,.7,.7)
 corners(5.1,72.1,1.8,1.6,.34,.05)
 // Old paint, half removed when the lane moved.
 kit.marking(0x7c7f80,1).stripe(20.9,-5.5,20.9,9.5,.14).stripe(-20.6,24,-20.6,37,.14)
 // The equipment bay that stood on the pad before the yard was built.
 line([[-26.2,5.4],[-19.6,5.4],[-19.6,13.6],[-26.2,13.6],[-26.2,5.4]],.12)

 // Port yard. Bays are numbered from the bow on the aisle side and the aisle
 // runs into the older marks that lead to the carbon set. Each gate has a
 // marked way through the lee bays.
 const digit=k=>{const [a,b,c,d]=region.digits,w=(c-a)/10;return [a+k*w,b,a+(k+1)*w,d]}
 const edge=yard.wall-3.6
 const gates=yard.runs.slice(1).map(([a],i)=>[yard.runs[i][1],a]).filter(([a,b])=>b-a<3)
 kit.marking(chalk,1)
 for(const z of yardBays)for(const s of [-1,1]){
   const v=z+s*(yard.panel/2-.3)
   kit.stripe(edge,v,edge+.7,v,.07).stripe(edge,v,edge,v-s*.7,.07)
 }
 for(const [a,b] of gates)for(const v of [a+.16,b-.16])kit.stripe(yard.wall-.25,v,edge-.75,v,.07)
 // Crew have priority where their route crosses tug 14's lane.
 for(let i=0;i<5;i++)kit.stripe(35.6+i*.9,1.84,35.6+i*.9,2.96,.45)
 kit.marking(chalk,0)
 yardBays.forEach((z,i)=>{
   kit.stencil(edge-.32,z-.17,.28,.42,digit(Math.floor((i+1)/10)),-Math.PI/2).stencil(edge-.32,z+.17,.28,.42,digit((i+1)%10),-Math.PI/2)
 })
 for(const [a,b] of gates)kit.stencil(yard.wall-2.2,(a+b)/2,.68,.91,region.walk,Math.PI/2)
 kit.marking(route,1)
 for(const s of [-1.9,1.9])dash([[yard.aisle+s,-17],[yard.aisle+s,34.6]],.1,1.8,1.8)
 kit.marking(route,0).stencil(yard.aisle,-18.6,3.1,.66,region.gse,Math.PI).stencil(yard.aisle,-14.4,.8,1.05,region.arrow,Math.PI).stencil(yard.aisle,30.2,.8,1.05,region.arrow,Math.PI)
 // The bay under cure keeps a dashed margin outside its boards.
 const [cx,cz]=yard.recast
 kit.marking(warn,1)
 dash([[cx-4.55,cz-3.8],[cx+4.55,cz-3.8],[cx+4.55,cz+3.8],[cx-4.55,cz+3.8],[cx-4.55,cz-3.8]],.09,.7,.7)

 film.rect(0,42,136,176,0,.98)
 // arrival.js projects the keel and all six pads using their live clearance.
 // A second static contact would paint six feet on the ground before landing.
 for(const [x,z,w,d,v] of [[17.2,17.8,5.2,3.3,.13],[-16.8,37.4,3.2,5.9,.1],[33.7,57.9,3.8,4.1,.15],[3.7,-9.2,6.1,2.8,.12],[-23.4,66,2.4,3.1,.14],[22.3,88,4.4,3.2,.1]])film.rect(x,z,w,d,4,.9,[w/2,d/2,v])
 film.tyres(track,1.12,.21,.46,true)
 // Older marks turn off the lane. One pair ends at the charging recess.
 film.tyres([[38.4,-6.2],[39.3,-8.3],[41.4,-9.8],[44.2,-10],[48.4+houseShift,-10]],1.12,.21,.62)
 film.tyres([[36.2,38],[34.6,42],[33.9,46],[34.2,52],[35.4,60],[35.9,74],[35.2,92]],1.5,.26,.36)
 film.tyres([[-38,30],[-37.2,36],[-36.6,40],[-36.3,46]],1.5,.26,.44)
 for(const [x,z,w,d,k] of [[28.6,47.1,2.6,1.5,.62],[31.7,44.1,1.3,1.9,.5],[38.1,-1.2,1.2,1.9,.6],[6.9,73.4,.9,.7,.5],[-31.4,44.5,2.2,1.2,.45],[12.4,8,.8,1.3,.35],[46.6+houseShift,-9.6,1.5,1.1,.6]])film.rect(x,z,w,d,6,k)
 // Keep the fresh repair under the blankets, outside the lead-in paint.
 // Older repairs lie on the slab grid.
 film.fresh(cx,cz,7.5,6,.9,1)
 for(const [i,j,g] of [[-2,-1,.75],[-1,1,.5],[1,3,.7],[-2,6,.8],[2,9,.6],[-1,12,.9],[3,-3,.7],[-4,4,.55],[3,13,.6],[-3,15,.7],[-5,1,.8],[-5,10,.6],[4,7,.5]])film.fresh((i+.5)*7.5,(j+.5)*6,7.5,6,.9,g)
 for(const [x,z,w,d,v] of [[-37.4,1.2,3.1,4.6,.12],[-33.2,19.4,2.2,2.8,.1],[-12.6,-15.4,4.2,2.6,.1],[26.4,31.2,2.8,3.4,.12],[-24.6,52.8,3.4,2.4,.1],[-36.8,62.4,2.6,3.8,.11]])film.rect(x,z,w,d,4,.9,[w/2,d/2,v])
 // Yard traffic: the aisle, one cart backed into its bay, drips where
 // plant is parked and slurry washed off the new bay.
 film.tyres([[-37,-27],[-37.1,-14],[-37.2,0],[-37.1,14],[-37.5,25],[-38,31]],1.5,.26,.5)
 film.tyres([[-37.1,9.2],[-36.3,11.4],[-34.9,12.6],[-32.7,12.875]],1.12,.2,.5)
 for(const [x,z,w,d,k] of [[-32.9,12.9,1.6,1.3,.55],[-32.5,-11.2,1.3,1,.4],[-36.9,-4.8,1.1,1.7,.45],[-40.4,9.6,1.5,1.1,.4],[-17.4,-5.1,1.5,.9,.5],[-32.8,32.6,1.8,1.3,.35],[-32.7,54.3,1.6,1.2,.35]])film.rect(x,z,w,d,6,k)
 return {paint:kit.build(),film}
}
