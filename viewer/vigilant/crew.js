// Workshop and habitation exercises share the plant's 100 ms clock.
// Nothing in these drills changes the mission planner's crew or stores.
import spec from './ship.json' with {type:'json'}

export const berths=['Bell','Okoro','Tan','Sen','Costa','Varga','Chen','Park','Adeyemi','Vale']
export const exceptions={breach:'Pressure loss',fire:'Fire / overheat',acute:'Medical collapse',call:'Named call'}
export const replacementSerial='D8-07'
const machines={SPINDLE:'latheGuard',DEPOSITION:'printGuard'}
const machineNames={SPINDLE:'D8 pins',DEPOSITION:'Impeller'}
const sharedDoors=['shopGuard','shop']
const rooms=Object.fromEntries(spec.compartments.map(r=>[r.id,r]))
const inRoom=(s,id)=>{
  const {zone,rect:[x,z,u,v]}=rooms[id]
  const [a,,b]=s.position
  return s.mode==='walk'&&!s.ghost&&!s.climbing&&s.zone===zone&&a>=x&&a<=u&&b>=z&&b<=v
}
const remaining=(t,dt)=>Math.max(0,Math.round((t-dt)*10)/10)
export function crewState(){
  return {
    d8:{fleet:6,chassis:false,drive:false,link:false,tensioned:false,serial:'',charge:0,
      test:'',reverse:0,loaded:false,charging:false,location:'',stock:{frame:1,track:1,kit:1,pins:0}},
    // Stopping a tool retains the clamped workpiece and remaining time.
    work:{SPINDLE:{stock:1,held:0,done:false},DEPOSITION:{stock:1,held:0,done:false}},
    cargo:{phase:'',plug:0,t:0,load:false,held:''},
    meal:{deck:'',served:0},privacy:{berth:1,signals:{},active:false}
  }
}

// The shutter cuts both channels on the closing command and keeps them
// cut until fully retracted. A priority event carries its own payload,
// never a hidden copy of a sleeper's ordinary audio or picture feed.
export function berthFeed(s,n){
  const a=s.gateIndex['privacy'+n],p=s.os.crew.privacy
  const muted=!a||a.open||a.progress>0
  const priority=n===6&&s.watch?.casualty?'acute':p.signals[n]?.event||''
  return {muted,picture:muted?null:'Bunk '+n,audio:muted?null:'Room tone',priority}
}
// Follow a bunk operated in the viewer without sending or clearing any call.
// The wash screen shares the privacy prefix but has no assigned sleeper.
export function selectShutter(s,id){
  const berth=/^privacy(10|[1-9])$/.exec(id)
  if(berth)privacyCommand(s.os.crew.privacy,berth[1])
}
function privacyCommand(p,value){
  const n=Number(value)
  if(Number.isInteger(n)&&n>=1&&n<=10){p.berth=n;return ''}
  const button=/^(call|clear)(10|[1-9])$/.exec(value)
  const board=/^(fire|breach|acute)(P|S)$/.exec(value)
  if(button){p.berth=Number(button[2]);value=button[1]}
  if(board){p.berth=board[2]==='P'?1:4;value=board[1]}
  if(value==='clear'){
    if(!p.signals[p.berth])return 'No call awaiting acknowledgement at this bunk'
    delete p.signals[p.berth]
  }else{
    if(!Object.hasOwn(exceptions,value))return 'Unknown cabin signal'
    for(let i=0;i<(board?3:1);i++)p.signals[p.berth+i]={event:value,seconds:10}
  }
  p.active=!!Object.keys(p.signals).length
  return ''
}
export function signalReport(p,key){
  const room=key.endsWith('P')?'Port cabin':key.endsWith('S')?'Starboard cabin':'Berth '+p.berth+' · '+berths[p.berth-1]
  const signal=p.signals[p.berth]
  return room+' · '+(signal?exceptions[signal.event]+' drill':'Call acknowledged')
}

