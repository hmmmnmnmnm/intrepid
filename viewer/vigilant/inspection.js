import {normalize} from '../interface/navigation.js'
import {compartment,gateTitle,tubeNames,tubeTerms,deckTitles,synonyms} from './terminology.js'
import spec from './ship.json' with {type:'json'}
import {panelName,panelAddress,panelTask,fittingName} from './panel-name.js'
import {deckRoute,eyeHeight,roomLayout} from './routes.js'
import {aliases,byId} from './views.js'

export const deckName={deck:'D1',service:'D2',upper:'D3'}
export const ladderName=['Port ladder','Starboard ladder','After ladder']
export const fittings=new Map((spec.hull||[]).map(f=>[f.station,{...f,name:fittingName(f.name)}]))
export function hullReference(a){
 const p=fittings.get(a.id)?.p
 if(!p)return ''
 const [x,h,s]=p
 return 'S '+s.toFixed(2)+' m · '+(Math.abs(x)<.005?'Centreline':Math.abs(x).toFixed(2)+' m '+(x<0?'port':'starboard'))+' · '+(Math.abs(h)<.005?'':h<0?'−':'+')+Math.abs(h).toFixed(2)+' m'
}
export const directory=[
 ...(spec.access||[]).map(a=>({...a,task:panelTask(a),title:panelName(a),hardwareTitle:a.title,address:panelAddress(a),view:a.id,zone:a.zone||'service',point:[a.eye[0],a.eye[2]]})),
 ...(spec.compartments||[]).map(c=>({...compartment(c),kind:deckName[c.zone]+' · Compartments'}))
]
export const entries=new Map(directory.map(a=>[a.id,a]))
const {zoneAt}=roomLayout(spec)
export function walkingLocation({zone,position:[x,,z],ghost,inTube,crouched}){
 if(ghost)return 'Free flight'
 if(inTube)return 'Docking tube'
 if(zone==='apron')return 'Apron'
 if(zone==='car')return 'Boarding lift'
 const id=zoneAt(zone,x,z)
 return crouched||id==='tube'?'Jeffries tube':entries.get(id)?.title||''
}
const paths=new Map()
export function trail(a){
 if(!paths.has(a.id))paths.set(a.id,deckRoute(spec,a.zone,a.point))
 return paths.get(a.id)
}
// These two rooms share a survey camera with an adjoining passage. Keep
// the survey preset intact for V, and enter the exact room on inspection.
const roomViews={
 '01-C04':{view:'seal',look:[.07,-2.18],open:[]},
 '01-C05':{view:'afterCross',look:[-3.1,.03],open:['aftP','aftS']}
}
export const inspectLink=a=>a.view+(roomViews[a.id]?.view===a.view?'?room='+a.id:'')
export const inspectShot=a=>roomViews[a.id]?.view===a.view?'room'+a.id:a.view
export const roomDetails=directory.filter(a=>inspectShot(a)!==a.view)
export function roomPosition(id,v){
 const preset=roomViews[id],entry=entries.get(id)
 if(!entry||preset?.view!==v.id||entry.view!==v.id||v.mode!=='walk'||v.seat)return
 const {zone,point:[x,z]}=entry,y=eyeHeight(spec.levels[zone]||spec,x,z)
 return {entry,zone,room:true,eye:[x,y,z],target:[x+preset.look[0],y-.38,z+preset.look[1]],open:preset.open}
}
// An optional route starts at a ladder and uses the same view ID as its end.
// Inspecting a stop directly always restores its actual working position.
export function departure(id,v){
 // R15 printed these two ladder walks. The same room numbers now
 // identify the isolation stations when paired with their own cameras.
 const formerWatch=(v.id==='command'&&id==='01-P02')||(v.id==='watch'&&id==='01-S02')
 const entry=entries.get(formerWatch?'01-C09':id)
 // Both Bridge cameras can share a walk, including on a re-opened link.
 const view=v.id==='watch'?'command':v.id
 if(!entry||entry.view!==view||v.mode!=='walk'||v.seat)return
 const route=trail(entry)
 if(!route?.distance)return
 const {zone}=entry,level=spec.levels[zone]||spec
 const [x,z]=spec.ladders[route.slot],y=eyeHeight(level,x,z)
 const [u,t]=route.path.find(([a,b])=>Math.hypot(a-x,b-z)>.25)||route.path.at(-1)
 return {entry,zone,eye:[x,y,z],target:[u,y-.07,t]}
}

