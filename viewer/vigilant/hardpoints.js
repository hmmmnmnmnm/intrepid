// Fine hardware for the sixteen trained mounts and the six landing pads.
//
// mount_fit.py measured every mount as built and fitted its stops, race
// clamps, supply box, back cover, trunnion caps and recoil shoes. This module
// works one tier finer by the same method. At build time it reads the
// packed triangles of each mount in the stowed pose and fits hardware only where a
// patch of rays proves sound, level metal, with clear air through the whole
// train and elevation. Anything the survey cannot prove is left off and
// listed in the report, as the yard's printed summary does.
//
//   Rails      split containment yokes, liners and a clipped sense line
//   Trunnions  retaining ring of socket screws, lubricator and data plate
//   Carriage   framed service covers, roof grabs and boarding rungs
//   Race       lubricators, bonding straps and lashing eyes between clamps
//   Pads       load cell cover, lashing eyes, hinge lubricators, data plate
//
// Every part is static. It joins the group that already carries the surface
// under it, so it trains, elevates, travels, hides and cuts with that group
// and stops a ray as the armour does. Nothing spans two groups and nothing
// drives, indicates or reads a state. All of it shares one material and one
// mesh for each group.
import * as T from 'three'

const TAU=Math.PI*2,X=[1,0,0],Y=[0,1,0],Z=[0,0,1]
const coarse=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches
const add=(a,b,f=1)=>[a[0]+b[0]*f,a[1]+b[1]*f,a[2]+b[2]*f]
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]}
const span=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const half=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2]
// Right-handed axes with the third along d, as ground_kit.frame.
const axes=d=>{const w=unit(d),u=unit(cross(Math.abs(w[2])<.9?Z:X,w));return [u,cross(w,u),w]}
const aboutX=(p,a)=>{const c=Math.cos(a),s=Math.sin(a);return [p[0],p[1]*c-p[2]*s,p[1]*s+p[2]*c]}
const aboutZ=(p,a)=>{const c=Math.cos(a),s=Math.sin(a);return [p[0]*c-p[1]*s,p[0]*s+p[1]*c,p[2]]}

// One row of sixteen finishes. Colour, metal and roughness come from the same
// texel, so paint, bare metal and rubber stay apart in one draw.
export const swatch={body:0,hull:1,slate:2,graphite:3,steel:4,zinc:5,seal:6,gold:7,white:8,red:9,
 brass:10,pit:11,braid:12,alloy:13,blast:14,cable:15}
const G=swatch

// Straight runs joined by swept bends, as ground_kit.route.
export function route(points,bend,steps=4){
 const path=[points[0]]
 for(let k=1;k+1<points.length;k++){
   const b=points[k],back=sub(points[k-1],b),on=sub(points[k+1],b)
   const r=Math.min(bend,.47*Math.hypot(...back),.47*Math.hypot(...on))
   const p=add(b,unit(back),r),q=add(b,unit(on),r)
   for(let i=0;i<=steps;i++){
     const t=i/steps
     path.push([0,1,2].map(j=>(1-t)*(1-t)*p[j]+2*t*(1-t)*b[j]+t*t*q[j]))
   }
 }
 path.push(points[points.length-1])
 return path
}

// Move every edge of an anticlockwise outline inward by c.
function inset(loop,c){
 const n=loop.length
 return loop.map((p,i)=>{
   const a=loop[(i+n-1)%n],b=loop[(i+1)%n]
   const d=Math.hypot(p[0]-a[0],p[1]-a[1])||1,e=Math.hypot(b[0]-p[0],b[1]-p[1])||1
   const n0=[-(p[1]-a[1])/d,(p[0]-a[0])/d],n1=[-(b[1]-p[1])/e,(b[0]-p[0])/e]
   const t=c/Math.max(.25,1+n0[0]*n1[0]+n0[1]*n1[1])
   return [p[0]+(n0[0]+n1[0])*t,p[1]+(n0[1]+n1[1])*t]
 })
}

// Ship metres. The colour attribute is baked shade, which the finish pass
// hands to the lights as occlusion. Tint comes from the swatch alone.
export class Batch{
 constructor(){this.position=[];this.normal=[];this.uv=[];this.color=[];this.index=[]}
 get count(){return this.position.length/3}
 vert(p,n,s,shade=1){
   this.position.push(p[0],p[1],p[2]);this.normal.push(n[0],n[1],n[2])
   this.uv.push((s+.5)/16,.5);this.color.push(shade,shade,shade)
 }
 geometry(){
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(this.position,3))
   g.setAttribute('normal',new T.Float32BufferAttribute(this.normal,3))
   g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
   g.setAttribute('color',new T.Float32BufferAttribute(this.color,3))
   g.setIndex(new T.BufferAttribute(this.count>65535?new Uint32Array(this.index):new Uint16Array(this.index),1))
   g.computeBoundingBox();g.computeBoundingSphere()
   return g
 }
}