export function crewGateReason(s,id){
  if(id==='cargoHoist')return 'Automatic · use the D8 hoist in Crew'
  const jobs=s.os?.jobs
  if(jobs){
    if((id==='latheGuard'||sharedDoors.includes(id))&&jobs.SPINDLE)return 'Stop the spindle first'
    if((id==='printGuard'||sharedDoors.includes(id))&&jobs.DEPOSITION)return 'Stop deposition first'
  }
  return ''
}
function guardReason(s,id){
  for(const k of [...sharedDoors,machines[id]]){
    const a=s.gateIndex[k]
    if(!a)return 'Missing safety guard · '+k
    if(a.open||a.pending||a.progress>0)return 'Close '+a.title+' before starting'
  }
  if(!s.os.units)return 'Restore converter power'
  if(id==='DEPOSITION'&&!s.os.air)return 'Restore air return for extraction'
  return ''
}
export function stationCommand(s,id){
  const {jobs,crew:{work,d8}}=s.os
  if(Object.hasOwn(machines,id)){
    const w=work[id]
    if(jobs[id]){w.held=jobs[id];jobs[id]=0;return ''}
    if(w.done)return machineNames[id]+' complete · stock spent'
    const reason=guardReason(s,id)
    if(reason)return reason
    if(!w.held){
      if(!w.stock)return 'No more blanks in stores'
      w.stock--
    }
    jobs[id]=w.held||30;w.held=0
    return ''
  }
  if(id==='ROLLER'){
    if(jobs.ROLLER){
      jobs.ROLLER=0
      if(d8.loaded){d8.test='Stopped';d8.loaded=false;d8.reverse=0}
      return ''
    }
    if(!s.os.units)return 'Restore converter power'
    // Unloaded calibration can never qualify a crawler.
    if(d8.chassis){
      if(!d8.link)return 'Fit drive and control cassette before testing'
      if(d8.test==='Slip')return 'Re-tension the port track first'
      if(d8.test==='Pass')return 'Loaded reverse already passed'
      d8.test='Running';d8.loaded=true;d8.reverse=0
    }
  }
  jobs[id]=jobs[id]?0:30
  return ''
}

function assemble(s,value){
  const {jobs,crew:{d8:d}}=s.os,k=d.stock
  if(!s.os.units)return 'Restore converter power'
  if(jobs.ROLLER)return 'Stop or complete the roller cycle first'
  switch(value){
    case 'chassis':
      if(!k.frame)return 'Frame stock exhausted'
      if(!k.kit)return 'Missing control and optics kit · yard supply required'
      k.frame--;d.fleet--;d.chassis=true;d.location='D3 jig';break
    case 'drive':
      if(!d.chassis)return 'Square the chassis first'
      if(d.drive)return 'Tracks already fitted'
      if(!k.track)return 'No spare track'
      if(!k.pins)return 'Machine two pins at the spindle first'
      k.pins--;k.track--;d.drive=true;break
    case 'link':
      if(!d.drive)return 'Fit the tracks first'
      if(d.link)return 'Link already installed'
      if(!k.kit)return 'Missing control and optics kit · yard supply required'
      k.kit--;d.link=true;d.location='D3 stand';break
    case 'tension':
      if(d.test!=='Slip')return 'Confirm port slip under load first'
      d.tensioned=true;d.test='Retest';break
    case 'serial':
      if(d.test!=='Pass'||d.reverse<15)return 'Pass 15 s in reverse under load first'
      if(d.serial)return 'Serial already recorded'
      d.serial=replacementSerial;d.location='D3 charger';break
    case 'charge':
      if(!d.serial)return 'Record the accepted serial first'
      if(d.charging||d.charge===100)return 'Charge already requested'
      d.charging=true;break
    case 'hoist':return beginLift(s)
    case 'receive':
      if(d.location!=='D1 landing'||s.os.crew.cargo.phase)return 'Wait for delivery and plug closure'
      if(!inRoom(s,'01-S10'))return 'Visit the D1 repair workshop to receive the case'
      d.location='D1 bench';d.fleet++;break
    default:return 'Unknown D8 operation'
  }
  return ''
}
export function rollerReading(o){
  const d=o.crew.d8,t=o.jobs.ROLLER
  if(!d.loaded)return {direction:t?'CALIBRATE':'PARKED',brake:t?'FREE':'SET',result:d.test||'Untested'}
  const reverse=t<=15
  return {direction:reverse?'REVERSE':t>17?'FORWARD':'COAST',brake:t>17||reverse?'LOADED':'SET',
    result:reverse&&!d.tensioned?'Port slip':'Running'}
}
export function d8Status(o){
  const {d8:d,cargo:c}=o.crew
  if(c.phase)return c.held||'Hoist · '+c.phase
  if(o.jobs.ROLLER){
    const r=rollerReading(o)
    return [r.direction,r.brake,r.result==='Port slip'?r.result:'',Math.ceil(o.jobs.ROLLER)+' s'].filter(Boolean).join(' · ')
  }
  if(!d.chassis)return 'Recover a track and square a new frame.'
  if(!d.drive)return d.stock.pins?'Fit recovered and spare tracks.':'Machine the pin pair before fitting tracks.'
  if(!d.link)return 'Fit the control cassette and optics.'
  if(d.test==='Slip')return 'Port slip under load. Re-tension and retest.'
  if(d.test!=='Pass')return 'Run the loaded roller test.'
  if(!d.serial)return 'Reverse passed · record the serial.'
  if(d.charge<100)return d.serial+' · '+(d.charging?'Charging '+d.charge+'%':'Ready to charge')
  if(d.location==='D3 charger')return d.serial+' · ready for the starboard hoist.'
  if(d.location==='D1 landing')return d.serial+' · receive at the D1 bench.'
  return d.serial+' in service · no replacement kits left.'
}

