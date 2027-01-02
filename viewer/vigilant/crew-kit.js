// People and the things they carry. All dimensions are metres on a person of
// 1.75 m. One material, one label sheet and merged geometry, so a watch
// keeper or a full set of work tags costs a single draw.
import * as T from 'three'
import {replacementSerial} from './crew.js'

// Colour, roughness, metalness, weave. Cloth and webbing carry the crew's
// own slate, ivory and oxide. Supplier tools keep plain metal and rubber.
function finish(hex,rough,metal=0,weave=0){
 const {r,g,b}=new T.Color(hex)
 return [r,g,b,rough,metal,weave]
}
export const stuff={
 slate:finish(0x4a5861,.88,0,1),ivory:finish(0xcfc7b4,.86,0,1),oxide:finish(0xa8402f,.84,0,1),
 shade:finish(0x333e46,.9,0,1),knit:finish(0x7e3328,.95,0,1),
 webbing:finish(0x23292b,.8,0,.7),tan:finish(0x8b7c5d,.82,0,.7),amber:finish(0xd08a2c,.8,0,.7),
 rubber:finish(0x16191b,.88),hide:finish(0x5d4c3a,.72,0,.35),pad:finish(0x262c30,.84,0,.3),
 steel:finish(0xa6aeb2,.34,1),gun:finish(0x3a4248,.46,.8),lens:finish(0x14100a,.07,.1),
 shell:finish(0xd9d6cc,.48),hull:finish(0x3b4b55,.56,.1),corner:finish(0x20282d,.62,.25),
 paper:finish(0xffffff,.66),glow:finish(0xf4f1e0,.3),
 // Pressure suit, matched to the ten on the racks.
 suit:finish(0xd6d3ca,.84,0,.9),patch:finish(0xc8562a,.8,0,.9),cuff:finish(0x9aa1a3,.4,.9),glove:finish(0xbfbdb5,.82,0,.5)
}

// One sheet for every printed name, number and instruction.
const sheetW=1024,sheetH=512,marks=new Map()
const blank=[10/sheetW,1-10/sheetH]
let sheet
function printed(){
 if(sheet!==undefined)return sheet
 if(typeof document==='undefined')return sheet=null
 const canvas=document.createElement('canvas')
 canvas.width=sheetW;canvas.height=sheetH
 const c=canvas.getContext('2d')
 c.fillStyle='#ffffff';c.fillRect(0,0,sheetW,sheetH)
 c.textBaseline='middle';c.textAlign='center'
 for(const [key,[x,y,w,h]] of marks){
   const {back,ink,lines}=art[key]
   c.fillStyle=back;c.fillRect(x,y,w,h)
   c.fillStyle=ink
   for(const [text,u,v,size,colour] of lines){
     c.fillStyle=colour||ink
     c.font='bold '+size+'px "Arial Narrow", Arial, Helvetica, sans-serif'
     c.fillText(text,x+u*w,y+v*h,w*.94)
   }
 }
 sheet=new T.CanvasTexture(canvas)
 sheet.colorSpace=T.SRGBColorSpace
 sheet.anisotropy=4
 return sheet
}
const art={}
function mark(key,x,y,w,h,back,ink,lines){
 marks.set(key,[x,y,w,h])
 art[key]={back,ink,lines}
}
mark('VIGILANT',32,8,300,64,'#333e46','#d6cfbd',[['VIGILANT',.5,.54,46]])
mark('PARK',344,8,200,64,'#cfc7b4','#1d2529',[['PARK',.5,.54,46]])
mark('ADEYEMI',556,8,240,64,'#cfc7b4','#1d2529',[['ADEYEMI',.5,.54,46]])
mark('07',808,8,96,64,'#a8402f','#f2ead8',[['07',.5,.54,50]])
mark('08',916,8,96,64,'#a8402f','#f2ead8',[['08',.5,.54,50]])
// The crew's isolation tag. Number and request are added as live fields.
mark('tag',32,88,224,410,'#f1ece0','#1a1d1f',[['DO NOT',.5,.27,46],['OPERATE',.5,.38,46],['ISOLATED AT D2',.5,.55,25],
 ['CLEAR AT THIS PANEL',.5,.93,20]])
mark('head',264,88,224,70,'#a8301f','#fff6e6',[['DANGER',.5,.54,54]])
mark('request',264,168,224,54,'#d99a2b','#1a1d1f',[['RELEASE REQ',.5,.54,38]])
mark('D2-',264,232,92,60,'#f1ece0','#1a1d1f',[['D2-',.5,.54,52]])
for(let i=0;i<10;i++)mark(String(i),264+44*(i%5),302+66*Math.floor(i/5),38,60,'#f1ece0','#1a1d1f',[[String(i),.5,.54,56]])
// The repair case keeps its stores mark after the yard's stencil is added.
mark('serial',504,88,300,150,'#e7ba55','#16232f',[[replacementSerial,.5,.37,92],['D1   /   REPAIR',.5,.79,32]])
mark('stores',504,250,300,84,'#dcd7c8','#2a3338',[['CALDERA 09',.5,.33,34],['STORES  351',.5,.72,30]])
mark('up',820,88,90,120,'#3b4b55','#cfc7b4',[['▲',.5,.40,70],['UP',.5,.82,28]])
mark('test',820,220,192,96,'#e7ba55','#16232f',[['LIFT',.5,.29,38],['TEST CASE',.5,.70,29]])
mark('chest',504,346,300,96,'#14181a','#f0ede4',[['VIGILANT  /',.36,.54,38]])
for(let i=0;i<10;i++)mark('s'+i,520+42*(i%10),456,36,48,'#14181a','#f0ede4',[[String(i),.5,.54,42]])

function area(key){
 const [x,y,w,h]=marks.get(key)
 return [(x+1)/sheetW,1-(y+h-1)/sheetH,(x+w-1)/sheetW,1-(y+1)/sheetH]
}

// Axes across a direction. u x w equals the direction.
function across(d,hint,u,w){
 w.copy(hint).addScaledVector(d,-hint.dot(d)).normalize()
 u.crossVectors(w,d)
}