// Solids written in the axes of one mount or pad. o, ex, ey and ez place
// those axes in the ship and must form a proper rotation. Sections are wound
// outward and the hand of every local frame is checked, so mirrored port and
// starboard fittings keep their outside faces.
export function kit(batch,o=[0,0,0],ex=X,ey=Y,ez=Z){
 const W=p=>[o[0]+ex[0]*p[0]+ey[0]*p[1]+ez[0]*p[2],o[1]+ex[1]*p[0]+ey[1]*p[1]+ez[1]*p[2],o[2]+ex[2]*p[0]+ey[2]*p[1]+ez[2]*p[2]]
 const D=p=>[ex[0]*p[0]+ey[0]*p[1]+ez[0]*p[2],ex[1]*p[0]+ey[1]*p[1]+ez[1]*p[2],ex[2]*p[0]+ey[2]*p[1]+ez[2]*p[2]]
 const K={
  // Flat polygon, anticlockwise from outside.
  face(points,s,shade=1){
    const n=D(unit(cross(sub(points[1],points[0]),sub(points[2],points[0])))),first=batch.count
    points.forEach((p,i)=>batch.vert(W(p),n,s,typeof shade==='number'?shade:shade[i]))
    for(let i=1;i+1<points.length;i++)batch.index.push(first,first+i,first+i+1)
  },
  // Plate or forging cut to a convex outline, with one machined edge break.
  // ground is the shade where the part meets the surface that carries it.
  prism(at,outline,h0,h1,s,c=0,u=X,v=Y,w=Z,ground=1){
    let loop=outline,area=0
    for(let i=0;i<loop.length;i++){const a=loop[i],b=loop[(i+1)%loop.length];area+=a[0]*b[1]-b[0]*a[1]}
    if(area<0)loop=[...loop].reverse()
    c=Math.min(c,.45*(h1-h0))
    const rows=c>0?[[inset(loop,c),h0],[loop,h0+c],[loop,h1-c],[inset(loop,c),h1]]:[[loop,h0],[loop,h1]]
    const flip=dot(u,cross(v,w))<0,n=loop.length,depth=Math.max(1e-6,Math.min(h1-h0,.03))
    const P=rows.map(([ring,h])=>ring.map(([a,b])=>[at[0]+a*u[0]+b*v[0]+h*w[0],at[1]+a*u[1]+b*v[1]+h*w[1],at[2]+a*u[2]+b*v[2]+h*w[2]]))
    const shade=rows.map(([,h])=>ground+(1-ground)*Math.min(1,(h-h0)/depth))
    const put=(points,shades)=>K.face(flip?points.reverse():points,s,flip?shades.reverse():shades)
    for(let j=0;j+1<rows.length;j++)for(let i=0;i<n;i++){
      const k=(i+1)%n
      put([P[j][i],P[j][k],P[j+1][k],P[j+1][i]],[shade[j],shade[j],shade[j+1],shade[j+1]])
    }
    put([...P[0]].reverse(),P[0].map(()=>shade[0]))
    put([...P[rows.length-1]],P[0].map(()=>1))
  },
  box(at,size,s,c=0,u=X,v=Y,w=Z,ground=1){
    const a=size[0]/2,b=size[1]/2,h=size[2]/2
    c=Math.min(c,.6*a,.6*b)
    K.prism(at,c>0?[[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]]:[[-a,-b],[a,-b],[a,b],[-a,b]],-h,h,s,c,u,v,w,ground)
  },
  // Turned section of radius and height. Travel keeps solid metal on the
  // left: up the outside, in across the top, down the bore. s is one swatch
  // or one for each segment.
  turn(at,profile,s,n=12,u=X,v=Y,w=Z,arc=null,closed=false){
    const rows=profile.length,flip=dot(u,cross(v,w))<0,a0=arc?arc[0]:0,a1=arc?arc[1]:TAU
    for(let j=0;j<(closed?rows:rows-1);j++){
      const [r0,h0]=profile[j],[r1,h1]=profile[(j+1)%rows],dr=r1-r0,dh=h1-h0,l=Math.hypot(dr,dh)
      if(l<1e-9)continue
      const tint=typeof s==='number'?s:s[j],first=batch.count
      for(let i=0;i<=n;i++){
        const a=a0+(a1-a0)*i/n,c=Math.cos(a),q=Math.sin(a)
        const normal=D([(dh*c*u[0]+dh*q*v[0]-dr*w[0])/l,(dh*c*u[1]+dh*q*v[1]-dr*w[1])/l,(dh*c*u[2]+dh*q*v[2]-dr*w[2])/l])
        for(const [r,h] of [[r0,h0],[r1,h1]])
          batch.vert(W([at[0]+r*c*u[0]+r*q*v[0]+h*w[0],at[1]+r*c*u[1]+r*q*v[1]+h*w[1],at[2]+r*c*u[2]+r*q*v[2]+h*w[2]]),normal,tint)
      }
      for(let i=0;i<n;i++){
        const a=first+2*i,b=a+2,c=a+3,d=a+1
        if(r0>1e-9)batch.index.push(a,flip?c:b,flip?b:c)
        if(r1>1e-9)batch.index.push(a,flip?d:c,flip?c:d)
      }
    }
  },
  rod(a,b,r,s,n=10,c=0){
    const l=span(a,b),[u,v,w]=axes(sub(b,a))
    K.turn(a,c?[[0,0],[r-c,0],[r,c],[r,l-c],[r-c,l],[0,l]]:[[0,0],[r,0],[r,l],[0,l]],s,n,u,v,w)
  },
  // Exposed part of a head, peg or cap. The seated face is omitted.
  stud(at,d,r,h,s,n=8,c=0){
    const [u,v,w]=axes(d)
    K.turn(at,c?[[r,-.0015],[r,h-c],[r-c,h],[0,h]]:[[r,-.0015],[r,h],[0,h]],s,n,u,v,w)
  },
  // Socket head with a real driver recess. r is at most 6 mm on a fastener.
  screw(at,d,r,s=G.zinc){
    const [u,v,w]=axes(d)
    if(coarse||r<.0028)K.turn(at,[[r,-.0015],[r,.82*r],[0,.82*r]],s,6,u,v,w)
    else K.turn(at,[[r,-.0015],[r,.82*r],[.58*r,.82*r],[.58*r,.3*r],[0,.3*r]],[s,s,G.pit,G.pit],r<.004?6:8,u,v,w)
  },
  hex(at,d,flats,h,s){
    const [u,v,w]=axes(d),r=flats/Math.sqrt(3)
    K.prism(at,Array.from({length:6},(_,i)=>[r*Math.cos(i*TAU/6),r*Math.sin(i*TAU/6)]),-.0015,h,s,0,u,v,w)
  },
  // Round line along a path. Both ends finish inside a fitting.
  tube(path,r,s,n=8){
    const first=batch.count,m=n+1
    let a=null
    path.forEach((p,j)=>{
      const t=unit(sub(path[Math.min(j+1,path.length-1)],path[Math.max(j-1,0)]))
      a=a?unit(add(a,t,-dot(a,t))):axes(t)[0]
      const b=cross(t,a)
      for(let i=0;i<=n;i++){
        const c=Math.cos(i*TAU/n),q=Math.sin(i*TAU/n),d=[a[0]*c+b[0]*q,a[1]*c+b[1]*q,a[2]*c+b[2]*q]
        batch.vert(W(add(p,d,r)),D(d),s)
      }
    })
    for(let j=0;j+1<path.length;j++)for(let i=0;i<n;i++){
      const A=first+j*m+i
      batch.index.push(A,A+1,A+m+1,A,A+m+1,A+m)
    }
  }
 }
 // The builder records placements, never faces or vertices. Nested calls
 // (such as a prism's faces) remain an implementation detail of the kit.
 if(batch.record){
   const ops=[]
   batch.record.push([batch.group,o,ex,ey,ez,ops])
   return Object.fromEntries(Object.keys(K).map(name=>[name,(...args)=>ops.push([name,...args])]))
 }
 return K
}

// Triangles of one assembly in local metres, read once. Rays along an axis
// use a flat grid of the other two coordinates. Any other ray tests them all.
export class Soup{
 constructor(){this.t=new Float32Array(9*2048);this.n=0;this.own=[];this.lo=[1e9,1e9,1e9];this.hi=[-1e9,-1e9,-1e9];this.grids=[]}
 add(a,b,c,owner=0){
   if(9*this.n+9>this.t.length){const t=new Float32Array(2*this.t.length);t.set(this.t);this.t=t}
   const k=9*this.n++,t=this.t
   for(let i=0;i<3;i++){
     t[k+i]=a[i];t[k+3+i]=b[i];t[k+6+i]=c[i]
     this.lo[i]=Math.min(this.lo[i],a[i],b[i],c[i]);this.hi[i]=Math.max(this.hi[i],a[i],b[i],c[i])
   }
   this.own.push(owner)
 }
 // Survey limits, where plates run on past the region that was gathered.
 frame(lo,hi){this.lo=lo;this.hi=hi;this.grids=[]}
 grid(k){
   if(this.grids[k])return this.grids[k]
   const u=(k+1)%3,v=(k+2)%3,t=this.t,lo=this.lo,hi=this.hi
   const cell=Math.max(.12,(hi[u]-lo[u])/128,(hi[v]-lo[v])/128)
   const nu=Math.max(1,Math.ceil((hi[u]-lo[u])/cell)),nv=Math.max(1,Math.ceil((hi[v]-lo[v])/cell))
   const start=new Uint32Array(nu*nv+1),cells=new Int32Array(4*this.n),big=[]
   const slot=(x,from,count)=>Math.max(0,Math.min(count-1,Math.floor((x-from)/cell)))
   for(let i=0;i<this.n;i++){
     const j=9*i
     const a=Math.min(t[j+u],t[j+3+u],t[j+6+u]),b=Math.max(t[j+u],t[j+3+u],t[j+6+u])
     const c=Math.min(t[j+v],t[j+3+v],t[j+6+v]),d=Math.max(t[j+v],t[j+3+v],t[j+6+v])
     cells[4*i]=-1
     if(b<lo[u]||a>hi[u]||d<lo[v]||c>hi[v])continue
     const u0=slot(a,lo[u],nu),u1=slot(b,lo[u],nu),v0=slot(c,lo[v],nv),v1=slot(d,lo[v],nv)
     // A broad plate is cheaper to test on every ray than to list in every cell.
     if((u1-u0+1)*(v1-v0+1)>40){big.push(i);continue}
     cells[4*i]=u0;cells[4*i+1]=u1;cells[4*i+2]=v0;cells[4*i+3]=v1
     for(let q=v0;q<=v1;q++)for(let p=u0;p<=u1;p++)start[q*nu+p+1]++
   }
   for(let c=0;c<nu*nv;c++)start[c+1]+=start[c]
   const list=new Uint32Array(start[nu*nv]),next=start.slice(0,nu*nv)
   for(let i=0;i<this.n;i++){
     if(cells[4*i]<0)continue
     for(let q=cells[4*i+2];q<=cells[4*i+3];q++)for(let p=cells[4*i];p<=cells[4*i+1];p++)list[next[q*nu+p]++]=i
   }
   return this.grids[k]={u,v,cell,nu,nv,start,list,big}
 }
 // First surface along a unit direction. The normal is turned toward the
 // ray. back is set when the ray met an outward face from behind, which
 // means that it began inside metal.
 cast(ox,oy,oz,dx,dy,dz,reach=9){
   const t=this.t
   let best=reach,found=-1,facing=0
   const test=k=>{
     const ax=t[k],ay=t[k+1],az=t[k+2],e1x=t[k+3]-ax,e1y=t[k+4]-ay,e1z=t[k+5]-az,e2x=t[k+6]-ax,e2y=t[k+7]-ay,e2z=t[k+8]-az
     const px=dy*e2z-dz*e2y,py=dz*e2x-dx*e2z,pz=dx*e2y-dy*e2x,det=e1x*px+e1y*py+e1z*pz
     if(det>-1e-12&&det<1e-12)return
     const inv=1/det,sx=ox-ax,sy=oy-ay,sz=oz-az,u=(sx*px+sy*py+sz*pz)*inv
     if(u<-1e-5||u>1.00001)return
     const qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x,v=(dx*qx+dy*qy+dz*qz)*inv
     if(v<-1e-5||u+v>1.00001)return
     const d=(e2x*qx+e2y*qy+e2z*qz)*inv
     if(d>1e-6&&d<best){best=d;found=k;facing=det}
   }
   const k=dx!==0&&dy===0&&dz===0?0:dy!==0&&dx===0&&dz===0?1:dz!==0&&dx===0&&dy===0?2:-1
   if(k<0||this.n<48)for(let i=0;i<this.n;i++)test(9*i)
   else{
     const g=this.grid(k),a=k===0?oy:k===1?oz:ox,b=k===0?oz:k===1?ox:oy
     if(a>=this.lo[g.u]&&a<=this.hi[g.u]&&b>=this.lo[g.v]&&b<=this.hi[g.v]){
       const p=Math.min(g.nu-1,Math.floor((a-this.lo[g.u])/g.cell)),q=Math.min(g.nv-1,Math.floor((b-this.lo[g.v])/g.cell))
       for(let j=g.start[q*g.nu+p],end=g.start[q*g.nu+p+1];j<end;j++)test(9*g.list[j])
     }
     for(let j=0;j<g.big.length;j++)test(9*g.big[j])
   }
   if(found<0)return null
   const f=found,back=facing<0
   let n=unit(cross([t[f+3]-t[f],t[f+4]-t[f+1],t[f+5]-t[f+2]],[t[f+6]-t[f],t[f+7]-t[f+1],t[f+8]-t[f+2]]))
   if(back)n=[-n[0],-n[1],-n[2]]
   return {d:best,x:ox+dx*best,y:oy+dy*best,z:oz+dz*best,nx:n[0],ny:n[1],nz:n[2],back,owner:this.own[f/9]}
 }
}