const liftStages=[['Opening plugs',1],['Deploying',1],['Lowering',10],['Unloading',2],['Raising',10],['Stowing',1],['Closing plugs',1]]
function liftBlock(s){
  if(s.climbing?.slot===1||s.mode==='walk'&&!s.ghost&&Math.abs(s.position[0]-1.8)<.55&&Math.abs(s.position[2]-37.87)<.72)
    return 'Clear the starboard forward ladder'
  if(s.os.drive.setting||s.landing)return 'Wait for coast or touchdown'
  if(!s.os.units)return 'Restore converter power'
  return ''
}
function beginLift(s){
  const {d8:d,cargo:c}=s.os.crew
  if(c.phase)return 'Hoist already in use'
  if(d.charge!==100||d.location!=='D3 charger')return 'Charge the accepted D8 at D3 first'
  if(!s.gateIndex.cargoHoist)return 'Hoist unavailable'
  const reason=liftBlock(s)
  if(reason)return reason
  d.location='Hoist'
  c.phase=liftStages[0][0]
  return ''
}
function liftTick(s,dt){
  const {d8:d,cargo:c}=s.os.crew,a=s.gateIndex.cargoHoist
  c.held=liftBlock(s)
  if(c.held)return
  c.t=Math.round((c.t+dt)*10)/10
  let left=c.t
  for(const [phase,seconds] of liftStages){
    if(left<seconds){c.phase=phase;break}
    left-=seconds
  }
  const t=c.t
  c.plug=Math.min(1,t,26-t)
  c.load=t>=2&&t<14
  if(t>=14)d.location='D1 landing'
  // Match the GLB's two stages. Both plugs stay fully open until
  // the hook is overhead and the carriage is back at its stop.
  const travel=Math.min(t,26-t)
  a.progress=travel<=1?0:travel<=2?(travel-1)*.2:Math.min(1,.2+(travel-2)*.08)
  a.open=t>1&&t<14
  s.pose.cargoHoist=a.progress
  if(t>=26){c.t=0;c.phase=''}
}

function mealCommand(s,value){
  const m=s.os.crew.meal
  if(value==='pack'){
    if(m.served===10)return 'Both sittings served'
    if(m.deck)return 'Carrier already sealed'
    if(!inRoom(s,'01-P05'))return 'Step into the D1 galley to collect five closed boxes'
    m.deck='deck'
  }else if(value==='serve'){
    if(m.deck!=='upper'&&m.deck!=='mess')return 'Carry the sealed meal up both ladder stages'
    if(!inRoom(s,'03-P01'))return 'Take the carrier to the D3 mess'
    // Five places at table, three hot plates per batch. The remaining
    // two boxes stay at the mess even if the runner goes down a ladder.
    if(m.deck==='upper'){m.deck='mess';m.served+=3}
    else{m.deck='';m.served+=2}
  }else return 'Unknown mess order'
  return ''
}
// Only completed climbs move a meal. View changes cannot deliver it.
export function carryMeal(s,from,to){
  const m=s.os.crew.meal
  if(m.deck===from&&['deck/service','service/upper','upper/service','service/deck'].includes(from+'/'+to))m.deck=to
}
export function crewCommand(s,id,value){
  if(id==='privacy')return privacyCommand(s.os.crew.privacy,value)
  if(id==='meal')return mealCommand(s,value)
  return assemble(s,value)
}

export function crewTick(s,dt){
  const o=s.os,{jobs,crew:{d8:d,work,cargo,privacy:p}}=o
  if(p.active&&dt){
    p.active=false
    for(const n in p.signals){
      const signal=p.signals[n]
      signal.seconds=remaining(signal.seconds,dt)
      if(signal.seconds)p.active=true
      else delete p.signals[n]
    }
  }
  if(cargo.phase&&dt)liftTick(s,dt)
  if(d.charging&&o.units&&dt){
    d.charge=Math.min(100,Math.round((d.charge+5*dt)*10)/10)
    if(d.charge===100)d.charging=false
  }
  for(const id in jobs){
    if(!jobs[id])continue
    const w=work[id]
    if(w){
      const reason=guardReason(s,id)
      if(reason){stationCommand(s,id);o.trip=machineNames[id]+' held · '+reason;continue}
    }
    if(id==='ROLLER'){
      if(!o.units){stationCommand(s,id);o.trip='Rollers stopped · no power';continue}
      if(d.loaded&&jobs[id]<=15&&d.tensioned)d.reverse=Math.round((d.reverse+dt)*10)/10
    }
    jobs[id]=remaining(jobs[id],dt)
    if(jobs[id])continue
    if(w){
      w.done=true
      if(id==='SPINDLE')d.stock.pins++
    }
    if(id==='ROLLER'&&d.loaded){
      d.loaded=false
      d.test=d.reverse>=15?'Pass':'Slip'
    }
  }
}
