import {Box3,Vector3,Raycaster,DoubleSide} from 'three'
import {bridgeControls,bridgeHit} from './bridge-layout.js'

// A mouse move must never raycast the whole ship. The packed Bridge
// assembly uses deck coordinates. Bound short consecutive runs of faces
// once, allowing for key travel, the moving lever and rotating pointers.
// Keep the original vertices so hover follows the same solids as clicks.
export function bridgeProbe(meshes){
 const spans=[],screens=[],a=new Vector3(),b=new Vector3(),c=new Vector3(),p=new Vector3()
 const step=3*64
 for(const mesh of meshes){
   const tags=mesh.userData.info
   if(tags.system!=='consoles'){
     if(tags.screen?.startsWith('panel/')&&tags.system==='deck')screens.push(mesh)
     continue
   }
   const {position}=mesh.geometry.attributes,index=mesh.geometry.index.array
   for(let i=0;i<index.length;i+=step){
     const end=Math.min(i+step,index.length),box=new Box3()
     for(let j=i;j<end;j++)box.expandByPoint(a.fromBufferAttribute(position,index[j]))
     spans.push({box:box.expandByScalar(.042),position,index,start:i,end,mesh})
   }
 }
 const targets=bridgeControls.map(k=>({point:new Vector3(...k.point),r2:k.w**2+k.t**2+k.d**2}))
 const probe=new Raycaster()
 return (camera,x,y)=>{
   probe.setFromCamera({x,y},camera)
   const {ray}=probe
   if(!targets.some(t=>ray.distanceSqToPoint(t.point)<=t.r2))return
   let near=16,control
   for(const {box,position,index,start,end,mesh} of spans){
     if(!ray.intersectsBox(box))continue
     const front=mesh.material.side!==DoubleSide
     for(let i=start;i<end;i+=3){
       a.fromBufferAttribute(position,index[i])
       b.fromBufferAttribute(position,index[i+1])
       c.fromBufferAttribute(position,index[i+2])
       if(!ray.intersectTriangle(a,b,c,front,p))continue
       const d=ray.origin.distanceToSquared(p)
       if(d>=near)continue
       near=d
       control=bridgeHit(p,mesh.userData.info)
     }
   }
   if(!control)return
   probe.far=Math.sqrt(near)
   if(!probe.intersectObjects(screens,false).length)return control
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
   const pod=active.area==='voice'||active.area==='tactical'
   const cy=y+radius*(pod?.36:.30)
   guide.style.cssText='left:'+x+'px;top:'+cy+'px;width:'+radius*(pod?1.36:1.12)+'px'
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
