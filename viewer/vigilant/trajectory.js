import {Vector3,Matrix3} from 'three'
import {bodies,passes} from './worlds.js'
import {encounters,crossing} from './encounters.js'

// SI. JPL Solar System Dynamics, astro_par.html and planets/phys_par.html.
// The unnamed giant uses Saturn's mean radius, GM and approximate spin.
export const c=299792458
const earth={name:'Earth',radius:6371008.4,mu:3.98600435507e14,day:86164.09054,low:500000,high:2000000}
export const orbits={
 earth:{...earth,axis:bodies.earth.axis,frame:passes.earth.frame},
 dock:{...earth,axis:bodies.dusk.axis,frame:passes.dock.frame},
 moon:{name:'Moon',radius:1737400,mu:4.902800118e12,day:27.32166*86400,low:50000,high:500000,axis:bodies.moon.axis},
 rings:{name:'Ringed giant',radius:58232000,mu:3.79312e16,day:10.66*3600,low:349392000,high:582320000,axis:bodies.giant.axis}
}
const v=()=>new Vector3()
const floor=()=>-4550
const tau=2*Math.PI
const iceBands=[[1.15,1.28],[1.288,1.48],[1.495,1.606],[1.625,1.788],[1.793,1.931],[1.934,2.027],
 [2.052,2.097],[2.111,2.217],[2.22,2.349],[2.368,2.417],[2.46,2.47],[2.495,2.499]]
export const speedText=n=>Math.abs(n)>=.001*c?(n/c).toFixed(4)+' c':Math.abs(n)>=1000?(n/1000).toFixed(2)+' km/s':n.toFixed(1)+' m/s'
export const altitudeText=n=>n==null?'—':Math.abs(n)<1000?Math.round(n)+' m':(n/1000).toFixed(Math.abs(n)<1e7?1:0)+' km'

