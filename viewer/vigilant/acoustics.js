import {treating} from './water.js'
import spec from './ship.json' with {type:'json'}
import {inAtmosphere} from '../environments.js'

export function compartment(x,y,z){
  if(y<spec.levels.service.deck&&Math.abs(x)<1.05&&z>66.07&&z<70.42)return 'Transfer lock'
  if(y>=spec.levels.upper.deck)return z<40?(x<0?'Mess':'Workshop'):'Crew cabin'
  if(y>=spec.levels.service.deck)return 'Service plant'
  if(z>=43.65&&z<=49.70&&Math.abs(x)<=3.9||x>=-15.54&&x<=-12.79&&z>=49.95&&z<=52.26)return 'Bridge'
  if(z<35.2)return 'Main passage'
  if(z<40)return x<0?'Crew cabin':'Med bay'
  if(z<62.3)return Math.abs(x)>1.25?'Service plant':'Main passage'
  if(z>=70.42&&Math.abs(x)<1.05)return 'Drive lock'
  return x>1?'Workshop':'EVA store'
}

// Cabins retain their own recorded room tone. Fans, converters, coolant
// and engine vibration are independent stems carried through the hull.
//                       drive, bus, cooling, ventilation, room
const profiles={
  Bridge:             [.43,.16,.16,.20,{bridge:.29,rack:.17,quiet:.09}],
  'Drive lock':       [.82,.40,.29,.25,{bay:.12}],
  'Service plant':    [.54,.55,.38,.33,{quiet:.12}],
  'Main passage':     [.37,.19,.14,.32,{quiet:.14}],
  'Transfer lock':    [.32,.18,.18,.28,{bay:.14}],
  'Med bay':          [.21,.12,.08,.19,{quiet:.13,rack:.14}],
  'Crew cabin':       [.18,.09,.07,.13,{quiet:.16}],
  Mess:               [.22,.10,.08,.14,{mess:.23}],
  Workshop:           [.39,.30,.35,.21,{bay:.19}],
  'EVA store':        [.28,.16,.12,.21,{quiet:.19}],
  Lift:               [.35,.14,.11,.23,{bay:.16}],
  Exterior:           [.86,.08,.04,0,{}]
}

// Only a running device contributes. Devices on the same deck share
// a motor and water stem, attenuated by distance and ensuite shutters.
const outlets=[
  ['tapP',-4.7,37],['tapS',4.7,37],['tapG',-7.4,39.3],
  ['showerP',-4.7,36.4],['showerS',4.7,36.4],['showerR',-7,43],
  ['toiletP',-4.7,35.7],['toiletS',4.7,35.7],['toiletR',-7.6,43],
  ['tea',-7.1,36.1],['washer',-7,39.2],
  ['ovenA',-6.3,36.1],['ovenB',-5.5,36.1],['ovenG',-7,38.1]
]
const upstairs=new Set(['showerR','toiletR','tea','ovenA','ovenB'])
const work=[
  ['MEDICAL',6.6,38,'deck'],['LOAD',-6.6,34],['LIBRARY',-4.3,32],
  ['SPINDLE',7,38],['DEPOSITION',6,36],['ROLLER',7,34]
]
const limit=v=>Math.max(0,Math.min(1,v))
const near=(dx,dz)=>1/(1+.22*(dx*dx+dz*dz))

function equipment(s,levels,x,z){
  const o=s.os
  let water=0,motor=0,suction=0
  for(const [id,u,v] of outlets){
    const time=o.fixtures[id]
    if(!time||o.paused[id]||s.zone!==(upstairs.has(id)?'upper':'deck'))continue
    let a=near(x-u,z-v)
    if(s.zone==='deck'&&Math.abs(u)===4.7&&(Math.abs(x)>5.33||Math.abs(x)<4||v<37.3&&z>37.3)){
      a*=.22+.78*s.pose['wash'+id.at(-1)]
    }
    if(id.startsWith('oven'))motor+=.5*a
    else if(id.startsWith('toilet')){
      suction+=a*(o.rinse[id]?.21:.6)*Math.min(1,time)
      water+=a*(time<=1?.38:.16)
    }else if(id==='washer'){motor+=.38*a;water+=.29*a}
    else if(id==='tea')water+=a*(.18+o.teaMl/1250)
    else water+=a*(id.startsWith('shower')?.7:.44)
  }
  for(const [id,u,v,deck='upper'] of work){
    if(!o.jobs[id]||s.zone!==deck)continue
    const a=near(x-u,z-v)
    if(id==='LIBRARY')levels.rack=(levels.rack||0)+.14*a
    else motor+=a*(id==='SPINDLE'?.67:.41)
  }
  const lift=o.crew?.cargo
  if(lift?.phase&&!lift.held&&lift.phase!=='Unloading')motor+=.55*near(x-1.8,z-37.96)
  levels.water=limit(water)
  levels.motor=limit(motor)
  levels.bay=(levels.bay||0)+suction
  const local=s.zone==='service'?near(x-4.2,z-61.9):0
  const reclaim=treating(o)
  levels.pump=.08*Number(o.supply&&(o.branches.P||o.branches.S))+(.09+.29*local)*Number(reclaim)+
    (reclaim&&o.waste>0?.06+.23*local:0)+(o.drive.run?.08*o.beds/14:0)+.22*Number(o.processor)
}