// Lamps, lenses and windows report or observe. Nothing may cover one, so the
// survey carries them as reserved metal.
const reserved=mesh=>{
 const m=Array.isArray(mesh.material)?mesh.material[0]:mesh.material
 return !!m&&(!!m.emissive?.getHex?.()||!!m.transparent||/glass|lens|cyan|glow|visor|display|amber|lamp|light/i.test(m.name||''))
}

// Add the triangles of one mesh. verts holds ship metres and whether the
// mesh is mirrored, so outside faces stay outside. box limits the region.
function pour(soup,mesh,verts,local,owner,box){
 const {at,flip}=verts,index=mesh.geometry.index,list=index?.array,count=index?index.count:at.length/3
 const second=flip?2:1,third=flip?1:2
 for(let i=0;i+2<count;i+=3){
   const p=3*(list?list[i]:i),q=3*(list?list[i+second]:i+second),r=3*(list?list[i+third]:i+third)
   if(box&&(Math.min(at[p],at[q],at[r])>box[3]||Math.max(at[p],at[q],at[r])<box[0]||
     Math.min(at[p+1],at[q+1],at[r+1])>box[4]||Math.max(at[p+1],at[q+1],at[r+1])<box[1]||
     Math.min(at[p+2],at[q+2],at[r+2])>box[5]||Math.max(at[p+2],at[q+2],at[r+2])<box[2]))continue
   soup.add(local(at[p],at[p+1],at[p+2]),local(at[q],at[q+1],at[q+2]),local(at[r],at[r+1],at[r+2]),owner)
 }
}

// Colours follow red_watch.py and yard.py. Four are read from the packed
// materials where they exist, so new parts match the clamps, bolts and
// marking plates already beside them. Names outside the finish schedule keep
// this response, take the armour coat and join the exterior light.
function stock(hull){
 const made=new Map()
 hull.traverse(o=>{
   const m=o.material
   if(o.isMesh&&m?.isMeshStandardMaterial&&!m.map&&!m.emissive.getHex()&&!made.has(m.name))made.set(m.name,m)
 })
 const paint=(hex,gain=1)=>new T.Color(hex).multiplyScalar(gain)
 const like=(name,hex)=>made.get(name)?.color.clone()||paint(hex)
 const rows=[
   [paint('#111F2C',.88),0,.48],[paint('#23374D',.88),0,.52],[paint('#23374D',1.056),0,.50],
   [like('Graphite','#1C2026'),0,.72],[like('Fit | ground steel','#9AA3A8'),.95,.30],[paint('#7C8386'),.85,.46],
   [paint('#0B1016'),0,.86],[like('Gold','#C4942B'),0,.50],[paint('#CBD1CF',.42).add(paint('#81909C',.58)),0,.50],
   [paint('#AD4037'),0,.48],[paint('#A68A4C'),1,.34],[paint('#040506'),0,.95],[paint('#8C9390'),.8,.56],
   [like('Alloy','#8D979D'),.9,.34],[paint('#6E767B'),.9,.56],[paint('#1B1E21'),0,.68]]
 const n=rows.length,rgb=new Uint8Array(4*n),orm=new Uint8Array(4*n)
 rows.forEach(([colour,metal,rough],i)=>{
   const hex=colour.getHex(T.SRGBColorSpace)
   rgb.set([hex>>16&255,hex>>8&255,hex&255,255],4*i)
   orm.set([255,Math.round(255*rough),Math.round(255*metal),255],4*i)
 })
 const sheet=(data,colour)=>{
   const map=new T.DataTexture(data,n,1,T.RGBAFormat)
   map.magFilter=map.minFilter=T.NearestFilter
   map.generateMipmaps=false
   if(colour&&T.SRGBColorSpace)map.colorSpace=T.SRGBColorSpace
   map.needsUpdate=true
   return map
 }
 const map=sheet(rgb,true),response=sheet(orm,false)
 const material=new T.MeshStandardMaterial({name:'Hardpoint | fittings',map,roughnessMap:response,metalnessMap:response,
   roughness:1,metalness:1,vertexColors:true})
 return {material,dispose(release=item=>item.dispose()){release(map);release(response);release(material)}}
}

// Hydraulic lubricator: hex body, neck and ball.
function nipple(K,at,d){
 K.hex(at,d,.009,.004,G.zinc)
 K.stud(add(at,d,.004),d,.003,.005,G.brass,6)
 K.stud(add(at,d,.0085),d,.0042,.0035,G.brass,8,.0012)
}