// Collects one merged geometry. Every solid here is a grid of rows along an
// axis and columns around it. Repeating a row or a column makes a hard edge.
// Columns run so that (column step) x (row step) faces outward.
export function stock(){
 const p=[],n=[],c=[],s=[],uv=[],bi=[],bw=[],index=[]
 const v=new T.Vector3(),normal=new T.Matrix3()
 let paint=stuff.slate,frame=null,skin=null
 function vert(x,y,z,nx,ny,nz,tu=blank[0],tv=blank[1],ink=paint,weights=null){
   const w=weights||(typeof skin==='function'?skin(x,y,z):skin)
   if(frame){
     v.set(x,y,z).applyMatrix4(frame);x=v.x;y=v.y;z=v.z
     v.set(nx,ny,nz).applyMatrix3(normal).normalize();nx=v.x;ny=v.y;nz=v.z
   }
   p.push(x,y,z);n.push(nx,ny,nz);uv.push(tu,tv)
   c.push(ink[0],ink[1],ink[2]);s.push(ink[3]*255,ink[4]*255,ink[5]*255,0)
   for(let i=0;i<4;i++){bi.push(w?.[2*i]??0);bw.push(w?w[2*i+1]??0:i?0:1)}
   return p.length/3-1
 }
 function grid(rows,cols,at,{wrap=true,ink=null,weights=null,tile=null}={}){
   const g=new Float64Array(rows*cols*3),q=[0,0,0],base=p.length/3
   for(let i=0,k=0;i<rows;i++)for(let j=0;j<cols;j++){at(i,j,q);g[k++]=q[0];g[k++]=q[1];g[k++]=q[2]}
   // Area vector of the ring beside each closed end, flat or domed.
   function cap(end,ring,sign){
     const sum=[0,0,0]
     for(let j=0;j<cols;j++){
       const o=3*(end*cols+j),a=3*(ring*cols+j),b=3*(ring*cols+(j+1)%cols)
       const ax=g[a]-g[o],ay=g[a+1]-g[o+1],az=g[a+2]-g[o+2],bx=g[b]-g[o],by=g[b+1]-g[o+1],bz=g[b+2]-g[o+2]
       sum[0]+=sign*(ay*bz-az*by);sum[1]+=sign*(az*bx-ax*bz);sum[2]+=sign*(ax*by-ay*bx)
     }
     return sum
   }
   const near=cap(0,1,-1),far=cap(rows-1,rows-2,1)
   for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
     const o=3*(i*cols+j),l=3*(i*cols+(wrap?(j+cols-1)%cols:Math.max(0,j-1))),r=3*(i*cols+(wrap?(j+1)%cols:Math.min(cols-1,j+1)))
     const d=3*(Math.max(0,i-1)*cols+j),e=3*(Math.min(rows-1,i+1)*cols+j)
     const ax=g[r]-g[l],ay=g[r+1]-g[l+1],az=g[r+2]-g[l+2],bx=g[e]-g[d],by=g[e+1]-g[d+1],bz=g[e+2]-g[d+2]
     let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,len=Math.hypot(nx,ny,nz)
     if(len<1e-11){
       // A closed end faces along its own axis.
       const a=i?far:near
       nx=a[0];ny=a[1];nz=a[2];len=Math.hypot(nx,ny,nz)||1
     }
     const t=tile?.(i,j)
     vert(g[o],g[o+1],g[o+2],nx/len,ny/len,nz/len,t?.[0],t?.[1],ink?.(i,j)||paint,weights?.(i,j,g[o],g[o+1],g[o+2]))
   }
   for(let i=0;i<rows-1;i++)for(let j=0;j<(wrap?cols:cols-1);j++){
     const a=base+i*cols+j,b=base+i*cols+(j+1)%cols
     index.push(a,b,b+cols,a,b+cols,a+cols)
   }
 }
 // A convex face turned to agree with its own vertex normals.
 function face(...ids){
   const [a,b,d]=ids.map(i=>3*i)
   const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],wx=p[d]-p[a],wy=p[d+1]-p[a+1],wz=p[d+2]-p[a+2]
   const dot=(uy*wz-uz*wy)*(n[a]+n[b]+n[d])+(uz*wx-ux*wz)*(n[a+1]+n[b+1]+n[d+1])+(ux*wy-uy*wx)*(n[a+2]+n[b+2]+n[d+2])
   if(dot<0)ids.reverse()
   index.push(ids[0],ids[1],ids[2])
   if(ids.length>3)index.push(ids[0],ids[2],ids[3])
 }
 // Box with a real edge break. Normals stay flat on the faces and turn
 // across the break, so a 1 mm edge still catches a lamp.
 function block(x,y,z,w,h,d,r=.002){
   const H=[w/2,h/2,d/2],C=[x,y,z],ids={}
   r=Math.min(r,.45*Math.min(w,h,d))
   for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1])for(let k=0;k<3;k++){
     const S=[sx,sy,sz],P=S.map((q,i)=>C[i]+q*(H[i]-(i===k?0:r))),N=[0,0,0]
     N[k]=S[k]
     ids[sx+','+sy+','+sz+','+k]=vert(...P,...N)
   }
   const id=(k,a,b,sk,sa,sb,axis)=>{const S=[];S[k]=sk;S[a]=sa;S[b]=sb;return ids[S.join(',')+','+axis]}
   for(let k=0;k<3;k++){
     const a=(k+1)%3,b=(k+2)%3
     for(const sk of [-1,1])face(id(k,a,b,sk,-1,-1,k),id(k,a,b,sk,1,-1,k),id(k,a,b,sk,1,1,k),id(k,a,b,sk,-1,1,k))
     for(const sa of [-1,1])for(const sb of [-1,1])face(id(k,a,b,-1,sa,sb,a),id(k,a,b,1,sa,sb,a),id(k,a,b,1,sa,sb,b),id(k,a,b,-1,sa,sb,b))
   }
   for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1])face(...[0,1,2].map(k=>ids[sx+','+sy+','+sz+','+k]))
 }
 function rod(a,b,r0,r1=r0,seg=14){
   const A=new T.Vector3(...a),d=new T.Vector3(...b).sub(A),len=d.length(),u=new T.Vector3(),w=new T.Vector3()
   d.divideScalar(len)
   across(d,Math.abs(d.y)<.9?new T.Vector3(0,1,0):new T.Vector3(1,0,0),u,w)
   const e=Math.min(.0012,.25*r0,.25*len),rows=[[0,0],[0,r0-e],[0,r0-e],[e,r0],[len-e,r1],[len,r1-e],[len,r1-e],[len,0]]
   grid(rows.length,seg,(i,j,q)=>{
     const [t,r]=rows[i],x=r*Math.cos(2*Math.PI*j/seg),y=r*Math.sin(2*Math.PI*j/seg)
     for(let k=0;k<3;k++)q[k]=A.getComponent(k)+d.getComponent(k)*t+u.getComponent(k)*x+w.getComponent(k)*y
   })
 }
 // Cord and cable through a list of points, without twist at the bends.
 function cord(points,r,seg=8){
   const P=points.map(a=>new T.Vector3(...a)),u=new T.Vector3(),w=new T.Vector3(0,.31,.95),d=new T.Vector3(),U=[],W=[]
   P.forEach((a,i)=>{
     d.subVectors(P[Math.min(P.length-1,i+1)],P[Math.max(0,i-1)]).normalize()
     if(Math.abs(w.dot(d))>.96)w.set(.95,.1,.3)
     across(d,w.clone(),u,w)
     U.push(u.clone());W.push(w.clone())
   })
   grid(P.length,seg,(i,j,q)=>{
     const x=r*Math.cos(2*Math.PI*j/seg),y=r*Math.sin(2*Math.PI*j/seg)
     for(let k=0;k<3;k++)q[k]=P[i].getComponent(k)+U[i].getComponent(k)*x+W[i].getComponent(k)*y
   })
 }
 // Flat webbing with cut edges. Each point supplies the surface it lies on.
 const edge=[[1,-1],[1,1],[1,1],[-1,1],[-1,1],[-1,-1],[-1,-1],[1,-1]]
 function strap(points,normals,width,thick=.0026,weights=null){
   const P=points.map(a=>new T.Vector3(...a)),N=normals.map(a=>new T.Vector3(...a)),d=new T.Vector3(),U=[],W=[]
   P.forEach((a,i)=>{
     d.subVectors(P[Math.min(P.length-1,i+1)],P[Math.max(0,i-1)]).normalize()
     const u=new T.Vector3(),w=new T.Vector3()
     across(d,N[i],u,w);U.push(u);W.push(w)
   })
   grid(P.length,8,(i,j,q)=>{
     const [a,b]=edge[j]
     for(let k=0;k<3;k++)q[k]=P[i].getComponent(k)+U[i].getComponent(k)*a*width/2+W[i].getComponent(k)*(b+1)*thick/2
   },{weights:weights&&((i)=>weights[i])})
 }
 // Flat plate from an outline in x and forward (-z), counterclockwise from
 // above, standing between two heights.
 function plate(outline,y0,y1,r=.002){
   const cx=outline.reduce((a,b)=>a+b[0],0)/outline.length,cz=outline.reduce((a,b)=>a+b[1],0)/outline.length
   const rows=[[y0,0],[y0,1-r/.05],[y0,1-r/.05],[y0+r,1],[y1-r,1],[y1,1-r/.05],[y1,1-r/.05],[y1,0]]
   grid(rows.length,outline.length,(i,j,q)=>{
     const [y,k]=rows[i]
     q[0]=cx+(outline[j][0]-cx)*k;q[1]=y;q[2]=-(cz+(outline[j][1]-cz)*k)
   })
 }
 // Printed face. Columns run to the reader's right and rows run up.
 function print(key,at,cols=2,rows=2,weights=null){
   const [u0,v0,u1,v1]=area(key)
   grid(rows,cols,at,{wrap:false,ink:()=>stuff.paper,weights,tile:(i,j)=>[u0+(u1-u0)*j/(cols-1),v0+(v1-v0)*i/(rows-1)]})
 }
 function label(key,x,y,z,w,h,right=[1,0,0],up=[0,1,0]){
   print(key,(i,j,q)=>{for(let k=0;k<3;k++)q[k]=[x,y,z][k]+right[k]*(j-.5)*w+up[k]*(i-.5)*h})
 }
 const kit={
   use(a){paint=a;return kit},
   // Place the following parts with a matrix, or null for the ship frame.
   place(m){frame=m;if(m)normal.getNormalMatrix(m);return kit},
   skin(a){skin=a;return kit},
   build(skinned=false){
     const g=new T.BufferGeometry()
     g.setAttribute('position',new T.Float32BufferAttribute(p,3))
     g.setAttribute('normal',new T.Float32BufferAttribute(n,3))
     g.setAttribute('color',new T.Float32BufferAttribute(c,3))
     g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
     g.setAttribute('surface',new T.BufferAttribute(Uint8Array.from(s,Math.round),4,true))
     if(skinned){
       g.setAttribute('skinIndex',new T.BufferAttribute(Uint8Array.from(bi),4))
       g.setAttribute('skinWeight',new T.Float32BufferAttribute(bw,4))
     }
     g.setIndex(index)
     g.computeBoundingSphere()
     return g
   }
 }
 for(const [name,draw] of Object.entries({grid,block,rod,cord,strap,plate,print,label}))kit[name]=(...a)=>{draw(...a);return kit}
 return kit
}

// Cabin lamps, bounce and the bow display belong to the ship's own surface
// pass. Take that pass from any plain painted part, so a sleeve is lit by
// the same strip as the bulkhead behind it.
function lamps(scene){
 let found=null
 scene.traverse(mesh=>{
   if(found||!mesh.isMesh||!mesh.material?.isMeshStandardMaterial)return
   if(mesh.material.customProgramCacheKey?.()==='escort-strip')found=mesh.material
 })
 return found
}
const weave=`
 if(vSurface.z>0.){
   vec3 rn=abs(vRestNormal);
   vec2 q=rn.y>max(rn.x,rn.z)?vRest.xz:rn.x>rn.z?vRest.zy:vRest.xy;
   vec2 thread=q*2300.;
   vec2 yarn=sin(thread)*(1.-smoothstep(vec2(.35),vec2(2.4),fwidth(thread)));
   float twill=yarn.x*yarn.y;
   float drift=sin(q.x*23.+1.7*sin(q.y*17.))*sin(q.y*31.+1.3*sin(q.x*11.));
   diffuseColor.rgb*=1.+vSurface.z*(.11*twill+.045*drift);
   float rise=vSurface.z*(.00011*twill+.00055*drift);
   vec3 dp=dFdx(-vViewPosition),dq=dFdy(-vViewPosition);
   vec3 tp=cross(dq,normal),tq=cross(normal,dp);
   float det=dot(dp,tp);
   vec3 slope=(tp*dFdx(rise)+tq*dFdy(rise))*sign(det)/max(abs(det),1.e-10);
   normal=normalize(normal-slope*inversesqrt(1.+20.*dot(slope,slope)));
   diffuseColor.rgb+=vSurface.z*vec3(.030,.031,.032)*pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);
 }
`
const made=new WeakMap()
export function kitMaterial(scene){
 if(made.has(scene))return made.get(scene)
 const source=lamps(scene)
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:1,map:printed()})
 m.name='Crew kit'
 m.customProgramCacheKey=()=>'vigilant-crew-kit'+(source?'-lamps':'')
 m.onBeforeCompile=(shader,renderer)=>{
   source?.onBeforeCompile(shader,renderer)
   shader.vertexShader='attribute vec4 surface;varying vec4 vSurface;varying vec3 vRest,vRestNormal;\n'+
     shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vSurface=surface;vRest=position;vRestNormal=normal;')
   shader.fragmentShader='varying vec4 vSurface;varying vec3 vRest,vRestNormal;\n'+shader.fragmentShader
     .replace('#include <roughnessmap_fragment>','float roughnessFactor=roughness*vSurface.x;')
     .replace('#include <metalnessmap_fragment>','float metalnessFactor=metalness*vSurface.y;')
     .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+weave)
 }
 made.set(scene,m)
 return m
}

