import {design} from './stations.js'

// The tour's reference watch, also printed in the glTF and native scenes.
// Speeds and fixes are illustrative flight profiles for these backdrops.
// Helm axes, location and the load gates come from the viewer itself.
const {jump,torch,power,peakAllocation}=design.systems
const profiles={
  earth:      ['Earth','Low orbit','Altitude','412 km',7660],
  berth:      ['Caldera 09','Pad 09','Gear','LOCKED',0],
  atmosphere: ['Atmosphere','High flight','Altitude','16 km',320],
  jovian:     ['Jovian','Cloud skim','Pressure','32 kPa',212],
  moon:       ['Luna','Low orbit','Altitude','82 km',1640],
  rings:      ['Ring plane','Survey arc','Drift','PROGRADE',11650],
  belt:       ['Outer belt','Debris watch','Radar','PASSIVE',260],
  deep:       ['Deep space','Free drift','Radar','PASSIVE',165],
  warp:       ['Transit','Jump field','Field',jump.ratingC+' c',jump.ratingC],
  rocky:      ['Badlands','Terrain pass','Altitude','680 m',134]
}
export function watch(state={},time=0){
  const place=state.landed?'berth':state.environment||'earth'
  const [name,course,unit,value,speed]=profiles[place]||profiles.earth
  const mode=place==='berth'?'land':place==='warp'?'jump':'cruise'
  const {heading=0,pitch=0,bank=0}=state.instruments||{}
  const driveLimit=mode==='jump'?0:torch.reference.drawGW
  const field=mode==='jump'?jump.drawGW:0
  const capacity=state.load==='apc'||!state.load?8:24
  const count=state.tally?.count??(state.load==='empty'?0:capacity)
  const manifest={free:Math.max(0,capacity-count),sealed:0}
  const thrust=['atmosphere','rocky','jovian'].includes(place) ? .34 : 0
  const watts=peakAllocation.servicesGW+field+(thrust?driveLimit:0)
  return {name,course,unit,value,speed,heading,pitch,bank,mode,time:7*3600+46*60+8+time,
    state:mode==='land'?'Landed':mode==='jump'?'In transit':state.seat?'Manual':'Hold',
    thrust,watts,driveLimit,jump:field,routed:peakAllocation.servicesGW+peakAllocation.defenceGW+driveLimit+field,
    diamond:power.rodKgEach*power.plants,fuel:.87,shield:1,hull:1,pressure:1,seal:'SEALED',
    capacity,manifest}
}