// Removable cover in a raised frame. The leaf sits 3 mm below the frame over
// a dark gasket, hinges at the foot and releases at two quarter-turn screws.
// u, v and n are right, up and out of the plate at o.
function hatch(K,o,u,v,n,W,H,paint=G.body){
 const B=(a,b,h)=>[o[0]+u[0]*a+v[0]*b+n[0]*h,o[1]+u[1]*a+v[1]*b+n[1]*h,o[2]+u[2]*a+v[2]*b+n[2]*h],f=.022
 K.box(B(0,0,0),[W+2*f+.006,H+2*f+.006,.0026],G.seal,0,u,v,n)
 for(const d of [-1,1]){
   K.box(B(0,d*(H+f)/2,.0027),[W+2*f,f,.0084],paint,.0016,u,v,n,.62)
   K.box(B(d*(W+f)/2,0,.0027),[f,H,.0084],paint,.0016,u,v,n,.62)
 }
 K.box(B(0,0,.0012),[W-.006,H-.006,.0054],paint,.0012,u,v,n,.5)
 const nx=Math.max(3,Math.round((W+f)/.058)),ny=Math.max(2,Math.round((H+f)/.058))
 for(const d of [-1,1]){
   for(let i=0;i<=nx;i++)K.screw(B((i/nx-.5)*(W+f),d*(H+f)/2,.0069),n,.0034)
   for(let j=1;j<ny;j++)K.screw(B(d*(W+f)/2,(j/ny-.5)*(H+f),.0069),n,.0034)
   K.screw(B(d*.3*W,H/2-.032,.0039),n,.0075)
   K.box(B(d*.3*W,H/2-.0165,.0042),[.004,.007,.0006],G.gold,0,u,v,n)
   K.stud(B(d*.037,.12*H,.0051),n,.002,.001,G.zinc,6)
 }
 for(const d of [-1,0,1]){
   const a=d*.32*W
   K.rod(B(a-.028,-H/2-.001,.0085),B(a+.028,-H/2-.001,.0085),.0042,G.zinc,8)
   K.box(B(a,-H/2+.011,.0044),[.046,.024,.0012],G.zinc,0,u,v,n)
 }
 K.tube(route([B(-.032,-.26*H,.003),B(-.032,-.26*H,.017),B(.032,-.26*H,.017),B(.032,-.26*H,.003)],.007,3),.0038,G.blast,6)
 K.box(B(0,.12*H,.0045),[.084,.02,.0012],G.alloy,0,u,v,n)
}

// Three fittings for level metal beside a bearing. c is on the surface, er
// points away from the axis and et runs round it. s scales the beam stock.
function lube(K,c,er,et,s){
 K.box(add(c,Z,.0095*s),[.046*s,.032*s,.022*s],G.graphite,.002,er,et,Z,.6)
 for(const d of [-1,1])K.screw(add(add(c,er,d*.0155*s),Z,.0205*s),Z,.0034)
 nipple(K,add(c,Z,.0205*s),Z)
 // Rigid feed into the race, ending at a banjo on the same fixed plate.
 K.tube(route([add(add(c,er,-.02*s),Z,.011*s),add(add(c,er,-.046*s),Z,.011*s),add(add(c,er,-.046*s),Z,-.001)],.011,3),.0034,G.steel,6)
 K.hex(add(c,er,-.046*s),Z,.010,.004,G.zinc)
}
function strap(K,c,er,et,s){
 const reach=.05*s,points=[]
 for(let k=0;k<=6;k++)points.push(add(add(c,et,(k/3-1)*reach),Z,.0052+.013*Math.sin(Math.PI*k/6)))
 for(let k=0;k<6;k++){
   const p=points[k],q=points[k+1],u=unit(sub(q,p))
   let w=cross(u,er)
   if(w[2]<0)w=[-w[0],-w[1],-w[2]]
   K.box(half(p,q),[span(p,q)+.0015,.014,.0024],G.braid,0,u,cross(w,u),w)
 }
 for(const d of [-1,1]){
   const p=add(c,et,d*reach)
   K.stud(p,Z,.0085,.0032,G.zinc,10)
   K.box(add(p,Z,.0046),[.016,.016,.0034],G.zinc,0,et,er,Z)
   K.hex(add(p,Z,.0063),Z,.0095,.0055,G.steel)
 }
}
function eye(K,c,er,et,s,coarse){
 K.turn(add(c,Z,-.0015),[[.03*s,0],[.03*s,.006],[.026*s,.0095],[0,.0095]],G.graphite,coarse?10:16,er,et,Z)
 for(let k=0;k<4;k++){
   const a=(k+.5)*TAU/4
   K.screw(add(add(add(c,er,.0205*s*Math.cos(a)),et,.0205*s*Math.sin(a)),Z,.008),Z,.003)
 }
 K.box(add(add(c,er,-.004*s),Z,.0125),[.012*s,.028*s,.009],G.graphite,.0012,er,et,Z)
 // Forged ring, folded down and resting 11 degrees off the plate.
 const lean=unit(add(er,Z,.2)),R=.022*s,r=.0042
 K.turn(add(add(c,er,.02*s),Z,.0148),Array.from({length:8},(_,k)=>[R+r*Math.cos(k*TAU/8),r*Math.sin(k*TAU/8)]),
   G.blast,coarse?10:14,lean,et,cross(lean,et),null,true)
}

