import spec from './ship.json' with {type:'json'}
import {inAtmosphere} from '../environments.js'

const {x,s:z,z:y}=spec.collar
// Reel on the starboard lip of the collar, just outside the clear bore.
export const tetherReel=[x+spec.collar.bore/2+.062,y,z]
const inner=['liftAft','dockIn']
const sealed=g=>!g.open&&!g.pending&&g.progress===0
const vacuumOrbit=s=>!s.landed&&!inAtmosphere(s)&&!['berth','dock','warp'].includes(s.environment)
const clearOfPlugs=s=>Math.hypot(s.position[0]-x,s.position[2]-z)>.92
const pressure=101,tether=28,clearance=spec.bounds[0][1]-1.3

// Runs inside systems.restriction so door clicks, group commands, pending
// requests and the control panel all observe the same pressure boundary.
// null delegates to the ordinary docking and door rules.
export function evaRestriction(s,id){
 const e=s.eva
 if(!e?.locked)return null
 if(id==='battery')return 'Hold the mounts clear of the EVA tether'
 if(inner.includes(id)||id==='station')return 'Repressurise the transfer lock first'
 if(id!=='dock')return null
 if(e.phase!=='vacuum'||!e.suit||e.pressure>0)return 'Wait for a clear, evacuated lock'
 if(!vacuumOrbit(s)||s.os.drive.thrust)return 'Coast in open space first'
 if(!inner.every(k=>sealed(s.gateIndex[k])))return 'Seal both inner doors first'
 return clearOfPlugs(s)?'':'Step clear of the floor plugs'
}

// Numbering and centres of the ten tagged EVA meshes in the paired export.
const racks=spec.compartments.filter(r=>['01-P10','03-P09','03-S09'].includes(r.id))
function nearest(rack,[u,,v]){
 const round=(n,max)=>Math.min(max,Math.max(0,Math.round(n)))
 if(rack.zone==='deck')return 1+round((v-63.349)/.798,5)
 return (u<0?7:9)+round((Math.abs(u)-2.215)/.8,1)
}
function ease(t){
 t=Math.min(1,Math.max(0,t))
 return t*t*(3-2*t)
}

