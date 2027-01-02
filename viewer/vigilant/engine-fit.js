// Fittings inside and around the two torch housings.
//
//   import {fitEngines} from './engine-fit.js'
//   fitEngines(hull,spec)            once, before fitMaterials(hull,...)
//
// Nothing is placed from a drawing of the stern. Each housing is surveyed as
// exported: the fixed skin near a nozzle is dropped onto a 40 mm plan looking
// forward along the thrust axis, and every part takes its seat from the plate
// that plan finds. A part whose footprint is not flat, free and clear of both
// slots stays in the yard. Parts join the group that owns their seat, so they
// follow its section, exploded and shell rules, its finish and its shadow.
//
//   Back wall   clamp bars round the slot stack, each free to grow into the
//               gap beside it. Finned coolers, thermowells and a conduit above
//               and below. A laminated return yoke and bus risers at each end.
//   Vanes       a piano hinge at the root, then lapped liner sheets pinned on
//               their cold edge only. Pitches follow the existing clamp shoes.
//   Cowl        sliding growth keys under the lip and bolted inspection covers.
//
// Everything is fixed and unlit. Nothing stands aft of the existing lip, in
// the exhaust, or on a ventral face under the B6 arcs. There is no state, no
// click target and no per-frame work. The result is a few static meshes.
import * as T from 'three'

const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]}
// A frame has an origin o on the plate, a and b in the plate and n out of it.
const at=(F,u,v,w=0)=>[F.o[0]+F.a[0]*u+F.b[0]*v+F.n[0]*w,F.o[1]+F.a[1]*u+F.b[1]*v+F.n[1]*w,F.o[2]+F.a[2]*u+F.b[2]*v+F.n[2]*w]
// Half width and half height of the window both sheets leave through, from
// the emitter sizes in drive-effects.js. Nothing is fitted inside it.
const JET=[2.15,.47]

// ---------------------------------------------------------------------------
// Survey. One pass over the fixed skin. Twelve numbers per triangle: three
// corners and the outward normal, in ship coordinates.
function gather(hull,spec,torches){
 hull.updateMatrixWorld(true)
 const boxes=torches.map(({exit:[x,y],p:[,,z]})=>[x-6.4,y-4,z-1.5,x+6.4,y+4])
 const near=Math.min(...boxes.map(b=>b[2]))-9
 const sets=torches.map(()=>({tri:[],who:[]})),owners=[],stock=new Map(),a=new Float64Array(9)
 for(const group of hull.children){
   const tag=spec.groups?.[group.name]
   if(!tag||tag.layer!=='skin'||tag.gate||tag.mount||tag.move)continue
   group.traverse(mesh=>{
     const g=mesh.geometry,p=g?.attributes?.position,m=mesh.material
     if(!mesh.isMesh||!p||!m||Array.isArray(m))return
     const lit=!!m.emissive?.getHex(),base=m.name.replace(/^.*\|\s*/,'').split('.')[0].toLowerCase()
     // The finishes already on the hull, so new metal matches old.
     if(m.isMeshStandardMaterial&&!lit&&!m.map&&!m.normalMap&&!m.transparent&&!stock.has(base))stock.set(base,m)
     const owner=owners.push({group,material:m,lit})-1
     const q=g.attributes.normal,index=g.index,e=mesh.matrixWorld.elements,count=index?index.count:p.count
     for(let i=0;i+2<count;i+=3){
       const j0=index?index.getX(i):i
       let x=p.getX(j0),y=p.getY(j0),z=p.getZ(j0)
       a[2]=e[2]*x+e[6]*y+e[10]*z+e[14]
       // Most of the ship is far forward of either nozzle.
       if(a[2]<near)continue
       a[0]=e[0]*x+e[4]*y+e[8]*z+e[12];a[1]=e[1]*x+e[5]*y+e[9]*z+e[13]
       const j1=index?index.getX(i+1):i+1,j2=index?index.getX(i+2):i+2
       x=p.getX(j1);y=p.getY(j1);z=p.getZ(j1)
       a[3]=e[0]*x+e[4]*y+e[8]*z+e[12];a[4]=e[1]*x+e[5]*y+e[9]*z+e[13];a[5]=e[2]*x+e[6]*y+e[10]*z+e[14]
       x=p.getX(j2);y=p.getY(j2);z=p.getZ(j2)
       a[6]=e[0]*x+e[4]*y+e[8]*z+e[12];a[7]=e[1]*x+e[5]*y+e[9]*z+e[13];a[8]=e[2]*x+e[6]*y+e[10]*z+e[14]
       const xa=Math.min(a[0],a[3],a[6]),xb=Math.max(a[0],a[3],a[6])
       const ya=Math.min(a[1],a[4],a[7]),yb=Math.max(a[1],a[4],a[7]),zb=Math.max(a[2],a[5],a[8])
       let nx=0,ny=0,nz=0,ready=false
       for(let t=0;t<boxes.length;t++){
         const b=boxes[t]
         if(xb<b[0]||xa>b[3]||yb<b[1]||ya>b[4]||zb<b[2])continue
         if(!ready){
           ready=true
           const ux=a[3]-a[0],uy=a[4]-a[1],uz=a[5]-a[2],vx=a[6]-a[0],vy=a[7]-a[1],vz=a[8]-a[2]
           nx=uy*vz-uz*vy;ny=uz*vx-ux*vz;nz=ux*vy-uy*vx
           const l=Math.hypot(nx,ny,nz)
           if(l<1e-10)break
           nx/=l;ny/=l;nz/=l
           // Mirrored parts can be wound either way. The exported normal decides.
           let facing=nz
           if(q){
             const sx=q.getX(j0)+q.getX(j1)+q.getX(j2),sy=q.getY(j0)+q.getY(j1)+q.getY(j2),sz=q.getZ(j0)+q.getZ(j1)+q.getZ(j2)
             facing=nx*(e[0]*sx+e[4]*sy+e[8]*sz)+ny*(e[1]*sx+e[5]*sy+e[9]*sz)+nz*(e[2]*sx+e[6]*sy+e[10]*sz)
           }
           if(facing<0){nx=-nx;ny=-ny;nz=-nz}
         }
         sets[t].tri.push(a[0],a[1],a[2],a[3],a[4],a[5],a[6],a[7],a[8],nx,ny,nz)
         sets[t].who.push(owner)
       }
     }
   })
 }
 return {sets,owners,stock}
}

