import {byId,accessById,aliases} from './views.js'

// One entry per composition. A maintenance route, room, opposite-handed
// fitting or alternate seat may still be addressed by its permanent URL.
// Its neighbours in the viewer are those of its parent composition.
const groups=[
 ['Flight',[
  'orbit flank','stern','bow','underside scoops collar','jovian','escort alongside'
 ]],
 ['Landed',[
  'landed refuel carbon canisters aftercanisters forwardport afterstarboard','walkout',
  'gear apronkeel','lift ride liftride'
 ]],
 ['Orbital transfer',['approach dock','dockshaft transfer transferLock']],
 ['Bridge',[
  'command watch flightHall watchHall watchPlan','seatPilot seatNavigation seatCaptain seatSystems seatSensor seatOperations','backuphelm'
 ]],
 ['Crew',[
  'berth berths shutter locker quarters wash washS','galley','mess pantry companion upperForward',
  'board','exercise','quiet library offwatch','medical trauma aidRoute aidPlan'
 ]],
 ['Operations',[
  'suits rescuePacks manifold','dcport crawlerBay patchPanel repairPlan',
  'relayS mail radio','workshop bench toolroom','fabrication printer lathe materials machinePlan',
  'droneline chassis droneTest parts robotPlan','galleryP galleryS junctionLow serviceFore serviceRun aftLadder',
  'reclaim airPlant','jtwingP jtwingS jtkeelP jtkeelS jtbowP jtbowS jtwaistP jtwaistS topside strikeWatch escapeTop',
  'engineering control diagnostics aftPlant seal ring afterCross afterPlan bypassP bypassS resupplyP resupplyS spine ladderP junction sightGlass drivewatch'
 ]],
 ['Mission',[
  'battery railtrain bearing','beamguard emfaces tracker decoy foreEyes','payload lids strikeBank',
  'mixed sleeves','picketOut pickets','withdrawal hammerfall'
 ]],
 ['Sections',[
  'section longitudinal transverse stack bridgeSlice','deckplan serviceDeck upperdeck',
  'quartersSlice wellSlice','liftSlice','plantSlice bedSlice coilSlice rackSlice spineSlice',
  'exploded routes foreHarness junctions aftHarness watchService'
 ]],
 ['Engineering',[
  'breech frames yoke receiver','liner narrowBeds cradle water tankage','life',
  'magazine stores support','pulse restart shield','core coreS processor',
  'drive winding nozzle thrust','thermal inlet plant routing separation press'
 ]]
]
const parent=new Map()
export const catalog=[]
for(const [group,rows] of groups){
 for(const row of rows){
  const ids=row.split(' '),main=ids[0]
  for(const id of ids){
   if(!byId.has(id)||parent.has(id))throw Error('Unknown or repeated view '+id)
   parent.set(id,main)
  }
  catalog.push({...byId.get(main),group})
 }
}
const areas={Ordnance:'battery',Protection:'beamguard',Detection:'picketOut',Plant:'galleryP',Handling:'gear'}
export function indexed(id){
 const access=accessById.get(id)
 return parent.get(aliases[id]||id) || areas[access?.group] || 'orbit'
}