// Local axes follow mount_fit.py at the stowed pose: right of the mount,
// toward its muzzles and away from the hull. Train and elevation are read
// from the exported motion and never assumed.
function survey(row,hull,spec,exterior,verts,boxOf){
 const {id,p}=row,tag=g=>spec.groups[g.name]
 const parts=hull.children.filter(g=>tag(g)?.mount===id)
 const about=(g,axis)=>tag(g).move?.find(k=>k.length>=12&&Math.abs(k[5+axis])>.9)
 const liftGroup=parts.find(g=>about(g,0)),turnGroup=parts.find(g=>!about(g,0)&&about(g,1))
 if(!liftGroup||!turnGroup)return null
 const e=about(liftGroup,0),t=about(turnGroup,1)
 for(const k of [e,t])if(Math.hypot(k[9]-p[0],k[10]-p[1],k[11]-p[2])>.002)return null
 // Elevation carries the muzzles away from the hull, which fixes ahead.
 const ay=p[1]>0?1:-1,az=-Math.sign(e[8]*e[5])*ay||-1,rx=-az*ay
 const local=(x,y,z)=>[rx*(x-p[0]),az*(z-p[2]),ay*(y-p[1])]
 const turn=new Soup(),lift=new Soup(),fixed=new Soup()
 const fill=(soup,group)=>group.traverse(mesh=>{
   if(mesh.isMesh&&mesh.geometry?.attributes?.position)pour(soup,mesh,verts(mesh),local,reserved(mesh)?1:0)
 })
 fill(turn,turnGroup);fill(lift,liftGroup)
 if(turn.n<12||lift.n<12||!(lift.hi[1]>-lift.lo[1]))return null
 const reach=Math.max(6.5,lift.hi[1]+.6)
 const box=[p[0]-6.5,p[1]-3,az>0?p[2]-6.5:p[2]-reach,p[0]+6.5,p[1]+3,az>0?p[2]+reach:p[2]+6.5]
 exterior.forEach((item,i)=>{
   if(item.tags.mount===id)return
   const b=boxOf(item)
   if(b[0]>box[3]||b[3]<box[0]||b[1]>box[4]||b[4]<box[1]||b[2]>box[5]||b[5]<box[2])return
   pour(fixed,item.mesh,verts(item.mesh),local,i,box)
 })
 fixed.frame([-6.5,-6.5,-3],[6.5,reach,3])
 const rail=row.kind==='rail'
 const m={id,rail,q:rail?1:.7,p,rx,ay,az,turnGroup,liftGroup,turn,lift,fixed,caps:{},claims:[],
   // Positive train swings the muzzles toward the ship's side.
   train:T.MathUtils.degToRad(t[8]*Math.sign(t[6]))*ay,elev:T.MathUtils.degToRad(Math.abs(e[8])),
   out:rx*p[0]>0?1:-1,widest:Math.max(-turn.lo[0],turn.hi[0],-turn.lo[1],turn.hi[1])}
 // Azimuth runs from the back of the mount toward the ship's side.
 m.polar=(r,a)=>[m.out*Math.sin(a)*r,-Math.cos(a)*r]
 m.top=(x,y)=>{const h=fixed.cast(x,y,1.8,0,0,-1);return h&&!h.back&&!exterior[h.owner].keep?h:null}
 // Is turning armour within height, or does it already enclose the point?
 m.struck=(x,y,z,height)=>{
   for(const s of [turn,lift]){const h=s.cast(x,y,z,0,0,1);if(h&&(h.d<height||h.back))return true}
   return false
 }
 // Footing on the hull side of the bearing, as mount_fit.Mount.seat. Hold
 // the fitting still and turn the mount over it.
 m.seat=(r,a,hr,ht,height)=>{
   const spots=[];let lo=1e9,hi=-1e9
   for(const i of [-1,0,1])for(const j of [-1,0,1]){
     const u=r+i*hr,[x,y]=m.polar(u,a+j*ht/u),h=m.top(x,y)
     if(!h||h.nz<.88)return null
     lo=Math.min(lo,h.z);hi=Math.max(hi,h.z);spots.push([x,y,h.z,h.owner])
   }
   if(hi-lo>.03)return null
   for(const [x,y,z] of spots)for(let k=0;k<=6;k++){
     const at=aboutZ([x,y,z],-m.train*k/6)
     if(m.struck(at[0],at[1],z+.002,hi+height-z+.012))return null
   }
   return {lo,hi,owner:spots[4][3]}
 }
 // Is the elevating mass within gap of a point given in its own stowed
 // axes, or round it? Six rays along those axes use the flat grids.
 const crowded=(q,gap)=>{
   for(const [dx,dy,dz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){
     const h=lift.cast(q[0],q[1],q[2],dx,dy,dz)
     if(h&&(h.d<gap||(h.back&&h.d<1.5)))return true
   }
   return false
 }
 // The guns also pass over fixed metal with the muzzles raised.
 m.lofted=(at,height)=>{
   for(const lifted of [.5,1])for(const trained of [0,.5,1])
     if(crowded(aboutX(aboutZ(at,-m.train*trained),-m.elev*lifted),height+.05))return true
   return false
 }
 // Space swept by the elevating mass, for a quick answer far from it.
 const swept=[[1e9,1e9,1e9],[-1e9,-1e9,-1e9]]
 for(let k=0;k<=6;k++)for(const x of [lift.lo[0],lift.hi[0]])for(const y of [lift.lo[1],lift.hi[1]])for(const z of [lift.lo[2],lift.hi[2]]){
   const c=aboutX([x,y,z],m.elev*k/6)
   for(let i=0;i<3;i++){swept[0][i]=Math.min(swept[0][i],c[i]);swept[1][i]=Math.max(swept[1][i],c[i])}
 }
 const near=at=>at.every((c,i)=>c>swept[0][i]-.2&&c<swept[1][i]+.2)
 // Clear air round a point carried on the turning armour. The guns rise
 // past it and it trains past the hull.
 m.open=at=>{
   const beside=near(at)
   for(let k=0;k<=6;k++){
     if(beside&&crowded(aboutX(at,-m.elev*k/6),.07))return false
     const r=aboutZ(at,m.train*k/6)
     for(const way of [-1,1]){const h=fixed.cast(r[0],r[1],r[2],0,0,way);if(h&&(h.d<.05||h.back))return false}
   }
   return true
 }
 // New fittings keep clear of each other as well as of the ship.
 m.clear=(c,r)=>!m.claims.some(k=>span(k,c)<k[3]+r)
 m.claim=(c,r)=>m.clear(c,r)&&!!m.claims.push([c[0],c[1],c[2],r])
 return m
}

// Retaining ring round each trunnion cap. The six yard studs clamp the cap.
// These hold its bearing cover, so they sit on a finer pitch near the rim.
function trunnions(m,kits,left){
 let fitted=0
 for(const side of [-1,1]){
   let centre=0
   const see=(y,z)=>{
     z+=centre
     const a=m.turn.cast(side*7,y,z,-side,0,0),b=m.lift.cast(side*7,y,z,-side,0,0),h=a&&(!b||a.d<=b.d)?a:b
     if(!h||h.back||Math.abs(h.nx)<.97)return null
     h.set=h===a?'turn':'lift'
     return h
   }
   // The finished cover is eccentric to the elevation pivot. Find its
   // actual centre from the upper and lower edges of the flat boss.
   const start=see(0,0)
   if(!start)continue
   const edge=dir=>{
     let at=0
     for(let r=.002;r<.35;r+=.002){
       const h=see(0,r*dir)
       if(!h||h.set!==start.set||Math.abs(h.x-start.x)>.002)break
       at=r*dir
     }
     return at
   }
   centre=.5*(edge(-1)+edge(1))
   // Walk out along the diagonals, between the studs, and list each land.
   let rho=9,rin=0,level=null,set=null,boss=null,sound=true
   for(const [cy,cz] of [[1,1],[-1,1],[-1,-1],[1,-1]]){
     const lands=[];let cur=null,miss=0
     for(let r=.004;r<.66&&miss<5;r+=.004){
       const h=see(cy*r*Math.SQRT1_2,cz*r*Math.SQRT1_2)
       if(!h){miss++;cur=null;continue}
       miss=0
       if(cur&&cur.set===h.set&&Math.abs(h.x-cur.x)<.0025)cur.r1=r
       else lands.push(cur={x:h.x,r0:r,r1:r,set:h.set})
     }
     const wide=lands.filter(l=>l.r1-l.r0>=.024)
     if(!wide.length){sound=false;break}
     // The packed boss stands 13–19 mm proud, depending on the mount.
     const step=wide[1]?side*(wide[0].x-wide[1].x):0,raised=wide[0].r0<.03&&step>.010&&step<.06
     const cap=raised?wide[1]:wide[0]
     if(cap.r0>.2||(level!==null&&(Math.abs(cap.x-level)>.003||cap.set!==set))){sound=false;break}
     level=cap.x;set=cap.set;rho=Math.min(rho,cap.r1);rin=Math.max(rin,cap.r0)
     if(raised)boss={x:wide[0].x,r:Math.min(boss?boss.r:9,wide[0].r1)}
   }
   m.caps[side]=sound&&rho<1?rho:.3
   if(!sound||rho<.09||rho-rin<.043)continue
   const K=kits[set],n=[side,0,0]
   m.claim([level,0,centre],rho+.2)
   const on=(y,z,x=level)=>{const h=see(y,z);return !!h&&!h.owner&&h.set===set&&Math.abs(h.x-x)<.002}
   const R=rho-Math.max(.014,.09*rho),count=Math.max(8,2*Math.round(Math.PI*R/.058))
   for(let i=0;i<count;i++){
     const a=(i+.5)*TAU/count,c=Math.cos(a),s=Math.sin(a)
     if(on(R*c,R*s)&&on((R+.009)*c,(R+.009)*s)&&on((R-.009)*c,(R-.009)*s))K.screw([level,R*c,centre+R*s],n,.0046)
   }
   if(boss&&boss.r>=.03)for(let i=0;i<6;i++){
     const a=i*TAU/6,y=.6*boss.r*Math.cos(a),z=.6*boss.r*Math.sin(a)
     if(on(y,z,boss.x))K.screw([boss.x,y,centre+z],n,.0036)
   }
   const mid=(rin+rho)/2*Math.SQRT1_2
   if(on(mid,mid)&&on(mid+.008,mid+.008)&&on(mid-.008,mid-.008))nipple(K,[level,mid,centre+mid],n)
   if(rho-rin>=.07&&[-.03,0,.03].every(d=>on(-mid+d*Math.SQRT1_2,-mid-d*Math.SQRT1_2))){
     const u=[0,Math.SQRT1_2,-Math.SQRT1_2],v=cross(n,u)
     K.box([level+side*.0005,-mid,centre-mid],[.06,.022,.0016],G.alloy,0,u,v,n)
     for(const d of [-1,1])K.stud([level+side*.0013,-mid+d*.025*u[1],centre-mid+d*.025*u[2]],n,.0022,.0012,G.zinc,6)
   }
   fitted++
 }
 if(fitted<2)left.push((2-fitted)+' trunnion rings')
}

// The rails push apart under load. Split yokes tie them at about a metre
// pitch, each measured across its own section with clear air to the deck, the
// carriage and its twin. A rigid sense line runs between two bulkhead unions
// on the same rail and is saddled to every yoke. All of it elevates with the
// guns and recoils with nothing, as the rails are exported.
function barrels(m,K,left,coarse){
 if(!m.rail)return
 const L=m.lift,sound=h=>h&&!h.back
 // Section of one rail at station f. Cheeks, top and foot are read clear of
 // the light guide, and a face may step by no more than 25 mm across itself.
 const probe=(side,f)=>{
   let o=null,i=null
   for(const z of [0,.09,-.09,.18,-.18]){
     o=L.cast(side*7,f,z,-side,0,0);i=L.cast(0,f,z,side,0,0)
     if(sound(o)&&sound(i)&&Math.abs(i.x)>=.085&&Math.abs(o.x-i.x)>.18&&Math.abs(o.x-i.x)<1.3)break
     o=null
   }
   if(!o)return null
   const centre=(o.x+i.x)/2,across=Math.abs(o.x-i.x),tops=[],feet=[]
   for(const e of [-.15,0,.15]){
     const a=L.cast(centre+e*across,f,4,0,0,-1),c=L.cast(centre+e*across,f,-4,0,0,1)
     if(!sound(a)||!sound(c))return null
     tops.push(a);feet.push(c)
   }
   if(tops.some(h=>h.owner)||feet.some(h=>h.owner))return null
   const crown=tops.reduce((p,q)=>q.z>p.z?q:p),sole=feet.reduce((p,q)=>q.z<p.z?q:p)
   if(crown.nz<.98||sole.nz>-.98||tops.some(h=>crown.z-h.z>.025)||feet.some(h=>h.z-sole.z>.025))return null
   const tall=crown.z-sole.z,zc=(crown.z+sole.z)/2
   if(!(tall>.18&&tall<1.4))return null
   const out=[],inn=[]
   for(const e of [-.15,.15]){
     const a=L.cast(side*7,f,zc+e*tall,-side,0,0),c=L.cast(0,f,zc+e*tall,side,0,0)
     if(!sound(a)||!sound(c)||Math.abs(a.nx)<.98||Math.abs(c.nx)<.98)return null
     out.push(side*a.x);inn.push(side*c.x)
   }
   if(Math.abs(out[0]-out[1])>.025||Math.abs(inn[0]-inn[1])>.025)return null
   const outer=side*Math.max(...out),inner=side*Math.min(...inn),w=Math.abs(outer-inner)
   if(!(w>.18&&w<1.3)||Math.abs(inner)<.085)return null
   // The sense line lies where the top was measured, toward the outer cheek.
   return {outer,inner,mid:(outer+inner)/2,w,top:crown.z,foot:sole.z,tall,
     lineX:centre+side*.15*across,deck:tops[side>0?2:0].z}
 }
 // The cheeks taper under a straight crown and light guide. At 80 mm
 // intervals 1–2 mm of taper is normal. Size each yoke from its own
 // section and require parallel, continuous metal under the sense line.
 const same=(a,b)=>Math.abs(a.outer-b.outer)<.004&&Math.abs(a.inner-b.inner)<.004&&
   Math.abs(a.lineX-b.lineX)<.002&&Math.abs(a.top-b.top)<.003&&
   Math.abs(a.foot-b.foot)<.003&&Math.abs(a.deck-b.deck)<.003
 const clear=(s,side,f)=>{
   // No lamp under either tie bar.
   for(let x=Math.min(s.inner,s.outer)+.01;x<Math.max(s.inner,s.outer);x+=.02)for(const [from,way] of [[4,-1],[-4,1]]){
     const h=L.cast(x,f,from,0,0,way)
     if(!h||h.owner)return false
   }
   for(const y of [f-.03,f+.03]){
     for(const z of [s.foot+.1*s.tall,s.top-.1*s.tall])if(m.turn.cast(s.outer+side*.004,y,z,side,0,0,.12))return false
     if(m.turn.cast(s.mid,y,s.foot-.004,0,0,-1,.12))return false
   }
   // Carry the yoke round with the mount. Nothing on the hull may come
   // within 120 mm of its foot.
   for(let k=0;k<=6;k++)for(const x of [s.inner,s.mid,s.outer]){
     const at=aboutZ([x,f,0],m.train*k/6)
     if(m.fixed.cast(at[0],at[1],s.foot-.004,0,0,-1,.12))return false
   }
   return true
 }
 // Lit span of one cheek under a yoke, or null. A light guide stays in full
 // view between an upper and a lower clamp.
 const lamp=(s,from,way,f)=>{
   let lo=9,hi=-9
   for(const y of [f-.02,f,f+.02])for(let z=s.foot+.004;z<s.top-.003;z+=.006){
     const h=L.cast(from,y,z,way,0,0)
     if(h&&h.owner){lo=Math.min(lo,z);hi=Math.max(hi,z)}
   }
   return hi>-9?[lo-.012,hi+.012]:null
 }
 const yoke=(s,side,f)=>{
   const t=.012,b=.05,tb=.016,zc=(s.top+s.foot)/2,z0=s.foot-tb+.0015,z1=s.top+tb-.0015
   for(const [x,way,from] of [[s.outer,side,side*7],[s.inner,-side,0]]){
     const band=lamp(s,from,-way,f),xc=x+way*(t/2-.0015)
     const plate=(a,c)=>{if(c-a>.012)K.box([xc,f,(a+c)/2],[t,b,c-a],G.graphite,.002)}
     if(band){plate(z0,band[0]);plate(band[1],z1)}
     else{
       K.box([x+way*.0002,f,zc],[.003,b+.012,s.tall-.012],G.seal)
       plate(z0,z1)
     }
     for(const z of [s.top+tb/2-.0015,s.foot-tb/2+.0015])for(const d of [-1,1])
       K.screw([x+way*(t-.0015),f+d*.013,z],[way,0,0],.0046)
   }
   for(const [z,way] of [[s.top,1],[s.foot,-1]]){
     K.box([s.mid,f,z+way*.0002],[s.w-.012,b+.012,.003],G.seal)
     K.box([s.mid,f,z+way*(tb/2-.0015)],[s.w+.001,b-.01,tb],G.graphite,.002)
   }
 }
 const saddle=(x,y,z,r,bolted)=>{
   K.box([x,y,z+r+.001],[2*r+.008,.012,.002],G.zinc)
   for(const d of [-1,1]){
     K.box([x+d*(r+.003),y,z-.0015],[.002,.012,2*r+.003],G.zinc)
     if(!bolted)continue
     K.box([x+d*(r+.011),y,z-r-.003],[.018,.012,.004],G.zinc)
     K.screw([x+d*(r+.013),y,z-r-.001],Z,.003)
   }
 }
 // The line clears each tie bar by 3 mm and stands on blocks between them.
 const line=(s,side,a,b,at)=>{
   const x=s.lineX,r=.008,z=s.top+.016+r+.003
   K.tube(route([[x,a,s.deck-.004],[x,a,z],[x,b,z],[x,b,s.deck-.004]],.03,4),r,G.steel,coarse?6:8)
   for(const y of [a,b]){
     K.hex([x,y,s.deck],Z,.022,.009,G.zinc)
     K.stud([x,y,s.deck+.009],Z,.0105,.007,G.zinc,8)
   }
   for(const f of at)saddle(x,f,z,r,true)
   if(coarse)return
   for(let y=a+.2;y<b-.2;y+=.44){
     if(at.some(f=>Math.abs(f-y)<.09))continue
     K.box([x,y,(s.deck-.0015+z-r)/2],[.026,.018,z-r-s.deck+.0015],G.graphite)
     saddle(x,y,z,r,false)
   }
 }
 let yokes=0
 for(const side of [-1,1]){
   const runs=[];let run=null
   for(let f=1.4;f<L.hi[1]-.1;f+=.08){
     const s=probe(side,f)
     if(s&&run&&same(s,run.last)&&Math.abs(s.top-run.s.top)<.002&&Math.abs(s.deck-run.s.deck)<.002&&Math.abs(s.lineX-run.s.lineX)<.002){run.b=f;run.last=s}
     else{if(run)runs.push(run);run=s?{a:f,b:f,s,last:s}:null}
   }
   if(run)runs.push(run)
   for(const {a,b,s} of runs){
     if(b-a<.72)continue
     const count=Math.min(8,Math.max(1,Math.round((b-a)/1.04))),at=[]
     for(let k=0;k<count;k++){
       const f=a+(k+.5)*(b-a)/count
       const seat=probe(side,f),a0=probe(side,f-.03),a1=probe(side,f+.03)
       if(!seat||!a0||!a1||!same(seat,a0)||!same(seat,a1)||!clear(seat,side,f))continue
       yoke(seat,side,f);at.push(f);yokes++
     }
     if(at.length&&b-a>1.3)line(s,side,a+.14,b-.14,at)
   }
 }
 if(!yokes)left.push('rail yokes')
}

// One framed service cover on each flank of the carriage, on a single plate
// clear of the trunnion cap and its maintenance pin.
function panels(m,K,left){
 const T0=m.turn,L=m.lift,q=m.q
 let fitted=0
 for(const side of [-1,1]){
   const see=(y,z)=>{
     const a=T0.cast(side*7,y,z,-side,0,0)
     return a&&!a.back&&!a.owner&&!L.cast(side*7,y,z,-side,0,0,a.d)?a:null
   }
   const keep=(m.caps[side]||.3)+.34
   search:for(const [W,H] of [[.46*q,.30*q],[.36*q,.24*q],[.32*q,.22*q]])for(const fz of [.5,.38,.62])for(const fy of [.55,.4,.7,.25,.85]){
     const y=T0.lo[1]*fy,z=T0.lo[2]+fz*(T0.hi[2]-T0.lo[2])
     if(Math.hypot(y,z)<keep+Math.hypot(W,H)/2)continue
     const c=see(y,z)
     if(!c||Math.abs(c.nx)<.5)continue
     const o=[c.x,c.y,c.z],n=[c.nx,c.ny,c.nz],u=unit(cross(Z,n)),v=cross(n,u)
     const at=(a,b,h=0)=>[o[0]+u[0]*a+v[0]*b+n[0]*h,o[1]+u[1]*a+v[1]*b+n[1]*h,o[2]+u[2]*a+v[2]*b+n[2]*h]
     // One plate under the whole frame, with no lettering or seam.
     let flat=true
     for(let i=0;i<7&&flat;i++)for(let j=0;j<5&&flat;j++){
       const point=at((i/6-.5)*(W+.11),(j/4-.5)*(H+.11)),h=see(point[1],point[2])
       flat=!!h&&Math.abs(dot(sub([h.x,h.y,h.z],o),n))<.0012&&dot([h.nx,h.ny,h.nz],n)>.9995
     }
     if(!flat)continue
     const corners=[at(0,0,.014)]
     for(const i of [-1,1])for(const j of [-1,1])corners.push(at(i*(W/2+.03),j*(H/2+.03),.014))
     if(!corners.every(point=>m.open(point,n,.014))||!m.claim(o,Math.hypot(W,H)/2+.06))continue
     hatch(K,o,u,v,n,W,H)
     fitted++
     break search
   }
 }
 if(fitted<2)left.push((2-fitted)+' service covers')
}

// Grabs on the roof and rungs up the back, so a hand can reach the louvres
// and the cover latches. Bars are 21 to 23 mm and stand 55 to 70 mm off.
function holds(m,K,left,coarse){
 const T0=m.turn,L=m.lift,q=m.q,wide=Math.min(-T0.lo[0],T0.hi[0])
 const view=(ox,oy,oz,dx,dy,dz)=>{
   const a=T0.cast(ox,oy,oz,dx,dy,dz)
   return a&&!a.back&&!a.owner&&!L.cast(ox,oy,oz,dx,dy,dz,a.d)?a:null
 }
 const aft=(x,z)=>view(x,-7,z,0,1,0),down=(x,y)=>view(x,y,4,0,0,-1)
 // Plane under one foot. Five rays must agree.
 const foot=(see,a,b)=>{
   const c=see(a,b)
   if(!c)return null
   const o=[c.x,c.y,c.z],n=[c.nx,c.ny,c.nz]
   for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
     const h=see(a+i*.02,b+j*.02)
     if(!h||Math.abs(dot(sub([h.x,h.y,h.z],o),n))>.0015||dot([h.nx,h.ny,h.nz],n)<.999)return null
   }
   return {o,n}
 }
 // Both feet on one plane, nothing standing between them and clear air
 // round the bar.
 const sound=(A,B,mid,stand)=>{
   if(!mid||dot(A.n,B.n)<.999||Math.abs(dot(sub(B.o,A.o),A.n))>.003||dot(sub([mid.x,mid.y,mid.z],A.o),A.n)>.02)return false
   return [A.o,B.o,half(A.o,B.o)].every(point=>m.open(add(point,A.n,stand),A.n,stand))
 }
 const hold=(A,B,n,stand,r)=>{
   let a=sub(B,A)
   a=unit(add(a,n,-dot(a,n)))
   const c=cross(n,a)
   K.tube(route([add(A,n,-.002),add(A,n,stand),add(B,n,stand),add(B,n,-.002)],.022,4),r,G.blast,coarse?6:10)
   for(const at of [A,B]){
     K.box(add(at,n,.0015),[.032,.054,.006],G.graphite,.0015,a,c,n,.6)
     K.turn(add(at,n,.0045),[[r+.004,0],[r+.001,.006],[.84*r,.006]],G.graphite,10,a,c,n)
     for(const d of [-1,1])K.screw(add(add(at,c,d*.019),n,.0045),n,.0034)
   }
 }
 let grabs=0
 const reach=.34*q+.06
 for(const s of [m.out,-m.out]){
   roof:for(const f of [.68,.56,.44]){
     const x=s*f*wide
     for(let y=-.4;y>T0.lo[1]+.4;y-=.18){
       const A=foot(down,x,y-reach/2),B=foot(down,x,y+reach/2)
       if(!A||!B||A.n[2]<.5||!sound(A,B,down(x,y),.055)||!m.claim(half(A.o,B.o),reach/2+.06))continue
       hold(A.o,B.o,A.n,.055,.0115)
       grabs++
       break roof
     }
   }
 }
 if(!grabs)left.push('roof grabs')
 const len=.25*q+.05
 let ladder=[]
 columns:for(const f of [.6,.72,.48,.36])for(const s of [m.out,-m.out]){
   const x=s*f*wide
   let run=[]
   for(let z=T0.lo[2]+.22;z<T0.hi[2]-.06;z+=.28){
     const A=foot(aft,x-len/2,z),B=foot(aft,x+len/2,z)
     if(A&&B&&A.n[1]<-.5&&m.clear(half(A.o,B.o),len/2+.05)&&sound(A,B,aft(x,z),.07))run.push([A,B])
     else{if(run.length>ladder.length)ladder=run;run=[]}
   }
   if(run.length>ladder.length)ladder=run
   if(ladder.length>=4)break columns
 }
 if(ladder.length<2){left.push('boarding rungs');return}
 for(const [A,B] of ladder.slice(0,6)){
   hold(A.o,B.o,A.n,.07,.0105)
   m.claims.push([...half(A.o,B.o),len/2+.05])
 }
}

