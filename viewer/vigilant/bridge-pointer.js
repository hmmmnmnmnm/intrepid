import {Box3,Vector3,Raycaster,DoubleSide} from 'three'
import {bridgeControls,bridgeHit} from './bridge-layout.js'

// A mouse move must never raycast the whole ship. The packed Bridge
// assembly uses deck coordinates. Bound short consecutive runs of faces
// once, allowing for key travel, the leaning stick and rotating pointers.
// Keep the original vertices so hover follows the same solids as clicks.
// The nearest triangle is handed to the layout with its buffer and corners,
// the same evidence a click has, so both ask the one owner for the order.
export function bridgeProbe(meshes){
 const spans=[],occluders=[],a=new Vector3(),b=new Vector3(),c=new Vector3(),p=new Vector3()
 const point=new Vector3(),face={a:0,b:0,c:0},first={object:null,face}
 const step=3*64
 // The throttle moves further than any other part. Stretch only the bounds
 // around its exported position, from the Coast stop to the forward stop.
 const levers=bridgeControls.filter(k=>k.sweep).map(k=>({
   rest:new Vector3(...k.point),travel:new Vector3(-k.s*k.sweep,0,-k.c*k.sweep)}))
 for(const mesh of meshes){
   const tags=mesh.userData.info
   if(tags.system!=='consoles'){
     if(tags.screen?.startsWith('panel/')&&tags.system==='deck')occluders.push(mesh)
     continue
   }
   // Fitted seat parts have local transforms and may share a non-indexed
   // die. Test their real world surfaces for occlusion like the screens.
   if(!mesh.geometry.index||mesh.userData.seatTrim){
     occluders.push(mesh)
     continue
   }
   const {position}=mesh.geometry.attributes,index=mesh.geometry.index.array
   for(let i=0;i<index.length;i+=step){
     const end=Math.min(i+step,index.length),box=new Box3()
     for(let j=i;j<end;j++)box.expandByPoint(a.fromBufferAttribute(position,index[j]))
     for(const {rest,travel} of levers)if(box.distanceToPoint(rest)<.11){
       a.copy(box.min).add(travel);b.copy(box.max).add(travel)
       box.expandByPoint(a).expandByPoint(b)
     }
     spans.push({box:box.expandByScalar(.042),position,index,start:i,end,mesh})
   }
 }
 // A skirt, arm or boot reaches past the surveyed region of its control.
 // Give this first test the same margin as the bounds of the faces above.
 const targets=bridgeControls.map(k=>({point:new Vector3(...k.point),r2:(Math.hypot(k.w,k.t,k.d+(k.sweep||0))+.042)**2}))
 const probe=new Raycaster()
 return (camera,x,y)=>{
   probe.setFromCamera({x,y},camera)
   const {ray}=probe
   if(!targets.some(t=>ray.distanceSqToPoint(t.point)<=t.r2))return
   let near=16,span,corner=0
   for(const run of spans){
     const {box,position,index,start,end,mesh}=run
     if(!ray.intersectsBox(box))continue
     const front=mesh.material.side!==DoubleSide
     for(let i=start;i<end;i+=3){
       a.fromBufferAttribute(position,index[i])
       b.fromBufferAttribute(position,index[i+1])
       c.fromBufferAttribute(position,index[i+2])
       if(!ray.intersectTriangle(a,b,c,front,p))continue
       const d=ray.origin.distanceToSquared(p)
       if(d>=near)continue
       near=d;span=run;corner=i
       point.copy(p)
     }
   }
   if(!span)return
   const {index,mesh}=span
   first.object=mesh
   face.a=index[corner];face.b=index[corner+1];face.c=index[corner+2]
   const control=bridgeHit(point,mesh.userData.info,first)
   if(!control)return
   probe.far=Math.sqrt(near)
   if(!probe.intersectObjects(occluders,false).length)return control
 }
}

