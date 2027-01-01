import {bridgeControls} from './bridge-layout.js'

// Frame the real keys. Follow the console axes, including the reversed chart
// desk. Dimensions are the minimum width and height at the point of aim.
export function frameControls(camera,seat,area){
 const trigger=seat==='pilot'&&area==='trigger'
 const controls=bridgeControls.filter(k=>k.seat===seat&&
   (trigger?k.label==='TRIGGER':k.area===area&&k.label!=='TRIGGER'))
 if(!controls.length)return false
 const {c,s}=controls[0]
 let x=0,y=0,z=0
 for(const {point:[u,h,v]} of controls){x+=u;y+=h;z+=v}
 x/=controls.length
 y/=controls.length
 z/=controls.length
 let width=.165,height=.235,up=.26,aft=.10
 if(area==='strip'){
   width=.545;height=.33;up=.415;aft=.205
 }else if(area==='left'||area==='right'){
   width=.315;height=.335;up=.39;aft=.116
 }else if(area==='voice'||area==='tactical'){
   width=.15;height=.245;up=.31;aft=.094
   x+=s*.028;z+=c*.028
 }else if(area==='thrust'){
   width=.148;height=.277;up=.34;aft=.094
   z-=camera.aspect<1?.002:.011
 }else if(trigger){
   width=.145;height=.25;up=.056;aft=-.104
 }else if(seat==='pilot'&&area==='starboard'){
   width=.14;height=.210;up=.116;aft=.162
 }else if(seat==='pilot'){
   width=.215;height=.37;up=.28;aft=.105
 }
 camera.position.set(x+s*aft,y+up,z+c*aft)
 camera.lookAt(x,y,z)
 camera.near=.01
 camera.fov=360/Math.PI*Math.atan(.5*Math.max(width/camera.aspect,height)/Math.hypot(up,aft))
 camera.updateProjectionMatrix()
 camera.updateMatrixWorld()
 return true
}