// Machinists' bare metal, blacked fasteners, elastomer, bus bar and ceramic.
// Names follow the finish schedule in stock.js. Painted parts take the coat
// of the plate they sit on.
function finishes(stock){
 const want=(base,color,metalness,roughness)=>stock.get(base)||
   Object.assign(new T.MeshStandardMaterial({color,metalness,roughness}),{name:base})
 return {bare:want('nickel',0xb6babf,1,.26),cast:want('alloy',0x8a929b,.78,.37),dark:want('inkwell',0x191c21,.55,.5),
   seal:want('seam',0x0c0e11,0,.95),bus:want('bronze',0xae7a3e,1,.33),tile:want('ceramic',0x23272d,0,.32)}
}

// ---------------------------------------------------------------------------
// Bench. Every face carries its own outward normal, and the winding follows
// that normal, so a frame may be of either hand and port mirrors starboard.
function bench(finish){
 const lots=new Map()
 let lot,here,coat
 const pick=key=>{
   const material=key==='paint'?coat:finish[key],id=here.uuid+material.uuid
   lot=lots.get(id)
   if(!lot)lots.set(id,lot={group:here,material,pos:[],nor:[],idx:[]})
 }
 // One flat face, or one smooth patch with a normal at each corner.
 function put(points,normal,each=false){
   const {pos,nor,idx}=lot,first=pos.length/3,a=points[0],b=points[1],c=points[2]
   let x=0,y=0,z=0
   if(each)for(const n of normal){x+=n[0];y+=n[1];z+=n[2]}
   else{x=normal[0];y=normal[1];z=normal[2]}
   const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2]
   const back=(uy*vz-uz*vy)*x+(uz*vx-ux*vz)*y+(ux*vy-uy*vx)*z<0
   for(let i=0;i<points.length;i++){
     const p=points[i],n=each?normal[i]:normal
     pos.push(p[0],p[1],p[2]);nor.push(n[0],n[1],n[2])
   }
   for(let i=2;i<points.length;i++){
     if(back)idx.push(first,first+i,first+i-1)
     else idx.push(first,first+i-1,first+i)
   }
 }
 const k={
   home(group,paint){here=group;coat=paint||finish.dark},
   // Plate from w0 to w1 with an optional clipped corner and a broken edge.
   // It has no underside. The foot is always sunk into its seat.
   slab(key,F,u,v,su,sv,w0,w1,{clip=0,edge=0}={}){
     pick(key)
     const x=su/2,y=sv/2,c=Math.min(clip,.8*x,.8*y),e=Math.min(edge,.45*(w1-w0),.5*x,.5*y),kx=(x-e)/x,ky=(y-e)/y
     const ring=c>0?[[c-x,-y],[x-c,-y],[x,c-y],[x,y-c],[x-c,y],[c-x,y],[-x,y-c],[-x,c-y]]:[[-x,-y],[x,-y],[x,y],[-x,y]]
     const low=ring.map(p=>at(F,u+p[0],v+p[1],w0)),high=ring.map(p=>at(F,u+p[0],v+p[1],w1-e))
     const top=e>0?ring.map(p=>at(F,u+p[0]*kx,v+p[1]*ky,w1)):high
     for(let i=0;i<ring.length;i++){
       const j=(i+1)%ring.length,dx=ring[j][0]-ring[i][0],dy=ring[j][1]-ring[i][1],l=Math.hypot(dx,dy)
       const out=[(F.a[0]*dy-F.b[0]*dx)/l,(F.a[1]*dy-F.b[1]*dx)/l,(F.a[2]*dy-F.b[2]*dx)/l]
       put([low[i],low[j],high[j],high[i]],out)
       if(e>0)put([high[i],high[j],top[j],top[i]],unit([out[0]+F.n[0],out[1]+F.n[1],out[2]+F.n[2]]))
     }
     put(top,F.n)
   },
   // Turned part. The profile is [height along the axis, radius], from the
   // foot outwards and up to the crown. Six flat sides make a hexagon.
   lathe(key,o,axis,profile,segs,smooth=true){
     pick(key)
     const e1=unit(cross(axis,Math.abs(axis[1])<.9?[0,1,0]:[1,0,0])),e2=cross(axis,e1)
     const spoke=t=>{const c=Math.cos(t),s=Math.sin(t);return [e1[0]*c+e2[0]*s,e1[1]*c+e2[1]*s,e1[2]*c+e2[2]*s]}
     const spot=(h,r,q)=>[o[0]+axis[0]*h+q[0]*r,o[1]+axis[1]*h+q[1]*r,o[2]+axis[2]*h+q[2]*r]
     for(let s=0;s<segs;s++){
       const q0=spoke(2*Math.PI*s/segs),q1=spoke(2*Math.PI*(s+1)/segs),qm=spoke(2*Math.PI*(s+.5)/segs)
       for(let i=0;i+1<profile.length;i++){
         const [h0,r0]=profile[i],[h1,r1]=profile[i+1],l=Math.hypot(h1-h0,r1-r0)
         if(l<1e-9||r0+r1<1e-9)continue
         const nr=(h1-h0)/l,nh=(r0-r1)/l
         const lean=q=>unit([q[0]*nr+axis[0]*nh,q[1]*nr+axis[1]*nh,q[2]*nr+axis[2]*nh])
         const round=smooth&&Math.abs(nr)>.05,mid=lean(qm),n0=round?lean(q0):mid,n1=round?lean(q1):mid
         if(r0<1e-9)put([spot(h0,0,q0),spot(h1,r1,q0),spot(h1,r1,q1)],[mid,n0,n1],true)
         else if(r1<1e-9)put([spot(h0,r0,q0),spot(h0,r0,q1),spot(h1,0,q0)],[n0,n1,mid],true)
         else put([spot(h0,r0,q0),spot(h0,r0,q1),spot(h1,r1,q1),spot(h1,r1,q0)],[n0,n1,n1,n0],true)
       }
     }
   },
   // Round line through a few points. Ends dive into a plate or a fitting.
   tube(key,pts,r,segs=8){
     pick(key)
     const rings=[]
     let N
     for(let i=0;i<pts.length;i++){
       const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],t=unit([b[0]-a[0],b[1]-a[1],b[2]-a[2]])
       if(!N)N=unit(cross(t,Math.abs(t[1])<.9?[0,1,0]:[1,0,0]))
       else{const s=N[0]*t[0]+N[1]*t[1]+N[2]*t[2];N=unit([N[0]-t[0]*s,N[1]-t[1]*s,N[2]-t[2]*s])}
       const B=cross(t,N),ring=[]
       for(let s=0;s<=segs;s++){
         const q=2*Math.PI*s/segs,c=Math.cos(q),w=Math.sin(q),d=[N[0]*c+B[0]*w,N[1]*c+B[1]*w,N[2]*c+B[2]*w]
         ring.push([[pts[i][0]+d[0]*r,pts[i][1]+d[1]*r,pts[i][2]+d[2]*r],d])
       }
       rings.push(ring)
     }
     for(let i=0;i+1<rings.length;i++)for(let s=0;s<segs;s++){
       const a=rings[i][s],b=rings[i][s+1],c=rings[i+1][s+1],d=rings[i+1][s]
       put([a[0],b[0],c[0],d[0]],[a[1],b[1],c[1],d[1]],true)
     }
   },
   stud(key,F,u,v,w,r,tall=r*.8){
     k.lathe(key,at(F,u,v,w),F.n,[[0,r],[tall,r],[tall,0]],6,false)
   },
   bolt(key,F,u,v,w,r){
     k.lathe(key,at(F,u,v,w),F.n,[[0,r*1.75],[r*.3,r*1.75],[r*.3,r*.9]],10)
     k.stud(key,F,u,v,w+r*.3,r)
   },
   // One mesh for each finish on each group.
   mount(report){
     for(const {group,material,pos,nor,idx} of lots.values()){
       if(!idx.length)continue
       const g=new T.BufferGeometry(),count=pos.length/3
       g.setAttribute('position',new T.BufferAttribute(new Float32Array(pos),3))
       g.setAttribute('normal',new T.BufferAttribute(new Float32Array(nor),3))
       // Hull plate keeps a baked shade in this channel. New parts are open.
       g.setAttribute('color',new T.BufferAttribute(new Float32Array(pos.length).fill(1),3))
       g.setIndex(new T.BufferAttribute(count>65535?new Uint32Array(idx):new Uint16Array(idx),1))
       g.computeBoundingBox();g.computeBoundingSphere()
       const mesh=new T.Mesh(g,material)
       mesh.name='Engine fit / '+(material.name||'plate')
       mesh.userData.passive=true
       mesh.matrixAutoUpdate=false
       mesh.matrix.copy(group.matrixWorld).invert()
       group.add(mesh)
       mesh.updateMatrixWorld(true)
       report.meshes++
       report.triangles+=idx.length/3
     }
   }
 }
 return k
}

