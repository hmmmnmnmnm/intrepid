import * as T from 'three'
import {die} from './cabinet.js'

// Keep the covered looms and machined ports in view down the passage.
// Beyond arm's reach the lid, clamp and union profiles still read, even
// when an individual thread crest is smaller than a pixel.
function distantCover(name,width){
 const {plate:P,round:C,build}=die()
 if(name==='loom'){
   const cut=270*(1-width/520)
   P(0,32.5,20.4,540-2*cut,283,34.4,0x3c4448)
   for(let i=0;i<4;i++){
     const y=i*65-65
     P(0,y,23.6,466-2*cut,60,3.6,0x697378)
     for(const s of [-1,1])P(s*(225-cut),y,24,8,42,1,[0xcf8a3a,0x38b8dc,0x2a7fc0,0xa3553a][i])
   }
   for(const x of [cut-251,0,251-cut])P(x,32.5,24,30,277,4,0x989892)
 }else{
   C(0,0,-7.5,94.5,10.2,0x697378,16)
   C(0,0,-2,67,1,name==='aqua'?0x4fc3d6:0xe3a143,16)
   C(0,0,0,62,4,0x989892,16)
   C(0,0,5,49,6,0x989892,16)
   C(0,0,8,44,1,0x111516,16)
   C(0,0,8.5,30,1,0x989892,16)
 }
 return build()
}

// Identify exposed jacket fittings by their manufactured front face.
// Do not assume every service socket sits in the middle of a wall tile.
// Faces at junctions are frequently omitted, and pitch changes by run.
export function findJackets(root){
 const anchors=[],seen=new Set()
 root.traverse(m=>{
   if(!m.isMesh)return
   const key=m.material.name.replace(/^Deck *\| */,'').split('.')[0]
   if(!['trace','aqua','amber'].includes(key))return
   const g=m.geometry,p=g.attributes.position,n=g.attributes.normal,index=g.index.array
   for(let k=0;k<index.length;k+=3){
     const i=index[k],j=index[k+1],l=index[k+2]
     const dx=Math.round(n.getX(i)),dz=Math.round(n.getZ(i))
     if(Math.abs(dx)+Math.abs(dz)!==1)continue
     const span=f=>{
       const a=f(i),b=f(j),c=f(l),hi=Math.max(a,b,c),lo=Math.min(a,b,c)
       return [hi-lo,(hi+lo)*.5]
     }
     const [h,y]=span(t=>p.getY(t))
     if(Math.abs(h-(key==='trace'?.023:.014))>.0013)continue
     const [w,u]=span(t=>p.getX(t)*dz-p.getZ(t)*dx)
     if(key==='trace'?w<.347||w>.524:Math.abs(w-.083)>.0014)continue
     const [d,z]=span(t=>p.getZ(t)*dz+p.getX(t)*dx)
     if(d>.0001)continue
     const id=[dx,dz,y,u,z].map(v=>Math.round(v*1000)).join('/')
     if(seen.has(id))continue
     seen.add(id)
     anchors.push({key,x:z*dx+u*dz,y,z:z*dz-u*dx,dx,dz,w})
   }
 })
 return anchors
}

// Fronts are replaced in local coordinates. Reuse a short list of dies
// so all repeated fittings have the same stock and edge response.
export function mountJackets(hull,spec,build){
 const root=hull.children.find(o=>spec.groups[o.name]?.system==='tubes'&&!spec.groups[o.name]?.gate)
 const anchors=findJackets(root)
 const cases=new Map(),stock=new T.MeshStandardMaterial({vertexColors:true,metalness:.36,roughness:.41})
 stock.name='Deck | machined'
 for(const item of anchors){
   const {x,y,z,dx,dz,key,w}=item
   const name=key==='trace'?'loom':key
   // Cut the extrusion to length. End caps and circular screw heads
   // retain the same dimensions on short spans as on the 520 mm runs.
   const width=key==='trace'?Math.round(w*1000):0,id=name+width
   if(!cases.has(id))cases.set(id,{close:build(name,width),distant:distantCover(name,width)})
   item.forms=cases.get(id)
   const part=new T.Mesh(item.forms.close,stock)
   part.position.set(x,y,z);part.rotation.y=Math.atan2(dx,dz)
   part.matrixAutoUpdate=false;part.updateMatrix()
   part.visible=false;item.part=part
   root.add(part)
 }
 let lastX=Infinity,lastY=Infinity,lastZ=Infinity
 function update(camera){
   if(!root.visible)return
   const {x,y,z}=camera.position
   if((x-lastX)**2+(y-lastY)**2+(z-lastZ)**2<.0064)return
   lastX=x;lastY=y;lastZ=z
   for(const b of anchors){
     const u=x-b.x,w=z-b.z
     const d2=u*u+w*w+(y-b.y)**2
     b.part.visible=d2<144&&u*b.dx+w*b.dz>0
     if(b.part.visible)b.part.geometry=d2<18?b.forms.close:b.forms.distant
   }
 }
 update.dispose=()=>{for(const {close,distant} of cases.values()){close.dispose();distant.dispose()}}
 return update
}