// Split a dial in screen space so left is left even at the aft-facing
// chart desk. Preserve a centre tap as a forward step and Shift as reverse.
export function direction(control,x,centre,shift){
 return shift||control.kind==='dial'&&x<Math.round(centre)?-1:1
}
const cursor=left=>{
 const arrow='<path d="M9 15a10 10 0 1 1 18 1m-4-7 4 7 4-7" transform="'+(left?'translate(40 0) scale(-1 1)':'')+'"/>'
 const hand='<path fill="white" d="M3 10v17l4-4 4 8 4-2-4-8 6-1Z"/>'
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" fill="none" stroke-linejoin="round" stroke-linecap="round"><g stroke="#04111f" stroke-width="5">'+arrow+'</g><g stroke="#ffca64" stroke-width="2.5">'+arrow+'</g><g stroke="#04111f" stroke-width="1.6">'+hand+'</g></svg>'
 return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'") 3 10, pointer'
}
const pointers={left:cursor(true),right:cursor(false),press:'pointer'}
export function bridgePointer(canvas,camera,state,on,hit){
 const hint=document.querySelector('#bridge-hover')
 const guide=document.querySelector('#bridge-dial')
 const podAxis=bridgeControls.find(k=>k.id==='captain.thrust.COAST').point[0]
 const point=new Vector3()
 const center=k=>(1+point.fromArray(k.point).project(camera).x)*canvas.clientWidth/2
 const side=(k,x,shift)=>direction(k,x,k.kind==='dial'?center(k):0,shift)
 let active,hover,sideName='',pending,lastX,lastY
 function clear(){
   if(pending)cancelAnimationFrame(pending)
   pending=0
   if(!hover)return
   hover=null;sideName=''
   hint.hidden=true;canvas.style.cursor=''
   guide.removeAttribute('data-turn')
 }
 function frame(){
   clear()
   active=state.controls&&bridgeControls.find(k=>k.kind==='dial'&&k.seat===state.seat?.id&&k.area===state.controls)
   guide.hidden=!active
   if(!active)return
   const x=center(active),y=(1-point.y)*canvas.clientHeight/2
   // Keep each arrow well inside the picked half, clear of the index mark.
   const edge=point.fromArray(active.point)
   edge.x+=active.w*active.c;edge.z-=active.w*active.s
   const radius=Math.abs((1+edge.project(camera).x)*canvas.clientWidth/2-x)
   // All fourteen grips are 42 mm across the flange. Scale the arrows to
   // the grip, since the desk and arm index rings have different margins.
   const scale=radius/active.w
   guide.style.cssText='left:'+x+'px;top:'+(y+.011*scale)+'px;width:'+.042*scale+'px'
 }
 function show(k,x,y,shift){
   if(!k)return clear()
   lastX=x;lastY=y
   const dial=k.kind==='dial',turn=dial?(side(k,x,shift)<0?'left':'right'):'press'
   if(k!==hover||turn!==sideName){
     hover=k;sideName=turn
     canvas.style.cursor=pointers[turn]
     guide.dataset.turn=k===active?turn:''
     const name=k.label==='ENGINE'?(state.os.drive.run?'Stop engines':'Start engines'):k.label
     hint.textContent=name+(dial?' · Turn '+turn:'')
     hint.hidden=false
   }
   // Project the outer edge of the thrust pod at the key's depth. A hint
   // above MORE obscures the scale on a short screen and INCR on a tall one.
   if(k.area==='thrust'&&state.controls==='thrust'){
     const edge=point.set(podAxis-.055,k.point[1],k.point[2]).project(camera)
     const left=(1+edge.x)*canvas.clientWidth/2-8
     if(left>=hint.offsetWidth+6){
       hint.style.left=(left-hint.offsetWidth/2)+'px'
       hint.style.top=(y-hint.offsetHeight/2)+'px'
       return
     }
   }
   hint.style.left=Math.max(85,Math.min(innerWidth-85,x))+'px'
   const top=k===active?guide.getBoundingClientRect().top:y
   hint.style.top=(top>58?top-47:y+29)+'px'
 }
 function move(e){
   if(e.pointerType==='touch'||!e.isPrimary||e.buttons||document.pointerLockElement||
      !(state.atWatch||state.controls)||state.ghost||state.chase)return clear()
   if(pending)cancelAnimationFrame(pending)
   pending=requestAnimationFrame(()=>{
     pending=0
     show(hit(e.clientX,e.clientY),e.clientX,e.clientY,e.shiftKey)
   })
 }
 on(canvas,'pointermove',move)
 on(canvas,'pointerleave',clear)
 on(canvas,'pointercancel',clear)
 on(canvas,'pointerdown',clear)
 on(canvas,'pointerup',move)
 function modifier(e){
   if(!hover)return
   if(e.key==='Shift'&&hover.kind==='dial')show(hover,lastX,lastY,e.shiftKey)
   else if(e.key!=='Shift')clear()
 }
 on(window,'keydown',modifier)
 on(window,'keyup',modifier)
 on(window,'blur',clear)
 on(document,'pointerlockchange',clear)
 return {frame,side,clear}
}