// ---------------------------------------------------------------------------
// Parts. s runs along a band and t away from the thrust axis.

// The wall round a slot stack. long is the band above or below the slots.
function dressBand(k,B,s0,s1,t0,t1,long,fine,note){
 const gap=.03,width=t1-t0,run=s1-s0
 if(run<.5||width<.12)return
 // Clamp bars hold the stack to the wall. Each grows into the gap beside it.
 const bar=clamp(width*.3,.06,.12),tb=t0+gap+bar/2,n=Math.max(1,Math.round(run/.56)),pitch=run/n
 for(let i=0;i<n;i++){
   const s=s0+(i+.5)*pitch
   if(!B.seat(s,tb,pitch-.016,bar,.008,.07))continue
   k.slab('bare',B,s,tb,pitch-.016,bar,-.008,.046,{clip:.014,edge:.006})
   if(fine)for(const q of [-.3,.3])k.bolt('dark',B,s+q*pitch,tb,.046,.012)
   note('clamp bar')
 }
 const ta=t0+gap+bar+.035,room=t1-.035-ta
 if(room<.12)return
 if(long){
   // Finned blocks carry heat out of the wall. Every fourth place is a
   // thermowell, and one conduit collects their leads along the outer edge.
   const tall=Math.min(room,.34),tc=ta+tall/2,m=Math.max(1,Math.floor(run/.48)),step=run/m
   for(let i=0;i<m;i++){
     const s=s0+(i+.5)*step,wide=step-.06
     if(i%4===3){
       if(B.seat(s,tc,.13,.13,.008,.09)){
         k.lathe('bare',at(B,s,tc,-.006),B.n,[[0,.052],[.02,.052],[.02,.036],[.05,.036],[.056,.03],[.056,0]],fine?14:10)
         if(fine)k.stud('dark',B,s,tc,.05,.017,.014)
         note('thermowell')
       }
       continue
     }
     if(!B.seat(s,tc,wide,tall,.01,.075))continue
     k.slab('paint',B,s,tc,wide,tall,-.008,.016,{clip:.022,edge:.004})
     const fins=Math.max(2,Math.floor((wide-.06)/.075)+1)
     for(let q=0;q<fins;q++)k.slab('cast',B,s+(q-(fins-1)/2)*.075,tc,.022,tall-.06,.016,.06,{edge:.005})
     if(fine)for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]])k.stud('bare',B,s+a*(wide/2-.022),tc+b*(tall/2-.02),.016,.008)
     note('cooler')
   }
   const tq=ta+tall+.05,sm=(s0+s1)/2,e=run/2-.12
   if(t1-tq>=.045&&e>.3&&B.seat(sm,tq,2*e,.06,.006,.06)){
     k.tube('cast',[at(B,sm-e,tq,-.005),at(B,sm-e,tq,.024),at(B,sm-e+.03,tq,.034),at(B,sm+e-.03,tq,.034),
       at(B,sm+e,tq,.024),at(B,sm+e,tq,-.005)],.013,8)
     if(fine)for(let s=sm-e+.2;s<sm+e-.1;s+=.5){
       k.slab('dark',B,s,tq,.034,.05,-.006,.05,{edge:.004})
       k.stud('bare',B,s,tq+.016,.05,.006)
     }
     note('conduit')
   }
   return
 }
 // A laminated yoke returns the field past the end of both slots. Bus bars
 // leave each end of it on ribbed insulators for a gland near the corner.
 const wide=Math.min(room,.3),tc=ta+wide/2,sm=(s0+s1)/2
 const stack=Math.max(3,Math.floor(Math.min(run*.55,1.3)/.055)),half=stack*.0275
 if(!B.seat(sm,tc,2*half+.14,wide+.02,.01,.1))return
 for(let q=0;q<stack;q++)k.slab('dark',B,sm+(q-(stack-1)/2)*.055,tc,.036,wide,-.008,.07,{edge:.004})
 for(const e of [-1,1]){
   k.slab('bare',B,sm+e*(half+.035),tc,.05,wide+.02,-.008,.086,{clip:.012,edge:.006})
   if(fine)for(const q of [-.3,.3])k.bolt('dark',B,sm+e*(half+.035),tc+q*wide,.086,.012)
 }
 for(const q of [-.24,.24])k.tube('bare',[at(B,sm-half-.01,tc+q*wide,.079),at(B,sm+half+.01,tc+q*wide,.079)],.009,8)
 note('return yoke')
 const span=Math.min(wide,.2),pair=wide>=.17?[-.05,.05]:[0]
 for(const e of [-1,1]){
   const from=sm+e*(half+.075),to=e>0?s1-.05:s0+.05,length=Math.abs(to-from)
   if((to-from)*e<.26||!B.seat((from+to)/2,tc,length,span,.006,.085))continue
   const mid=(from+to)/2-e*.045,reach=length-.09
   for(const q of pair){
     k.slab('bus',B,mid,tc+q,reach,.05,.05,.062,{edge:.003})
     for(const z of [-.32,.32])k.lathe('tile',at(B,mid+z*reach,tc+q,-.004),B.n,
       [[0,.02],[.014,.02],[.014,.027],[.024,.027],[.024,.02],[.034,.02],[.034,.027],[.044,.027],[.044,.02],[.054,.02]],fine?10:6)
     if(fine)for(const z of [-.32,.32])k.stud('bare',B,mid+z*reach,tc+q,.062,.008)
   }
   k.slab('dark',B,to-e*.045,tc,.09,span-.02,-.008,.078,{clip:.015,edge:.005})
   if(fine)for(const q of [-1,1])k.stud('bare',B,to-e*.045,tc+q*(span/2-.03),.078,.008)
   note('bus riser')
 }
}

