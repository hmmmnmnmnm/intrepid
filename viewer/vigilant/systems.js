import spec from './ship.json' with {type:'json'}
import {gateTitle,tubeNames} from './terminology.js'
import {evaRestriction} from './eva.js'
import {inAtmosphere} from '../environments.js'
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
const packRoute=new Set(['passageP','watchP','watchS','plantP','northP','southP','aftP','plantS','northS','southS','aftS'])
const groups={door:'Pressure doors',fitting:'Crew fittings',ground:'Ground servicing',mission:'Mission equipment',dock:'Orbital transfer',station:'Orbital transfer',lift:'Boarding',scoops:'Collection',gear:'Landing'}
export function systems(state){
 const g=state.gateIndex={}
 const gates=state.gates=Object.entries(spec.gates).map(([id,def])=>{
   const gate={...def,id,title:gateTitle(id),group:tubeNames[id]?'Jeffries tubes':groups[def.kind]||'Service',open:false,progress:0,held:0,deploy:['station','lift','gear','mission'].includes(def.kind)}
   if(def.kind==='door')gate.autoClose=20
   return g[id]=gate
 })
 const pairs={lift:['liftIn','liftAft'],dock:['liftAft','dockIn'],liftIn:['lift'],liftAft:['lift','dock'],dockIn:['dock']}
 const active=id=>g[id]&&(g[id].open||g[id].progress>0||g[id].pending)
 const onDeck=a=>(a.zone||'deck')===(spec.levels[state.zone]?state.zone:'deck')
 function occupied(a){
   return onDeck(a)&&a.rect&&state.mode==='walk'&&!state.ghost&&!state.chase&&inside(a.rect,state.position[0],state.position[2],packRoute.has(a.id) ? .65 : .26)
 }
 function restriction(a,restoring=false){
   if(state.os?.inhibit[a.id])return state.os.inhibit[a.id]
   const eva=evaRestriction(state,a.id)
   if(eva!==null)return eva
   if(a.id==='battery'&&!a.open&&state.os){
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
   if(a.id==='lift'&&state.zone==='apron'&&state.mode==='walk'&&inside(liftRect,state.position[0],state.position[2],.22))return 'Step clear of the lift'
   if((a.kind==='ground'||a.id==='lift')&&!state.landed)return 'Land on Caldera 09 first'
   if(a.id==='lift'&&state.zone==='car'&&state.mode==='walk'&&!state.ghost&&(Math.abs(state.position[0])>.57||state.position[2]<63.04||state.position[2]>65.79))return 'Move to the centre of the platform'
   if(a.open&&occupied(a))return 'Clear the threshold'
   return ''
 }
 function set(a,open){
   a.open=open;a.held=0;a.pending=false;a.wait=0
 }
 function request(id,open){
   const a=g[id];if(!a||restriction(a))return false
   if(open===undefined)open=!(a.open||a.pending)
   if(!open){set(a,false);return true}
   if(a.open&&!a.pending)return true
   const peers=pairs[id]||[]
   if(peers.some(active)||id==='lift'||id==='dock'){
     if(peers.some(p=>g[p]&&occupied(g[p]))||state.inTube)return false
     for(const p of peers)if(g[p])set(g[p],false)
     a.pending=true;a.wait=1.35;return true
   }
   set(a,true);return true
 }
 function configure(env,reset=false,open=[],{keepMission=false,restoring=false}={}){
   const changed=state.environment!==env
   state.environment=env;state.landed=env==='berth';state.inTube=false
   state.missionStowed=state.landed||env==='dock'||env==='warp'||inAtmosphere(state)
   for(const a of gates){
     // An inspection shot may reset interior doors, but should not
     // silently recover deployed craft or erase the rest of a posture.
     if(keepMission&&a.kind==='mission'&&(!changed||!restriction(a)))continue
     if(changed&&!reset&&a.id==='scoops'){
       set(a,inAtmosphere(state))
       continue
     }
     if(reset||(changed&&!['door','fitting'].includes(a.kind))){
       set(a,false);a.progress=0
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
     // Restoring a deployed sled also restores its outstanding checks.
     if(a&&!restriction(a,restoring)&&!(pairs[id]||[]).some(active)){
       set(a,true);a.progress=1
     }
   }
   tick(0)
 }
 function resetMission(){
   for(const a of gates)if(a.kind==='mission'){
     set(a,false);a.progress=0
   }
   tick(0)
 }
 function tick(dt){
   state.gateMoving=false
   for(const a of gates){
     if(a.pending&&!(pairs[a.id]||[]).some(active)){
       a.wait-=dt
       if(a.wait<=0)set(a,!restriction(a))
     }
     if(a.id==='gear'&&a.progress===1)state.landing=false
     if(a.autoClose&&a.open&&a.progress===1&&!state.holdDoors){
       if(occupied(a))a.held=0
       else if((a.held+=dt)>=a.autoClose)set(a,false)
     }
     const step=dt/(a.seconds||1.65)
     if(!(occupied(a)&&!a.open))a.progress=a.open?Math.min(1,a.progress+step):Math.max(0,a.progress-step)
     if(a.id==='sled'&&state.order&&a.progress>0)state.order.check=true
     a.blocked=restriction(a)
     if(state.pose[a.id]!==a.progress)state.gateMoving=true
     state.pose[a.id]=a.progress
   }
 }
 function blocksPassage(a,x,z){
   return a.rect&&a.progress<.97&&onDeck(a)&&inside(a.rect,x,z,.11)
 }
 function canWalk(x,z){
   const hit=r=>inside(r,x,z)
   const lift=g.lift?.progress||0
   if(state.zone==='apron'){
     if(Math.abs(x)>70||z< -33||z>140)return false
     if(inside(liftRect,x,z,.04)&&lift<1)return false
     for(const [u,v] of spec.feet)if(Math.abs(Math.abs(x)-u)<1.2&&Math.abs(z-v)<1.6)return false
     return true
   }
   const level=spec.levels[state.zone]
   if(level)return level.walk.some(hit)&&!level.blocks.some(r=>inside(r,x,z,.095))&&
     !gates.some(a=>blocksPassage(a,x,z))
   if(state.zone==='car'&&lift===1)return Math.abs(x)<=.56&&z<=65.76
   if(state.zone==='car'&&lift>0&&lift<1)return inside(liftRect,x,z,-.15)
   if(!(spec.walk||[]).some(hit)&&!hit(liftRect))return false
   if(hit(liftRect)&&lift>.23&&state.zone!=='car')return false
   if((spec.blocks||[]).some(r=>inside(r,x,z,.095)))return false
   if(gates.some(a=>blocksPassage(a,x,z)))return false
   if(g.dock?.progress>0&&Math.hypot(x,z-68.61)<.82)return false
   return true
 }
 function focus(){
   const [x,,z]=state.position
   if(state.mode!=='walk')return state.focus
   if(state.ghost||state.seat||state.inTube)return ''
   if(state.zone==='deck'&&state.environment==='dock'&&Math.hypot(x,z-68.61)<1.38)return 'dock'
   if(state.zone==='car'&&g.lift.progress===0){
     if(z<liftRect[1]+.48)return 'liftIn'
     if(z>liftRect[3]-.48)return 'liftAft'
   }
   if(state.zone==='car'||(state.zone==='apron'&&inside(liftRect,x,z,1.4)))return 'lift'
   if(state.zone==='apron')return ''
   let nearest='',dist=Infinity
   const angle=(state.heading||0)*Math.PI/180
   // The torch and field hatches share a corner. At the elbow, the edge
   // of one leaf may stop the next step while the other lies straight ahead.
   const aheadX=x+.1*Math.sin(angle),aheadZ=z-.1*Math.cos(angle)
   for(const a of gates)if(a.rect&&onDeck(a)){
     if(blocksPassage(a,aheadX,aheadZ))return a.id
     const [u,v,w,t]=a.rect,d=Math.hypot(x-(u+w)/2,z-(v+t)/2)
     if(d>=2.1)continue
     const along=w-u<t-v?Math.abs(Math.sin(angle)):Math.abs(Math.cos(angle))
     const score=d+(a.zone==='service'?Math.min(1.4,2*d)*(1-along):0)
     if(score<dist){nearest=a.id;dist=score}
   }
   return nearest
 }
 return {g,request,configure,resetMission,tick,canWalk,focus}
}
