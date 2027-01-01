import spec from './ship.json' with {type:'json'}
import {panelName,panelAddress} from './panel-name.js'
import {deckRoute,eyeHeight} from './routes.js'

export const deckName={deck:'D1',service:'D2',upper:'D3'}
export const ladderName=['Port ladder','Starboard ladder','After ladder']
export const fittings=new Map((spec.hull||[]).map(f=>[f.station,f]))
export function hullReference(a){
 const p=fittings.get(a.id)?.p
 if(!p)return ''
 const [x,h,s]=p
 return 'S '+s.toFixed(2)+' m · '+(Math.abs(x)<.005?'Centreline':Math.abs(x).toFixed(2)+' m '+(x<0?'port':'starboard'))+' · '+(Math.abs(h)<.005?'':h<0?'−':'+')+Math.abs(h).toFixed(2)+' m'
}
export const directory=[
 ...(spec.access||[]).map(a=>({...a,title:panelName(a),hardwareTitle:a.title,address:panelAddress(a),view:a.id,zone:a.zone||'service',point:[a.eye[0],a.eye[2]]})),
 ...(spec.compartments||[]).map(c=>({...c,kind:deckName[c.zone]+' · Compartments'}))
]
export const entries=new Map(directory.map(a=>[a.id,a]))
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
 const entry=entries.get(id)
 if(!entry||entry.view!==v.id||v.mode!=='walk'||v.seat)return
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
       matches.push({id,title:gate.title,distance:distance+Math.hypot((x+u)/2-a,(z+t)/2-b)})
       break
     }
     distance+=Math.abs(a-c)+Math.abs(b-d)
   }
 }
 return matches.sort((a,b)=>a.distance-b.distance)
}