// Do not sound a pending, interlocked or stationary actuator. The listener
// by a door hears its motor more clearly than the distant structural hum.
function motion(s,outside,x,z){
  if(!s.gateMoving)return 0
  let sum=0
  for(const gate of s.gates){
    if(gate.progress<=0||gate.progress>=1)continue
    if(gate.rect){
      if(outside||(gate.zone||'deck')!==s.zone)continue
      const [a,b,c,d]=gate.rect
      sum+=.6*near(x-(a+c)/2,z-(b+d)/2)
    }else if(gate.kind==='lift'||gate.kind==='dock'||gate.kind==='station'){
      sum+=outside?.28:.64*near(x,z-(gate.kind==='lift'?64:68.6))
    }else if(gate.kind==='fitting'){
      if(outside||s.zone!==(gate.zone||'deck')||gate.id==='cargoHoist')continue
      if(gate.id==='printGuard')sum+=.36*near(x-5.6,z-36.5)
      else if(gate.id==='latheGuard')sum+=.36*near(x-6.5,z-37.8)
      else if(gate.id==='medicalScreen')sum+=.36*near(x-6.5,z-38)
      else if(gate.id==='privacyWash')sum+=.36*near(x+7,z-42.5)
      else if(s.zone==='upper')sum+=.36*near(x-(Number(gate.id.slice(7))<9?-6.85:6.85),z-41.6)
      else sum+=.36*near(x-(+gate.id.at(-1)<4?-6:6),z-37)
    }else sum+=outside?.45:.19
  }
  return Math.min(.79,sum)
}

export function intercomGain(bridge,control){
  const setting=bridge.dials[control]||0
  return setting===-3?0:10**(setting*4/20)
}

export function soundMix(s){
  const {eva:e,os:o}=s
  // The suit blower is internal, even during the vacuum phase of a
  // lock cycle. Neither ship sound nor ambient wind crosses the vacuum.
  const suit=e?.suit?.16:0
  if(e?.exterior)return {room:'EVA',levels:{suit}}
  const [x,y,z]=s.position
  const outside=s.mode!=='walk'||s.chase||s.zone==='apron'
  const room=outside?'Exterior':s.zone==='car'?'Lift':compartment(x,y,z)
  const [drive,bus,cooling,air,tone]=profiles[room]
  const levels={...tone}
  const load=limit(o.power/1800),warp=s.environment==='warp'
  const fire=limit(o.drive.thrust/spec.refit.continuousMN)
  const fan=s.zone==='service'?near(x+4.2,z-61.9):0
  const idle=s.landed||s.environment==='dock'?.33:.76
  levels.thrust=o.drive.run?drive*(warp?1.21:idle+(1.25-idle)*Math.sqrt(fire)+.17*(s.turnLoad||0)):0
  levels.plant=bus*(o.units/4+.42*load)+(warp?.11:0)
  levels.extractor=cooling*(o.area/1800)*(.83+.30*load+.16*o.heat/100)
  levels.duct=o.air?air+.27*fan:0
  if(s.landed)levels.yard=outside?.54:.23*(s.pose.lift||0)*near(x,z-64)
  if(inAtmosphere(s))levels.air=(outside?.49:.16*drive)*(1+.36*(s.pose.scoops||0))
  if(!outside){
    if(levels.rack)levels.rack*=.45+.55*o.sensors/12
    if(room==='Bridge'){
      const b=o.bridge
      if(b)levels.rack+=({ALL:.06,BRG:.04,AUX:.05,NET:.08}[b.voice]||0)*intercomGain(b,'captain.voice.VOICE')
    }
    equipment(s,levels,x,z)
  }
  levels.servo=motion(s,outside,x,z)
  if(e?.locked){
    const pressure=limit(e.pressure/101)
    for(const name in levels)levels[name]*=pressure
    if(e.phase==='venting'||e.phase==='filling')levels.air=.68*Math.sqrt(pressure)
  }
  if(!outside)levels.suit=suit
  return {room,levels}
}