// A vane face. u runs along the hinge and v from the root to the tip.
function dressVane(k,F,pitch,least,fine,note){
 const deep=F.v1-F.v0
 if(deep<.5||F.u1-F.u0<least)return
 // Alternate knuckles belong to the wall and to the vane. The dark strip
 // under them is the seal that the joint closes on.
 const vh=F.v0+.1
 for(let i=Math.ceil(F.u0/.3);i*.3<=F.u1;i++){
   const u=i*.3,odd=i&1,side=odd?1:-1,key=odd?'dark':'bare'
   if(!F.seat(u,vh,.28,.17,.006,.08))continue
   k.slab('seal',F,u,vh,.29,.05,-.006,.01)
   k.lathe(key,at(F,u-.11,vh,.037),F.a,[[0,0],[0,.027],[.22,.027],[.22,0]],fine?12:8)
   k.slab(key,F,u,vh+side*.052,.2,.058,-.006,.013,{clip:.012,edge:.003})
   if(fine)for(const q of [-.06,.06])k.stud(odd?'bare':'dark',F,u+q,vh+side*.058,.013,.008)
   note('hinge knuckle')
 }
 // Liner sheets. The after course laps the forward one, and each sheet is
 // pinned along its cold edge only, so the hot edge is free to grow.
 const va=F.v0+.21,vb=F.v1-.12,span=vb-va
 if(span<.3)return
 const rows=span>=.95?2:1,length=span/rows
 for(let r=0;r<rows;r++){
   const lap=r?.03:0,sv=length-.014+lap,vc=va+(r+.5)*length-lap/2,top=.012+r*.013
   for(let i=Math.floor(F.u0/pitch)-1;i*pitch<=F.u1+pitch;i++){
     const u=(i+(r?.5:0))*pitch
     if(!F.seat(u,vc,pitch-.016,sv,.004,top+.012,false))continue
     k.slab('tile',F,u,vc,pitch-.016,sv,-.006,top,{edge:.004})
     if(fine)for(const q of [-.32,0,.32])k.stud('bare',F,u+q*pitch,vc-sv/2+.035,top,.009,.006)
     note('liner sheet')
   }
 }
}

