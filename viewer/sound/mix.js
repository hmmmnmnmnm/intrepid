import { compartment } from '../interface/deck.js'
import { inAtmosphere } from '../environments.js'
import ship from '../../ship.json' with {type:'json'}

// Mix the filmed room tones in structural layers. The drive is a separate
// stem so crossing a bulkhead never restarts it or changes its phase.
const profiles = [
  [/torch access/i, {plant:.86, extractor:.54, bay:.18}, 1.02],
  [/tube|ladder/i, {plant:.60, duct:.49, extractor:.16}, .72],
  [/Avionics/, {rack:.73, extractor:.24, duct:.14}, .34],
  [/Service|drive|plant/i, {plant:.87, extractor:.22, duct:.17}, .71],
  [/Workshop/, {extractor:.57, plant:.52, bay:.18}, .72],
  [/cargo/i, {bay:.51, duct:.24, extractor:.12}, .77],
  [/bay lock/i, {duct:.47, bay:.24}, .46],
  [/Vehicle bay|landing|stairs/i, {bay:.72, extractor:.27, plant:.26}, .87],
  [/robot|drone/i, {rack:.45, extractor:.18, duct:.23}, .31],
  [/store|EVA/i, {quiet:.32, duct:.22}, .35],
  [/Bridge/, {bridge:.42, rack:.21, quiet:.16}, .36],
  [/Lounge/, {mess:.38, quiet:.14}, .21],
  [/Med bay/, {quiet:.21, rack:.13}, .14],
  [/Lab/, {rack:.22, duct:.17, quiet:.21}, .21],
  [/Office|Crew|cabin|ensuite|pod/i, {quiet:.22, duct:.054}, .12],
  [/head|lock|lift/i, {duct:.39, bay:.11}, .24],
]
const passage = {duct:.36, quiet:.2}
const external = new Set(['apron','ground','roof','ramp'])
const clamp = x => Math.min(1,Math.max(0,x))

export function soundMix(s) {
  const [x,y,z] = s.position
  const outside = s.mode !== 'walk' || s.chase || (s.zone==='roof'?s.roofProgress>=.91:external.has(s.zone))
  const room = outside ? 'Exterior' : s.zone==='tube' ? 'Service tube' :
    s.zone==='car' ? 'Lift' : s.zone==='roof' ? 'Roof lift' : s.acousticRoom || compartment(x,y,z)
  const [,tone,engine] = outside ? [null,{},.83] :
    profiles.find(([pattern])=>pattern.test(room)) || [null,passage,.31]
  const levels={...tone}
  if (s.landed) {
    const opening = Math.max((s.pose?.ramp || 0)*clamp((z-ship.stations.at(-1)+10)/10),
      (s.pose?.cargo || 0)*clamp((Math.abs(x)-4)/1.5)*clamp((z-ship.cargoHatches.station+8)/8))
    levels.yard = outside ? .54 : s.zone==='roof' ? (s.roofProgress||0)**3*.42 : opening*.38
  } else {
    const aero=inAtmosphere(s), scoop=s.environment==='jovian', warp=s.environment==='warp'
    const effort=s.seat ? clamp(s.turnLoad||0) : 0
    levels.thrust=engine*(warp?1.2:scoop?1.14:aero?1:.84)*(1+.22*effort)
    if(aero)levels.air=(outside?.53:.15*engine)*(scoop?1.3:1)
    if(warp)levels.plant=(levels.plant||0)+.23*engine
  }
  return {room,levels}
}
