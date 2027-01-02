import {bridgeControls} from './bridge-layout.js'

// Frame the real keys. Follow the console axes, including the reversed chart
// desk. Dimensions are the minimum width and height at the point of aim. The
// controls are drawn at the size of a hand, so the frames are close enough
// to keep their lettering and touch targets usable on a narrow screen.
export function frameControls(camera,seat,area){
 const pilot=seat==='pilot',trigger=pilot&&area==='trigger'
 const controls=bridgeControls.filter(k=>k.seat===seat&&
   (trigger?k.label==='TRIGGER':k.area===area&&k.label!=='TRIGGER'))
 if(!controls.length)return false
 const {c,s}=controls[0]
 let x=0,y=0,z=0
 for(const {point:[u,h,v]} of controls){x+=u;y+=h;z+=v}
 x/=controls.length
 y/=controls.length
 z/=controls.length
 // Slide the aim along the seat's own aft axis.
 const shift=d=>{x+=s*d;z+=c*d}
 let width=.165,height=.235,up=.26,aft=.10
 if(area==='strip'){
   width=.43;height=.30;up=.415;aft=.205
 }else if(area==='left'||area==='right'){
   width=.262;height=.215;up=.37;aft=.11
 }else if(area==='voice'||area==='tactical'){
   width=.118;height=.238;up=.31;aft=.094
   shift(.022)
 }else if(area==='thrust'){
   width=.148;height=.277;up=.34;aft=.094
   z-=camera.aspect<1?.002:.011
 }else if(trigger){
   // Stand off far enough to keep the hand grip in proportion.
   width=.12;height=.19;up=.075;aft=-.185
 }else if(pilot&&area==='starboard'){
   width=.115;height=.175;up=.116;aft=.162
 }else if(pilot){
   // Show the whole quadrant, with the lever at either stop.
   width=.17;height=.25;up=.27;aft=.13
   shift(-.030);y-=.045
 }else{
   width=.115;height=.17
 }
 camera.position.set(x+s*aft,y+up,z+c*aft)
 camera.lookAt(x,y,z)
 camera.near=.01
 camera.fov=360/Math.PI*Math.atan(.5*Math.max(width/camera.aspect,height)/Math.hypot(up,aft))
 camera.updateProjectionMatrix()
 camera.updateMatrixWorld()
 return true
}