export function createEva(s,sys,camera){
 const e=s.eva={suit:0,pressure,phase:'idle',locked:false,exterior:false,distance:0}
 const {g}=sys,p=camera.position
 const anchor=p.clone().fromArray(tetherReel),throat=p.clone().set(x,clearance,z)
 const launch=p.clone().set(x+5,-15.6,z+13.4)
 const start=p.clone(),stand=p.clone(),velocity=p.clone(),direction=p.clone(),side=p.clone()
 let elapsed,pitch,yaw
 const walking=()=>s.mode==='walk'&&!s.ghost&&!s.seat&&!s.inTube&&!s.climbing
 const rack=()=>walking()&&racks.find(({rect:[a,b,c,d],zone})=>{
   const [u,,v]=s.position
   return zone===s.zone&&u>=a&&u<=c&&v>=b&&v<=d
 })
 function atLock(){
   const [u,,v]=s.position
   return e.locked||walking()&&s.zone==='deck'&&Math.abs(u)<1&&v>66.07&&v<70.42
 }
 function command(id,value){
   switch(id){
    case 'suit':{
      const bay=rack()
      if(!bay||e.locked)return 'Use a suit rack in EVA and rescue or the upper cabins'
      const suit=Number(value)||e.suit||nearest(bay,s.position)
      const first=bay.zone==='deck'?1:bay.id==='03-P09'?7:9
      if(!Number.isInteger(suit)||suit<first||suit>=first+(first===1?6:2))return 'Return to the original suit rack'
      if(e.suit&&suit!==e.suit)return 'Stow the worn suit first'
      e.suit=e.suit?0:suit
      break
    }
    case 'vent':
      if(e.locked||!atLock())return 'Enter the orbital transfer lock'
      if(!e.suit)return 'Put on an EVA suit first'
      if(s.os.inhibit.dock)return s.os.inhibit.dock
      if(!vacuumOrbit(s)||s.os.drive.thrust)return 'Coast in open space first'
      if(!sealed(g.battery))return 'Use Mission → Operations → Stow all for warp before EVA'
      if(!sealed(g.dock)||!sealed(g.station))return 'Release the station and seal the plugs'
      if(!clearOfPlugs(s))return 'Step clear of the floor plugs'
      if(s.position[2]<66.42||s.position[2]>70.07)return 'Step clear of the inner door'
      // A closing leaf can be held partway by a new arrival. Venting
      // locks the walk controls, so prove the path clear before locking.
      if(inner.some(k=>!sealed(g[k])&&sys.occupied(g[k])))return 'Clear both inner doors'
      if(!inner.every(k=>sys.request(k,false)))return 'Clear both inner doors'
      e.phase='sealing';e.locked=true
      break
    case 'hatch':
      if(!e.locked)return 'Evacuate the transfer lock first'
      if(!sys.request('dock'))return evaRestriction(s,'dock')||'Check the transfer lock'
      break
    case 'jump':case 'return':
      if(id==='jump'){
        if(!e.locked||evaRestriction(s,'dock')||!g.dock.open||g.dock.progress!==1)return 'Wait for full plug travel'
        stand.copy(p)
        e.phase='exiting'
      }else{
        if(e.phase!=='outside')return 'Wait until clear of the collar'
        e.phase='returning'
      }
      elapsed=0;pitch=camera.rotation.x;yaw=camera.rotation.y
      start.copy(p);velocity.set(0,0,0)
      break
    case 'fill':
      if(!['sealing','venting','vacuum'].includes(e.phase))return 'Return to the lock first'
      if(!sealed(g.dock))return 'Close the outer hatch and wait for both plugs to seat'
      e.phase='filling'
      break
    default:return 'Unknown EVA control'
   }
   return ''
 }
 // Guide the eye vertically through the 1.556 m bore. Lateral motion
 // begins below the lowest point of the stowed hull. Reverse on retrieval.
 function transit(dt){
   const out=e.phase==='exiting'
   const t=Math.min(1,(elapsed+=dt)/(out?3.4:4))
   const a=out?t:1-t
   p.copy(stand).lerp(throat,ease(a/.15))
   p.y=stand.y+(clearance-stand.y)*ease((a-.15)/.31)
   p.lerp(out?launch:start,ease((a-.46)/.54))
   // Look through the bore on the way down and back up, then settle on
   // the ship or the open plugs as the tether reaches its stop.
   const bore=out ? -1.33 : 1.33
   const approach=ease(t/.29),settle=ease((t-(out ? .34 : .65))/(out ? .6 : .35))
   const turn=(out ? .36 : 0)-yaw
   camera.rotation.x=pitch+(bore-pitch)*approach+((out ? .66 : -.7)-bore)*settle
   camera.rotation.y=yaw+Math.atan2(Math.sin(turn),Math.cos(turn))*ease(t/.87)
   e.exterior=p.y<y
   if(t===1)e.phase=out?'outside':'vacuum'
 }
 function fly(dt,keys,stick){
   const held=k=>Number(keys?.has(k)||false)
   camera.getWorldDirection(direction)
   side.set(-direction.z,0,direction.x).normalize()
   direction.multiplyScalar(held('KeyW')+held('ArrowUp')-held('KeyS')-held('ArrowDown')-(stick?.[1]||0))
   direction.addScaledVector(side,held('KeyD')+held('ArrowRight')-held('KeyA')-held('ArrowLeft')+(stick?.[0]||0))
   direction.y+=held('KeyE')-held('KeyQ')
   direction.clampLength(0,1).multiplyScalar(held('ShiftLeft')||held('ShiftRight')?5:2.5)
   velocity.lerp(direction,-Math.expm1(-4*dt))
   p.addScaledVector(velocity,dt)
   p.y=Math.min(p.y,clearance)
   // Intersect the 28 m tether sphere with the safe half-space. Clamping
   // the sphere alone at the edge would pull the camera through the keel.
   p.y=Math.max(p.y,y-tether)
   const radius=Math.sqrt(Math.max(0,tether*tether-(p.y-y)**2))
   side.set(p.x-anchor.x,0,p.z-anchor.z).clampLength(0,radius)
   p.x=anchor.x+side.x;p.z=anchor.z+side.z
 }
 function update(dt,keys,stick){
   if(!e.locked)return false
   switch(e.phase){
    case 'sealing':
      if(inner.every(k=>sealed(g[k])))e.phase='venting'
      break
    case 'venting':
      e.pressure=Math.max(0,e.pressure-dt*pressure/4)
      if(e.pressure===0)e.phase='vacuum'
      break
    case 'filling':
      e.pressure=Math.min(pressure,e.pressure+dt*pressure/4)
      if(e.pressure===pressure){e.phase='idle';e.locked=false}
      break
    case 'exiting':case 'returning':transit(dt);break
    case 'outside':fly(dt,keys,stick);break
   }
   e.distance=e.exterior?p.distanceTo(anchor):0
   return true
 }
 return {command,update,atRack:()=>!!rack(),atLock}
}
