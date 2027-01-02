import {portBlocks} from './port-blocks.js'
import {crewGateReason} from './crew.js'
import spec from './ship.json' with {type:'json'}
import {actuators,isolated} from './ordnance.js'
import {gateTitle,tubeNames} from './terminology.js'
import {evaRestriction} from './eva.js'
import {filterPath} from './water.js'
import {groundReason,departureReason,diamondStop} from './plant.js'
import {inAtmosphere} from '../environments.js'
import {inHoist,landingGates,newPassage,closure,jammed,inBlock,tickPassage} from './safe-passage.js'
const shower=[-6.785,42.057,-6.692,43.297]
export const liftRect=[-.97,62.89,.97,65.94]
export function inside([a,b,c,d],x,z,gap=0){return x>=a-gap&&x<=c+gap&&z>=b-gap&&z<=d+gap}
export {eyeHeight} from './routes.js'
export function inTube(level,x,z){
 return !!level?.clearance?.some(({rect})=>inside(rect,x,z,.06))
}
export const height=t=>5.94*smooth((t-.23)/.77)
export function smooth(t){t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)}
// On the D1 detours the rear corner of a 660 mm pack can be 650 mm
// from the walk camera during a turn. The gate rect includes track depth.
const packRoute=new Set(['liftIn','liftAft','annexP','annexS','officeP','officeS','passageP','watchP','watchS','plantP','northP','southP','aftP','plantS','northS','southS','aftS'])
const groups={door:'Pressure doors',fitting:'Crew fittings',ground:'Ground servicing',mission:'Mission equipment',dock:'Orbital transfer',station:'Orbital transfer',lift:'Boarding',scoops:'Collection',gear:'Landing'}
export function systems(state){
 state.passage??=newPassage()
 const g=state.gateIndex={}
 const gates=state.gates=Object.entries(spec.gates).map(([id,def])=>{
   const gate={...def,id,title:gateTitle(id),group:tubeNames[id]?'Jeffries tubes':groups[def.kind]||'Service',open:false,progress:0,held:0,deploy:['station','lift','gear','mission'].includes(def.kind)}
   if(def.kind==='door')gate.autoClose=20
   if(id.startsWith('privacy')||id==='cargoHoist'||id==='medicalScreen')gate.deploy=true
   const members=actuators(id)
   if(members)gate.members=members
   return g[id]=gate
 })
 const leaves=gates.filter(g=>g.rect)
 const pairs={lift:['liftIn','liftAft'],dock:['liftAft','dockIn'],liftIn:['lift'],liftAft:['lift','dock'],dockIn:['dock']}
 const active=id=>g[id]&&(g[id].open||g[id].progress>0||g[id].pending)
 // Keep the two lift approaches protected on the apron. A walker below
 // the hull does not occupy a pressure door six metres above the concrete.
 const onDeck=(a,zone=state.zone)=>zone==='apron'?pairs.lift.includes(a.id):
   (a.zone||'deck')===(spec.levels[zone]?zone:'deck')
 function occupied(a){
   if(state.passage.caseAt===a.id)return true
   if(state.climbing?.slot===1&&a.id==='shopGuard'&&a.open)return true
   if(a.open&&state.climbing&&['jtbowP','jtbowS'][state.climbing.slot]===a.id)return true
   if(state.passage?.party?.gate===a.id&&a.open)return true
   if(state.climbing?.slot===2&&!state.climbing.level&&a.id==='dockIn'&&a.open)return true
   return onDeck(a)&&a.rect&&state.mode==='walk'&&!state.ghost&&!state.chase&&inside(a.rect,state.position[0],state.position[2],packRoute.has(a.id) ? .65 : .26)
 }
 function restriction(a,restoring=false){
   const reason=crewGateReason(state,a.id)
   if(reason)return reason
   if(jammed(state)===a.id)return 'Drive jammed · hand release in Access / Safety'
   if(a.id==='privacyWash'&&!a.open&&state.mode==='walk'&&state.zone==='upper'&&!state.ghost&&inside(shower,state.position[0],state.position[2],.26))return 'Clear the wash screen'
   if(state.watch?.landingClosed&&landingGates.includes(a.id)&&!a.open)return '01-P06 isolated · use the starboard bypass'
   if(state.climbing?.slot===2&&!state.climbing.level&&['lift','dock'].includes(a.id))return 'After ladder occupied · wait for the landing to clear'
   if(state.os?.inhibit?.[a.id])return state.os.inhibit[a.id]
   const eva=evaRestriction(state,a.id)
   if(eva!==null)return eva
   if(a.members&&!a.open&&a.members.every(m=>isolated(state,m))){
     return 'Isolated · '+a.members.map(m=>m.name).join(', ')
   }
   if(a.id==='battery'&&!a.open&&state.os){
     if(diamondStop(state.os))return diamondStop(state.os)
     if(state.os.capacity<540)return 'Restore at least two converters'
     if(state.os.heat>=95)return 'Wait for the heat store to cool'
   }
   if(state.landing&&(a.id==='lift'||a.kind==='ground'))return 'Wait for pad contact'
   if(a.id==='gear')return 'Automatic with landing'
   if(a.id==='scoops')return 'Automatic in atmospheric flight'
   if(a.id==='station')return state.environment!=='dock'?'Choose orbital docking':a.open&&active('dock')?'Seal the outer hatch first':''
   if(a.id==='dock'){
     if(state.environment!=='dock')return 'Choose orbital docking'
     if(!g.station?.open||g.station.progress<1)return 'Mate the station collar first'
     if(state.inTube)return 'Clear the docking tube first'
     if(!a.open&&state.mode==='walk'&&state.zone==='deck'&&Math.hypot(state.position[0],state.position[2]-68.61)<.83)return 'Stand clear of the floor plugs'
   }
   if(a.kind==='mission'&&state.missionStowed)return 'Stowed for this location'
   if(a.id==='sled'&&state.order?.lost)return 'Replacement required in port'
   if(a.id==='sled'&&!restoring&&!active('sled')){
     if(state.order?.check)return 'Confirm recovery in Mission'
     if(state.order?.spent)return 'Recharge in Mission'
   }
   if(a.id==='lift'&&['liftIn','liftAft'].some(k=>occupied(g[k])))return 'Clear both boarding lift thresholds'
   if(a.id==='lift'&&state.zone==='apron'&&state.mode==='walk'&&inside(liftRect,state.position[0],state.position[2],.22))return 'Step clear of the lift'
   if((a.kind==='ground'||a.id==='lift')&&!state.landed)return 'Land on Caldera 09 first'
   if(a.kind==='ground'&&!a.open)return groundReason(a.id,g,state.os)
   if(a.id==='lift'&&state.zone==='car'&&state.mode==='walk'&&!state.ghost&&(Math.abs(state.position[0])>.57||state.position[2]<63.04||state.position[2]>65.79))return 'Move to the centre of the platform'
   if(a.open&&state.passage?.party?.gate===a.id)return 'Tube exit in use · walk out or retrieve in Access / Safety'
   if(a.open&&occupied(a))return 'Clear the threshold'
   return ''
 }
 function set(a,open){
   a.open=open;a.held=0;a.pending=false;a.wait=0
   // Clearing a tag never starts a motor. Only a fresh request can do so.
   if(a.members)for(const m of a.members)m.open=open&&!isolated(state,m)
 }
 function snap(a,open){
   set(a,open)
   a.progress=+open
   if(a.members)for(const m of a.members)m.progress=+m.open
 }
 const cycle=a=>a.id==='lift'||a.id==='dock'||pairs[a.id]?.some(active)
 // A request for an inner door may have to return the lift or seal
 // the transfer hatch. Honour the same interlocks as a direct order.
 function commandBlock(a,opening=!(a.open||a.pending)){
   if(a.pending&&!opening)return ''
   const reason=restriction(a)
   if(reason||!opening||!pairs[a.id]||!cycle(a))return reason
   if(state.inTube)return 'Clear the docking tube first'
   for(const id of pairs[a.id]){
     const peer=g[id]
     if(!peer)continue
     if(peer.open){
       const refusal=restriction(peer)
       if(refusal)return refusal
     }
     if(occupied(peer))return 'Clear the opposite threshold first'
   }
   return ''
 }
 function request(id,open){
   const a=g[id]
   if(!a)return false
   if(open===undefined)open=!(a.open||a.pending)
   a.blocked=commandBlock(a,open)
   if(a.blocked)return false
   if(!open){set(a,false);return true}
   if(a.open&&!a.pending&&!a.members)return true
   if(cycle(a)){
     for(const p of pairs[id])if(g[p])set(g[p],false)
     a.pending=true;a.wait=1.35;return true
   }
   set(a,true);return true
 }
 function configure(env,reset=false,open=[],{keepMission=false,restoring=false,camera=false}={}){
   const changed=state.environment!==env
   if(changed&&departureReason(g))return false
   state.environment=env;state.landed=env==='berth';state.inTube=false
   state.missionStowed=state.landed||env==='dock'||env==='warp'||inAtmosphere(state)
   for(const a of gates){
     // A view preset cannot reopen a private berth or move a loaded hoist.
     if(a.id==='cargoHoist'||a.id==='medicalScreen'||a.id.startsWith('privacy'))continue
     // No camera, deep link or reset may certify an unproved seal.
     if(a.kind==='ground')continue
     // An inspection shot may reset interior doors, but should not
     // silently recover deployed craft or erase the rest of a posture.
     if(keepMission&&a.kind==='mission'&&(!changed||!restriction(a)))continue
     if(changed&&!reset&&a.id==='scoops'){
       set(a,inAtmosphere(state))
       continue
     }
     if(state.passage.caseAt===a.id||jammed(state)===a.id||a.open&&occupied(a)&&(tubeNames[a.id]||state.climbing))continue
     if(camera&&!changed&&['lift','dock','station'].includes(a.id)&&active(a.id))continue
     if(reset||(changed&&!['door','fitting'].includes(a.kind))){
       snap(a,false)
     }
     if(a.id==='gear'||a.id==='scoops'){
       set(a,a.id==='gear'?state.landed:inAtmosphere(state))
       if(reset||a.id==='gear')a.progress=+a.open
     }
   }
   // Use exactly the same exclusion rules for an imported configuration.
   const ordered=[...open].sort((a,b)=>Number(b==='station')-Number(a==='station'))
   for(const id of ordered){
     const a=g[id]
     if(a?.kind==='ground'&&(camera||active(id)))continue
     // Restoring a deployed sled also restores its outstanding checks.
     if(a&&!restriction(a,restoring)&&!(pairs[id]||[]).some(active)){
       snap(a,true)
     }
   }
   tick(0)
 }
 function resetMission(){
   for(const a of gates)if(a.kind==='mission'){
     snap(a,false)
   }
   tick(0)
 }
 function tick(dt){
   tickPassage(state,dt)
   state.gateMoving=false
   for(const a of gates){
     if(a.pending&&!(pairs[a.id]||[]).some(active)){
       a.wait-=dt
       if(a.wait<=0)set(a,!commandBlock(a,true))
     }
     if(a.id==='gear'&&a.progress===1)state.landing=false
     if(a.autoClose&&a.open&&a.progress===1&&!state.holdDoors){
       if(occupied(a))a.held=0
       else if((a.held+=dt)>=a.autoClose)set(a,false)
     }
     const step=dt/(a.seconds||1.65)
     if(a.members){
       a.progress=0
       for(const m of a.members){
         if(!a.open)m.open=false // Mother can trip the entire supply.
         m.progress=m.open?Math.min(1,m.progress+step):Math.max(0,m.progress-step)
         if(state.pose[m.station]!==m.progress)state.gateMoving=true
         state.pose[m.station]=m.progress
         a.progress=Math.max(a.progress,m.progress)
       }
     }else if(a.id!=='cargoHoist'&&!(occupied(a)&&!a.open))a.progress=a.open?Math.min(1,a.progress+step):Math.max(0,a.progress-step)
     if(a.id==='sled'&&state.order&&a.progress>0)state.order.check=true
     a.blocked=commandBlock(a)
     if(state.pose[a.id]!==a.progress)state.gateMoving=true
     state.pose[a.id]=a.progress
   }
 }
 function blocksPassage(a,x,z,zone,approach){
   if(!a.rect||!onDeck(a,zone)||!inside(a.rect,x,z,.11))return false
   if(a.progress<.97||approach&&!a.open||state.watch?.landingClosed&&landingGates.includes(a.id))return true
   if(a.id!==closure(state)?.gate)return false
   // Both bow thresholds lead outboard from the gallery. Under a hand
   // release the party can come back in, never advance into the tube.
   return !state.passage.release||state.mode==='walk'&&state.zone==='service'&&Math.abs(x)>Math.abs(state.position[0])
 }
 function canWalk(x,z,zone=state.zone,approach=false){
   if(inHoist(state,zone,x,z)||zone==='service'&&inBlock(state,x,z))return false
   if(zone==='service'&&state.os?.pull)for(const side of ['P','S']){
     if((state.os.withdraw[side]||state.os.pull[side])&&filterPath(side,x,z))return false
   }
   if(zone==='upper'&&(g.privacyWash?.open||g.privacyWash?.progress)&&inside(shower,x,z,.105))return false
   const hit=r=>inside(r,x,z)
   const lift=g.lift?.progress||0
   if(zone==='apron'){
     if(Math.abs(x)>70||z< -33||z>140)return false
     if(portBlocks.some(r=>inside(r,x,z,.22)))return false
     if(inside(liftRect,x,z,.04)&&lift<1)return false
     for(const [u,v] of spec.feet)if(Math.abs(Math.abs(x)-u)<1.2&&Math.abs(z-v)<1.6)return false
     return true
   }
   const level=spec.levels[zone]
   if(level)return level.walk.some(hit)&&!level.blocks.some(r=>inside(r,x,z,.095))&&
     !leaves.some(a=>blocksPassage(a,x,z,zone,approach))
   if(zone==='car'&&lift===1)return Math.abs(x)<=.56&&z<=65.76
   if(zone==='car'&&lift>0&&lift<1)return inside(liftRect,x,z,-.15)
   if(!(spec.walk||[]).some(hit)&&!hit(liftRect))return false
   if(hit(liftRect)&&lift>.23&&zone!=='car')return false
   if((spec.blocks||[]).some(r=>inside(r,x,z,.095)))return false
   if(leaves.some(a=>blocksPassage(a,x,z,zone,approach)))return false
   if(g.dock?.progress>0&&Math.hypot(x,z-68.61)<.82)return false
   return true
 }
 function focus(){
   const [x,,z]=state.position
   if(state.mode!=='walk')return state.focus
   if(state.ghost||state.seat||state.inTube)return ''
   const angle=(state.heading||0)*Math.PI/180,forward=Math.cos(angle)
   // Let the operator face a pressure door from outside its pack clearance.
   // Keep the platform control in the centre at berth and through its cycle.
   if(state.zone==='deck'&&state.environment==='dock'&&Math.hypot(x,z-68.61)<1.38){
     if(z>69.2&&forward<-.5&&!active('dock'))return 'dockIn'
     return 'dock'
   }
   if(state.zone==='car'&&!active('lift')){
     const reach=state.landed?1.02:1.9
     if(z<liftRect[1]+reach&&forward>.5)return 'liftIn'
     if(z>liftRect[3]-reach&&forward<-.5)return 'liftAft'
   }
   if(state.id==='shutter'&&state.zone==='deck'&&!state.start){
     const {eye,target,open}=state.view
     const dx=target[0]-x,dz=target[2]-z
     if(Math.hypot(x-eye[0],z-eye[2])<.42&&dx*Math.sin(angle)-dz*forward>.8*Math.hypot(dx,dz))return open[0]
   }
   if(state.zone==='car'||(state.zone==='apron'&&inside(liftRect,x,z,1.4)))return 'lift'
   if(state.zone==='apron')return ''
   let nearest='',dist=Infinity
   // The torch and field hatches share a corner. At the elbow, the edge
   // of one leaf may stop the next step while the other lies straight ahead.
   const aheadX=x+.1*Math.sin(angle),aheadZ=z-.1*Math.cos(angle)
   for(const a of gates)if(a.rect&&onDeck(a)){
     if(blocksPassage(a,aheadX,aheadZ))return a.id
     const [u,v,w,t]=a.rect,d=Math.hypot(x-(u+w)/2,z-(v+t)/2)
     if(d>=2.1)continue
     const along=w-u<t-v?Math.abs(Math.sin(angle)):Math.abs(Math.cos(angle))
     // At a D1 crossing a nearer shutter behind the observer should
     // yield to the door in view. An obstruction in the next step wins above.
     const facing=(((u+w)/2-x)*Math.sin(angle)-((v+t)/2-z)*Math.cos(angle))/Math.max(d,.001)
     // An off-axis branch can lie closer than the door straight ahead.
     const score=d+(a.zone==='service'?Math.min(1.4,2*d)*(1-along):state.zone==='deck'?1.25*(1-facing)-(facing>.97?.75:0):0)
     if(score<dist){nearest=a.id;dist=score}
   }
   return nearest
 }
 return {g,request,configure,resetMission,tick,canWalk,focus,occupied}
}