// A face of the cowl outside the lip. v rises aft, towards the lip.
function dressCowl(k,F,fine,note){
 const deep=F.v1-F.v0
 if(deep<.26||F.u1-F.u0<.7)return
 // The hot lip rides on keys that slide in saddles bolted to the cold cowl.
 const vk=F.v1-.15
 for(let i=Math.ceil(F.u0/.633);i*.633<=F.u1;i++){
   const u=i*.633
   if(!F.seat(u,vk,.14,.22,.012,.03))continue
   k.slab('dark',F,u,vk,.14,.22,-.008,.011,{clip:.02,edge:.003})
   k.slab('bare',F,u,vk+.012,.046,.165,.011,.027,{edge:.006})
   if(fine)for(const q of [-.05,.05])k.stud('bare',F,u+q,vk-.085,.011,.007)
   note('growth key')
 }
 if(deep<.7)return
 // Borescope covers between alternate keys. Clipped plate over a dark flange.
 const vc=(F.v0+F.v1-.3)/2
 for(let i=Math.ceil(F.u0/.633);i*.633<=F.u1;i++){
   if(i&1)continue
   const u=(i+.5)*.633
   if(!F.seat(u,vc,.44,.28,.012,.03))continue
   k.slab('seal',F,u,vc,.44,.28,-.006,.005,{clip:.045})
   k.slab('paint',F,u,vc,.41,.25,.005,.017,{clip:.04,edge:.004})
   k.slab('bare',F,u,vc,.09,.022,.017,.026,{edge:.004})
   if(fine)for(const [a,b] of [[-1,-1],[0,-1],[1,-1],[1,1],[0,1],[-1,1]])k.stud('bare',F,u+a*.165,vc+b*.095,.017,.007,.005)
   note('inspection cover')
 }
}

