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

// The register encloses each room in a rectangle. Follow the actual D1
// walk planes around the Bridge and all the way to both shutter seals.
// Lighting paints the adjoining rectangles. The overlay draws only their
// outer edge, so no false bulkhead appears at the elbow or a threshold.
export function roomFootprint(spec,room){
 const [x,s,u,t]=room.rect
 if(room.id==='01-P13'){
   const [spine,,,turn]=spec.compartments.find(r=>r.id==='01-C02').rect
   const [,,wall]=spec.walk.find(([a,b,,d])=>a===x&&b===turn&&d===t)
   const [seal]=spec.compartments.find(r=>r.id==='01-C09').rect
   const [,fore,,aft]=spec.gates.watchP.rect
   return {
     rects:[[x,s,spine,turn],[x,turn,wall,t],[wall,fore,seal,aft]],
     outline:[[x,s],[spine,s],[spine,turn],[wall,turn],[wall,fore],
              [seal,fore],[seal,aft],[wall,aft],[wall,t],[x,t]]
   }
 }
 if(room.id==='01-C03'&&spec.gates.watchS){
   const [left,,right]=spec.gates.watchS.rect
   const [,,,seal]=spec.compartments.find(r=>r.id==='01-C09').rect
   return {
     rects:[room.rect,[left,seal,right,s]],
     outline:[[x,s],[left,s],[left,seal],[right,seal],[right,s],[u,s],[u,t],[x,t]]
   }
 }
 return {rects:[room.rect],outline:[[x,s],[u,s],[u,t],[x,t]]}
}

// The walking locator and local lighting share the same room boundaries.
// Small rooms (e.g. an ensuite within a cabin) take priority at overlaps.
export function roomLayout(spec){
 const area=({rect:[x,y,u,v]})=>(u-x)*(v-y)
 const contains=([a,b,c,d],x,z)=>a<=x&&x<=c&&b<=z&&z<=d
 const rooms=spec.compartments.map(r=>({...r,rects:roomFootprint(spec,r).rects}))
   .sort((a,b)=>area(a)-area(b))
 const tubes=spec.levels.service.clearance
 function zoneAt(zone,x,z){
   if(zone==='service'&&tubes.some(r=>contains(r.rect,x,z)))return 'tube'
   return rooms.find(r=>r.zone===zone&&r.rects.some(rect=>contains(rect,x,z)))?.id
 }
 return {rooms,tubes,zoneAt}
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

// Temporary closures use the same grid as the service index. Rebuild only
// when a boundary changes, never on a movement or a hatch animation frame.
export function restrictedTree(spec,zone,starts,closed=[],obstacles=[]){
 const layout=spec.levels[zone]||spec
 const walk=[...layout.walk],blocks=[...layout.blocks,...obstacles]
 if(zone==='deck'){
   // The platform adds walk space, but the two side guides restrict the load.
   walk.push([-.97,62.89,.97,65.94])
   blocks.push([-.97,62.89,-.655,65.94],[.655,62.89,.97,65.94])
 }
 for(const id of closed){
   const g=spec.gates[id]
   if(!g?.rect||(g.zone||'deck')!==zone)continue
   const [a,b,c,d]=g.rect
   blocks.push([a-.015,b-.015,c+.015,d+.015])
 }
 return buildTree({walk,blocks},starts)
}
