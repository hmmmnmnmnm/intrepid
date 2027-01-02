import {BufferGeometry,BufferAttribute,DynamicDrawUsage,Line,LineBasicMaterial,Mesh,MeshStandardMaterial,Vector3} from 'three'
import {tetherReel} from './eva.js'
import {Figure,eyeAt,kitMaterial,parts,pressureSuit,tetherRing} from './crew-kit.js'

// R15 packed the chest strips into the decks, separate from the suits.
// Bind these, the rack occupancy lights and connected purge gauges once
// using the same sparse index and meter batch as the rest of the ship.
export function bindSuitRacks(spec,link,dial){
 // The four rescue cylinders share one compressed-air reserve.
 for(let i=0;i<4;i++)dial('deck',[-3.23,spec.deck+2.032,68.092+.558*i],1,0,s=>s.os.airReserve/100,.057)
 for(let i=1;i<=10;i++){
   const empty=s=>s.eva.suit===i
   const pressure=s=>empty(s)?0:1
   if(i<=6){
     const y=spec.deck,z=63.349+(i-1)*.798
     link('deck','seam ink ochre',[-3.106,y+1.559,z],[.024,.033,.096],empty)
     link('deck','lime amber',[-2.999,y+2.225,z+.293],[.013,.023,.035],empty)
     link('deck','lime',[-2.997,y+.106,z+.208],[.012,.012,.082],empty)
     if(i===2||i===5)dial('deck',[-3.05,y+1.593,z+.304],1,0,pressure,.057)
   }else{
     const y=spec.levels.upper.deck,x=(i<9?-1:1)*(2.215+.8*((i-7)%2))
     link('upper','seam ink',[x,y+1.519,41.376],[.096,.033,.024],empty)
     link('upper','lime',[x-.288,y+2.12,41.48],[.035,.023,.013],empty)
     link('upper','lime',[x-.207,y+.079,41.507],[.082,.012,.012],empty)
     dial('upper',[x-.304,y+1.553,41.432],0,1,pressure,.057)
   }
 }
}

// The recovery tether, from the collar reel to the load ring on the suit's
// starboard hip. A cord 11 mm across gives it a size in the hand. The line
// inside it keeps one pixel on screen right back to the reel.
const sections=20,sides=6
function cordMesh(){
 const count=sections*sides,position=new BufferAttribute(new Float32Array(3*count),3).setUsage(DynamicDrawUsage)
 const normal=new BufferAttribute(new Float32Array(3*count),3).setUsage(DynamicDrawUsage),index=[]
 for(let i=0;i<sections-1;i++)for(let j=0;j<sides;j++){
   const a=i*sides+j,b=i*sides+(j+1)%sides
   index.push(a,b,b+sides,a,b+sides,a+sides)
 }
 const geometry=new BufferGeometry().setAttribute('position',position).setAttribute('normal',normal).setIndex(index)
 return new Mesh(geometry,new MeshStandardMaterial({color:0xe0942f,roughness:.74}))
}

// Arms and knees float in the relaxed posture of a body without weight.
// They draw in through the bore and trail a change of speed. All of it lies
// below a level gaze. Look down to see the suit that left its rack.
function float(f,tuck,pull,trail,breath){
 f.lean=.10;f.spine=.10+.006*breath;f.chest=.06
 for(let side=1;side>-2;side-=2){
   const a=f.arm[side],l=f.leg[side],open=1-tuck
   a.wrist.set((.205+.045*open-.045*pull)*side+trail.x,1.205-.040*open-.030*pull+trail.y,-.290-.120*open+.045*pull+trail.z)
   a.along.set(-.30*side,.95-.80*open,-.55-.45*open);a.palm.set(-.55*side,-.75*open-.15,.35*tuck);a.elbow.set(.75*side,-.75,.35)
   a.curl=.48+.35*pull;a.tip=.52+.3*pull;a.thumb=.35;a.shrug=.004*breath
   l.ankle.set((.105+.020*open)*side+1.5*trail.x,.160+.095*open+1.4*trail.y,-.060-.115*open+1.7*trail.z)
   l.toe.set(.12*side,-.62,-.80);l.up.set(0,.80,-.62);l.knee.set(.22*side,.35,-1)
 }
}