// ---------------------------------------------------------------- Body
// Standing rest pose, 1.75 m tall, facing the bow (-z) with the arms held
// away from the sides. Joint centres follow adult segment proportions.
const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
const bell=t=>Math.exp(-t*t)
const rest={hip:[.088,.918,0],spine:[0,1.045,.012],chest:[0,1.2,.014],neck:[0,1.478,.014],head:[0,1.568,.004],shoulder:[.181,1.425,.012]}
const reach={upper:.300,fore:.262,thigh:.421,shin:.419}
const armLine=side=>[.6157*side,-.788,0]
// Bone order. Each limb adds a hinge bone that holds the crease at half the
// bend, and the forearm adds one that shares the turn of the wrist.
const PELVIS=0,SPINE=1,CHEST=2,NECK=3,HEAD=4,ARM={1:5,'-1':14},LEG={1:23,'-1':27},BONES=31
const mix=(a,b,t)=>[a,1-t,b,t]

// Smooth section tables. First column is the position, others are sizes.
function curve(table,x,k){
 let i=0
 while(i<table.length-2&&x>table[i+1][0])i++
 const a=table[i],b=table[i+1],t=Math.min(1,Math.max(0,(x-a[0])/(b[0]-a[0])))
 const p0=(table[i-1]||a)[k],p1=a[k],p2=b[k],p3=(table[i+2]||b)[k]
 return p1+.5*t*(p2-p0+t*(2*p0-5*p1+4*p2-p3+t*(3*(p1-p2)+p3-p0)))
}
const span=(a,b,n,ink)=>Array.from({length:n+1},(_,i)=>[a+(b-a)*i/n,ink])

// Height, half width, front, back. Cloth hangs over the belt and is drawn
// in beneath it, so the waist has a real overhang.
const trunk=[[.800,.088,.078,.088],[.826,.138,.100,.118],[.870,.169,.110,.132],[.930,.178,.113,.135],[.990,.170,.112,.124],
 [1.045,.156,.109,.108],[1.090,.152,.110,.102],[1.125,.161,.119,.106],[1.170,.160,.118,.105],[1.240,.166,.121,.110],[1.310,.174,.124,.118],
 [1.365,.176,.118,.122],[1.405,.166,.104,.118],[1.440,.138,.084,.104],[1.466,.101,.069,.086],[1.488,.072,.060,.069]]
function torso(y,th,grow,q){
 const c=Math.cos(th),s=Math.sin(th),k=2/2.35
 const fold=.0055*bell((y-1.128)/.028)*(.5+.5*Math.sin(5*th+1.3))+.0032*bell((y-1.29)/.09)*Math.sin(58*y+2.3*Math.cos(2*th))*(1-.8*bell((th-Math.PI/2)/.4))
 const a=curve(trunk,y,1)+grow+fold,b=curve(trunk,y,s>0?2:3)+grow+fold
 q[0]=a*Math.sign(c)*Math.abs(c)**k
 q[1]=y
 q[2]=.012-b*Math.sign(s)*Math.abs(s)**k
}
function trunkSkin(x,y){
 const lift=.8*ease((Math.abs(x)-.07)/.10)*ease((y-1.31)/.10),collar=x>0?ARM[1]:ARM[-1]
 const [a,b,t]=y<1.11?[PELVIS,SPINE,ease((y-.98)/.13)]:y<1.30?[SPINE,CHEST,ease((y-1.13)/.15)]:[CHEST,NECK,.7*ease((y-1.462)/.05)]
 return [a,(1-t)*(1-lift),b,t*(1-lift),collar,lift]
}
// Webbing laid along the clothed body, from height and bearing. A bearing
// of a quarter turn is straight ahead.
function webbing(k,route,width,lift=.003,n=28){
 const P=[],N=[],W=[],a=[0,0,0],b=[0,0,0],c=[0,0,0]
 const table=m=>route.map((r,i)=>[i,r[m]]),heights=table(0),bearings=table(1)
 for(let i=0;i<=n;i++){
   const t=i/n*(route.length-1),y=curve(heights,t,1),th=curve(bearings,t,1)*Math.PI/180
   torso(y,th,lift,a);torso(y,th+.02,lift,b);torso(y+.004,th,lift,c)
   const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],wx=c[0]-a[0],wy=c[1]-a[1],wz=c[2]-a[2]
   P.push([...a]);N.push([uy*wz-uz*wy,uz*wx-ux*wz,ux*wy-uy*wx]);W.push(trunkSkin(a[0],a[1]))
 }
 k.strap(P,N,width,.0026,W)
}
const mirrored=route=>route.map(([y,th])=>[y,180-th])

function limb(k,o,dir,hint,rows,seg,radius,skin){
 const D=new T.Vector3(...dir).normalize(),u=new T.Vector3(),w=new T.Vector3()
 across(D,new T.Vector3(...hint),u,w)
 const O=o,d=D.toArray(),U=u.toArray(),V=w.toArray()
 k.grid(rows.length,seg,(i,j,q)=>{
   const s=rows[i][0],th=2*Math.PI*j/seg,[a,b]=radius(s,th),x=a*Math.cos(th),y=b*Math.sin(th)
   for(let m=0;m<3;m++)q[m]=O[m]+d[m]*s+U[m]*x+V[m]*y
 },{ink:i=>rows[i][1],weights:i=>skin(rows[i][0])})
}

const sleeve=[[-.050,.016],[-.038,.046],[-.015,.064],[.020,.069],[.060,.064],[.120,.057],[.190,.052],[.250,.050],[.300,.051],[.350,.050],
 [.410,.046],[.470,.041],[.525,.037],[.546,.0385],[.556,.031]]
const sleeveRadius=(s,th)=>{
 const r=curve(sleeve,s,1)+.0032*bell((s-.3)/.06)*Math.sin(150*s+1.6*Math.cos(th))+.0018*ease((s-.06)/.06)*Math.sin(88*s+2*th)
 return [r,r]
}
const armSkin=b=>s=>s<.245?[b+1,1]:s<.3?mix(b+1,b+2,(s-.245)/.055):s<.355?mix(b+2,b+3,(s-.3)/.055):s<.4?[b+3,1]:mix(b+3,b+4,Math.min(1,(s-.4)/.13))
const trouser=[[-.075,.030,.030],[-.055,.066,.070],[-.020,.086,.094],[.030,.092,.100],[.090,.090,.097],[.170,.083,.090],[.260,.075,.081],[.340,.069,.074],
 [.400,.066,.070],[.435,.066,.069],[.480,.063,.068],[.540,.063,.073],[.600,.062,.074],[.670,.058,.067],[.720,.057,.062],[.752,.063,.065],[.775,.053,.055]]
const trouserRadius=(s,th)=>{
 // Cloth gathers behind the knee and breaks over the boot.
 const back=.5-.5*Math.sin(th),f=.0042*bell((s-.421)/.055)*back*Math.sin(165*s)+.0030*bell((s-.725)/.04)*Math.sin(140*s+1.3*Math.cos(th))
 return [curve(trouser,s,1)+f,curve(trouser,s,2)+f]
}
const legSkin=b=>s=>s<.355?[b,1]:s<.421?mix(b,b+1,(s-.355)/.066):s<.49?mix(b+1,b+2,(s-.421)/.069):[b+2,1]

// Number or name on the outside of a sleeve, upright when the arm hangs.
function badge(k,side,key,s0,s1,half){
 const D=new T.Vector3(...armLine(side)),u=new T.Vector3(),w=new T.Vector3(),skin=armSkin(ARM[side])
 across(D,new T.Vector3(0,0,-1),u,w)
 const o=[side*rest.shoulder[0],rest.shoulder[1],rest.shoulder[2]],mid=side>0?Math.PI:0
 k.print(key,(i,j,q)=>{
   const s=s1+(s0-s1)*i/3,th=mid+half-2*half*j/5,r=sleeveRadius(s,th)[0]+.0016
   for(let m=0;m<3;m++)q[m]=o[m]+D.getComponent(m)*s+r*(u.getComponent(m)*Math.cos(th)+w.getComponent(m)*Math.sin(th))
 },6,4,i=>skin(s1+(s0-s1)*i/3))
}

