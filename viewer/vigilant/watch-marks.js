// What this watch has left on the ship. Every mark outside either repeats a
// live SCS value or records work the watch has really done. Nothing here
// writes to state, takes a click, lights the hull or appears on the feeds.
//
//   const marks=makeWatchMarks(scene,spec)   once, after the hull is added
//   marks.update(state,clock,cut)            each frame, clock in seconds
//   marks.dispose()
import * as T from 'three'
import {smooth} from './systems.js'
import {serviceBays,surveyTags,makeYardTags} from './yard-tags.js'
import {makeArrival} from './arrival.js'

const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const ramp=(a,b,x)=>smooth((x-a)/(b-a))

// One seeded, tiling field for the film, the slab and the drifting grit.
function grain(){
 const n=128,data=new Uint8Array(n*n*4)
 const hash=(x,y,s)=>{
   let h=Math.imul(x+s*57,374761393)^Math.imul(y+s*131,668265263)
   h=Math.imul(h^h>>>13,1274126177)
   return ((h^h>>>16)>>>0)/4294967295
 }
 const field=(u,v,period,seed)=>{
   const x=u*period,y=v*period,i=Math.floor(x),j=Math.floor(y),a=smooth(x-i),b=smooth(y-j)
   const at=(p,q)=>hash(p%period,q%period,seed)
   return (at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const u=x/n,v=y/n,k=(y*n+x)*4
   const broad=.52*field(u,v,4,1)+.30*field(u,v,8,2)+.18*field(u,v,16,3)
   const fine=.5*field(u,v,16,4)+.3*field(u,v,32,5)+.2*field(u,v,64,6)
   data[k]=255*clamp(.5+1.5*(broad-.5),0,1)
   data[k+1]=255*clamp(.5+1.5*(fine-.5),0,1)
   data[k+2]=255*field(u,v,64,7)
   data[k+3]=255
 }
 const map=new T.DataTexture(data,n,n,T.RGBAFormat)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
 map.generateMipmaps=true
 map.anisotropy=4
 map.needsUpdate=true
 return map
}

// ---------------------------------------------------------------------------
// Wear zones. Each is a small box around a cause, with an exposure for any
// point and normal inside it. Dimensions are from ship.json, services.py,
// ground_kit.py, lower.py and the two emitter slots in drive-effects.js.
const GRIT=0,SURVEY=1,RESIDUE=2,HEAT=3,CLAMP=4
function wearZones(spec){
 const zones=[]
 const zone=(kind,box,amount,extra)=>{
   const z={kind,box,amount,pitch:.2,position:[],normal:[],wear:[],index:[],...extra}
   zones.push(z)
   return z
 }
 // Six shoes. Grit packs the sole and its edge, lies on the plate near the
 // rim and thins out up the last sleeve. Stowed coordinates.
 zone(GRIT,[-23,-4.27,0,23,-3.42,96],(x,y,z,nx,ny)=>{
   let off=0,s=0,best=Infinity
   for(const [u,w] of spec.feet)if(Math.abs(z-w)<best){best=Math.abs(z-w);off=u;s=w}
   const edge=Math.max(Math.abs(Math.abs(x)-off)/1.05,Math.abs(z-s)/1.4),h=y+4.2
   if(edge>1.12)return 0
   if(h>.28)return .58*(1-ramp(.28,.72,h))
   if(ny<-.4)return .46
   if(ny>.4)return .42+.5*ramp(.62,1,edge)
   return 1-.62*clamp(h/.2,0,1)
 },{foot:true,stroke:-4.8,pitch:.5})

 // Dust meets leading faces first. Keep it to returns that stand proud of
 // the keel: the well rims, the collector lips and two lower pedestals.
 const leading=(ny,nz)=>Math.min(1,ramp(.22,.86,-nz)+.34*ramp(.5,.95,-ny))
 for(const d of [-1,1]){
   for(const [off,s] of spec.feet)
     zone(SURVEY,[d*off-1.24,-4.2,s-1.62,d*off+1.24,s>70?-3.08:-3.8,s-1.36],(x,y,z,nx,ny,nz)=>leading(ny,nz))
 }
 for(const f of spec.hull)if(/^(B4|R2)[PS]$/.test(f.id)){
   const [x,,z]=f.seat,r=f.kind==='rail'?3.2:2.75
   zone(SURVEY,[x-r,-4.76,z-r,x+r,f.root[1]-.02,z-.3*r],(px,py,pz,nx,ny,nz)=>{
     const q=Math.hypot(px-x,pz-z)
     return q<1.2||q>r?0:ramp(.25,.85,-nz)*ramp(.3,.8,(z-pz)/r)
   })
 }
 for(const f of spec.hull)if(f.kind==='scoop'){
   const [x,y,z]=f.p,lips=[x-1.02,y-.4,z-.2,x+1.02,y+.4,z+.42]
   zone(SURVEY,lips,(px,py,pz,nx,ny,nz)=>.8*leading(ny,nz))
   // Tar condenses around the 1.72 by 0.48 m mouth, heaviest on the lower
   // lip, and is drawn aft along the underside.
   zone(RESIDUE,lips,(px,py,pz,nx,ny,nz)=>{
     const q=Math.hypot(Math.max(0,Math.abs(px-x)-.86),Math.max(0,Math.abs(py-y)-.24))
     return (1-ramp(.02,.17,q))*(.5+.5*ramp(.1,.9,-nz))*(py<y?1:.7)
   },{pitch:.1})
   zone(RESIDUE,[x-1,y-.75,z-.07,x+1,y-.08,z+3],(px,py,pz,nx,ny)=>
     .85*Math.exp((z-pz)/1.1)*ramp(.25,.8,-ny)*(1-ramp(.55,1,Math.abs(px-x))))
 }
 // Temper colour around both slots of each torch.
 for(const f of spec.hull)if(f.kind==='torch'){
   const [x,y,z]=f.exit
   zone(HEAT,[x-2.7,y-1.25,z-.85,x+2.7,y+1.25,z+.45],(px,py,pz)=>{
     const q=Math.hypot(Math.max(0,Math.abs(px-x)-1.95),Math.max(0,Math.abs(Math.abs(py-y)-.28)-.135))
     return (1-ramp(0,.48,q))*(.45+.55*ramp(z-.85,z-.15,pz))
   },{pitch:.16})
 }
 return zones
}

// Lay film on the real skin. Long faces are split so that a soft margin
// does not need a hull vertex. Sibling triangles share their endpoints.
// Save the exposure and mesh index alongside [x, y, z, nx, ny, nz] while
// each endpoint is in use, then reuse the scratch space for the next face.
function amount(zone,v){
 if(v[6]<0){
   const b=zone.box,edge=.01
   v[6]=v[0]<b[0]-edge||v[0]>b[3]+edge||v[1]<b[1]-edge||v[1]>b[4]+edge||
     v[2]<b[2]-edge||v[2]>b[5]+edge?0:clamp(zone.amount(v[0],v[1],v[2],v[3],v[4],v[5]),0,1)
 }
 return v[6]
}
function emit(zone,v){
 if(v[7]<0){
   v[7]=zone.position.length/3
   zone.position.push(v[0],v[1],v[2])
   zone.normal.push(v[3],v[4],v[5])
   zone.wear.push(v[6],zone.kind)
 }
 zone.index.push(v[7])
}
function midpoint(m,p,q){
 for(let i=0;i<6;i++)m[i]=(p[i]+q[i])/2
 m[6]=m[7]=-1
}
const span=(p,q)=>(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2
function lay(zone,a,b,c,stack,depth=0){
 const [x0,y0,z0,x1,y1,z1]=zone.box
 if(Math.max(a[0],b[0],c[0])<x0||Math.min(a[0],b[0],c[0])>x1||Math.max(a[1],b[1],c[1])<y0||
    Math.min(a[1],b[1],c[1])>y1||Math.max(a[2],b[2],c[2])<z0||Math.min(a[2],b[2],c[2])>z1)return
 const ab=span(a,b),bc=span(b,c),ca=span(c,a),long=Math.max(ab,bc,ca)
 if(long>zone.pitch**2&&depth<16){
   const m=stack[depth]
   if(long===ab){midpoint(m,a,b);lay(zone,a,m,c,stack,depth+1);lay(zone,m,b,c,stack,depth+1)}
   else if(long===bc){midpoint(m,b,c);lay(zone,a,b,m,stack,depth+1);lay(zone,a,m,c,stack,depth+1)}
   else{midpoint(m,c,a);lay(zone,a,b,m,stack,depth+1);lay(zone,m,b,c,stack,depth+1)}
   return
 }
 if(Math.max(amount(zone,a),amount(zone,b),amount(zone,c))<.03)return
 emit(zone,a);emit(zone,b);emit(zone,c)
}

// The build measures plate seats against the original armour. The runtime
// needs only the film on the weathered parts. Both paths share the same
// station bins and the unmodified export in its stowed pose.
function survey(hull,spec,bays,zones){
 const sole=zones.find(z=>z.foot),rows=Array.from({length:100},()=>[])
 for(const item of [...bays,...zones])if(!item.foot)
   for(let i=Math.max(0,Math.floor(item.box[2]));i<=Math.min(99,Math.floor(item.box[5]));i++)rows[i].push(item)
 const at=new Float64Array(9),n=new Float64Array(9),cross=new Float64Array(3)
 let x0=0,y0=0,z0=0,x1=0,y1=0,z1=0
 const clear=b=>x0>b[3]||x1<b[0]||y0>b[4]||y1<b[1]||z0>b[5]||z1<b[2]
 // Returns twice the area, which is all a threshold needs.
 function measure(){
   const ux=at[3]-at[0],uy=at[4]-at[1],uz=at[5]-at[2],vx=at[6]-at[0],vy=at[7]-at[1],vz=at[8]-at[2]
   cross[0]=uy*vz-uz*vy;cross[1]=uz*vx-ux*vz;cross[2]=ux*vy-uy*vx
   return Math.hypot(cross[0],cross[1],cross[2])
 }
 function normals(q,index,i,e){
   for(let k=0;k<3;k++){
     const j=index?index.getX(i+k):i+k,x=q.getX(j),y=q.getY(j),z=q.getZ(j)
     n[k*3]=e[0]*x+e[4]*y+e[8]*z
     n[k*3+1]=e[1]*x+e[5]*y+e[9]*z
     n[k*3+2]=e[2]*x+e[6]*y+e[10]*z
   }
 }
 // Keep a surface that is large enough to matter to a plate. Bearing parts
 // hidden inside a pedestal are skipped.
 function keep(bay,set,least){
   if(measure()<least)return
   if(bay.core&&Math.max(Math.hypot(at[0]-bay.x,at[2]-bay.z),Math.hypot(at[3]-bay.x,at[5]-bay.z),Math.hypot(at[6]-bay.x,at[8]-bay.z))<bay.core)return
   // Mirrored parts can be wound either way. The exported normal decides.
   const facing=cross[0]*(n[0]+n[3]+n[6])+cross[1]*(n[1]+n[4]+n[7])+cross[2]*(n[2]+n[5]+n[8])
   const a=facing<0?6:3,b=9-a
   set.tri.push(at[0],at[1],at[2],at[a],at[a+1],at[a+2],at[b],at[b+1],at[b+2])
   set.box.push(x0,y0,z0,x1,y1,z1)
 }
 const stack=Array.from({length:19},()=>new Float64Array(8))
 function film(zone){
   for(let i=0;i<3;i++){
     const v=stack[16+i],k=3*i
     v[0]=at[k];v[1]=at[k+1];v[2]=at[k+2]
     v[3]=n[k];v[4]=n[k+1];v[5]=n[k+2]
     v[6]=v[7]=-1
   }
   lay(zone,stack[16],stack[17],stack[18],stack)
 }
 hull.updateMatrixWorld(true)
 let serial=0
 for(const part of hull.children){
   const tag=spec.groups[part.name]
   if(!tag||tag.layer==='inside')continue
   const travel=tag.gate==='gear'&&tag.move?.length===1&&!tag.move[0][8]?tag.move[0][3]:0
   const foot=!!sole&&travel<-4.7,mount=tag.mount
   if(tag.gate&&!mount&&!foot||!bays.length&&mount)continue
   if(foot)sole.stroke=travel
   part.traverse(mesh=>{
     const {position:p,normal:q}=mesh.geometry?.attributes||{}
     if(!mesh.isMesh||!p||!q)return
     // Lamps stay clean. A film over a light would misreport it.
     const lit=!!mesh.material.emissive?.getHex(),index=mesh.geometry.index
     if(!bays.length&&lit)return
     const e=mesh.matrixWorld.elements,count=index?index.count:p.count
     for(let i=0;i+2<count;i+=3){
       for(let k=0;k<3;k++){
         const j=index?index.getX(i+k):i+k,x=p.getX(j),y=p.getY(j),z=p.getZ(j)
         at[k*3]=e[0]*x+e[4]*y+e[8]*z+e[12]
         at[k*3+1]=e[1]*x+e[5]*y+e[9]*z+e[13]
         at[k*3+2]=e[2]*x+e[6]*y+e[10]*z+e[14]
       }
       x0=Math.min(at[0],at[3],at[6]);x1=Math.max(at[0],at[3],at[6])
       y0=Math.min(at[1],at[4],at[7]);y1=Math.max(at[1],at[4],at[7])
       z0=Math.min(at[2],at[5],at[8]);z1=Math.max(at[2],at[5],at[8])
       if(foot){
         if(lit||clear(sole.box)||measure()<1.5e-4)continue
         normals(q,index,i,e)
         film(sole)
         continue
       }
       serial++
       let ready=false
       const end=Math.min(99,Math.floor(z1))
       for(let r=Math.max(0,Math.floor(z0));r<=end;r++){
         const row=rows[r]
         for(let k=0;k<row.length;k++){
           const item=row[k]
           // A long plate is listed in several bins.
           if(item.seen===serial)continue
           item.seen=serial
           if(mount&&item.mount!==mount||clear(item.box))continue
           if(!ready){ready=true;normals(q,index,i,e)}
           if(item.fixed)keep(item,mount?item.moving:item.fixed,mount?8e-3:2e-4)
           else if(!lit)film(item)
         }
       }
     }
   })
 }
}

// The collar faces are turned rings with published radii. Mark the metal
// land beside the gasket and eight short clamp bites on the load ring.
function clampMarks(spec){
 const {x,s,z}=spec.collar,zone={kind:CLAMP,position:[],normal:[],wear:[],index:[]}
 const arc=(r0,r1,y,from,span,steps,amount)=>{
   for(let i=0;i<steps;i++){
     const a=from+i/steps*span,b=from+(i+1)/steps*span
     const at=(r,t)=>[x+r*Math.cos(t),y,s+r*Math.sin(t)]
     for(const p of [at(r0,a),at(r1,a),at(r1,b),at(r0,a),at(r1,b),at(r0,b)]){
       zone.index.push(zone.index.length)
       zone.position.push(...p);zone.normal.push(0,-1,0);zone.wear.push(amount,CLAMP)
     }
   }
 }
 arc(.829,.852,z+.0008,0,2*Math.PI,80,.86)
 // The station's eight guide posts sit every 45 degrees.
 for(let i=0;i<8;i++)arc(1.0755,1.0925,z+.0414,i*Math.PI/4-.075,.15,5,1)
 return zone
}

const filmVertex=`#include <begin_vertex>
     vWear=vec3(wear,wearLevel[int(wear.y+.5)]);
     vWearAt=position;vWearN=normal;`
const filmColour=`#include <color_fragment>
     float wearKind=floor(vWear.y+.5);
     vec3 wearN=abs(vWearN);
     vec2 wearUv=wearN.y>max(wearN.x,wearN.z)?vWearAt.xz:wearN.x>wearN.z?vWearAt.zy:vWearAt.xy;
     vec4 wearBroad=texture2D(wearNoise,wearUv*.83);
     vec4 wearFine=texture2D(wearNoise,wearUv*vec2(4.7,5.3)+.31);
     // Exposed points fill first. More work spreads the edge, and a level of
     // zero leaves the livery untouched.
     float wearCover=vWear.x+.5*(wearBroad.r-.5)+.34*(wearFine.g-.5);
     float wearFilm=smoothstep(1.02-vWear.z,1.5-vWear.z,wearCover)*smoothstep(0.,.06,vWear.z)*min(1.,vWear.x*5.);
     vec3 wearTint=vec3(.300,.268,.232);
     float wearCap=.72;
     if(wearKind>3.5){wearTint=vec3(.70,.72,.73);wearCap=.6;}
     else if(wearKind>2.5){
       // Hottest at the slot. Blue gives way to bronze, then straw.
       wearTint=mix(vec3(.50,.35,.13),mix(vec3(.25,.12,.17),vec3(.10,.17,.30),smoothstep(.62,.93,vWear.x)),smoothstep(.2,.56,vWear.x));
       wearCap=.42;
     }
     else if(wearKind>1.5){wearTint=mix(vec3(.050,.028,.013),vec3(.160,.085,.030),wearFine.r);wearCap=.66;}
     else if(wearKind>.5){wearTint=vec3(.39,.205,.10);wearCap=.62;}
     diffuseColor=vec4(wearTint*(.82+.36*wearFine.g),wearFilm*wearCap);
     if(diffuseColor.a<.004)discard;`

function wearFilm(levels,grit){
 const material=new T.MeshStandardMaterial({name:'Watch film',roughness:1,metalness:0,transparent:true,depthWrite:false,
   side:T.DoubleSide,forceSinglePass:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
 material.customProgramCacheKey=()=>'vigilant-watch-film'
 material.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,{wearLevel:levels,wearNoise:{value:grit}})
   shader.vertexShader='attribute vec2 wear;\nuniform float wearLevel[5];\nvarying vec3 vWear,vWearAt,vWearN;\n'+
     shader.vertexShader.replace('#include <begin_vertex>',filmVertex)
   shader.fragmentShader='uniform sampler2D wearNoise;\nvarying vec3 vWear,vWearAt,vWearN;\n'+shader.fragmentShader
     .replace('#include <color_fragment>',filmColour)
     .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n     roughnessFactor=wearKind>3.5?.27:wearKind>2.5?.36:wearKind>1.5?.46:1.;')
     .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n     metalnessFactor=wearKind>3.5?.88:wearKind>2.5?.72:0.;')
 }
 function mesh(name,zones){
   const join=key=>{
     const size=zones.reduce((n,z)=>n+z[key].length,0),out=new Float32Array(size)
     let k=0
     for(const z of zones){out.set(z[key],k);k+=z[key].length}
     return out
   }
   const geometry=new T.BufferGeometry()
   geometry.setAttribute('position',new T.BufferAttribute(join('position'),3))
   geometry.setAttribute('normal',new T.BufferAttribute(join('normal'),3))
   geometry.setAttribute('wear',new T.BufferAttribute(join('wear'),2))
   const indices=new Uint32Array(zones.reduce((n,z)=>n+z.index.length,0))
   let k=0,base=0
   for(const z of zones){
     for(let j=0;j<z.index.length;j++)indices[k++]=base+z.index[j]
     base+=z.position.length/3
   }
   geometry.setIndex(new T.BufferAttribute(indices,1))
   const film=new T.Mesh(geometry,material)
   film.name=name
   film.raycast=()=>{}
   film.receiveShadow=true
   film.visible=false
   return film
 }
 return {material,mesh}
}

// ---------------------------------------------------------------------------
// The ledger of this watch. A level only rises, and only while its cause is
// true. Reloading starts a new watch, as it does for stores and tags.
function ledger(){
 const levels={value:new Float32Array(5)}
 let captures=0,seated=false
 function record(state,dt){
   const v=levels.value,os=state.os,env=state.environment
   // Weight on all six shoes.
   if(state.landed&&!state.landing&&state.pose.gear===1)v[GRIT]=Math.min(.86,v[GRIT]+.3*dt)
   if(env==='rocky'&&!state.landed)v[SURVEY]+=(.88-v[SURVEY])*(1-Math.exp(-dt/55))
   // Kilograms actually processed, then metres per second actually burned.
   if(os){
     v[RESIDUE]=Math.max(v[RESIDUE],.92*(1-Math.exp(-(os.processed||0)/70)))
     v[HEAT]=Math.max(v[HEAT],.9*(1-Math.exp(-(os.drive?.deltaV||0)/900)))
   }
   const home=env==='dock'&&state.pose.station===1
   if(home&&!seated){captures++;v[CLAMP]=Math.min(1,.52+.16*captures)}
   seated=home
 }
 return {levels,record}
}

export function measureYard(hull,spec){
 const bays=serviceBays(spec)
 survey(hull,spec,bays,[])
 return surveyTags(bays)
}

const placements=typeof __VIGILANT_YARD_TAGS__==='undefined'?undefined:__VIGILANT_YARD_TAGS__
export function makeWatchMarks(scene,spec,plan=placements){
 const root=new T.Group(),grit=grain(),log=ledger()
 root.name='Watch marks'
 root.visible=false
 const zones=wearZones(spec)
 const hull=scene.children.find(o=>o.children.some(c=>spec.groups[c.name]))
 let tags
 try{
   const bays=hull?serviceBays(spec):[]
   if(hull)survey(hull,spec,plan?[]:bays,zones)
   tags=makeYardTags(bays,plan)
 }catch(err){
   // Dressing must never keep the ship from loading.
   console.error('Exterior service marks unavailable',err)
   tags=makeYardTags([])
 }
 const arrival=makeArrival(scene,spec,grit)
 const film=wearFilm(log.levels,grit),shoe=zones.find(z=>z.foot),stroke=shoe.stroke
 const skin=film.mesh('Watch film',[...zones.filter(z=>!z.foot),clampMarks(spec)]),soles=film.mesh('Apron grit',[shoe])
 root.add(tags.group,skin,soles,arrival.group)
 // For acceptance: which boards found a seat, and how large the film is.
 root.userData.survey={...tags.group.userData.survey,film:(skin.geometry.index.count+soles.geometry.index.count)/3}
 scene.add(root)

 let last=null,shown=false
 function update(state,clock,cut){
   const dt=last===null?0:clamp(clock-last,0,.16)
   last=clock
   log.record(state,dt)
   arrival.update(state,dt)
   // The same test as the stage's own exterior cameras. Sections keep their
   // clean cut, and rooms never pay for a mark nobody can see.
   const walking=state.mode==='walk'&&!state.chase&&!state.eva?.exterior
   const outside=!cut&&(!walking||state.zone==='apron'||state.zone==='car'&&state.pose.lift>=.68)
   root.visible=outside
   if(!outside){shown=false;return}
   const v=log.levels.value
   soles.visible=v[GRIT]>.004
   if(soles.visible)soles.position.y=stroke*smooth(state.pose.gear||0)
   skin.visible=v[SURVEY]+v[RESIDUE]+v[HEAT]+v[CLAMP]>.004
   tags.update(state,clock,dt,!shown)
   shown=true
 }
 function dispose(){
   scene.remove(root)
   tags.dispose();arrival.dispose()
   skin.geometry.dispose();soles.geometry.dispose()
   film.material.dispose();grit.dispose()
 }
 return {update,dispose}
}
