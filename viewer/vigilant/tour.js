import {fittings} from './inspection.js'
import {allViews,byId} from './views.js'

// Keep IDs independent of gallery numbering and of how the index is sorted.
export const chapters=[
 ['On the apron','landed gear quartersSlice'],
 ['Off watch','galley board quiet'],
 ['Keeping station','fabrication dcport suits jtwingP galleryP drive'],
 ['On watch','command seatPilot'],
 ['On patrol','battery picketOut withdrawal escort']
]
export const tour=chapters.flatMap(([,ids])=>ids.split(' '))
const plans='deckplan section serviceDeck upperdeck upperForward longitudinal transverse stack bridgeSlice wellSlice bedSlice liftSlice coilSlice plantSlice rackSlice spineSlice exploded watchPlan quarters ring aidPlan afterPlan repairPlan robotPlan machinePlan offwatch frames yoke breech receiver cradle thrust routing separation press narrowBeds winding nozzle water life plant tankage magazine routes foreHarness junctions aftHarness bearing lids watchService'.split(' ')
const access='ride refuel carbon canisters aftercanisters forwardport afterstarboard liftride companion materials parts strikeWatch escapeTop serviceFore serviceRun junctionLow aftLadder jtbowP jtwaistP jtkeelP jtbowS jtwaistS jtwingS jtkeelS ladderP flightHall washS aidRoute sightGlass seal aftPlant diagnostics bypassS afterCross resupplyP resupplyS radio transferLock spine control drivewatch junction'.split(' ')
const groups=[...new Set(allViews.map(v=>v.group))]
export const catalog=groups.flatMap(group=>allViews.filter(v=>v.group===group))
const all=catalog.map(v=>v.id)
const placement=new Map()
for(const [name,ids] of [['tour',tour],['plans',plans],['access',access]]){
 for(const id of ids){
   if(!byId.has(id)||placement.has(id))throw Error('Missing or duplicate '+name+' view '+id)
   placement.set(id,name)
 }
}
export const section=v=>v.access?'access':placement.get(v.id)||'explore'
export const lists={tour,explore:[],plans:[],access:[],all}
for(const v of catalog)if(section(v)!=='tour')lists[section(v)].push(v.id)
export const labels={tour:'Tour',explore:'Explore',plans:'Plans',access:'Access',all:'All views'}
export const validList=(name,id)=>Object.hasOwn(lists,name)&&lists[name].includes(id)
export const nextId=(name,id,n)=>{
 const ids=validList(name,id)?lists[name]:all
 return ids[(ids.indexOf(id)+ids.length+n)%ids.length]
}
export function collection(id,p){
 if(!id&&!p.size)return 'tour'
 if(p.has('room')||p.has('from')||p.has('seat')&&byId.get(id)?.seat!==p.get('seat')||p.has('outside'))return 'all'
 const name=p.get('list')
 return validList(name,id)?name:'all'
}

// Nearby details are deliberately reachable without a tour detour through
// all six chairs, or the second half of a port/starboard pair.
const families=[
 'landed walkout ride lift apronkeel','gear svcgear3S','escort alongside orbit',
 'quartersSlice berth berths locker shutter quarters','galley berth locker wash',
 'board mess pantry exercise quiet library offwatch','quiet library board',
 'fabrication printer lathe materials machinePlan','droneTest droneline chassis parts robotPlan',
 'dcport crawlerBay bench patchPanel droneTest','crawlerBay dcport bench','bench toolroom crawlerBay fabrication',
 'suits manifold rescuePacks transferLock','medical berths aidRoute trauma','jtwingP jtwingS routes aftHarness',
 'galleryP galleryS engineering control junctions','drive winding coilSlice thermal','command watch backuphelm seatPilot',
 'seatPilot seatNavigation seatCaptain seatSystems seatSensor seatOperations','watch seatOperations seatSensor seatSystems',
 'battery railtrain beamguard bearing','picketOut pickets support','withdrawal hammerfall receiver',
 'payload mixed strikeBank sleeves magazine','ring aidPlan bypassP bypassS','bypassP ring bypassS afterCross',
 'seal sightGlass serviceRun aftPlant','airPlant reclaim life','dock transfer collar approach dockshaft',
 'separation press routing','frames yoke breech','tankage water liner narrowBeds cradle',
 'plant pulse shield restart','thermal control aftPlant','nozzle inlet stern','core coreS processor',
 'routes foreHarness junctions aftHarness bearing lids watchService','relayS mail radio',
 'deckplan serviceDeck upperdeck exploded','scoops jovian separation','companion escapeTop aftLadder junction'
].map(line=>line.split(' '))
// Related views double as the station selector for service stops. Use
// the ship's hardware families so, for example, all six pads stay together.
const panels=new Map()
for(const [id,fitting] of fittings){
 if(!panels.has(fitting.kind))panels.set(fitting.kind,[])
 panels.get(fitting.kind).push(id)
}
families.push(...panels.values())
export const related=id=>[...new Set(families.filter(row=>row.includes(id)).flat())].filter(key=>key!==id)
for(const family of families)for(const id of family)if(!all.includes(id))throw Error('Unknown detail '+id)
