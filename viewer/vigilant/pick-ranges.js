import {Box3,Matrix4,Ray,Mesh} from 'three'

// Meshopt preserves spatial locality within each packet of triangles. Test
// local-space bounds first, then let Three perform its usual exact raycast
// on the runs that survive. Never replace the exported vertex or index data.
const span=96*3
function compile(g){
 const p=g.attributes.position,index=g.index
 const n=index.count,positions=p.array,indices=index.array
 const boxes=new Float32Array(Math.ceil(n/span)*6)
 for(let start=0,k=0;start<n;start+=span){
   let x=Infinity,y=Infinity,z=Infinity,u=-Infinity,v=-Infinity,w=-Infinity
   const end=Math.min(n,start+span)
   for(let i=start;i<end;i++){
     const j=indices[i]*3,a=positions[j],b=positions[j+1],c=positions[j+2]
     x=Math.min(x,a);y=Math.min(y,b);z=Math.min(z,c)
     u=Math.max(u,a);v=Math.max(v,b);w=Math.max(w,c)
   }
   boxes[k++]=x;boxes[k++]=y;boxes[k++]=z
   boxes[k++]=u;boxes[k++]=v;boxes[k++]=w
 }
 return {boxes,p,index,version:p.version,indexVersion:index.version}
}
function supported(mesh){
 const g=mesh.geometry,p=g.attributes.position
 return p?.array instanceof Float32Array&&p.itemSize===3&&!p.isInterleavedBufferAttribute&&
   !g.index?.isInterleavedBufferAttribute&&mesh.raycast===Mesh.prototype.raycast&&g.index?.count>=4096&&
   !mesh.morphTargetInfluences&&!Array.isArray(mesh.material)&&g.drawRange.start===0&&g.drawRange.count===Infinity
}
export function pickRanges(meshes){
 const cache=new WeakMap(),ray=new Ray(),inverse=new Matrix4(),box=new Box3()
 const hitsBox=(bounds,i)=>{
   box.min.fromArray(bounds,i*6);box.max.fromArray(bounds,i*6+3)
   return ray.intersectsBox(box.expandByScalar(.000001))
 }
 // Warm bounds only with spare time after paint. A click can always build
 // just the missing ranges that its ray actually encounters, even on
 // browsers without idle callbacks.
 let task,cursor=0
 function warm(deadline){
   task=undefined
   const start=performance.now()
   while(cursor<meshes.length&&deadline.timeRemaining()>2&&performance.now()-start<3){
     const mesh=meshes[cursor++]
     if(supported(mesh)&&!cache.has(mesh.geometry))cache.set(mesh.geometry,compile(mesh.geometry))
   }
   if(cursor<meshes.length)task=requestIdleCallback(warm)
 }
 if(typeof requestIdleCallback==='function')task=requestIdleCallback(warm)
 const pick=probe=>{
   const hits=[]
   for(const mesh of meshes){
     if(!mesh.layers.test(probe.layers))continue
     let root=mesh
     while(root.visible&&root.parent)root=root.parent
     if(!root.visible)continue
     if(!supported(mesh)){mesh.raycast(probe,hits);continue}
     const g=mesh.geometry,p=g.attributes.position
     ray.copy(probe.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert())
     if(g.boundingBox&&!ray.intersectsBox(g.boundingBox))continue
     let info=cache.get(g)
     // A moved lever can leave its original bounds between two clicks.
     if(!info||info.p!==p||info.index!==g.index||info.version!==p.version||info.indexVersion!==g.index.version){
       cache.set(g,info=compile(g))
     }
     const {boxes}=info
     try{
       for(let i=0;i<boxes.length/6;i++){
         if(!hitsBox(boxes,i))continue
         const first=i
         while(i+1<boxes.length/6&&hitsBox(boxes,i+1))i++
         g.setDrawRange(first*span,(i+1-first)*span)
         mesh.raycast(probe,hits)
       }
     }finally{g.setDrawRange(0,Infinity)}
   }
   return hits.sort((a,b)=>a.distance-b.distance)
 }
 pick.dispose=()=>{if(task!==undefined)cancelIdleCallback(task)}
 return pick
}
