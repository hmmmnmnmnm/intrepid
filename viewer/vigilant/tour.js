import {tubeNames} from './terminology.js'
import {byId,aliases} from './views.js'

// Threshold, rail run, then a local tracker connection on the array run.
// Inspection still offers all eight doors, including the five side trips.
export const tubeTour=['jtwingS','jtbowS','jtwaistS']
// One sequence for the picker, arrow keys, touch gestures and gallery.
const groups={
 'Flight':'orbit ringplane stern fittorchS fitfinS flank moonpass bow hammerfall sledCheck withdrawal foreEyes underside scoops jovian escort alongside',
 'Mission':'debris railtrain battery fitB2P beamguard emfaces tracker decoy payload fitforwardS strikeBank pickets picketOut',
 'Arrival':'cloudbreak lowpass landed apronBow gear apronkeel refuel transferLine aftercanisters lift liftride walkout ride',
 'Orbital transfer':'approach collar dock fitanchor2S dockshaft transfer',
 'Bridge':'command throne seatPilot seatNavigation seatCaptain plot watch seatSensor seatSystems seatOperations',
 'Cabin access':'watchHall',
 'Emergency steering':'backuphelm',
 'Quarters':'junction ladderP companion berth locker wash berths reliefBerths shutter',
 'Off watch':'mess pantry dryStore galley board exercise quiet library',
 'Rescue':'medical aidRoute trauma suits manifold rescuePacks raft',
 'Signals':'relayS radio mail',
 'Damage control':'dcport patchPanel crawlerBay bench workshop toolroom',
 'Fabrication':'fabrication printer materials lathe droneline chassis droneTest parts',
 'Pressure hull':'spine seal bypassP resupplyP afterCross drivewatch',
 'Life support':'serviceFore airPlant reclaim aftLadder',
 'Service deck':'serviceRun galleryP galleryS',
 'Upper deck':'topside',
 'Engineering':'plant engineering control diagnostics',
 'Sections':'section bridgeSlice watchPlan citadel deckplan upperdeck serviceDeck quartersSlice rackSlice liftSlice exploded',
 'Tankage':'tankage fuelCrown liner life',
 'Machinery':'breech receiver magazine sleeves pulse converter nozzle drive thermal winding',
 // The original sequence still ends at 145, before the extended walk.
 'Jeffries tubes':['routes',...tubeTour].join(' '),
 'Compartment details':'flightHall b1Port washS sightGlass aftPlant bypassS transferLock resupplyS escapeTop b1Starboard bridgePass'
}

// Direct links, Access and the engineering overlays can open narrower studies.
// Anchor their previous/next controls in the corresponding public subject.
const studies={
 'routes':Object.keys(tubeNames).filter(id=>!tubeTour.includes(id)).join(' '),
 'engineering':'engineeringPanel',
 'watch':'watchService',
 'backuphelm':'seatBattleHelm seatBattleDefence',
 'section':'longitudinal transverse stack frames',
 'upperdeck':'upperForward spineSlice',
 'quartersSlice':'quarters offwatch',
 'medical':'aidPlan',
 'suits':'fithatchP fithatchS',
 'relayS':'fittrunk',
 'fitpicketS':'fitpicketP',
 'dcport':'repairPlan',
 'fabrication':'machinePlan',
 'droneline':'robotPlan',
 'spine':'ring',
 'afterCross':'afterPlan',
 'life':'support stores',
 'serviceRun':'foreHarness',
 'junctionLow':'junctions',
 'galleryP':'aftHarness',
 'thermal':'fitventP fitthermalP fitventS fitthermalS',
 'rackSlice':'wellSlice',
 'fitanchor2S':'fitanchor1P fitanchor2P fitanchor1S',
 'fitgear1S':'fitgear1P',
 'gear':'fitgear3P fitgear3S fitgear2S fitgear2P',
 'refuel':'fitfuelP forwardport fitfuelS carbon',
 'fitreact2P':'fitreactS fitreact2S fitreactP',
 'aftercanisters':'canisters afterstarboard',
 'fitscoopP':'fitscoopS inlet fitpurgeS fitpurgeP',
 'liner':'bedSlice narrowBeds cradle water',
 'plant':'plantSlice core processor coreS shield',
 'pulse':'routing separation press restart',
 'winding':'coilSlice',
 'drive':'thrust',
 'fittorchS':'fittorchP fittransomP fittransomS',
 'fitintake5P':'fitintake1P fitintake2P fitintake3P fitintake4P fitintake5S fitintake4S fitintake3S fitintake2S fitintake1S',
 'hammerfall':'fitsled',
 'foreEyes':'fitsight fitrangeP fitrangeS',
 'tracker':'fittrackForeP fittrackUpperP fittrackOutboardP fittrackLowerP fittrackQuarterP fittrackAftP fittrackAftS fittrackQuarterS fittrackLowerS fittrackOutboardS fittrackUpperS fittrackForeS',
 'fitemForeP':'fitemWaistP fitemQuarterP fitemQuarterS fitemWaistS fitemForeS',
 'decoy':'fitdecoyUpperP fitdecoyLowerP fitdecoyLowerS fitdecoyUpperS',
 'fitB2P':'fitB1P fitB3P fitB4P fitB5P fitB6P fitB6S fitB5S fitB4S fitB3S fitB2S fitB1S',
 'fitR2S':'fitR1P fitR2P bearing fitR1S yoke',
 'breech':'fitfixedP fitfixedS',
 'fitforwardS':'fitforwardP fitaftP fitaftS mixed',
 'strikeBank':'fitstrikeP fitstrikeS',
 'magazine':'lids',
 'fitfinS':'fitfinP fitcool1S fitcool1P fitcool2P fitcool2S',
 'dock':'fitdock'
}
// Preserve every specialist bookmark, including the studies of a former stop.
for(const [id,parent] of Object.entries({'fitintake5P': 'flank', 'fitscoopP': 'scoops', 'fitpicketS': 'pickets', 'fitR2S': 'railtrain', 'fitemForeP': 'emfaces', 'fitgear1S': 'gear', 'fitlift': 'lift', 'fitreact2P': 'aftercanisters', 'junctionLow': 'serviceRun', 'strikeWatch': 'topside'})){
 studies[parent]=[studies[parent],id,studies[id]].filter(Boolean).join(' ')
 delete studies[id]
}
const position=new Map()
export const catalog=[]
function register(id,anchor){
 const view=byId.get(id)
 if(!view||position.has(id))throw Error('Unknown or repeated view '+id)
 position.set(id,anchor)
 if(view.panelId)position.set(view.panelId,anchor)
 return view
}
for(const [group,row] of Object.entries(groups)){
 for(const id of row.split(' '))catalog.push({...register(id,id),group})
}
for(const [anchor,row] of Object.entries(studies)){
 if(position.get(anchor)!==anchor)throw Error('Missing index anchor '+anchor)
 for(const id of row.split(' '))register(id,anchor)
}
export function indexed(id){
 return position.get(aliases[id]||id)||'orbit'
}
