// One multi-source breadth-first tree per deck. Use the same five-centimetre
// walk grid and keep-outs as interior_check.py. Doors remain operable en route.
const cache=new WeakMap()
const scale=20
function buildTree(layout,ladders){
 const {walk,blocks}=layout
 const x0=Math.floor(Math.min(...walk.map(r=>r[0]))*scale)-1
 const z0=Math.floor(Math.min(...walk.map(r=>r[1]))*scale)-1
 const w=Math.ceil(Math.max(...walk.map(r=>r[2]))*scale)+2-x0
 const h=Math.ceil(Math.max(...walk.map(r=>r[3]))*scale)+2-z0
 const parent=new Int32Array(w*h),queue=new Int32Array(w*h)
 const at=([x,z])=>(Math.round(z*scale)-z0)*w+Math.round(x*scale)-x0
 const coords=i=>[(x0+i%w)/scale,(z0+Math.floor(i/w))/scale]
 // Zero is a wall (including the sentinel border), -1 an unvisited cell.
 function fill([x,z,u,t],margin,value){
   const a=Math.max(1,Math.ceil((x-margin)*scale)-x0),b=Math.min(w-2,Math.floor((u+margin)*scale)-x0)
   const start=Math.max(1,Math.ceil((z-margin)*scale)-z0),end=Math.min(h-2,Math.floor((t+margin)*scale)-z0)
   for(let row=start;row<=end;row++)parent.fill(value,row*w+a,row*w+b+1)
 }
 for(const rect of walk)fill(rect,0,-1)
 for(const rect of blocks)fill(rect,.095,0)
 let tail=0
 const roots=ladders.map(at)
 for(const index of roots)if(parent[index]===-1){
   queue[tail++]=index;parent[index]=index
 }
 const steps=[w,-w,1,-1]
 for(let i=0;i<tail;i++){
   const cell=queue[i]
   for(const offset of steps){
     const next=cell+offset
     if(parent[next]!==-1)continue
     parent[next]=cell;queue[tail++]=next
   }
 }
 return point=>{
   let end=at(point)
   if(!(parent[end]>0))return null
   let dir=0,count=0
   const path=[coords(end)]
   while(parent[end]!==end){
     const delta=parent[end]-end
     if(dir&&dir!==delta)path.push(coords(end))
     count++;dir=delta;end=parent[end]
   }
   if(count)path.push(coords(end))
   return {path:path.reverse(),slot:roots.indexOf(end),distance:count/scale}
 }
}
export function deckRoute(spec,zone,point){
 const layout=spec.levels[zone]||spec
 if(!cache.has(layout))cache.set(layout,buildTree(layout,spec.ladders))
 return cache.get(layout)(point)
}

// Rectangles can share a floor with D2 or carry a different grating height.
// Ease the crouch in the approach space so the camera clears the lintel.
export function eyeHeight(level,x,z){
 const normal=level.deck+(level.eye??1.62)
 let h=normal
 for(const {rect:[a,b,c,d],eye,height} of level.clearance||[]){
   const distance=Math.max(a-x,x-c,b-z,z-d,0)
   if(distance>=.32)continue
   const y=height??(level.deck+eye)
   h=Math.min(h,y+(normal-y)*(distance/.32)**2*(3-2*distance/.32))
 }
 return h
}
