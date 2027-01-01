// A compass exercise, never a release command. A parked mount changes the
// silhouette seen by its neighbours, so subtracting one bit is insufficient.
import survey from './track-masks.json' with {type:'json'}
import {bridgeState} from './orders.js'

const {ids,cases}=survey
export function trackReading(id,az,s){
  const isolated=ids.filter(name=>s.os?.isolated?.['svc'+name])
  const variant=isolated.length?isolated.join(' + '):'all'
  const row=Object.hasOwn(cases,variant)&&cases[variant][id]
  if(!row)return {variant,lines:'No survey for this lockout pattern.',condition:'Hold · verify the altered silhouette'}
  const nominal=cases.all[id][az],mask=row[az]
  const line=kind=>{
    const first=ids.find((name,i)=>name[0]===kind&&(mask&(1<<i)))
    const from=isolated.find(name=>name[0]===kind&&(nominal&(1<<ids.indexOf(name))))
    return (from?from+' → ':'')+(first||(kind==='R'?'Rail held':'Beam held'))
  }
  const lines=line('R')+' · '+line('B')
  const g=s.gateIndex,pose=s.pose||{}
  const b=bridgeState(s.order||{},pose,s.os)
  let condition
  if(s.landing||g?.gear?.open||pose.gear>0)condition='Gear hold'
  else if(s.missionStowed)condition='Equipment stowed here'
  else if(s.eva?.locked)condition='EVA hold'
  else if(b.contact==='NO SIGNAL')condition='No sensor feed'
  else if(g?.battery?.blocked)condition=g.battery.blocked
  else if(b.refusal!=='ON WATCH')condition=b.refusal
  else if(!g?.battery?.open)condition='Battery stowing or parked'
  else if(b.trained!==b.available||isolated.some(name=>pose['svc'+name]!==0))condition='Mounts in transit'
  else condition=b.trained+' trained · drill only'
  return {variant,lines,condition}
}
