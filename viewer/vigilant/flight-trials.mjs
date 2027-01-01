// The duty-order comparison uses the same profiles as the live Guide. These
// exercises are projections. Neither the voyage nor the viewer spends stores.
import ratings from '../../docs/viewer/vigilant/guide/ratings.js'
import {project} from './endurance.js'

const {profiles,g,burn,heatCheck,kgGWh}=ratings

export function circuit(key='r11',extra=0){
  const q=profiles[key],wet=q.dry+q.prop+extra
  const continuous=Math.min(10,q.mn*1000/(wet*g))
  // Throttle down to hold the initial acceleration as mass falls. Two legs
  // of length a*t*(t+coast) each. The outward braking attitude points home.
  const coast=20,metres=1e6,a=continuous*g
  const t=(Math.sqrt(coast**2+4*metres/a)-coast)/2
  const mass=[wet]
  for(let i=0;i<4;i++)mass.push(burn(mass[i],t/3600,continuous,q.torch))
  return {wet,continuous,accelerationSeconds:t,coast,brakingSeconds:t,brakingKm:.5*a*t*t/1e3,
    cutoffKmS:a*t/1e3,legKm:a*t*(t+coast)/1e3,roundTripSeconds:t*4+coast*2,
    maxAheadWith4gAcross:Math.sqrt(continuous**2-16),mass,used:wet-mass[4],
    powerGW:q.torch+40,headroomGW:q.cap-q.torch-40,thermalMarginMW:key==='r11'?heatCheck().transfer.surplus:null,
    secondsAt10gToReserve:continuous===10?ratings.hours(wet,q.prop*.8,q.torch)*36:null}
}

export function passage(){
  const q=profiles.r11,jump=24*30,energy=jump*(100+q.cruise),loaded=q.prop+q.dry
  const left=burn(loaded,12,1,q.torch)-q.dry
  return {ly:450*30/365.25,energyGWh:energy,usedKg:energy*kgGWh,deltaVJump:0,
    hours:12,propellantLeft: left,propellantUsed:q.prop-left,deltaVkmS:12*g*3.6,
    burnGWh:12*(q.torch+40)}
}

export function watch(key){
  const scout=key==='intrepid',q=profiles[key],time=1800,alert=60,defence=500
  const power=defence+40
  const energy=(power*alert+q.watch*(time-alert))/3600
  return {seconds:time,alertSeconds:alert,peakGW:power,fullDriveMarginGW:q.cap-power-q.torch,
    energyGWh:energy,diamondGrams:energy*kgGWh*1000,
    heatGJ:scout?null:heatCheck().fire.fill*alert/1000,
    start:scout?72:132,rounds:4,remaining:(scout?72:132)-4}
}

export function dutyTrials(){
  const q=profiles.r11
  const extra=q.mn*1000/(g*10)-q.prop-q.dry
  const warm=project({posture:'escort',cycles:1,legacy:true,heat:50,load:'full'})
  return {baseline:circuit(),scout:circuit('intrepid'),extra,
    minus10kg:circuit('r11',extra-.01),plus10kg:circuit('r11',extra+.01),
    warm:{pass:warm.pass,reasons:warm.reasons,shiftMN:warm.shiftMN,limitSeconds:warm.limit,thrustLimit:warm.thrustLimit},
    passage:passage(),escortWatch:watch('r11'),scoutWatch:watch('intrepid')}
}

// Guardian R13. Playback uses one-based frames. These are the exact launch
// and impact cues from guardian-onward/Cues.json. Interceptor and rail windows
// are one frame for comparison only. Beam lines span launch through impact.
export const cues=[
  ['interceptor',98,132],['interceptor',103,138],['interceptor',108,144],['interceptor',113,150],
  ['B3P',158,161],['B3S',164,167],['B1P',170,173],['B1S',176,179],
  ['R1S',201,218],['R1P',210,227],['R2S',224,241],['R2P',232,249],['R2S',241,258],
  ['R2P',250,267],['R1S',263,280],['R1P',273,290],['Fixed S',282,299],['Fixed P',291,308]
]

// Freeze R13 allocations rather than borrowing R15 mass or emergency ratings.
// Use the common vacuum heat law only after checking it against the archive.
export const r13={fps:24,frames:480,cap:1800,services:40,torch:1200,
  shield:200,em:110,beam:100,rails:90,heatCapacityGJ:20}
export function guardian(initialGJ=8){
  const {fps,frames,cap,services,torch,shield,em,beam,rails,heatCapacityGJ}=r13
  const {power,fill}=ratings.thermal({services,torch,defence:shield+em+beam+rails})
  const spare=cap-power
  const room=end=>heatCapacityGJ-initialGJ-end/fps*fill/1000
  const rows=cues.map(([kind,launch,impact])=>{
    const isBeam=kind.startsWith('B'),isLaunch=kind==='interceptor'
    const end=isBeam?impact:launch
    const duration=(end-launch+1)/fps
    const allocation=isLaunch?0:isBeam?beam:rails
    return {kind,launch,impact,start:(launch-1)/fps,end:end/fps,
      lineGJ:allocation*duration,freeBusGJ:spare*duration,heatRoomGJ:room(end),
      bankChargeGJ:null,actualDrawGJ:null,actualPeakGW:null,actualHeatGJ:null}
  })
  return {initialGJ,peakAllocationGW:power,spareGW:spare,fillMW:fill,
    duration:frames/fps,heatRoomGJ:room(frames),largestSafeStartGJ:room(frames)+initialGJ,rows}
}
