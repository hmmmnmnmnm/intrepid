import {BoxGeometry,CanvasTexture,Mesh,MeshBasicMaterial,SRGBColorSpace} from 'three'

// The original START / STOP stays behind the tread shoes. This independent
// stop-only pad is reached from the clear strip above FIELD, to port of the
// after ladder, even while a loaded climber occupies the centre of the well.
export const stopPoint=[-.666,1.88,71.785]
export function stopHit(x,h,z){
 const [u,v,t]=stopPoint
 return Math.abs(u-x)<=.15&&Math.abs(v-h)<=.104&&Math.abs(z-t)<.01
}
export function driveStop(root,floor){
 const [x,h,z]=stopPoint
 const face=document.createElement('canvas')
 face.width=480;face.height=336
 const c=face.getContext('2d'),map=new CanvasTexture(face)
 map.colorSpace=SRGBColorSpace
 const box=new BoxGeometry(.30,.21,.087),uv=box.attributes.uv
 for(let i=0;i<uv.count;i++)if(i<16||i>=20)uv.setXY(i,.005,.005)
 const pad=new Mesh(box,new MeshBasicMaterial({map,toneMapped:false}))
 pad.rotation.y=Math.PI
 pad.position.set(x,floor+h,z+.0435)
 pad.name='Port emergency stop'
 root.add(pad)
 let previous
 return (visible,run)=>{
   pad.visible=visible
   if(!visible||previous===run)return
   previous=run
   c.fillStyle='#192632';c.fillRect(0,0,480,336)
   c.fillStyle='#ffc450';c.fillRect(10,10,460,316)
   c.fillStyle='#24272a';c.fillRect(26,26,428,284)
   c.fillStyle=run?'#9f2018':'#154544';c.fillRect(43,48,394,187)
   c.fillStyle='#fff6ec';c.font='bold '+(run?139:95)+'px sans-serif';c.textAlign='center'
   c.fillText(run?'STOP':'SAFE',240,187)
   c.font='bold 43px sans-serif';c.fillText('MAIN DRIVE',240,289)
   map.needsUpdate=true
 }
}