// Simplified beam envelope sampled from the plan projection at hull stations.
export const hullPlan='M-9.1 0H9.1L15.4 32 17.4 33 18.9 41 19.1 52 22 68 22 73 19 79 18 95 16 96H-16L-18 95 -19 79 -22 73 -22 68 -19.1 52 -18.9 41 -17.4 33 -15.4 32Z'
export function thresholds(entry){
 const route=trail(entry)
 if(!route)return []
 const matches=[]
 for(const [id,gate] of Object.entries(spec.gates)){
   if(!gate.rect||gate.kind!=='door'||(gate.zone||'deck')!==entry.zone)continue
   const [x,z,u,t]=gate.rect
   let distance=0
   for(let i=1;i<route.path.length;i++){
     const [a,b]=route.path[i-1],[c,d]=route.path[i]
     if(Math.min(a,c)<=u+.11&&Math.max(a,c)>=x-.11&&Math.min(b,d)<=t+.11&&Math.max(b,d)>=z-.11){
       matches.push({id,title:gateTitle(id),distance:distance+Math.hypot((x+u)/2-a,(z+t)/2-b)})
       break
     }
     distance+=Math.abs(a-c)+Math.abs(b-d)
   }
 }
 return matches.sort((a,b)=>a.distance-b.distance)
}

export const station=a=>a.address?'D2 · '+a.address.split('station ').at(-1):deckName[a.zone]+' · S '+a.point[1].toFixed(1)
export const gates=a=>(a.gates||[]).map(gateTitle)

// Access searches describe the hardware at the stop. The old camera
// search alias for B2P would send an inspector to the B7 glass on D1.
const inspectionTerms={
 sightGlass:'B7 B7P B7S sight glass bed isolation S41',
 bridgePass:synonyms.bridgePass+' B2P return',
 serviceRun:synonyms.serviceRun+' B2P B2S bed inspection repeaters S47.5',
 command:synonyms.command+' '+synonyms.watch
}

// Only the primary stop for a survey camera inherits its name and shortcuts.
// Adjacent compartments have their own numbered inspection links.
const cameraTerms=new Map()
for(const room of directory){
 if(!room.rect||inspectLink(room)!==room.view)continue
 const names=[room.view,byId.get(room.view).title]
 for(const [name,id] of Object.entries(aliases))if(id===room.view)names.push(name)
 cameraTerms.set(room.id,names.join(' '))
}

// Only routes through the service hatches are Jeffries tube routes.
// The printable service index uses this same directory.
export function stopTerms(a,crossed=thresholds(a)){
 const system=/^svcscoop[PS]$/.test(a.id)?'fuel scoops':/^svctorch[PS]$/.test(a.id)?'plasma torches':''
 const tube=crossed.some(g=>tubeNames[g.id])?tubeTerms:''
 return normalize([a.kind,a.id,a.title,cameraTerms.get(a.id),a.address,a.hardwareTitle,station(a),hullReference(a),
   deckTitles[a.zone],a.zone==='deck'?'main deck':'',tube,system,inspectionTerms[a.view]??synonyms[a.view],
   a.purpose,a.task,a.route,...a.feeds||[],...a.equipment||[],...gates(a),
   ...crossed.map(g=>g.title),...(a.via||[]).map(id=>entries.get(id).title),ladderName[trail(a)?.slot]].join(' '))
}