// Palm, four fingers and a thumb. Level 1 is a work glove, 2 mm thick with a
// cuff. Level 2 is the pressure suit's moulded glove.
function hand(k,side,skinPaint,gloved=0){
 const b=ARM[side],D=new T.Vector3(...armLine(side)),N=new T.Vector3(-.788*side,-.6157,0),G=new T.Vector3(0,0,-1),extra=[0,.0022,.0056][gloved]
 const W=new T.Vector3(side*rest.shoulder[0],rest.shoulder[1],rest.shoulder[2]).addScaledVector(D,reach.upper+reach.fore)
 const ink=[skinPaint,stuff.hide,stuff.glove][gloved],at=(s,t,n)=>new T.Vector3().copy(W).addScaledVector(D,s).addScaledVector(G,t).addScaledVector(N,n).toArray()
 const palm=[[-.030,.0250,.0220],[-.010,.0265,.0205],[.012,.0310,.0195],[.040,.0385,.0180],[.068,.0415,.0165],[.090,.0410,.0145],[.101,.0330,.0095],[.104,.004,.002]]
 limb(k,W.toArray(),D.toArray(),G.toArray(),palm.map(r=>[r[0],ink]),14,(s,th)=>{
   const c=Math.abs(Math.cos(th)),q=Math.abs(Math.sin(th)),f=(c**2.7+q**2.7)**(-1/2.7)
   return [(curve(palm,s,2)+extra)*f,(curve(palm,s,1)+extra)*f]
 },s=>s<-.005?mix(b+4,b+5,ease((s+.03)/.025)):[b+5,1])
 function digit(base,dir,len,r,bones){
   // Slight rest curl towards the palm, joints a little proud.
   const P=[0,.10,.34,.42,.52,.70,.78,.90,.97,1],F=[.94,1,.95,1.04,.96,.91,.95,.88,.66,.06],o=new T.Vector3(...base),d=dir.clone().normalize()
   const u=new T.Vector3(),w=new T.Vector3()
   across(d,N,u,w)
   k.grid(P.length,8,(i,j,q)=>{
     const th=2*Math.PI*j/8,rr=(r+extra*.8)*F[i],s=len*P[i],drop=.09*s*s/len
     for(let m=0;m<3;m++)q[m]=o.getComponent(m)+d.getComponent(m)*s+w.getComponent(m)*(drop+rr*Math.sin(th))+u.getComponent(m)*rr*Math.cos(th)
   },{ink:()=>ink,weights:i=>bones.length>1?P[i]<.36?[bones[0],1]:P[i]<.5?mix(bones[0],bones[1],.5):[bones[1],1]:P[i]<.12?mix(b+5,bones[0],.6):[bones[0],1]})
 }
 const fingers=[[.088,.0310,.072,.0092],[.093,.0105,.080,.0095],[.089,-.0100,.075,.0090],[.081,-.0295,.058,.0080]]
 for(const [s,t,len,r] of fingers)digit(at(s,t,0),D,len,r,[b+6,b+7])
 digit(at(.026,.026,.006),new T.Vector3().addScaledVector(D,.72).addScaledVector(G,.62).addScaledVector(N,.3),.062,.0112,[b+8])
 if(gloved!==1)return
 limb(k,W.toArray(),D.toArray(),G.toArray(),[[-.052,stuff.hide],[-.052,stuff.hide],[-.020,stuff.hide],[-.008,stuff.hide]],14,s=>s<-.045?[.0365,.0365]:s<-.015?[.0315,.033]:[.0265,.030],()=>[b+4,1])
 limb(k,W.toArray(),D.toArray(),G.toArray(),[[-.030,stuff.webbing],[-.029,stuff.webbing],[-.013,stuff.webbing],[-.012,stuff.webbing]],14,s=>s<-.0295||s>-.0125?[.030,.032]:[.0335,.0345],()=>[b+4,1])
}

// Foot outline is right, forward. The sole stands 4 mm outside the upper.
const last=[[.030,-.060],[.036,-.030],[.034,.020],[.040,.070],[.050,.115],[.050,.150],[.042,.178],[.022,.197],[0,.203],[-.022,.199],
 [-.040,.180],[-.047,.150],[-.046,.115],[-.037,.070],[-.033,.020],[-.035,-.030],[-.028,-.060],[-.012,-.072],[.014,-.072]]
const vamp=[[-.072,.008,.046],[-.066,.026,.078],[-.045,.034,.108],[0,.0365,.124],[.040,.0385,.104],[.080,.043,.082],[.120,.0475,.068],[.155,.047,.060],
 [.180,.039,.051],[.194,.022,.038],[.199,.005,.026]]
// Built about the ankle joint, 78 mm above the deck. Empty boots are open
// at the top and show a lining.
function bootPair(k,skins,matrices,open=false,upper=stuff.hide){
 for(let i=0;i<2;i++){
   const skin=skins[i],m=matrices[i]
   k.place(m).skin(skin).use(stuff.rubber)
   k.plate(last,-.078,-.055,.003)
   // The upper is a stack of flat-bottomed sections.
   k.grid(vamp.length,16,(a,j,q)=>{
     const [f,half,h]=vamp[a],th=2*Math.PI*j/16,c=Math.cos(th),s=Math.sin(th),p=(Math.abs(c)**2.5+Math.abs(s)**2.5)**(-.4)
     q[0]=-half*c*p;q[1]=-.058+h/2+h/2*s*p;q[2]=-f
   },{ink:a=>vamp[a][0]>.13?stuff.rubber:upper,weights:()=>skin})
   const shaft=[[.020,.046,.056],[.050,.046,.052],[.085,.047,.052],[.118,.051,.055],[.126,.053,.057],[.131,.049,.053]]
   const rows=open?[...shaft,[.128,.044,.048],[.060,.041,.045],[.040,.001,.001]]:shaft
   k.grid(rows.length,16,(a,j,q)=>{
     const [y,u,w]=rows[a],th=2*Math.PI*j/16
     q[0]=u*Math.cos(th);q[1]=y;q[2]=.006-w*Math.sin(th)
   },{ink:a=>a>5?stuff.rubber:a>2?stuff.pad:upper,weights:()=>skin})
   // Two instep straps with a metal keeper, drawn in over the tongue.
   for(const [f,y,w,rise] of [[.052,.030,.040,.35],[.088,.011,.044,.22]]){
     const P=[],N=[]
     for(let j=0;j<=12;j++){
       const t=Math.PI*(j/12),x=w*Math.cos(t),up=Math.sin(t)
       P.push([x,y-.040+.052*up,-f]);N.push([Math.cos(t),.9*up+.1,-rise*up])
     }
     k.use(stuff.webbing).strap(P,N,.016,.0024,P.map(()=>skin))
     k.use(stuff.steel).block(w*.72,y-.006,-f,.007,.020,.020,.0015)
   }
 }
 k.place(null)
}

// Level, front height, back height, half width, front, back.
const skull=[[0,1.535,1.575,.052,.048,.055],[1,1.519,1.585,.058,.082,.060],[2,1.527,1.592,.061,.092,.066],[3,1.547,1.602,.065,.094,.073],
 [4,1.562,1.612,.067,.096,.079],[5,1.578,1.622,.069,.094,.085],[6,1.600,1.636,.0715,.092,.090],[7,1.624,1.648,.073,.087,.094],
 [8,1.648,1.664,.0745,.093,.0965],[9,1.672,1.682,.0755,.0925,.0975],[10,1.698,1.702,.0735,.087,.094],[11,1.720,1.722,.066,.076,.084],
 [12,1.738,1.738,.050,.057,.066],[13,1.748,1.748,.028,.032,.038],[14,1.7515,1.7515,.001,.001,.001]]
// Nose, eye sockets and mouth at the same levels.
const profile=[[0,0,0],[1,.002,0],[2,.005,0],[3,.002,0],[4,.005,0],[5,.016,0],[6,.020,.002],[7,.010,.011],[8,.001,.002],[9,0,0],[14,0,0]]
function skullAt(t,psi,grow,q){
 const a=psi*Math.PI/180,c=Math.cos(a),f=curve(skull,t,c>0?4:5)+grow
 // Anything worn over the head bridges the features below it.
 const face=grow?0:curve(profile,t,1)*bell(psi/8)-curve(profile,t,2)*bell((Math.abs(psi)-23)/9)
 q[0]=-(curve(skull,t,3)+grow)*Math.sin(a)
 q[1]=curve(skull,t,2)+(curve(skull,t,1)-curve(skull,t,2))*(.5+.5*c)+grow*Math.max(0,(t-10)/4)
 q[2]=-.002-(f+(c>0?face:0))*c
}
// Columns crowd towards the face, where the planes turn fastest.
const turn=(j,n)=>{const q=2*j/n-1;return Math.sign(q)*180*Math.abs(q)**1.35}

function head(k,skinPaint,hair,kind){
 const only=[HEAD,1]
 k.skin(only)
 limb(k,[0,1.446,.017],[0,1,-.09],[0,0,-1],span(0,.125,6,skinPaint),18,s=>[.0585-.02*s,.0600-.02*s],
   s=>s<.03?mix(CHEST,NECK,.5+.5*s/.03):mix(NECK,HEAD,ease((s-.03)/.095)))
 k.grid(15,34,(i,j,q)=>skullAt(i,turn(j,34),0,q),{ink:(i,j)=>Math.abs(turn(j,34))>(i<6?104:78)||i>9?hair:skinPaint})
 // Ears sit under the headset or clear of the shell.
 k.use(skinPaint)
 for(const side of [-1,1])k.rod([side*.071,1.634,.006],[side*.084,1.637,.014],.0200,.0165,10)
 // Wraparound eye protection, standard for every station below the deck head.
 k.grid(5,19,(i,j,q)=>{
   const psi=-98+196*j/18,narrow=1-.58*ease((Math.abs(psi)-52)/30)
   skullAt(7.15+(i/4-.5)*1.34*narrow,psi,.009+.009*bell(psi/40),q)
 },{wrap:false,ink:()=>stuff.lens})
 if(kind==='work'){
   // Bump shell with a short peak, side rails and a working lamp.
   const shell=[[7.9,.006],[7.75,.013],[8.0,.019],[8.6,.021],[9.5,.021],[10.5,.022],[11.5,.023],[12.5,.024],[13.4,.024],[14,.024],[14,0]]
   k.grid(shell.length,34,(i,j,q)=>{
     const psi=turn(j,34)
     skullAt(shell[i][0],psi,i===10?0:shell[i][1]+(i>0&&i<3?.016*bell(psi/42):0),q)
     if(i===10)q[1]+=.024
   },{ink:i=>i<2?stuff.rubber:stuff.shell})
   k.use(stuff.gun).block(0,1.706,-.116,.050,.030,.018,.004)
   k.use(stuff.glow).rod([0,1.706,-.124],[0,1.704,-.129],.0115)
   for(const side of [-1,1])k.use(stuff.pad).block(side*.096,1.668,.004,.008,.016,.060,.003)
   return
 }
 // Knitted watch cap in the Red Watch colour, with a turned cuff.
 const cap=[[8.05,.002],[7.85,.008],[8.0,.0115],[8.5,.0125],[9.05,.0115],[9.15,.0065],[9.15,.0065],[10,.0085],[11,.0095],[12,.010],[13,.0085],[14,.006],[14,0]]
 k.grid(cap.length,34,(i,j,q)=>{
   const psi=turn(j,34),rib=i>1&&i<11?.0007*Math.cos(j*Math.PI):0
   skullAt(cap[i][0],psi,i===12?0:cap[i][1]+rib,q)
   if(i===12)q[1]+=.006
 },{ink:i=>i<7?stuff.knit:stuff.oxide})
 // Headset: two cups, one band over the cap and a boom to the mouth.
 for(const side of [-1,1]){
   k.use(stuff.rubber).rod([side*.076,1.634,.006],[side*.094,1.635,.006],.0340,.0320,18)
   k.use(stuff.gun).rod([side*.094,1.635,.006],[side*.108,1.636,.006],.0270,.0210,18)
 }
 const band=[],normals=[]
 for(let i=0;i<=16;i++){
   const a=Math.PI*i/16,x=Math.cos(a),y=Math.sin(a)
   band.push([.101*x,1.652+.116*y,.008]);normals.push([x,y,0])
 }
 k.use(stuff.gun).strap(band,normals,.016,.0036,band.map(()=>only))
 k.use(stuff.gun).cord([[-.100,1.622,-.006],[-.096,1.598,-.040],[-.074,1.578,-.080],[-.040,1.566,-.104]],.0018,6)
 k.use(stuff.rubber).rod([-.046,1.567,-.102],[-.028,1.564,-.109],.0062,.0055,10)
}