// Between the hold-down plates of the fixed race. Each site is level, bolted
// to the hull side of the bearing and clear of the turning armour through
// the whole train, as the yard proved its clamps.
function race(m,host,left){
 const q=m.q,count=m.rail?16:10,s=q<1?.8:1
 let fitted=0
 for(let i=0;i<count;i++){
   const a=i*TAU/count-Math.PI
   let site=null,r=0
   // Survey each 30 mm band at its centre. The furthest banjo foot
   // reaches 52 mm radially and the strap ends 59 mm tangentially.
   for(let step=0;step<24&&!site;step++){
     r=.82*m.widest+.03*(step+.5)
     const seat=m.seat(r,a,.054*s,.064*s,.055)
     if(seat&&seat.hi-seat.lo<.006)site=seat
   }
   if(!site)continue
   const K=host(site.owner),[x,y]=m.polar(r,a),c=[x,y,site.hi]
   if(!K||m.lofted(c,.06))continue
   const er=[m.out*Math.sin(a),-Math.cos(a),0],et=[m.out*Math.cos(a),Math.sin(a),0]
   ;[eye,lube,strap][i%3](K,c,er,et,s)
   fitted++
 }
 if(fitted<count/2)left.push((count-fitted)+' of '+count+' race fittings')
}

// Pad hardware from ground_kit.py, which gives the shoe in metres about the
// pad centre. Every seat is checked against the packed shoe before a part
// goes on, and everything stays under 50 mm so the stowed nest still closes
// over it. The parts travel with the shoe and its last stage.
function pads(hull,spec,verts,batchFor,coarse){
 const shoe=hull.children.find(g=>{
   const k=spec.groups[g.name]
   return k?.gate==='gear'&&k.move?.length===1&&k.move[0].length===5&&Math.abs(k.move[0][3]+4.8)<.01
 })
 if(!shoe||!Array.isArray(spec.feet))return 0
 const soup=new Soup()
 shoe.traverse(mesh=>{
   if(mesh.isMesh&&mesh.geometry?.attributes?.position)pour(soup,mesh,verts(mesh),(x,y,z)=>[x,y,z],reserved(mesh)?1:0)
 })
 if(!soup.n)return 0
 const PLATE=-4.112
 let fitted=0
 for(const [px,pz] of spec.feet)for(const side of [-1,1]){
   // Across the ship, toward the bow and up from the datum.
   const x0=side*px,K=kit(batchFor(shoe),[x0,0,pz],X,[0,0,-1],Y)
   const on=(dx,dy,z)=>{
     const h=soup.cast(x0+dx,-3,pz-dy,0,-1,0,2)
     return !!h&&!h.back&&!h.owner&&Math.abs(h.y-z)<.004
   }
   // Load cell cover between the two strut eyes.
   if([[0,0],[.15,.1],[-.15,.1],[.15,-.1],[-.15,-.1]].every(([a,b])=>on(a,b,PLATE))){
     hatch(K,[0,0,PLATE],X,Y,Z,.24,.15,G.slate)
     fitted++
   }
   for(const a of [-1,1])for(const b of [-1,1]){
     const c=[a*.37,b*.28,PLATE],er=[a,0,0]
     if(!on(c[0],c[1],PLATE)||!on(c[0]+.05,c[1],PLATE)||!on(c[0]-.05,c[1],PLATE))continue
     eye(K,c,er,cross(Z,er),1,coarse)
     fitted++
   }
   // Every second knuckle of both hinges, on its crown.
   for(const j of [-1,1])for(const i of [0,2,4,6]){
     const dx=(i-3)*.28,dy=j*.965
     if(!on(dx,dy,-4.076))continue
     nipple(K,[dx,dy,-4.0765],Z)
     fitted++
   }
   // Data plate on the outboard side beam, on the side away from the clevis.
   const dy=side*.25,beam=soup.cast(x0+side*.98,-4.073,pz-dy,-side,0,0,.5)
   if(beam&&!beam.back&&!beam.owner&&Math.abs(beam.x-(x0+side*.645))<.004){
     K.box([side*.6455,dy,-4.073],[.075,.03,.0016],G.alloy,0,Y,Z,[side,0,0])
     for(const d of [-1,1])K.stud([side*.6462,dy+d*.031,-4.073],[side,0,0],.0022,.0012,G.zinc,6)
     fitted++
   }
 }
 return fitted
}

