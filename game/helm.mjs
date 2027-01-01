// Enter always invokes the same command as the gold button. Keep the
// current order reachable even when the pilot inspects a side contact.
import {serviceFour,hintFour} from './four.mjs'
import {canCross,wreckKnown,dropAt} from './dead-letter.mjs'
import {tenderQuote} from './fuel.mjs'
import {fieldDone,reception} from './low-water.mjs'
import {dist,targetOf} from './math.mjs'
const common=[['view','V','Camera'],['walk','C','Leave seat'],['logbook','L','Log']]
const seat=['walk','C','Take seat']
const seals=['isolate','Y','Isolate']
const repair=['repair','H','Send Patch']
const fire=['fire','Space','Fire']
const station=['station-bay','','Vehicle deck']
const map=['nav','N','Chart']
const scan=['scan','F','Scan']
const crew=['station-engineering','','Workshop']
const next=['objectiveTarget','T','Orders']
const gate=['jump','J','Jump']
const pickup=['interact','I','Recover']
const probe=['probe','B','Probe']
const cycle=['cycle','Tab','Target']
const tether=['tether','','Board Sable']
const plot=['selectWreck','','Approach wreck']
const engage=['skirmish','K','Skirmish']
const market=['market','','Exchange']
const depart=['undock','','Undock']
const outside=['disembark','','Go outside']
const visit=['disembark','','Visit station']
const log=['logbook','L','Log']
const camera=common[0]
const antiCollision=['brake','X','Brake']

export function controls(s){
  const {flight:f,mission:m,damage:d,voyage:v,approach:a,scoop:q}=s
  const foot=s.view==='walk'
  const free=s.mode==='sandbox'
  if(v?.outside){
    const near=s.shore?.near
    const label=near==='lift'?'Board Intrepid':near==='exchange'?'Exchange':near?'Inspect':'Use'
    return [['interact','I',label],['torch','F',s.shore?.torch?'Light off':'Light on'],['fieldmap','N','Site map'],log]
  }
  if(foot){
    const actions=[['interact','I','Interact'],seat]
    if(d.breach&&!d.bot&&!d.manual)actions.push(repair)
    if(d.breach&&!d.isolated)actions.push(seals)
    return [...actions,station,crew,['logbook','L','Stations']]
  }
  if(s.nav.jumping)return [camera,log]
  if(a?.active||q?.active){
    const control=a?.active?a:q
    const buttons=[]
    if(!control.outbound)buttons.push(['assist','G',control.guided?'Hand fly':'Guide me'])
    return [...buttons,camera,log]
  }
  const relief=tenderQuote(s)
  if(relief){
    const tender=['tender','','Call tender · '+relief.price+' cr']
    return [tender,...(v?.docked?[market]:[]),...common]
  }
  if(v?.docked){
    const loaded=s.trade.cell&&s.place==='orbit'&&!free
    return [...(loaded?[depart,market,visit]:[market,visit,depart]),...common]
  }
  if(s.landed){
    if(s.place==='berth')return [['takeoff','Enter','Takeoff'],...common]
    const launch=['launch','','Lift off']
    const done=m.phase==='vesperLaunch'||m.phase==='nacreLaunch'||(s.place==='atmosphere'&&fieldDone(v?.records))
    return [...(done?[launch,outside]:[outside,launch]),...common]
  }
  const e=targetOf(s)
  const hostiles=s.entities.some(e=>e.hostile&&!e.dead)
  const tracking=['assist','G',f.assist?'Release assist':'Approach']
  if(d.breach&&!hostiles){
    const options=[!d.isolated&&seals,!(d.bot||d.manual)&&repair,crew].filter(Boolean)
    return [...options,...common]
  }
  if(hostiles)return [e?.hostile?fire:cycle,tracking,['missile','R','Missile'],e?.hostile?cycle:fire,...common]
  const actions=[]
  const wreck=wreckKnown(s)
  if(!e){
    if(m.targetId)actions.push(next)
    if(wreck)actions.push(canCross(s)?tether:plot)
    return [...actions,map,cycle,...(free&&!wreck?[engage]:[]),...common]
  }
  const range=dist(f.p,e.p)
  const selected=!!m.targetId&&e.id!==m.targetId
  const approach=(go,inRange,speed=45)=>{
    if(inRange&&f.speed<speed)actions.push(go,tracking)
    else if(inRange&&!f.assist)actions.push(antiCollision,tracking)
    else actions.push(tracking)
  }
  if(e.id==='gate'){
    if(free&&!m.jumpTo)actions.push(map,tracking)
    else approach(gate,range<=650)
  }else if(e.id==='wreck'&&wreck){
    if(canCross(s))actions.push(tether)
    actions.push(tracking)
  }else if(e.id==='pod'&&m.phase==='pod'){
    approach(pickup,range<400,25)
  }else if(e.id==='four'&&e.scanned&&!v.records?.fourWatch){
    if(serviceFour(s,e))actions.push(['recoverFour','','Bring Four home'],['watchFour','','Leave on watch'])
    else actions.push(tracking)
  }else if(e.id==='site'){
    approach(['land','','Land'],range<=e.r+450)
  }else if(e.id==='stream'){
    approach(['scoop','','Scoop fuel'],range<=e.r+600)
  }else if(e.kind==='station'){
    approach(['dock','','Dock'],range<=e.r+450)
    if(!e.scanned)actions.push(scan)
  }else if(!e.scanned){
    if(range<=1500&&s.survey.canScan)actions.push(scan,tracking)
    else actions.push(tracking,scan)
    if(s.survey.probes)actions.push(probe)
  }else if(selected)actions.push(next)
  else actions.push(tracking)
  if(selected&&!actions.includes(next))actions.push(next)
  // A course away from Sable can briefly pass through the transfer
  // envelope. Keep the secondary button stable as the pilot accelerates.
  if(wreck&&e.id!=='wreck'&&!v.records?.wire)actions.push(!f.assist&&canCross(s)?tether:plot)
  actions.push(cycle)
  if(free&&!v.records?.lowWater)actions.push(engage)
  return [...actions,...common]
}

