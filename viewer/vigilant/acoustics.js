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
export const outlets=[
  ['tapP',-4.7,37],['tapS',4.7,37],['tapG',-7.4,39.3],
  ['showerP',-4.7,36.4],['showerS',4.7,36.4],['showerR',-7,43],
  ['toiletP',-4.7,35.7],['toiletS',4.7,35.7],['toiletR',-7.6,43],
  ['tea',-7.1,36.1],['washer',-7,39.2],
  ['ovenA',-6.3,36.1],['ovenB',-5.5,36.1],['ovenG',-7,38.1]
]
export const upstairs=new Set(['showerR','toiletR','tea','ovenA','ovenB'])
export const work=[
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

// How a sound reaches the listener. AIR crosses the room and stops at a
// shut door. HULL arrives through the frames. BODY is the observer's own
// boots, straps and sleeves. SUIT stays inside the helmet.
export const AIR=0,HULL=1,BODY=2,SUIT=3

const areas=spec.compartments.map(({id,zone,rect,gates,via})=>
  ({id,zone,rect,gates,via,size:(rect[2]-rect[0])*(rect[3]-rect[1])})).sort((a,b)=>a.size-b.size)
export function roomOf(zone,x,z){
  for(const room of areas){
    const r=room.rect
    if(room.zone===zone&&x>=r[0]&&x<=r[2]&&z>=r[1]&&z<=r[3])return room
  }
  return null
}
// Two rooms share their air through an open door or an open-plan edge.
// Each ensuite lists its own shutter, which the cabin record leaves out.
function joined(s,a,b){
  if(a===b)return true
  const wash=a.id.endsWith('04')?a:b.id.endsWith('04')?b:null
  if(wash&&/^01-[PS]/.test(wash.id))return a.via.includes(b.id)&&(s.pose['wash'+wash.id[3]]||0)>.3
  for(const id of a.gates)if(b.gates.includes(id))return (s.pose[id]||0)>.3
  return a.via.includes(b.id)
}

// Place one short sound. The caller owns the record, so a footstep or a
// latch allocates nothing. Distances are metres in ship coordinates.
export function hear(s,x,y,z,path,out){
  const e=s.eva,p=s.position,pressure=e?.locked?limit(e.pressure/101):1
  out.gain=1;out.pan=0;out.cut=11500;out.delay=0
  if(path===SUIT){out.cut=5200;return out}
  // No path crosses the vacuum to a free observer.
  if(e?.exterior){out.gain=0;return out}
  if(path!==BODY){
    const dx=x-p[0],dy=y-p[1],dz=z-p[2],d2=dx*dx+dy*dy+dz*dz,d=Math.sqrt(d2)
    if(s.mode!=='walk'||s.chase){
      // Inspection cameras carry a hull monitor. Cabin doors do not register.
      out.gain=path===HULL?.4:0
      out.cut=1100
      return out
    }
    const h=(s.heading||0)*Math.PI/180
    const side=(dx*Math.cos(h)+dz*Math.sin(h))/Math.max(.5,d)
    out.pan=.75*Math.max(-1,Math.min(1,side))*d/(d+.7)
    if(s.zone==='apron'){
      const within=path===AIR&&y>-4.2
      out.gain=(within?.1:1)/(1+.011*d2)
      out.cut=within?520:10500/(1+d/38)
      out.delay=d/343
      return out
    }
    if(path===HULL){
      out.gain=.85/(1+.0011*d2)
      out.cut=260+1900/(1+.018*d2)
    }else{
      // A door radiates from both faces. Take the face on this side.
      const k=d>.6?.45/d:0
      const zone=s.zone==='car'?'deck':s.zone
      const level=y<spec.levels.service.deck?'deck':y<spec.levels.upper.deck?'service':'upper'
      const here=roomOf(zone,p[0],p[2]),there=roomOf(level,x-dx*k,z-dz*k)
      const same=zone===level,direct=same&&(!here||!there||joined(s,here,there))
      out.gain=(direct?1:same?.36:.17)/(1+(direct?.075:.05)*d2)
      out.cut=direct?11500:same?880:430
    }
  }
  if(pressure<1){
    // Boots still transmit contact through the deck. Airborne sounds
    // have no such path when the transfer lock reaches vacuum.
    out.gain*=path===AIR?pressure:Math.max(pressure,.26)
    out.cut=Math.min(out.cut,230+out.cut*pressure*pressure)
  }
  return out
}

// Shape of the steady sound around the listener. soundMix gives the source
// levels. These terms say how near the machinery is and what lies between.
const converters=[['FP',-11,47.2],['AP',-11,56.76],['FS',11,47.2],['AS',11,56.76]]
const reverb={Bridge:.15,'Drive lock':.3,'Service plant':.33,'Main passage':.26,'Transfer lock':.3,'Med bay':.12,
  'Crew cabin':.06,Mess:.1,Workshop:.23,'EVA store':.18,Lift:.26,Exterior:0,EVA:0}
const soft={'Crew cabin':.55,Mess:.7,'Med bay':.72,Bridge:.85}
const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
export const newScape=()=>({wet:0,hullCut:2000,airCut:12000,plant:1,thrust:1,plantPan:0,motor:0,motorPan:0,
  breath:0,collar:0,cutting:0,gust:0})
export function soundScape(s,room,out){
  const {eva:e,os:o,position:[x,y,z]}=s
  const outside=s.mode!=='walk'||s.chase||s.zone==='apron'
  const pressure=e?.locked?limit(e.pressure/101):1
  const cos=Math.cos((s.heading||0)*Math.PI/180),sin=Math.sin((s.heading||0)*Math.PI/180)
  out.plant=out.thrust=1
  out.plantPan=out.motor=out.motorPan=out.collar=out.cutting=out.gust=0
  out.breath=e?.suit?(e.exterior?.085:.05):0
  out.wet=(reverb[room]||0)*pressure
  out.airCut=230+12000*pressure**1.4
  out.hullCut=4200
  if(e?.exterior)return out
  if(!outside){
    // Walk towards an online converter and it rises out of the common hum.
    // The same four positions hold the rod sockets on the keel.
    let sum=0,side=0
    for(const [id,u,v] of converters){
      if(!o.plants?.[id])continue
      const dx=u-x,dz=v-z,w=1/(1+(dx*dx+dz*dz+4*(y+1.3)**2)/60)
      sum+=w
      side+=w*(dx*cos+dz*sin)/Math.max(1,Math.hypot(dx,dz))
    }
    out.plant=Math.min(1.45,.55+.5*sum)
    out.plantPan=sum?.55*side/sum:0
    const aft=ease((z-32)/42)
    out.thrust=.86+.28*aft
    // Keep enough of the upper band for the tone to survive a small speaker.
    out.hullCut=(950+2600*aft+900*limit(o.drive.thrust/spec.refit.continuousMN))*(soft[room]||1)
    if(s.zone==='upper'&&o.jobs?.SPINDLE)out.cutting=.3*near(x-7,z-38)*(1-.55*(1-limit(s.pose.latheGuard||0)))
    // The station hums through the seat after contact. An open bore adds air.
    if(s.environment==='dock'&&s.pose.station===1)
      out.collar=(.05+.2*(s.pose.dock||0))*(s.zone==='upper'?.3:1)/(1+.03*(x*x+(z-68.61)**2))
  }else if(s.landed){
    // Stand under the hull and she breaks the wind across the apron.
    const lee=s.mode==='walk'&&Math.abs(x)<19&&z>4&&z<94
    out.gust=lee?.045:.11
    out.airCut=lee?5200:12000
    // Optional berth traffic. A vehicle record is {x,z,level}, 0 to 1.
    if(Array.isArray(s.portTraffic)&&s.zone==='apron'){
      let pan=0
      for(const q of s.portTraffic){
        if(!(q?.level>0))continue
        const dx=q.x-x,dz=q.z-z,d2=dx*dx+dz*dz,w=Math.min(1,q.level)*.6/(1+.006*d2)
        out.motor+=w
        pan+=w*(dx*cos+dz*sin)/Math.max(2,Math.sqrt(d2))
      }
      if(out.motor)out.motorPan=.7*pan/out.motor
      out.motor=Math.min(.7,out.motor)
    }
  }
  return out
}