function surveyHull(hull,spec,report,batchFor,coarse){
 const inverse=new T.Matrix4().copy(hull.matrixWorld).invert(),matrix=new T.Matrix4()
 const cache=new Map()
 // Ship metres for one mesh, read once however many mounts it lies under.
 const verts=mesh=>{
   let v=cache.get(mesh)
   if(!v){
     const p=mesh.geometry.attributes.position,e=matrix.multiplyMatrices(inverse,mesh.matrixWorld).elements
     const at=new Float32Array(3*p.count)
     for(let i=0;i<p.count;i++){
       const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
       at[3*i]=e[0]*x+e[4]*y+e[8]*z+e[12];at[3*i+1]=e[1]*x+e[5]*y+e[9]*z+e[13];at[3*i+2]=e[2]*x+e[6]*y+e[10]*z+e[14]
     }
     cache.set(mesh,v={at,flip:matrix.determinant()<0})
   }
   return v
 }
 // The flight exterior. Berth and station equipment come and go with the
 // place, so they neither carry a fitting nor stand in its way.
 const exterior=[]
 for(const group of hull.children){
   const tags=spec.groups[group.name]
   if(!tags||tags.layer==='inside'||tags.gate==='apron'||tags.gate==='station'||tags.suit||tags.screen)continue
   group.traverse(mesh=>{if(mesh.isMesh&&mesh.geometry?.attributes?.position)exterior.push({mesh,group,tags,keep:reserved(mesh)})})
 }
 const boxOf=item=>{
   if(!item.box){
     const g=item.mesh.geometry
     if(!g.boundingBox)g.computeBoundingBox()
     const b=g.boundingBox.clone().applyMatrix4(matrix.multiplyMatrices(inverse,item.mesh.matrixWorld))
     item.box=[b.min.x,b.min.y,b.min.z,b.max.x,b.max.y,b.max.z]
   }
   return item.box
 }
 for(const row of spec.hull||[]){
   if(row.kind!=='rail'&&row.kind!=='beam')continue
   const left=report.mounts[row.id]=[]
   try{
     const m=survey(row,hull,spec,exterior,verts,boxOf)
     if(!m){left.push('survey');continue}
     const kits=new Map()
     const K=group=>{
       let k=kits.get(group)
       if(!k)kits.set(group,k=kit(batchFor(group),m.p,[m.rx,0,0],[0,0,m.az],[0,m.ay,0]))
       return k
     }
     // Only plate that never moves may carry a fixed fitting.
     const host=owner=>{
       const item=exterior[owner]
       return item&&!item.tags.move&&!item.tags.gate?K(item.group):null
     }
     const turn=K(m.turnGroup),lift=K(m.liftGroup)
     trunnions(m,{turn,lift},left)
     barrels(m,lift,left,coarse)
     panels(m,turn,left)
     holds(m,turn,left,coarse)
     if(!coarse)race(m,host,left)
   }catch(err){
     left.push('error: '+(err?.message||err))
   }
 }
 try{
   report.pads=pads(hull,spec,verts,batchFor,coarse)
 }catch(err){
   report.gear='error: '+(err?.message||err)
 }
}