// Print that follows the chest or back. Bearing in degrees, a quarter turn ahead.
function patch(k,key,y,deg,w,h,lift=.0018){
 k.print(key,(i,j,q)=>torso(y+(i/3-.5)*h,deg*Math.PI/180+(j/7-.5)*w/.158,lift,q),8,4,(i,j,x,yy)=>trunkSkin(x,yy))
}
// A frame standing on the clothed body: right, up, outward.
function mount(y,deg,lift){
 const a=[0,0,0],b=[0,0,0],th=deg*Math.PI/180
 torso(y,th,lift,a);torso(y,th+.05,lift,b)
 const right=new T.Vector3(b[0]-a[0],0,b[2]-a[2]).normalize(),up=new T.Vector3(0,1,0),out=new T.Vector3().crossVectors(right,up)
 return new T.Matrix4().makeBasis(right,up,out).setPosition(...a)
}
function ringOf(k,x,y,z,r,wire){
 k.cord(Array.from({length:15},(_,i)=>{const a=2*Math.PI*i/14;return [x+r*Math.cos(a),y+r*Math.sin(a),z]}),wire,6)
}

const complexion=(hex)=>finish(hex,.58)
// A watch keeper in the restraint of a seat, or a technician in a work
// harness. Names come from the berth list. No one is a duplicate.
export function person({role='watch',name='',post='',tone=0xa8745a,hair=0x17120f}={}){
 const k=stock(),skinPaint=complexion(tone),hairPaint=finish(hair,.8,0,.4),work=role==='work'
 // Coverall body with an ivory yoke and a stand collar.
 const rows=[...span(.800,.930,5,stuff.slate),...span(.958,1.352,20,stuff.slate),[1.352,stuff.ivory],...span(1.372,1.488,7,stuff.ivory)]
 k.grid(rows.length+1,36,(i,j,q)=>{
   if(i)torso(rows[i-1][0],2*Math.PI*j/36,0,q)
   else{q[0]=0;q[1]=.792;q[2]=.014}
 },{ink:i=>rows[Math.max(0,i-1)][1],weights:(i,j,x,y)=>trunkSkin(x,y)})
 const collar=[[1.474,.070],[1.500,.075],[1.526,.079],[1.531,.076],[1.525,.071],[1.480,.064]]
 k.grid(collar.length,24,(i,j,q)=>{
   const th=2*Math.PI*j/24,[y,r]=collar[i],s=Math.sin(th)
   q[0]=r*Math.cos(th);q[1]=y-(y>1.49?.022*Math.max(0,s)**5:0);q[2]=.014-.95*r*s
 },{ink:()=>stuff.shade,weights:()=>mix(CHEST,NECK,.3)})
 k.use(stuff.shade);webbing(k,[[1.452,90],[1.36,90],[1.24,90],[1.112,90]],.022,.0008,16)
 k.use(stuff.steel).skin(trunkSkin(0,1.43)).place(mount(1.43,90,.004)).block(0,-.010,0,.007,.026,.003,.001).place(null)
 // The name sits between the shoulder straps, clear of the zip.
 patch(k,name||'VIGILANT',1.38,90,.112,.026,.0055)
 patch(k,'VIGILANT',1.372,-90,.170,.038)
 // Flapped chest pockets outboard of the straps, each closed by one button.
 for(const deg of [42,138]){
   const at=[0,0,0]
   torso(1.255,deg*Math.PI/180,0,at)
   k.skin(trunkSkin(at[0],1.255)).place(mount(1.255,deg,.0015)).use(stuff.slate).block(0,0,0,.058,.074,.006,.003)
   k.use(stuff.shade).block(0,.030,.0028,.062,.022,.006,.0028).use(stuff.gun).rod([0,.024,.0058],[0,.024,.0080],.0048,.0042,10)
 }
 k.place(null)
 if(!work){
   // Waistband seam of the coverall. The lap belt lies over it.
   const band=[[1.030,.0002],[1.030,.0024],[1.030,.0024],[1.060,.0024],[1.060,.0024],[1.060,.0002]]
   k.grid(band.length,40,(i,j,q)=>torso(band[i][0],2*Math.PI*j/40,band[i][1],q),{ink:()=>stuff.shade,weights:(i,j,x,y)=>trunkSkin(x,y)})
 }

 for(const side of [1,-1]){
   const a=ARM[side],l=LEG[side]
   const arm=[...span(-.050,.058,7,stuff.ivory),[.058,stuff.slate],...span(.072,.116,2,stuff.slate),[.116,stuff.oxide],[.150,stuff.oxide],[.150,stuff.slate],
     ...span(.168,.546,22,stuff.slate),[.556,stuff.shade]]
   limb(k,[side*rest.shoulder[0],rest.shoulder[1],rest.shoulder[2]],armLine(side),[0,0,-1],arm,16,sleeveRadius,armSkin(a))
   if(post)badge(k,side,post,.108,.158,.50)
   hand(k,side,skinPaint,work?1:0)
   // Doubled cloth behind the elbow, laid on the sleeve's own sections so
   // it creases with them, and a strapped cuff above the wrist.
   const D=new T.Vector3(...armLine(side)),u=new T.Vector3(),w=new T.Vector3(),o=[side*rest.shoulder[0],rest.shoulder[1],rest.shoulder[2]]
   across(D,new T.Vector3(0,0,-1),u,w)
   k.grid(8,5,(i,j,q)=>{
     const s=.168+.378*(i+4)/22,th=2*Math.PI*(10+j)/16,r=sleeveRadius(s,th)[0]+.0016+(i>0&&i<7&&j>0&&j<4?.0016:0)
     for(let m=0;m<3;m++)q[m]=o[m]+D.getComponent(m)*s+r*(u.getComponent(m)*Math.cos(th)+w.getComponent(m)*Math.sin(th))
   },{wrap:false,ink:()=>stuff.shade,weights:i=>armSkin(a)(.168+.378*(i+4)/22)})
   limb(k,o,armLine(side),[0,0,-1],[[.518,stuff.shade],[.518,stuff.shade],[.520,stuff.shade],[.546,stuff.shade],[.548,stuff.shade],[.548,stuff.shade]],16,
     s=>{const r=curve(sleeve,s,1)+(s===.518||s===.548?0:.0042);return [r,r]},armSkin(a))
   const leg=[...span(-.075,.34,13,stuff.slate),...span(.358,.49,8,stuff.slate),...span(.515,.775,13,stuff.slate)]
   limb(k,[side*rest.hip[0],rest.hip[1],rest.hip[2]],[0,-1,0],[0,0,-1],leg,18,trouserRadius,legSkin(l))
   // Bellows pocket on the outside of the thigh.
   k.skin([l,1]).use(stuff.slate).block(side*.176,.735,-.004,.018,.165,.118,.006)
   k.use(stuff.shade).block(side*.187,.803,-.004,.007,.036,.124,.0025)
   if(!work){
     // Doubled cloth over the knee, on the trouser's own sections, so it
     // bends with the leg of someone seated.
     k.grid(9,6,(i,j,q)=>{
       const s=.358+.132*i/8,th=2*Math.PI*(2+j)/18,g=.0016+(i>0&&i<8&&j>0&&j<5?.0016:0),[ra,rb]=trouserRadius(s,th)
       q[0]=side*rest.hip[0]-(ra+g)*Math.cos(th);q[1]=rest.hip[1]-s;q[2]=-(rb+g)*Math.sin(th)
     },{wrap:false,ink:()=>stuff.shade,weights:i=>legSkin(l)(.358+.132*i/8)})
     continue
   }
   k.grid(7,9,(i,j,q)=>{
     const s=.366+.128*i/6,t=j/8*2-1,u=i/3-1,th=Math.PI/2+t*.98,g=.0035+.0125*(1-u*u)*(1-t**4)
     const [ra,rb]=trouserRadius(s,th)
     // The leg line faces forward here, so right is to port.
     q[0]=side*rest.hip[0]-(ra+g)*Math.cos(th);q[1]=rest.hip[1]-s;q[2]=-(rb+g)*Math.sin(th)
   },{wrap:false,ink:(i,j)=>i>0&&i<6&&j>0&&j<8?stuff.rubber:stuff.pad,weights:i=>legSkin(l)(.366+.128*i/6)})
 }
 const ankle=side=>new T.Matrix4().makeTranslation(side*rest.hip[0],.078,0)
 bootPair(k,[[LEG[1]+3,1],[LEG[-1]+3,1]],[ankle(1),ankle(-1)])
 head(k,skinPaint,hairPaint,role)

 if(work){
   // Full-body harness: waist, shoulders, chest bridge and two leg loops,
   // with the sternal ring that takes a ladder lanyard.
   const belt=[[1.046,.001],[1.046,.0065],[1.046,.0065],[1.090,.0065],[1.090,.0065],[1.090,.001]]
   k.grid(belt.length,40,(i,j,q)=>torso(belt[i][0],2*Math.PI*j/40,belt[i][1],q),{ink:()=>stuff.webbing,weights:(i,j,x,y)=>trunkSkin(x,y)})
   k.use(stuff.amber)
   for(const flip of [r=>r,mirrored])webbing(k,flip([[1.075,62],[1.19,66],[1.32,62],[1.415,44],[1.462,8],[1.43,-32],[1.33,-62],[1.20,-78],[1.085,-64]]),.042,.0035,34)
   k.use(stuff.webbing);webbing(k,[[1.262,60],[1.258,90],[1.262,120]],.030,.0065,10)
   const waist=trunkSkin(.15,1.066),chest=trunkSkin(0,1.26)
   k.skin(chest).place(mount(1.258,90,.010)).use(stuff.gun).block(0,0,0,.050,.040,.009,.002)
   ringOf(k.use(stuff.steel),0,-.031,.006,.019,.0032)
   k.skin(waist).place(mount(1.068,90,.008)).use(stuff.steel).block(0,0,.002,.062,.046,.007,.002).use(stuff.gun).block(0,0,.006,.036,.022,.005,.0015)
   for(const side of [1,-1]){
     const l=LEG[side]
     limb(k,[side*rest.hip[0],rest.hip[1],0],[0,-1,0],[0,0,-1],[[.084,stuff.webbing],[.085,stuff.webbing],[.085,stuff.webbing],[.121,stuff.webbing],[.121,stuff.webbing],[.122,stuff.webbing]],
       24,s=>{const g=s===.084||s===.122?-.002:.005;return [curve(trouser,s,1)+g,curve(trouser,s,2)+g]},()=>[l,1])
   }
   // Three tools in a stitched pouch, each with its own shape of grip.
   k.skin(waist).place(mount(1.024,4,.008)).use(stuff.tan).block(0,-.030,.019,.096,.126,.036,.006).use(stuff.webbing).block(0,.026,.021,.100,.018,.040,.003)
   k.use(stuff.oxide).rod([-.028,.018,.018],[-.029,.100,.020],.0120,.0105,10).use(stuff.rubber).rod([.002,.018,.018],[.003,.088,.019],.0090,.0110,10)
   k.use(stuff.steel).block(.030,.052,.018,.013,.076,.007,.0015)
   k.place(mount(1.046,172,.008)).use(stuff.gun).block(0,0,.017,.060,.112,.030,.005).use(stuff.rubber).rod([.018,.054,.018],[.018,.142,.018],.0048,.0036,8)
   k.place(null)
 }else{
   // Two shoulder straps and a lap belt meet at one release, clear of the
   // thighs when the wearer is seated.
   k.use(stuff.webbing)
   for(const flip of [r=>r,mirrored]){
     webbing(k,flip([[1.122,83],[1.20,76],[1.32,66],[1.418,46],[1.463,10],[1.43,-30],[1.355,-58]]),.046,.0035,30)
     webbing(k,flip([[1.108,82],[1.066,62],[1.018,30],[.978,-8],[.962,-36]]),.046,.0060,18)
   }
   k.skin(trunkSkin(0,1.112)).place(mount(1.112,90,.010)).use(stuff.gun).block(0,0,.004,.064,.058,.014,.005)
   k.use(stuff.oxide).rod([0,0,.010],[0,0,.015],.0155,.0145,18)
   k.place(null)
 }
 return k.build(true)
}