// ---------------------------------------------------------------------------
// One housing. Plan the skin, find its faces and fit each of them.
function engine(k,set,owners,torch,fine,note){
 const {tri,who}=set,count=who.length
 if(!count)return
 const [X,Y]=torch.exit,d=Math.sign(X)||1
 const h=.04,W=6.2,H=3.8,x0=X-W,y0=Y-H,nx=Math.round(2*W/h)+1,ny=Math.round(2*H/h)+1,size=nx*ny
 const P=.2,px=Math.ceil(2*W/P)+1,py=Math.ceil(2*H/P)+1,bins=Array.from({length:px*py},()=>[])
 const column=x=>clamp(Math.floor((x-x0)/P),0,px-1),row=y=>clamp(Math.floor((y-y0)/P),0,py-1)
 for(let t=0;t<count;t++){
   const o=t*12
   // Only a face that looks aft can be seen from astern or carry a part.
   if(tri[o+11]<.02)continue
   const xa=Math.min(tri[o],tri[o+3],tri[o+6]),xb=Math.max(tri[o],tri[o+3],tri[o+6])
   const ya=Math.min(tri[o+1],tri[o+4],tri[o+7]),yb=Math.max(tri[o+1],tri[o+4],tri[o+7])
   if(xb<x0||xa>x0+2*W||yb<y0||ya>y0+2*H)continue
   const i1=column(xb),j1=row(yb)
   for(let j=row(ya);j<=j1;j++)for(let i=column(xa);i<=i1;i++)bins[j*px+i].push(t)
 }
 // The aftmost skin over every point of the plan, and the triangle it is on.
 const Z=new Float32Array(size).fill(-1e9),TRI=new Int32Array(size).fill(-1)
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
   const x=x0+i*h,y=y0+j*h,list=bins[row(y)*px+column(x)]
   let best=-1e9,hit=-1
   for(let q=0;q<list.length;q++){
     const o=list[q]*12,ax=tri[o],ay=tri[o+1],ux=tri[o+3]-ax,uy=tri[o+4]-ay,vx=tri[o+6]-ax,vy=tri[o+7]-ay
     const det=ux*vy-vx*uy
     if(Math.abs(det)<1e-12)continue
     const qx=x-ax,qy=y-ay,s=(qx*vy-vx*qy)/det,r=(ux*qy-qx*uy)/det
     if(s<-1e-6||r<-1e-6||s+r>1.000001)continue
     const z=tri[o+2]+s*(tri[o+5]-tri[o+2])+r*(tri[o+8]-tri[o+2])
     if(z>best){best=z;hit=list[q]}
   }
   if(hit>=0){Z[j*nx+i]=best;TRI[j*nx+i]=hit}
 }
 let zRim=-1e9
 for(let c=0;c<size;c++){
   const i=c%nx
   if(TRI[c]>=0&&Math.abs(x0+i*h-X)<=5&&Math.abs(y0+(c-i)/nx*h-Y)<=2.6)zRim=Math.max(zRim,Z[c])
 }
 if(zRim<-1e8)return
 // Nothing new stands aft of the lip that is already there.
 const limit=zRim-.004
 const cell=(x,y)=>{
   const i=Math.round((x-x0)/h),j=Math.round((y-y0)/h)
   return i<0||j<0||i>=nx||j>=ny?-1:j*nx+i
 }
 const lit=c=>owners[who[TRI[c]]].lit
 const aft=c=>tri[TRI[c]*12+11]
 const same=(c,e)=>{const p=TRI[c]*12,q=TRI[e]*12;return tri[p+9]*tri[q+9]+tri[p+10]*tri[q+10]+tri[p+11]*tri[q+11]}
 const used=new Uint8Array(size)

 // A face and the cells of the plan that lie on it. 1 is free plate and 2
 // is plate under a part already fitted.
 function frame(o,a,b,n,mask){
   const F={o,a,b,n,mask}
   // The whole footprint and its margin must be on the face, outside the
   // exhaust and forward of the lip. A claimed seat is never shared.
   F.seat=(u,v,su,sv,margin=.01,top=.05,claim=true)=>{
     for(const i of [-1,1])for(const j of [-1,1])if(at(F,u+i*su/2,v+j*sv/2,top)[2]>limit)return false
     const hu=su/2+margin,hv=sv/2+margin,ni=Math.max(2,Math.ceil(2*hu/.03)),nj=Math.max(2,Math.ceil(2*hv/.03))
     const cu=su/2-.02,cv=sv/2-.02
     for(let pass=0;pass<(claim?2:1);pass++)for(let j=0;j<=nj;j++)for(let i=0;i<=ni;i++){
       const du=2*hu*i/ni-hu,dv=2*hv*j/nj-hv,p=at(F,u+du,v+dv),c=cell(p[0],p[1])
       const core=Math.abs(du)<=cu&&Math.abs(dv)<=cv
       if(pass){
         if(core)mask[c]=2
         continue
       }
       if(c<0||!mask[c]||claim&&core&&mask[c]>1)return false
       if(Math.abs(p[0]-X)<JET[0]&&Math.abs(p[1]-Y)<JET[1])return false
     }
     return true
   }
   F.turn=(a2,b2)=>Object.assign(frame(o,a2,b2,n,mask),{group:F.group,paint:F.paint})
   return F
 }
 // The group and coat that most of a face belongs to.
 function owned(F,tally){
   let best=0,most=-1
   for(const [w,n] of tally)if(n>most){most=n;best=w}
   const {group,material,lit:lamp}=owners[best]
   F.group=group
   F.paint=lamp||!material.isMeshStandardMaterial||material.map?null:material
   return F
 }
 // First run of the face along a line, as distances from its start.
 const reach=(B,s,t,ds,dt,far)=>{
   let from=-1,to=-1,gap=0
   for(let q=0;q*h<=far;q++){
     const p=at(B,s+ds*q*h,t+dt*q*h),c=cell(p[0],p[1])
     if(c>=0&&B.mask[c]){
       if(from<0)from=q
       to=q;gap=0
     }else if(from>=0&&++gap>2)break
   }
   return from<0||to-from<2?null:[from*h,to*h]
 }
 // Flood one flat face from a seed cell.
 const DI=[1,-1,0,0],DJ=[0,0,1,-1]
 function grow(seed,tol,cosine){
   const o=TRI[seed]*12,n=[tri[o+9],tri[o+10],tri[o+11]],i0=seed%nx,p=[x0+i0*h,y0+(seed-i0)/nx*h,Z[seed]]
   const mask=new Uint8Array(size),stack=[seed],tally=new Map()
   let cells=0
   mask[seed]=1
   while(stack.length){
     const c=stack.pop(),i=c%nx,j=(c-i)/nx,w=who[TRI[c]]
     cells++
     tally.set(w,(tally.get(w)||0)+1)
     for(let e=0;e<4;e++){
       const a=i+DI[e],b=j+DJ[e]
       if(a<0||b<0||a>=nx||b>=ny)continue
       const q=b*nx+a
       if(mask[q]||used[q]||TRI[q]<0||lit(q))continue
       const r=TRI[q]*12
       if(tri[r+9]*n[0]+tri[r+10]*n[1]+tri[r+11]*n[2]<cosine)continue
       if(Math.abs((x0+a*h-p[0])*n[0]+(y0+b*h-p[1])*n[1]+(Z[q]-p[2])*n[2])>tol)continue
       mask[q]=1
       stack.push(q)
     }
   }
   return {mask,cells,n,o:p,tally}
 }
 // March out from the axis to the first large tilted face. facing is -1 for
 // a face that looks back at the axis and 1 for one that looks away.
 function hunt(dx,dy,from,to,facing,least,floor,off=0){
   // off moves the line sideways, past a seam or a fitting on the first one.
   const ox=X-dy*off,oy=Y+dx*off
   for(let q=from;q<=to;q+=h){
     const c=cell(ox+dx*q,oy+dy*q)
     if(c<0||TRI[c]<0||used[c]||lit(c)||Z[c]<floor)continue
     const o=TRI[c]*12
     if(tri[o+11]<.12||tri[o+11]>.975||(tri[o+9]*dx+tri[o+10]*dy)*facing<.1)continue
     const c2=cell(ox+dx*(q+h),oy+dy*(q+h)),c3=cell(ox+dx*(q+2*h),oy+dy*(q+2*h))
     if(c2<0||c3<0||TRI[c2]<0||TRI[c3]<0||used[c2]||lit(c2)||same(c,c2)<.995||same(c,c3)<.995)continue
     const region=grow(c2,.012,.992)
     for(let e=0;e<size;e++)if(region.mask[e])used[e]=1
     if(region.cells>=least)return region
   }
   return null
 }
 // Frame for a tilted face. b rises aft along the plate. a is the hinge
 // line: outboard on an upper or lower face and upwards on a side face.
 function facet(region,upright){
   const n=region.n,b=unit([-n[0]*n[2],-n[1]*n[2],1-n[2]*n[2]])
   let a=cross(n,b)
   if((upright?a[1]:a[0]*d)<0)a=[-a[0],-a[1],-a[2]]
   const F=owned(frame(region.o,a,b,n,region.mask),region.tally)
   let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity
   for(let c=0;c<size;c++){
     if(!region.mask[c])continue
     const i=c%nx,rx=x0+i*h-F.o[0],ry=y0+(c-i)/nx*h-F.o[1],rz=Z[c]-F.o[2]
     const u=rx*a[0]+ry*a[1]+rz*a[2],v=rx*b[0]+ry*b[1]+rz*b[2]
     u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v)
   }
   return Object.assign(F,{u0,u1,v0,v1})
 }

 // --- Back wall. The one or two largest flat levels inside the housing.
 const depths=new Map()
 for(let c=0;c<size;c++){
   if(TRI[c]<0||aft(c)<.985||Z[c]>zRim-.4||lit(c))continue
   const i=c%nx
   if(Math.abs(x0+i*h-X)>4.6||Math.abs(y0+(c-i)/nx*h-Y)>2.1)continue
   const key=Math.round(Z[c]*100)
   depths.set(key,(depths.get(key)||0)+1)
 }
 const ranked=[...depths.keys()].map(key=>[key,depths.get(key)+(depths.get(key-1)||0)+(depths.get(key+1)||0)]).sort((p,q)=>q[1]-p[1])
 const picked=[]
 for(const [key,n] of ranked){
   if(n<220||picked.length>1)break
   if(!picked.some(q=>Math.abs(q-key)<4))picked.push(key)
 }
 for(const key of picked){
   const mask=new Uint8Array(size),tally=new Map()
   let sum=0,cells=0
   for(let c=0;c<size;c++){
     if(TRI[c]<0||used[c]||aft(c)<.985||Math.abs(Z[c]*100-key)>1.5||lit(c))continue
     const i=c%nx
     if(Math.abs(x0+i*h-X)>4.7||Math.abs(y0+(c-i)/nx*h-Y)>2.15)continue
     mask[c]=1
     sum+=Z[c];cells++
     const w=who[TRI[c]]
     tally.set(w,(tally.get(w)||0)+1)
   }
   if(cells<220)continue
   const F=owned(frame([X,Y,sum/cells],[d,0,0],[0,1,0],[0,0,1],mask),tally)
   k.home(F.group,F.paint)
   // Above, below, outboard and inboard of the stack. Each band starts at
   // the edge of the exhaust window or of the stack, whichever is farther.
   const sides=[[F,true,[0,.8,-.8,1.6,-1.6],JET[1]],[F.turn([d,0,0],[0,-1,0]),true,[0,.8,-.8,1.6,-1.6],JET[1]],
     [F.turn([0,1,0],[d,0,0]),false,[0,.22,-.22],JET[0]],[F.turn([0,1,0],[-d,0,0]),false,[0,.22,-.22],JET[0]]]
   const found=sides.map(([B,,offsets,least])=>{
     let t0=least,t1=Infinity,hits=0
     for(const s of offsets){
       const r=reach(B,s,least,0,1,5.4-least)
       if(!r){
         if(!s)return null
         continue
       }
       t0=Math.max(t0,least+r[0]);t1=Math.min(t1,least+r[1]);hits++
     }
     if(hits<2||t1-t0<.1)return null
     const tc=t0+Math.min(.06,(t1-t0)/2),up=reach(B,0,tc,1,0,6),down=reach(B,0,tc,-1,0,6)
     if(!up||!down||up[0]>.05||down[0]>.05)return null
     return {t0,t1,s0:-down[1],s1:up[1]}
   })
   found.forEach((band,i)=>{
     if(!band)return
     const [B,long]=sides[i]
     let {s0,s1}=band
     if(!long){
       // An end band runs between the upper and lower clamp bars.
       if(found[0])s1=Math.min(s1,found[0].t0+.03)
       if(found[1])s0=Math.max(s0,-found[1].t0-.03)
     }
     dressBand(k,B,s0,s1,band.t0,band.t1,long,fine,note)
   })
   for(let c=0;c<size;c++)if(mask[c])used[c]=1
 }

 // --- Vanes. Upper, lower, outboard and inboard, each facing the axis.
 for(const [dx,dy,pitch] of [[0,1,.633],[0,-1,.633],[d,0,.447],[-d,0,.447]]){
   let region=null
   for(const off of [0,pitch/2,-pitch/2]){
     region=hunt(dx,dy,(dy?JET[1]:JET[0])+.05,dy?2.3:5,-1,350,-1e9,off)
     if(region)break
   }
   if(!region)continue
   const F=facet(region,!dy)
   k.home(F.group,F.paint)
   // A face already divided into narrow panels is left as built.
   dressVane(k,F,pitch,dy?2.4:1.2,fine,note)
 }

 // --- Cowl. Faces just outside the lip, on the dorsal half only. The
 // ventral faces stay bare under the B6 arcs.
 for(const [dx,dy] of [[0,1],[d,0],[-d,0],[.92*d,.39],[-.92*d,.39]]){
   let q=1.5,rim=false
   for(;q<6;q+=h){
     const c=cell(X+dx*q,Y+dy*q)
     if(c<0)break
     if(TRI[c]>=0&&Z[c]>zRim-.1)rim=true
     else if(rim)break
   }
   if(!rim)continue
   const region=hunt(dx,dy,q,q+.6,1,150,zRim-1.2)
   // Only a face that looks well aft. A part on it stays inside the section
   // of the cowl ahead of it, so no outline changes from abeam or above.
   if(!region||region.n[1]<-.3||region.n[2]<.35)continue
   const F=facet(region,Math.abs(dx)>Math.abs(dy))
   k.home(F.group,F.paint)
   dressCowl(k,F,fine,note)
 }
}

// Returns, and leaves on hull.userData.engineFit, a count of what was fitted:
// {meshes, triangles, parts:{'clamp bar':n, ...}}. A touch device keeps every
// part and leaves off the fasteners.
export function fitEngines(hull,spec){
 const report={meshes:0,triangles:0,parts:{}}
 try{
   const torches=(spec?.hull||[]).filter(f=>f.kind==='torch'&&f.exit&&f.p)
   if(torches.length&&hull?.children?.length){
     const fine=!(typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches)
     const {sets,owners,stock}=gather(hull,spec,torches)
     const k=bench(finishes(stock))
     const note=name=>{report.parts[name]=(report.parts[name]||0)+1}
     torches.forEach((torch,i)=>engine(k,sets[i],owners,torch,fine,note))
     k.mount(report)
   }
 }catch(err){
   // Dressing must never keep the ship from loading.
   console.error('Engine fittings unavailable',err)
 }
 if(hull)hull.userData.engineFit=report
 return report
}