export function helmHint(s){
  const {mission:m,voyage:v,approach:a,scoop:q}=s
  if(v?.outside)return s.shore?.hint||'WASD to walk · Drag to look · I to inspect'
  if(s.view==='walk')return 'WASD to move · Drag to look · I to interact'
  if(s.nav.jumping)return 'Transit under way. Hold present course.'
  if(a?.active||q?.active)return (a?.active?a:q).hint
  const relief=tenderQuote(s)
  if(relief)return 'Low reserves. The relief tender can transfer '+relief.load+' for '+relief.price+' cr.'
  if(wreckKnown(s)&&s.target==='wreck')return canCross(s)
    ?'Enter crosses to Sable by tether. T returns to your orders.'
    :'G takes you within tether range of the wreck. Hold below 25 m/s.'
  if(s.target==='four'&&s.place==='moon'&&!s.landed&&targetOf(s))return hintFour(s,targetOf(s))
  if(s.mode!=='sandbox')return m.hint
  if(m.title==='Dead Letter'){
    if(dropAt(s))return m.hint
    if(v?.docked)return 'Undock. T selects the departure beacon. L shows the next delivery.'
    if(s.target==='gate'&&m.jumpTo)return 'Approach the jump beacon with G. J engages the drive.'
    if(s.target==='station'&&m.targetId==='station')return 'Dock here and visit the notice board. L shows the requested freight.'
  }
  if(m.title==='Low Water'){
    if(v?.docked){
      if(reception(s))return s.place==='deep'&&!s.trade.cargo.seeds
        ?'Pick up 1 TEU of seed cultures. Visit the signal telescope.'
        :'Visit the station. Review the offer at the signal telescope.'
      return 'Undock and approach the jump beacon. L opens the case file.'
    }
    if(s.landed&&s.place==='atmosphere')return fieldDone(v.records)
      ?'Lift off to continue. L opens the case file.':'Go outside and follow the markers. N shows the field map.'
    if(s.target==='gate'&&m.targetId==='gate')return m.jumpTo
      ?'G guides to the jump beacon. J engages the drive.':'N plots a course to Earth or deep space. L shows the two offers.'
  }
  if(v?.docked)return 'Open the exchange or take the transfer lift to the concourse.'
  if(s.landed&&s.place!=='berth')return 'Go outside to explore the site. Return by the forward lift.'
  const e=targetOf(s)
  if(!e)return m.hint
  if(e.hostile)return 'G tracks · Space fires · R launches a missile · Z toggles point defence.'
  if(flightReady(s,e)){
    if(e.id==='stream')return 'Open the scoops here. G guides a collection pass.'
    if(e.id==='site')return 'Landing clearance granted. Press Enter to begin descent.'
    if(e.kind==='station')return 'Permission to dock. Press Enter to align with the port.'
  }
  if(e.id==='gate')return 'Open the chart to choose the next destination.'
  if(e.scanned&&m.targetId&&s.target!==m.targetId)return 'Logged. T selects the next objective. G flies the approach.'
  if(e.scanned)return 'Logged. Select another contact in the chart or cycle with Tab.'
  if(s.survey.canScan)return 'Hold F to scan. B sends a probe.'
  return s.flight.assist?'Approach locked. Manual steering releases the helm.':'G flies to the selected contact. Hold Shift to boost.'
}

function flightReady(s,e){
  return s.flight.speed<45&&dist(s.flight.p,e.p)<=e.r+(e.id==='stream'?600:450)
}