// The wearer's own pressure suit, from the neck ring down. The helmet is not
// drawn because the eye is inside it. Number matches the rack.
export const tetherRing=[.228,.962,-.070]
export function pressureSuit(number){
 const k=stock(),shift=.030
 const rows=[...span(.806,.985,7,stuff.suit),...span(1.005,1.11,5,stuff.suit),...span(1.135,1.462,12,stuff.suit)]
 k.grid(rows.length+2,36,(i,j,q)=>{
   if(i&&i<=rows.length)torso(rows[i-1][0],2*Math.PI*j/36,shift,q)
   else{q[0]=0;q[1]=i?1.474:.776;q[2]=.014}
 },{ink:i=>i>rows.length-1?stuff.rubber:stuff.suit,weights:(i,j,x,y)=>trunkSkin(x,y)})
 const wide=(s,th)=>{const r=curve(sleeve,s,1)*1.10+.017+.0042*bell((s-.3)/.075)*Math.sin(175*s);return [r,r+.0015*Math.cos(2*th)]}
 const leg=(s,th)=>{const f=.0045*bell((s-.421)/.085)*Math.sin(150*s);return [curve(trouser,s,1)*1.10+.018+f,curve(trouser,s,2)*1.08+.019+f]}
 for(const side of [1,-1]){
   const a=ARM[side],l=LEG[side],o=[side*rest.shoulder[0],rest.shoulder[1],rest.shoulder[2]],h=[side*rest.hip[0],rest.hip[1],rest.hip[2]]
   limb(k,o,armLine(side),[0,0,-1],[...span(-.045,.03,5,stuff.patch),[.03,stuff.suit],...span(.05,.5,26,stuff.suit)],18,wide,armSkin(a))
   // Upper arm bearing and wrist disconnect, both machined rings.
   for(const [s0,s1,g] of [[.088,.108,.0045],[.496,.530,.0060]])
     limb(k,o,armLine(side),[0,0,-1],[[s0,stuff.cuff],[s0,stuff.cuff],[s0+.002,stuff.cuff],[s1-.002,stuff.cuff],[s1,stuff.cuff],[s1,stuff.cuff]],22,
       s=>{const e=s===s0||s===s1?0:g,[r]=wide(Math.min(s,.5),0);return [r+e,r+e]},armSkin(a))
   limb(k,o,armLine(side),[0,0,-1],[...span(.528,.575,3,stuff.glove),[.580,stuff.glove]],18,s=>[.0445-.16*(s-.528),.0455-.12*(s-.528)],()=>[a+4,1])
   hand(k,side,stuff.glove,2)
   limb(k,h,[0,-1,0],[0,0,-1],[...span(-.07,.34,13,stuff.suit),...span(.36,.5,8,stuff.suit),...span(.52,.77,10,stuff.suit)],20,leg,legSkin(l))
   // Quilted pads on the outside of each elbow and the front of each knee.
   const D=new T.Vector3(...armLine(side)),u=new T.Vector3(),w=new T.Vector3()
   across(D,new T.Vector3(0,0,-1),u,w)
   k.grid(9,9,(i,j,q)=>{
     const s=.232+.145*i/8,v=i/4-1,t=j/4-1,th=-Math.PI/2+t*.95,r=wide(s,th)[0]+.002+.010*(1-v**4)*(1-t**4)*(.82+.18*Math.abs(Math.sin(i*Math.PI/2)))
     for(let m=0;m<3;m++)q[m]=o[m]+D.getComponent(m)*s+r*(u.getComponent(m)*Math.cos(th)+w.getComponent(m)*Math.sin(th))
   },{wrap:false,ink:()=>stuff.patch,weights:i=>armSkin(a)(.232+.145*i/8)})
   k.grid(11,9,(i,j,q)=>{
     const s=.335+.18*i/10,v=i/5-1,t=j/4-1,th=Math.PI/2+t*.98,g=.002+.013*(1-v**4)*(1-t**4)*(.82+.18*Math.abs(Math.sin(i*Math.PI/2))),[ra,rb]=leg(s,th)
     q[0]=h[0]-(ra+g)*Math.cos(th);q[1]=h[1]-s;q[2]=-(rb+g)*Math.sin(th)
   },{wrap:false,ink:()=>stuff.patch,weights:i=>legSkin(l)(.335+.18*i/10)})
   k.use(stuff.webbing)
   const flip=side>0?r=>r:mirrored
   webbing(k,flip([[1.10,66],[1.20,64],[1.33,58],[1.415,40],[1.455,10],[1.42,-30],[1.32,-56],[1.16,-70]]),.044,shift+.004,30)
 }
 const ankle=side=>new T.Matrix4().makeTranslation(side*rest.hip[0],.078,0).scale(new T.Vector3(1.16,1.1,1.12))
 bootPair(k,[[LEG[1]+3,1],[LEG[-1]+3,1]],[ankle(1),ankle(-1)],false,stuff.suit)

 // Display and control module. Its upper face is the one the wearer reads.
 k.skin([CHEST,.8,SPINE,.2]).use(stuff.suit).block(0,1.272,-.192,.300,.205,.108,.016)
 k.use(stuff.corner).block(0,1.272,-.2455,.262,.165,.006,.002)
 k.label('chest',.045,1.318,-.2492,.150,.046,[-1,0,0])
 const digits=String(number).padStart(2,'0')
 for(let i=0;i<2;i++)k.label('s'+digits[i],-.052-.024*i,1.318,-.2495,.022,.030,[-1,0,0])
 k.use(stuff.patch).block(-.098,1.246,-.250,.042,.052,.010,.004)
 k.use(stuff.cuff).rod([.085,1.246,-.242],[.085,1.246,-.270],.0240,.0225,20).use(stuff.amber).rod([.085,1.246,-.264],[.085,1.246,-.276],.0185,.0175,18)
 for(const [x,ink] of [[-.095,stuff.cuff],[-.045,stuff.cuff],[.005,stuff.patch]])k.use(ink).rod([x,1.372,-.202],[x,1.388,-.202],.0130,.0115,14)
 k.use(stuff.corner).block(.082,1.376,-.194,.078,.006,.052,.002)
 // Supply hose from the module, over the port shoulder to the pack.
 k.skin([CHEST,1]).use(stuff.rubber).cord([[-.135,1.300,-.185],[-.172,1.305,-.196],[-.196,1.345,-.185],[-.190,1.412,-.118],[-.168,1.466,-.030],[-.150,1.470,.060],[-.142,1.430,.140]],.0115,10)
 k.use(stuff.suit).block(0,1.235,.245,.400,.520,.190,.030)
 // Waist ring, then the recovery tether's load ring on the starboard side.
 const belt=[[1.028,.000],[1.028,.008],[1.028,.008],[1.058,.008],[1.058,.008],[1.058,.000]]
 k.grid(belt.length,36,(i,j,q)=>torso(belt[i][0],2*Math.PI*j/36,shift+belt[i][1],q),{ink:()=>stuff.cuff,weights:(i,j,x,y)=>trunkSkin(x,y)})
 k.skin([PELVIS,1]).use(stuff.webbing).strap([[.196,1.020,-.058],[.212,1.000,-.064],[.222,.982,-.068]],[[1,.2,-.2],[1,.4,-.2],[1,.6,-.2]],.026,.004)
 ringOf(k.use(stuff.steel),.226,.966,-.070,.019,.0036)
 return k.build(true)
}