// Read the measurements baked from this GLB. Older browsers and loose
// modules can survey the same hull locally instead.
export async function loadHardpoints(hull,spec){
 if(typeof __VIGILANT_HARDPOINTS__==='undefined'||typeof DecompressionStream==='undefined')
   return fitHardpoints(hull,spec)
 const encoded=__VIGILANT_HARDPOINTS__
 const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(encoded):Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
 return fitHardpoints(hull,spec,await new Response(stream).json())
}

// Call once, after the ship is loaded and before fitMaterials. Returns what
// was fitted and what each mount had to leave off.
export function fitHardpoints(hull,spec,schedule=null,record=null){
 if(hull?.userData?.hardpoints)return hull.userData.hardpoints
 const report={meshes:0,triangles:0,mounts:{},pads:0,dispose(){}}
 if(!hull?.children?.length||!spec?.groups)return report
 hull.updateMatrixWorld(true)
 const batches=new Map()
 const batchFor=group=>{
   let b=batches.get(group)
   if(!b){
     batches.set(group,b=new Batch())
     if(record){b.record=record.kits;b.group=group.name}
   }
   return b
 }
 if(schedule){
   const fit=coarse?schedule.touch:schedule.desktop
   const groups=new Map(hull.children.map(g=>[g.name,g]))
   report.pads=fit.pads
   report.mounts=fit.mounts
   for(const [name,o,x,y,z,ops] of fit.kits){
     const group=groups.get(name)
     if(!group)throw Error('Missing hardpoint carrier '+name)
     const k=kit(batchFor(group),o,x,y,z)
     for(const index of ops){
       const [op,...args]=schedule.parts[index]
       k[op](...args)
     }
   }
 }else{
   surveyHull(hull,spec,report,batchFor,record?.coarse??coarse)
   if(record)return report
 }
 hull.userData.hardpoints=report
 if(![...batches.values()].some(b=>b.index.length))return report
 const {material,dispose}=stock(hull)
 report.dispose=dispose
 for(const [group,batch] of batches){
   if(!batch.index.length)continue
   const mesh=new T.Mesh(batch.geometry(),material)
   mesh.name='Hardpoint / '+group.name
   // Solid to a pointer, and never a control.
   mesh.userData.passive=true
   let like=null
   group.traverse(o=>{if(!like&&o.isMesh)like=o})
   if(like)mesh.layers.mask=like.layers.mask
   // Geometry is in ship metres. Undo the carrier's own packing transform.
   mesh.matrixAutoUpdate=false
   mesh.matrix.copy(group.matrixWorld).invert().multiply(hull.matrixWorld)
   group.add(mesh)
   mesh.updateMatrixWorld(true)
   report.meshes++
   report.triangles+=batch.index.length/3
 }
 return report
}