export function mountTether(scene,camera,state){
 // Entry 0 is the reel and entry 1 the harness beside the eye. The drawn
 // line follows the rest, ending at the ring on the body itself.
 const points=new BufferAttribute(new Float32Array(3*(sections+2)),3).setUsage(DynamicDrawUsage)
 points.setXYZ(0,...tetherReel)
 const line=new Line(new BufferGeometry().setAttribute('position',points).setIndex(Array.from({length:sections},(_,i)=>i+2)),
   new LineBasicMaterial({color:0xffbd55,toneMapped:false}))
 const cord=cordMesh(),{position,normal}=cord.geometry.attributes
 const harness=new Vector3(),reel=new Vector3(...tetherReel),ring=new Vector3(),eye=new Vector3()
 const last=new Vector3(),velocity=new Vector3(),step=new Vector3(),trail=new Vector3(),slack=new Vector3(),drift=new Vector3()
 const along=new Vector3(),u=new Vector3(),w=new Vector3(),at=new Vector3(),before=new Vector3(),after=new Vector3(),up=new Vector3(0,1,0),abeam=new Vector3(1,0,0)
 for(const mesh of [line,cord]){mesh.visible=false;mesh.frustumCulled=false;mesh.raycast=()=>{};scene.add(mesh)}
 let suit=null,number=0,yaw=0,clock=0,tuck=1,pull=0,outside=false

 function dress(){
   const wanted=state.eva.suit||number||1
   if(suit&&wanted===number)return
   number=wanted
   if(!suit){
     suit=new Figure(pressureSuit(number),kitMaterial(scene),.989)
     suit.mesh.frustumCulled=false
     scene.add(suit.mesh)
   }else{
     suit.mesh.geometry.dispose()
     suit.mesh.geometry=pressureSuit(number)
   }
 }
 // A light constant-tension reel keeps the cord nearly straight. Its own
 // mass lags behind a turn and recovers.
 const sag=(t,out)=>out.copy(reel).lerp(ring,t).addScaledVector(slack,Math.sin(Math.PI*t))

 return ()=>{
   const out=!!state.eva?.exterior
   line.visible=cord.visible=out
   if(!out){
     if(suit)suit.mesh.visible=false
     outside=false
     return
   }
   harness.set(.31,-.36,.04).applyQuaternion(camera.quaternion).add(camera.position)
   points.setXYZ(1,harness.x,harness.y,harness.z)

   const now=performance.now()/1000,dt=Math.min(.1,Math.max(.001,now-clock)),eyes=camera.position
   clock=now
   dress()
   if(!outside){
     outside=true;yaw=camera.rotation.y;tuck=1;pull=0
     last.copy(eyes);velocity.set(0,0,0);trail.set(0,0,0);slack.set(0,0,0)
   }
   // The head turns first. The body follows when the neck has gone far enough.
   let lead=(camera.rotation.y-yaw)%(2*Math.PI)
   if(lead>Math.PI)lead-=2*Math.PI
   if(lead<-Math.PI)lead+=2*Math.PI
   yaw+=lead*(1-Math.exp(-dt/.6))
   if(Math.abs(lead)>.8)yaw+=lead-Math.sign(lead)*.8
   step.subVectors(eyes,last).divideScalar(dt)
   last.copy(eyes)
   // A jump between poses of the guided path is not a velocity.
   if(step.lengthSq()>36)step.set(0,0,0)
   drift.copy(velocity)
   velocity.lerp(step,1-Math.exp(-dt/.18))
   drift.sub(velocity)
   const c=Math.cos(yaw),n=Math.sin(yaw)
   // Limbs lag each change of speed by a few centimetres, in body axes.
   trail.x+=.11*(drift.x*c-drift.z*n);trail.y+=.11*drift.y;trail.z+=.11*(drift.x*n+drift.z*c)
   trail.multiplyScalar(Math.exp(-dt/.7)).clampLength(0,.075)
   const bore=Math.hypot(eyes.x-reel.x,eyes.z-68.61)<1.15&&eyes.y>-6.9?1:0
   tuck+=(bore-tuck)*(1-Math.exp(-dt/.9))
   pull+=(Math.min(1,velocity.length()/1.1)-pull)*(1-Math.exp(-dt/.5))
   float(suit,tuck,pull,trail,Math.sin(now*1.5))
   suit.pose()
   // Hang the body from the eye, so the view itself never moves.
   suit.follow(parts.HEAD,eye.fromArray(eyeAt)).multiplyScalar(suit.size).applyAxisAngle(up,yaw)
   suit.mesh.position.subVectors(eyes,eye)
   suit.mesh.rotation.y=yaw
   suit.mesh.visible=true
   suit.follow(parts.PELVIS,ring.fromArray(tetherRing)).multiplyScalar(suit.size).applyAxisAngle(up,yaw).add(suit.mesh.position)

   at.copy(velocity).multiplyScalar(-.34).clampLength(0,.045*reel.distanceTo(ring))
   slack.lerp(at,1-Math.exp(-dt/.8))
   for(let i=0;i<sections;i++){
     // Sections crowd towards the hand, where the cord is seen closely.
     const t=1-(1-i/(sections-1))**2
     sag(t,at)
     points.setXYZ(i+2,at.x,at.y,at.z)
     sag(Math.max(0,t-.01),before);sag(Math.min(1,t+.01),after)
     along.subVectors(after,before).normalize()
     u.crossVectors(along,Math.abs(along.y)<.92?up:abeam).normalize()
     w.crossVectors(along,u)
     for(let j=0;j<sides;j++){
       const a=2*Math.PI*j/sides,x=Math.cos(a),y=Math.sin(a),k=i*sides+j
       const nx=u.x*x+w.x*y,ny=u.y*x+w.y*y,nz=u.z*x+w.z*y
       normal.setXYZ(k,nx,ny,nz)
       position.setXYZ(k,at.x+.0055*nx,at.y+.0055*ny,at.z+.0055*nz)
     }
   }
   points.needsUpdate=position.needsUpdate=normal.needsUpdate=true
 }
}