// ------------------------------------------------------------- Equipment
// Deck boots left at a closed berth or an empty suit bay. Their own strap
// holds the pair down under thrust.
export function stowedBoots(){
 const k=stock(),turned=side=>new T.Matrix4().makeRotationY(-side*.07).setPosition(side*.064,.078,0)
 bootPair(k,[undefined,undefined],[turned(1),turned(-1)],true)
 const P=[],N=[]
 for(let i=0;i<=20;i++){
   const t=i/10-1,lobe=Math.abs(Math.abs(t)-.43)/.43
   P.push([.150*t,Math.abs(t)>.98?.006:.014+.101*Math.sqrt(Math.max(0,1-lobe**2.4)),-.064]);N.push([.7*t,1,0])
 }
 k.use(stuff.amber).strap(P,N,.022,.0024)
 for(const side of [-1,1])k.use(stuff.steel).block(side*.152,.005,-.064,.020,.010,.034,.0025)
 k.use(stuff.gun).block(0,.021,-.064,.026,.012,.030,.003)
 return k.build()
}

// The tag hangs from the isolation paddle and the tool roll from the lower
// lip of the same D2 panel. Panel axes are right, up and out to the worker.
// With the test link withdrawn, its driver is out of its loop.
export function workTags(list){
 const k=stock(),lip=-.325
 for(const {matrix,number,requested,out} of list){
   k.place(matrix).use(stuff.amber)
   for(const s of [-1,1])k.cord([[0,-.053,.1400],[.011*s,-.037,.1388],[.016*s,-.017,.1325],[.013*s,.004,.1215]],.0011,5)
   k.use(stuff.paper).block(0,-.108,.1385,.064,.116,.0012,.0004)
   k.label('tag',0,-.108,.1394,.062,.114).label('head',0,-.0612,.1398,.058,.0165).label('D2-',-.0150,-.1355,.1398,.0215,.0140)
   for(let i=0;i<3;i++){const d=number.at(i-3);if(marks.has(d))k.label(d,.0010+.0098*i,-.1355,.1398,.0089,.0140)}
   if(requested)k.label('request',0,-.1137,.1400,.056,.0135)
   k.use(stuff.steel).rod([0,-.0535,.1382],[0,-.0535,.1404],.0036,.0036,10)

   k.use(stuff.tan).block(0,lip-.106,.074,.250,.148,.018,.005)
   for(const x of [-.088,.088])k.use(stuff.webbing).strap([[x,lip+.014,.058],[x,lip-.006,.078],[x,lip-.034,.0845],[x,lip-.060,.0850]],[[0,.5,1],[0,.35,1],[0,.05,1],[0,0,1]],.020,.0022)
   k.use(stuff.webbing).block(0,lip-.088,.0852,.252,.020,.0044,.0012)
   k.use(stuff.rubber).rod([-.032,lip-.150,.0900],[-.032,lip-.064,.0900],.0032,.0032,8).rod([-.032,lip-.070,.0905],[-.032,lip-.022,.0905],.0098,.0112,10)
   k.use(stuff.steel).rod([.020,lip-.150,.0895],[.020,lip-.034,.0895],.0028,.0028,8).rod([.020,lip-.034,.0880],[.020,lip-.032,.0915],.0145,.0145,16)
   k.use(stuff.gun).block(.070,lip-.076,.0905,.017,.086,.009,.0018)
   if(out){
     k.use(stuff.steel).rod([-.012,lip-.142,.0905],[.052,lip-.139,.0905],.0031,.0031,8)
     k.use(stuff.oxide).rod([-.092,lip-.146,.0935],[-.012,lip-.142,.0935],.0120,.0100,10)
     k.use(stuff.webbing).cord([[-.092,lip-.146,.0935],[-.116,lip-.130,.0980],[-.112,lip-.098,.0960],[-.084,lip-.084,.0890]],.0012,5)
   }else{
     k.use(stuff.steel).rod([-.084,lip-.150,.0900],[-.084,lip-.064,.0900],.0031,.0031,8)
     k.use(stuff.oxide).rod([-.084,lip-.070,.0910],[-.084,lip-.010,.0910],.0100,.0120,10)
   }
 }
 return k.place(null).build()
}

// A webbing sling with the two 228 × 148 mm sealed boxes left after the
// first batch. Match the 42.5 mm stack pitch of the boxes under the ovens.
export function mealCarrier(){
 const k=stock()
 k.use(stuff.rubber).block(0,.004,0,.235,.008,.155,.003)
 for(const h of [.023,.0655]){
   k.use(stuff.shell).block(0,h,0,.220,.030,.140,.007)
   k.use(stuff.oxide).block(0,h+.0185,0,.228,.009,.148,.004)
   k.use(stuff.ivory).block(0,h+.0235,0,.150,.003,.084,.001)
   for(const x of [-.060,.060])for(const d of [-1,1])
     k.use(stuff.steel).block(x,h+.008,d*.074,.024,.026,.005,.002)
 }
 for(const x of [-.091,.091]){
   k.use(stuff.webbing).strap([[x,.003,-.077],[x,.085,-.077],[x,.095,-.064],[x,.095,.064],[x,.085,.077],[x,.003,.077]],
     [[0,0,-1],[0,0,-1],[0,1,0],[0,1,0],[0,0,1],[0,0,1]],.021,.003)
   k.use(stuff.gun).block(x,.100,0,.025,.008,.028,.003)
 }
 k.use(stuff.tan).strap([[-.091,.104,0],[-.073,.145,0],[-.055,.153,0],[.055,.153,0],[.073,.145,0],[.091,.104,0]],
   [[-1,.4,0],[-.7,.7,0],[0,1,0],[0,1,0],[.7,.7,0],[1,.4,0]],.022,.004)
 return k.build()
}

// Origin at the hook, .59 x .82 x .418 m hanging on end. The test weight
// registers on both sill rails and never carries the D8 stores number.
export function repairCase(test=false){
 const k=stock()
 k.use(stuff.hull).block(0,-.447,0,.556,.690,.394,.014)
 for(const z of [-1,1])for(const x of [-.245,-.082,.082,.245])k.block(x,-.447,z*.1985,.034,.560,.009,.0035)
 for(const x of [-1,1])for(const z of [-.105,0,.105])k.block(x*.2795,-.447,z,.009,.560,.030,.0035)
 // Lid rim and base rim stand proud. The gasket sits back beneath the lid.
 k.use(stuff.corner).block(0,-.100,0,.590,.056,.418,.008).block(0,-.790,0,.590,.052,.418,.008)
 k.use(stuff.rubber).block(0,-.138,0,.566,.010,.402,.002)
 for(const x of [-1,1])for(const z of [-1,1]){
   k.use(stuff.corner).block(x*.262,-.745,z*.176,.062,.062,.062,.010).block(x*.262,-.166,z*.176,.062,.050,.062,.010)
   const foot=x*(test?.06:.235)
   k.use(stuff.rubber).rod([foot,-.812,z*.155],[foot,-.820,z*.155],.020,.018,14)
 }
 // Two slings pass under the case and come up to one shackle.
 k.use(stuff.amber)
 for(const x of [-.19,.19]){
   for(const z of [-1,1])k.block(x,-.445,z*.2055,.041,.660,.0030,.0008)
   k.block(x,-.8165,0,.041,.0030,.410,.0008)
   for(const z of [-1,1]){
     k.strap([[x,-.118,z*.2050],[x*.98,-.074,z*.190],[x*.72,-.052,z*.120],[x*.22,-.018,z*.026]],[[0,.1,z],[0,.7,z],[0,1,.3*z],[0,1,.3*z]],.036,.0032)
   }
 }
 for(const x of [-.19,.19])for(const z of [-1,1]){
   // Draw latch: keeper, folded lever and a hinge the thumb can find.
   k.use(stuff.gun).block(x,-.158,z*.2045,.061,.060,.0060,.002)
   k.use(stuff.steel).block(x,-.168,z*.2070,.040,.044,.0036,.0012).rod([x-.024,-.144,z*.2065],[x+.024,-.144,z*.2065],.0025,.0025,8)
 }
 // Lifting bar with 47 mm clear of the lid for gloved fingers.
 k.use(stuff.steel).rod([-.205,-.0135,0],[.205,-.0135,0],.0115,.0115,14)
 for(const x of [-.205,.205])k.use(stuff.gun).block(x,-.040,0,.022,.076,.044,.004)
 k.use(stuff.steel).rod([0,-.030,0],[0,-.004,0],.0165,.0120,14)
 k.use(stuff.gun).rod([.235,-.300,.195],[.235,-.300,.2065],.0110,.0100,14)
 for(const z of [-1,1]){
   if(test)k.label('test',0,-.335,z*.2073,.248,.124,[z,0,0])
   else k.label('serial',0,-.335,z*.2073,.248,.124,[z,0,0]).label('stores',0,-.470,z*.2073,.190,.053,[z,0,0])
   k.label('up',z*.222,-.640,z*.2073,.044,.058,[z,0,0])
 }
 return k.build()
}

