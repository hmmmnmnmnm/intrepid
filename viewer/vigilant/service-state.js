// Tag numbers belong to this watch. Only the worker at the corresponding
// service face can release a tag. Selecting a view or a record isn't proof
// of presence: use the actual observer on the service deck.
import spec from './ship.json' with {type:'json'}
import {panelName} from './panel-name.js'
import {isolated} from './ordnance.js'

const stations=new Map(spec.access.map(a=>[a.id,a]))
const names=new Map(spec.access.map(a=>[a.id,panelName(a).replace(/ (panel|controls)\b/,'')]))
export const fittingLabel=id=>names.get(id)||id
export function atPanel(s,id){
 const a=stations.get(id)
 if(!a||s.mode!=='walk'||s.zone!=='service'||s.ghost||s.seat||s.chase||s.climbing||s.eva?.exterior)return false
 const [x,y,z]=s.position
 if(Math.hypot(x-a.eye[0],y-a.eye[1],z-a.eye[2])>=.46)return false
 // Two desks can face one another on the same strip of deck.
 if(Number.isFinite(s.heading)){
   const h=s.heading*Math.PI/180,u=a.target[0]-x,w=a.target[2]-z
   return Math.sin(h)*u-Math.cos(h)*w>.7*Math.hypot(u,w)
 }
 return true
}

// No moving or firing command exists for the following fittings. Their
// test bus drives the indexed loops one at a time, without moving a hatch,
// releasing ammunition or changing the planning exercise. Anchor loads are
// mechanical and only the proof inspection is recorded.
const checks={
 fixed:['Breech contacts',2],em:['Segment drivers'],decoy:['Ejector continuity'],
 range:['Window references'],hatch:['Seal interspaces',2],transom:['Louvre links'],
 fin:['Trim pickups',2],sight:['Relay reference',1],trunk:['Fibre loopback']
}
export const classification=f=>f.kind==='anchor'?'Inspection record':checks[f.kind]?'Test circuit':'Operating circuit'
export const testName=f=>checks[f.kind]?.[0]|| (f.kind==='anchor'?'Pawl inspection':'Circuit continuity')
const count=f=>checks[f.kind]?.[1]||f.members?.length||1
const families=new Map()
for(const f of spec.hull){
 const list=families.get(f.kind)||[]
 list.push(f)
 families.set(f.kind,list)
}
export function startService(){
 return {serial:0,tags:{},tested:{},last:'',time:0,held:[],scan:null,moving:new Set()}
}
function log(os,id){
 const m=os.service
 m.time=os.time
 m.last=id
 m.held=Object.keys(m.tags)
}
function ticket(n){return 'D2-'+String(n).padStart(3,'0')}
export function tag(os,id){
 const m=os.service
 os.isolated[id]=true
 m.tags[id]={number:ticket(++m.serial),requested:false,stroke:0,target:0}
 delete m.tested[id]
 if(m.scan?.id===id)m.scan=null
 log(os,id)
 return ''
}
export function requestRelease(os,id){
 const t=os.service.tags[id]
 if(!os.isolated[id]||!Object.hasOwn(os.service.tags,id))return 'No tag at this station'
 t.requested=true
 log(os,id)
 return ''
}
export function release(s,id){
 const {os}=s
 if(!atPanel(s,id))return fittingLabel(id)+' · Worker must clear the tag at the D2 panel'
 const m=os.service
 if(m.tags[id].stroke||m.tags[id].target)return 'Reseat the test link and close the shutter before release'
 m.tested[id]=m.tags[id].number+' released locally'
 delete m.tags[id]
 delete os.isolated[id]
 log(os,id)
 return ''
}
function connected(os,f,order){
 return !isolated({os,order},f)&&!!os.units
}
export function runCheck(s,f){
 if(!f)return 'Unknown service point'
 const {os}=s,id=f.station,m=os.service
 if(os.isolated[id])return fittingLabel(id)+' · '+m.tags[id].number+' held · '+testName(f)+' blocked'
 if(f.kind==='anchor'){
   if(!atPanel(s,id))return 'Record the proof indicator at its D2 panel'
   m.tested[id]='Pawl inspection logged · mechanical restraint unchanged'
 }else{
   if(isolated(s,f))return 'End the aft port drill in Mission before running this test'
   if(!os.units)return 'Restore converter power for the test bus'
   if(m.scan)return 'Test bus busy · '+fittingLabel(m.scan.id)
   // The shared diagnostic bus sends one pulse and waits for its echo
   // before it selects another linked member. Measured in SCS ticks.
   m.scan={id,index:0,returning:false}
   m.tested[id]=testName(f)+' · starting'
 }
 log(os,id)
 return ''
}
export function slideLink(s,id){
 const m=s.os.service,t=m.tags[id]
 if(!t)return 'Tag the service panel first'
 if(!atPanel(s,id))return 'Work at the local D2 panel'
 if(t.target!==t.stroke)return 'Wait for travel to finish'
 t.target=t.stroke?0:2
 m.moving.add(id)
 log(s.os,id)
 return ''
}
function linkState(t){
 if(!t)return ''
 if(t.stroke===t.target)return t.stroke?' · link out':''
 if(t.target)return t.stroke<1?' · opening shutter':' · withdrawing'
 return t.stroke>1?' · seating':' · closing shutter'
}
export function testTick(os,order){
 const m=os.service,q=m.scan
 for(const id of m.moving){
   const t=m.tags[id]
   t.stroke+=t.target ? .125 : -.125
   if(t.stroke===t.target)m.moving.delete(id)
 }
 if(!q)return
 const f=fitting.get(q.id)
 if(!connected(os,f,order)){
   m.tested[q.id]=testName(f)+' · interrupted'
   m.scan=null
   return
 }
 q.returning=!q.returning
 if(q.returning){
   const target=f.members?.[q.index].id||f.id+' / '+(q.index+1)
   m.tested[q.id]='Pulse · '+target
 }else{
   q.index++
   m.tested[q.id]=testName(f)+' · '+q.index+' / '+count(f)+' returned'
   if(q.index===count(f))m.scan=null
 }
}
export function status(os,f,order){
 const id=f.station,m=os.service,lock=m.tags[id],record=f.kind==='anchor'
 const total=families.get(f.kind)
 const available=total.filter(q=>record?!os.isolated[q.station]:connected(os,q,order)).length
 const supply=record?'Passive':connected(os,f,order)?'On':'Off'
 const back=record?'Mechanical':connected(os,f,order)?'Connected':'Open'
 const state=lock?lock.number+(lock.requested?' · release requested':' · worker holds tag')+linkState(lock)
   :isolated({order},f)?'Mission drill · aft port isolated':m.tested[id]||'Clear'
 return {supply,back,state,available,total:total.length}
}
const fitting=new Map(spec.hull.map(f=>[f.station,f]))
export function serviceReport(os,order){
 const m=os?.service
 if(!m)return
 // Show an action first, then rotate all outstanding tags, including
 // requests for worker release. Leave unrelated displays alone at rest.
 const age=os.time-m.time
 const id=m.last&&age<12?m.last:m.held.length?m.held[Math.floor((age-12)/4)%m.held.length]:order?.isolate?'svcaftP':null
 if(!id)return
 const f=fitting.get(id),r=status(os,f,order),t=m.tags[id]
 const line=f.kind==='anchor'?'PROOF RECORD':'SUP '+r.supply+' / RTN '+r.back
 return (fittingLabel(id)+' · '+line+' · '+(t?t.number+(t.requested?' REQUEST':' HELD')+linkState(t):r.state)+' · '+r.available+'/'+r.total+' CLEAR').toUpperCase()
}