// One independent state per watch. Camera and walk coordinates never enter
// this calculation. Only selecting a different location starts a new arc.
export function createTrajectory(){
 const p=v(),velocity=v(),displacement=v(),reference=v(),start=v(),tangent=v(),refVelocity=v()
 const next=v(),delta=v(),dv=v(),dir=v(),offset=v(),drift=v(),relative=v(),span=v()
 const primary={axis:v(),radius:0},secondary={axis:v(),radius:0}
 const centre=v(),otherStart=v(),otherTangent=v(),otherEnd=v(),otherDelta=v()
 const frame=new Matrix3(),spin=new Matrix3(),groundAxes=new Matrix3(),surfaceFrame=new Matrix3()
 const right=v(),forward=v(),pole=v(),up=v(),surfaceVelocity=v()
 const hits=encounters()
 let body,rate,base,other,otherRate,trial
 const t={p,velocity,primary,secondary,frame,groundAxes,offset,drift,displacement,
   lanes:[],rocks:[],height:null,hull:100,impact:null,lost:false,slow:false,warning:'',setLocation,advance,order}
 function setLocation(env,high=false){
   body=orbits[env]
   t.env=env;t.body=body;t.time=0;t.period=t.circular=null;t.slow=false;t.warning='';trial=false
   t.free=env!=='dock'&&env!=='berth'&&env!=='warp'
   t.orbital=!!body&&t.free
   p.set(0,0,0);velocity.set(0,0,0);displacement.set(0,0,0)
   offset.set(0,0,0);drift.set(0,0,0)
   other=null
   base=env==='rocky'?127:env==='atmosphere'||env==='jovian'?196:0
   if(body){
     const r=body.radius+(high?body.high:body.low)
     up.copy(body.axis).negate()
     right.set(0,0,-1).cross(up).normalize()
     forward.crossVectors(up,right)
     start.copy(up).multiplyScalar(r)
     tangent.copy(forward).multiplyScalar(r)
     rate=Math.sqrt(body.mu/r**3)
     p.copy(start);velocity.copy(tangent).multiplyScalar(rate)
     if(body.frame)pole.setFromMatrix3Column(body.frame,2)
     else if(env==='rings')pole.copy(bodies.ringPole)
     else pole.set(0,1,0)
     if(env==='moon'||env==='rings'){
       // A circular companion in the local scene. Earthrise uses the mean
       // Earth–Moon distance. The fictional ice moon retains its opening size.
       const home=env==='moon',seed=home?bodies.earthrise:bodies.ice
       other=home?earth:{name:'Ice moon',radius:252100}
       otherStart.copy(seed.axis).multiplyScalar(home?384400000:other.radius/seed.radius).add(start)
       otherTangent.crossVectors(pole,otherStart).normalize().multiplyScalar(otherStart.length())
       otherRate=home?tau/body.day:Math.sqrt(body.mu/otherStart.length()**3)
     }
   }else velocity.z=-base
   sample()
 }
 function orbitAt(out,a,b,angle){
   return out.copy(a).multiplyScalar(Math.cos(angle)).addScaledVector(b,Math.sin(angle))
 }
 function sample(){
   if(body){
     const r=p.length()
     primary.axis.copy(p).multiplyScalar(-1/r)
     primary.radius=Math.min(1,body.radius/r)
     const theta=t.time*tau/body.day
     // Keep geography, fine relief, weather and city lights on the same
     // rotating surface. A changing line of sight must not drag the map.
     const co=Math.cos(theta),si=Math.sin(theta)
     if(body.frame){
       spin.set(co,-si,0,si,co,0,0,0,1)
       frame.multiplyMatrices(body.frame,spin)
       spin.multiplyMatrices(frame,surfaceFrame.copy(body.frame).transpose())
       groundAxes.set(right.x,right.y,right.z, forward.x,forward.y,forward.z, up.x,up.y,up.z).multiply(spin.transpose())
     }else groundAxes.set(co,0,-si,0,1,0,si,0,co)
     if(other){
       orbitAt(centre,otherStart,otherTangent,otherRate*t.time)
       secondary.axis.subVectors(centre,p)
       secondary.radius=Math.min(1,other.radius/secondary.axis.length())
       secondary.axis.normalize()
     }
     t.altitude=r-body.radius
     t.radial=p.dot(velocity)/r
     if(Math.abs(t.radial)<1e-6)t.radial=0
     t.circular=Math.sqrt(body.mu/r)
     t.period=tau*r/t.circular
     t.warning=''
     if(t.radial<0){
       const f=crossing(p.x,p.y,p.z,velocity.x*30,velocity.y*30,velocity.z*30,body.radius+9)
       if(f<=1)t.warning='Projected impact · '+(30*f).toFixed(1)+' s'
     }
   }else{
     displacement.copy(p)
     t.altitude=t.env==='atmosphere'?4550+p.y:t.env==='rocky'&&t.height?p.y-t.height(p.x,p.z):null
     t.radial=velocity.y
   }
   t.speed=velocity.length()
   t.fast=t.slow||trial||drift.lengthSq()>25||!!t.warning||t.lost
 }
 function order(name,attitude){
   if(!t.free||t.lost)return 'Flight trial unavailable'
   if(name==='slow'){t.slow=!t.slow;return ''}
   if(name==='reset'||name==='high'&&t.orbital){setLocation(t.env,name==='high');return ''}
   if(name==='inbound'&&t.orbital){
     velocity.copy(primary.axis).multiplyScalar(t.altitude/8)
   }else if(name==='quarter'&&(t.orbital||['deep','belt'].includes(t.env))){
     velocity.set(0,0,-c/4).applyQuaternion(attitude)
   }else if(name==='survey'&&t.env==='belt'){
     setLocation('belt')
     // Aim at the marker six seconds from now in the same frame as its mesh.
     velocity.set(57/6,16/6,31-46/6)
   }else return 'Unknown flight trial'
   trial=true;sample()
   return ''
 }
 function gravity(point,dt){
   if(body)velocity.addScaledVector(point,-body.mu*dt/point.length()**3)
 }
 function step(dt,acceleration,attitude){
   const end=t.time+dt
   // Kick, drift, kick (velocity Verlet). Never use the commanded detent
   // or the scalar burn counter as the vessel's velocity.
   dv.set(0,0,-acceleration*dt/2).applyQuaternion(attitude)
   velocity.add(dv);gravity(p,dt/2)
   delta.copy(velocity).multiplyScalar(dt)
   next.addVectors(p,delta)
   if(body){
     orbitAt(reference,start,tangent,rate*end)
     refVelocity.copy(tangent).multiplyScalar(rate*Math.cos(rate*end)).addScaledVector(start,-rate*Math.sin(rate*end))
   }else{
     reference.set(0,0,-base*end)
     refVelocity.set(0,0,-base)
   }
   span.subVectors(next,reference).sub(offset)
   drift.copy(span).divideScalar(dt)
   hits.start(attitude)
   if(body){
     surfaceVelocity.crossVectors(pole,p).multiplyScalar(-tau/body.day).add(velocity)
     hits.probe(body.name,body.radius,p,delta,surfaceVelocity)
     if(other){
       orbitAt(otherEnd,otherStart,otherTangent,otherRate*end)
       otherDelta.subVectors(otherEnd,centre)
       hits.probe(other.name,other.radius,relative.subVectors(p,centre),dir.subVectors(delta,otherDelta),
         surfaceVelocity.copy(dir).divideScalar(dt))
     }
     if(t.env==='rings')hits.rings(p,delta,velocity,pole,body,iceBands)
   }else if(t.env==='atmosphere'||t.env==='rocky'&&t.height){
     hits.surface(t.env==='rocky'?'Canyon':'Ocean',p,delta,velocity,t.env==='rocky'?t.height:floor)
   }else if(t.env==='belt')hits.rocks(t.rocks,offset,span,t.time,dt,drift)
   if(t.free)hits.traffic(t.lanes,t.env,offset,span,t.time,dt,drift)
   const hit=hits.result()
   if(hit){
     t.hull=Math.max(0,t.hull-hit.loss)
     t.lost=t.hull===0
     t.impact=hit
     t.time+=dt*hit.fraction
     p.addScaledVector(delta,hit.fraction)
     offset.addScaledVector(span,hit.fraction)
     if(t.lost)velocity.set(0,0,0)
     else{
       velocity.addScaledVector(hit.normal,1.2*hit.closing)
       p.addScaledVector(hit.normal,.05);offset.addScaledVector(hit.normal,.05)
     }
   }else{
     t.time=end;p.copy(next);offset.subVectors(p,reference)
     gravity(p,dt/2);velocity.add(dv)
   }
   drift.subVectors(velocity,refVelocity)
   sample()
   return hit
 }
 function advance(dt,acceleration,attitude){
   if(t.lost||!t.free&&!body||!(dt>0))return
   // The app caps elapsed time. Split long frames to keep close, curved
   // passes stable and sweep every substep, including the very first one.
   const n=Math.ceil(dt/.05)
   for(let i=0;i<n;i++){
     const event=step(dt/n,t.free?acceleration:0,attitude)
     if(event)return event
   }
 }
 setLocation('earth')
 return t
}