// ---------------------------------------------------------------- Motion
// Every bone matrix carries the rest pose to the present one, in the
// figure's own metres. Limbs solve from a hand or foot that is already in
// contact, so a grip stays on its rung while the body moves past it.
const euler=new T.Euler(),turned=new T.Matrix4(),HIPS=[0,.918,0]
function hinge(out,parent,pivot,x,y,z,to=pivot){
 const m=turned.makeRotationFromEuler(euler.set(x,y,z,'YXZ')).elements,a=pivot[0],b=pivot[1],c=pivot[2]
 m[12]=to[0]-m[0]*a-m[4]*b-m[8]*c
 m[13]=to[1]-m[1]*a-m[5]*b-m[9]*c
 m[14]=to[2]-m[2]*a-m[6]*b-m[10]*c
 if(parent)out.multiplyMatrices(parent,turned)
 else out.copy(turned)
}
// Frame with y along the bone and x against the hinge axis.
function aim(out,o,y,h,inverse){
 const d=h.dot(y)
 let hx=h.x-d*y.x,hy=h.y-d*y.y,hz=h.z-d*y.z
 const l=Math.hypot(hx,hy,hz)||1
 hx/=l;hy/=l;hz/=l
 out.set(-hx,y.x,y.y*hz-y.z*hy,o.x, -hy,y.y,y.z*hx-y.x*hz,o.y, -hz,y.z,y.x*hy-y.y*hx,o.z, 0,0,0,1)
 if(inverse)out.multiply(inverse)
}
const A=new T.Vector3(),J=new T.Vector3(),E=new T.Vector3(),D1=new T.Vector3(),D2=new T.Vector3(),DM=new T.Vector3(),HA=new T.Vector3(),HB=new T.Vector3()
// Two-bone reach. Leaves the joint in J, the end in E and the directions in
// D1 and D2. Targets out of range are met along the same line.
function solve(from,target,l1,l2,hint){
 D1.subVectors(target,from)
 const wanted=D1.length()||1e-6,l=Math.min((l1+l2)*.9985,Math.max(Math.abs(l1-l2)+.02,wanted))
 D1.divideScalar(wanted)
 E.copy(from).addScaledVector(D1,l)
 HA.crossVectors(D1,hint)
 if(HA.lengthSq()<1e-8)HA.set(1,0,0)
 HA.normalize()
 // Towards the hint, across the line of reach.
 HB.crossVectors(HA,D1)
 const a=(l1*l1-l2*l2+l*l)/(2*l),h=Math.sqrt(Math.max(0,l1*l1-a*a))
 J.copy(from).addScaledVector(D1,a).addScaledVector(HB,h)
 D1.subVectors(J,from).divideScalar(l1)
 D2.subVectors(E,J).divideScalar(l2)
 DM.addVectors(D1,D2).normalize()
}
const home={}
for(const side of [1,-1]){
 const s=new T.Vector3(side*rest.shoulder[0],rest.shoulder[1],rest.shoulder[2]),d=new T.Vector3(...armLine(side)).normalize()
 const h=new T.Vector3().crossVectors(d,new T.Vector3(0,0,1)),elbow=s.clone().addScaledVector(d,reach.upper),wrist=elbow.clone().addScaledVector(d,reach.fore)
 const inverse=(o,y,w)=>{const m=new T.Matrix4();aim(m,o,y,w);return m.invert()}
 const hip=new T.Vector3(side*rest.hip[0],rest.hip[1],rest.hip[2]),down=new T.Vector3(0,-1,0),right=new T.Vector3(1,0,0)
 const knee=hip.clone().addScaledVector(down,reach.thigh),ankle=knee.clone().addScaledVector(down,reach.shin)
 const palm=new T.Vector3(-.788*side,-.6157,0),thumb=new T.Vector3(0,0,-1),on=(a,b,c)=>wrist.clone().addScaledVector(d,a).addScaledVector(thumb,b).addScaledVector(palm,c).toArray()
 home[side]={shoulder:s,hip,line:d,arm:inverse(s,d,h),fore:inverse(elbow,d,h),hand:inverse(wrist,d,h),
   thigh:inverse(hip,down,right),shin:inverse(knee,down,right),foot:inverse(ankle,new T.Vector3(0,1,0),right),
   knuckle:on(.088,0,0),joint:on(.120,0,0),thumb:on(.026,.026,.006)}
}
const axis=new T.Vector3()
function swing(out,parent,pivot,about,angle){
 const m=turned.makeRotationAxis(about,angle).elements,a=pivot[0],b=pivot[1],c=pivot[2]
 m[12]=a-m[0]*a-m[4]*b-m[8]*c
 m[13]=b-m[1]*a-m[5]*b-m[9]*c
 m[14]=c-m[2]*a-m[6]*b-m[10]*c
 out.multiplyMatrices(parent,turned)
}

// Eye of the standing figure. Used to fit a person to a recorded viewpoint.
export const eyeAt=[0,1.638,-.078]
export class Figure{
 constructor(geometry,material,size=1){
   this.size=size
   const bones=Array.from({length:BONES},()=>new T.Bone())
   this.frames=bones.map(b=>b.matrixWorld)
   const mesh=this.mesh=new T.SkinnedMesh(geometry,material)
   // Bones are held in the mesh's own frame. Moving the mesh moves the person.
   mesh.bindMode='detached'
   mesh.bind(new T.Skeleton(bones,bones.map(()=>new T.Matrix4())),new T.Matrix4())
   mesh.boundingSphere=new T.Sphere(new T.Vector3(0,.9,0),1.4)
   mesh.scale.setScalar(size)
   mesh.receiveShadow=true
   mesh.visible=false
   mesh.raycast=()=>{}
   // Pitch is forward, in radians. Yaw is to port.
   this.pelvis=[0,.918,0]
   this.lean=this.twist=this.spine=this.chest=this.turn=this.nod=this.look=0
   const limbs=make=>({1:make(1),'-1':make(-1)})
   this.arm=limbs(side=>({wrist:new T.Vector3(.25*side,.86,-.05),along:new T.Vector3(0,-1,-.1),palm:new T.Vector3(-side,0,0),
     elbow:new T.Vector3(.25*side,0,1),curl:.35,tip:.4,thumb:.2,shrug:0}))
   this.leg=limbs(side=>({ankle:new T.Vector3(.1*side,.078,0),toe:new T.Vector3(.12*side,0,-1),up:new T.Vector3(0,1,0),knee:new T.Vector3(.12*side,0,-1)}))
 }
 // Runs every drawn frame. All scratch values belong to the module.
 pose(){
   const M=this.frames
   hinge(M[PELVIS],null,HIPS,-this.lean,this.twist,0,this.pelvis)
   hinge(M[SPINE],M[PELVIS],rest.spine,-this.spine,this.turn*.4,0)
   hinge(M[CHEST],M[SPINE],rest.chest,-this.chest,this.turn*.6,0)
   hinge(M[NECK],M[CHEST],rest.neck,-this.nod*.4,this.look*.4,0)
   hinge(M[HEAD],M[NECK],rest.head,-this.nod*.6,this.look*.6,0)
   for(let side=1;side>-2;side-=2){
     const a=this.arm[side],l=this.leg[side],b=ARM[side],g=LEG[side],r=home[side]
     const collar=M[b].copy(M[CHEST]),up=collar.elements
     for(let i=0;i<3;i++)up[12+i]+=a.shrug*up[4+i]
     A.copy(r.shoulder).applyMatrix4(collar)
     solve(A,a.wrist,reach.upper,reach.fore,a.elbow)
     aim(M[b+1],A,D1,HA,r.arm);aim(M[b+2],J,DM,HA,r.fore);aim(M[b+3],J,D2,HA,r.fore)
     // The wrist turns with the palm. The forearm shares half of it.
     axis.copy(a.along).normalize()
     HB.copy(a.palm).multiplyScalar(side)
     aim(M[b+5],E,axis,HB,r.hand)
     HB.addScaledVector(D2,-HB.dot(D2))
     if(HB.lengthSq()>1e-6)HB.normalize()
     HB.add(HA)
     aim(M[b+4],J,D2,HB.lengthSq()>.02?HB:HA,r.fore)
     hinge(M[b+6],M[b+5],r.knuckle,0,0,-side*a.curl)
     hinge(M[b+7],M[b+6],r.joint,0,0,-side*a.tip)
     swing(M[b+8],M[b+5],r.thumb,r.line,-side*a.thumb)

     A.copy(r.hip).applyMatrix4(M[PELVIS])
     solve(A,l.ankle,reach.thigh,reach.shin,l.knee)
     aim(M[g],A,D1,HA,r.thigh);aim(M[g+1],J,DM,HA,r.shin);aim(M[g+2],J,D2,HA,r.shin)
     axis.copy(l.up).normalize()
     HB.crossVectors(l.toe,axis)
     aim(M[g+3],E,axis,HB,r.foot)
   }
 }
 // Where a point of the standing body is now, in the figure's own frame.
 follow(bone,out){return out.applyMatrix4(this.frames[bone])}
}
export const parts={PELVIS,CHEST,HEAD,ARM,LEG}
