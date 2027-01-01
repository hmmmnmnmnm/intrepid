import spec from './ship.json' with {type:'json'}
import {tubeNames} from './terminology.js'
import {eyeHeight,restrictedTree} from './routes.js'

export const landingGates=['plantP','northP','alcoveP','passageP']
export const decks=['deck','service','upper']
const names=['Port','Starboard','After']
export function crewHazard(s){
 const reasons=[]
 if(s.climbing)reasons.push(names[s.climbing.slot]+' ladder occupied')
 if(s.passage?.party)reasons.push('Tube party · '+s.passage.party.label)
 if(s.os?.crew?.cargo?.phase)reasons.push('Starboard ladder · cargo in transit')
 return reasons.join(' / ')
}
const active=a=>a&&(a.open||a.progress>0||a.pending)
export function afterClosed(s){
 if(s.eva?.locked||active(s.gateIndex?.dock))return 'After ladder closed to D1 · transfer lock in use'
 if(active(s.gateIndex?.lift))return 'After ladder closed to D1 · boarding lift in use'
 return ''
}
export function inHoist(s,zone,x,z){
 return !!s.os?.crew?.cargo?.phase&&decks.includes(zone)&&Math.abs(x-1.8)<.55&&Math.abs(z-37.87)<.72
}

const mix=(a,b,t)=>a+(b-a)*t
const position=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t))
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const eye=(zone,x,z)=>[x,eyeHeight(spec.levels[zone]||spec,x,z),z]
const station=(slot,zone)=>slot===2?(zone==='deck'?70.86:70.05):38.93

// Validate the entire swept centreline on both decks, including the first
// step out of the well. A closed or closing leaf invalidates the approach.
export function planClimb(s,sys,slot,to){
 const from=s.zone,level=Math.min(decks.indexOf(from),decks.indexOf(to))
 if(level<0||Math.abs(decks.indexOf(from)-decks.indexOf(to))!==1||!spec.ladders[slot])return {reason:'Select an adjacent deck'}
 if(slot===2&&!level&&afterClosed(s))return {reason:afterClosed(s)}
 if(slot===1&&s.os?.crew?.cargo?.phase)return {reason:'Cargo hoist in use · take the port ladder'}
 const [x,z]=spec.ladders[slot],[u,,v]=s.position
 if(Math.abs(u-x)>=.81||Math.abs(v-z)>=(slot===2&&from!=='deck'?1.65:1.17)||slot===2&&from==='deck'&&v<=70.57)return {reason:'Approach the marked ladder landing first'}
 const approach=eye(from,x,station(slot,from)),exit=eye(to,x,station(slot,to))
 const low=eye(from,x,z),high=eye(to,x,z)
 function safe(zone,a,b){
   const count=Math.max(1,Math.ceil(distance(a,b)/.02))
   for(let i=0;i<=count;i++){
     if(!sys.canWalk(mix(a[0],b[0],i/count),mix(a[2],b[2],i/count),zone,true))return false
   }
   return true
 }
 if(!safe(to,high,exit))return {reason:'Destination landing obstructed · use another ladder'}
 if(!safe(from,approach,low))return {reason:'Ladder throat obstructed · use another ladder'}
 const via=[s.position,eye(from,u,approach[2]),eye(from,x,v)].find(p=>safe(from,s.position,p)&&safe(from,p,approach))
 if(!via)return {reason:'Blocked approach · stand on the striped landing in front of the ladder'}
 const stages=[]
 let duration=0
 function leg(a,b,plug,goal,seconds=distance(a,b)/1.48){
   if(seconds<1e-7)return
   stages.push({a,b,plug,goal,start:duration,seconds})
   duration+=seconds
 }
 leg(s.position,via,0,0)
 leg(via,approach,0,0)
 leg(approach,approach,0,1,.68)
 leg(approach,low,1,1)
 leg(low,high,1,1,1.75)
 leg(high,exit,1,1)
 leg(exit,exit,1,0,.68)
 return {slot,level,from,to,x,z,stages,duration,elapsed:0,dir:1,plug:0,at:s.position.slice()}
}
// Reversing follows the same reserved path, including plug travel. Keep the
// reservation and pose while paused or inspected from a different camera.
export function advanceClimb(c,dt){
 if(c.paused)return
 c.elapsed=Math.max(0,Math.min(c.duration,c.elapsed+c.dir*dt))
 const leg=c.stages.find(t=>c.elapsed<=t.start+t.seconds)||c.stages.at(-1)
 const t=c.elapsed===c.duration?1:Math.max(0,Math.min(1,(c.elapsed-leg.start)/leg.seconds))
 c.plug=mix(leg.plug,leg.goal,t)
 c.at=position(leg.a,leg.b,t*t*(3-2*t))
 if(c.elapsed===c.duration)return c.to
 if(!c.elapsed&&c.dir<0)return c.from
}

// Failure drills are mutually exclusive. A Heat block already cuts Torch.
// Bow jams model a disabled drive, with a separately dogged hand release.
export const casualties={}
for(const side of ['P','S']){
 const d=side==='P'?-1:1,name=side==='P'?'Port':'Starboard'
 casualties['bow'+side]={label:name+' rail hatch',gate:'jtbow'+side,side}
 casualties['heat'+side]={label:name+' Heat · S63',side,rect:[d*17.65-.8,62.975,d*17.65+.8,63.025]}
 casualties['torch'+side]={label:name+' Torch · S72',side,rect:[d*16.83-.025,71.55,d*16.83+.025,72.95]}
}
export function newPassage(){
 return {party:null,caseAt:'',failure:'',pressure:101,release:'',voice:false,equalizing:false,log:''}
}
export const closure=s=>casualties[s.passage?.failure]
export const jammed=s=>s.passage?.release?'':closure(s)?.gate||''
const boundary=s=>closure(s)?.rect
const tubeGates=Object.keys(tubeNames)
const center=id=>{
 const [x,z,u,t]=spec.gates[id].rect
 return [(x+u)/2,(z+t)/2]
}
const trees=new Map()
export function routeKey(s){
 return [!!s.watch?.landingClosed,afterClosed(s),!!s.os?.crew?.cargo?.phase,s.passage?.failure,jammed(s)].join('/')
}
function routeTree(s,zone,exits=false){
 const key=routeKey(s),id=exits?(s.passage?.failure?'exit':'normal'):zone
 if(trees.get(id)?.key===key)return trees.get(id).find
 const closed=[],blocks=[],starts=exits?tubeGates.filter(k=>k!==jammed(s)):spec.ladders.slice()
 if(zone==='service'){
   const blocked=exits?jammed(s):closure(s)?.gate
   if(blocked)closed.push(blocked)
   if(boundary(s))blocks.push(boundary(s))
 }
 if(zone==='deck'){
   if(s.watch?.landingClosed)closed.push(...landingGates)
   if(afterClosed(s)){
     starts.pop()
     if(active(s.gateIndex?.lift))closed.push('liftIn','liftAft')
     if(active(s.gateIndex?.dock)||s.eva?.locked)closed.push('liftAft','dockIn')
   }
 }
 if(!exits&&s.os?.crew?.cargo?.phase){
   starts.splice(1,1)
   blocks.push([1.345,37.245,2.255,38.495])
 }
 const route=restrictedTree(spec,zone,exits?starts.map(center):starts,closed,blocks)
 const find=p=>{
   const r=route(p)
   if(!r)return null
   if(exits)r.gate=starts[r.slot]
   else r.slot=spec.ladders.indexOf(starts[r.slot])
   return r
 }
 trees.set(id,{key,find})
 return find
}
export const liveRoute=(s,zone,point)=>routeTree(s,zone)(point)
export const tubeExit=(s,point)=>routeTree(s,'service',true)(point)
function inRect([x,z,u,t],a,b,margin=.095){
 return a>=x-margin&&a<=u+margin&&b>=z-margin&&b<=t+margin
}
export const inBlock=(s,x,z)=>!!boundary(s)&&inRect(boundary(s),x,z)
export const inRun=(x,z)=>spec.levels.service.clearance.some(r=>inRect(r.rect,x,z,0))
export function branch(x,z){
 let best,near=Infinity
 for(const r of spec.runs){
   const [u,t]=r.a,[a,b]=r.b
   const d=Math.hypot(Math.max(0,Math.min(u,a)-x,x-Math.max(u,a)),Math.max(0,Math.min(t,b)-z,z-Math.max(t,b)))
   if(d<near){best=r;near=d}
 }
 return best
}
function atStop(x,z){
 const r=branch(x,z)
 return {label:r.circuit,point:[x,z],gate:tubeExit({},[x,z])?.gate||''}
}
export function singleExit(x,z){
 return z<41||Math.abs(x)>15&&z>62.55
}
export function entryHold(s,x,z){
 if(s.passage?.release&&inRun(x,z)&&tubeExit(s,[x,z])?.gate===closure(s)?.gate)return 'Manual release · exit only'
 if(inBlock(s,x,z))return 'Obstruction · no entry'
 if(inRun(x,z)&&s.passage?.failure&&!tubeExit(s,[x,z]))return 'No exit · see Access / Safety'
 return ''
}
// Entering a tube checks a worker in. Only walking through the threshold
// or completing a recovery checks them out. A camera is never a rescue.
export function trackParty(s){
 const p=s.passage
 if(!p||s.mode!=='walk'||s.ghost||s.zone!=='service'||s.climbing)return
 const [x,,z]=s.position
 if(p.party?.detached||p.party?.recovering)return
 if(!inRun(x,z)){
   if(p.party&&!s.crouched){p.party=null;p.log='Party clear of the hatch';p.voice=false}
   return
 }
 if(p.party?.point[0]===x&&p.party?.point[1]===z)return
 const stop=atStop(x,z)
 if(!p.party){p.voice=false;p.log='Checked in · '+stop.label}
 p.party={...p.party,...stop}
}
export function passageOrder(s,sys,order){
 const p=s.passage,q=p.party,fail=closure(s)
 const [cmd,choice]=order.split('/')
 if(cmd==='case'){
   if(!choice){p.caseAt='';p.log='Lift threshold test cleared';return ''}
   if(!['liftIn','liftAft'].includes(choice))return 'Choose a lift threshold'
   if(active(sys.g.lift))return 'Stow the platform before testing a threshold'
   const leaf=sys.g[choice]
   if(!leaf.open||leaf.progress<1)return 'Open '+leaf.title+' fully before placing the test case'
   p.caseAt=choice;p.log='Test case · '+leaf.title+' threshold occupied'
 }else if(cmd==='fail'){
   if(fail||q?.recovering)return 'Finish the current drill first'
   const event=casualties[choice]
   if(!event)return 'Choose one failure'
   const [x,,z]=s.position
   if(event.gate){
     const g=sys.g[event.gate]
     if(s.climbing&&['jtbowP','jtbowS'][s.climbing.slot]===event.gate)return 'Clear the adjacent ladder before jamming the drive'
     if(s.mode==='walk'&&s.zone==='service'&&inRect(g.rect,x,z,.35)||q&&inRect(g.rect,...q.point,.35))return 'Clear the threshold before jamming the drive'
     // Deliberate fault injection is the sole exception to the check-in
     // hold. Start with a sealed leaf before introducing a pressure offset.
     if(q&&q.gate!==event.gate)return 'Stage the party in the selected rail tube first'
     g.open=false;g.pending=false
     p.pressure=101
   }else if(q&&inRect(event.rect,...q.point,.35)||s.mode==='walk'&&s.zone==='service'&&inRect(event.rect,x,z,.35))return 'Step clear of the test obstruction'
   p.failure=choice;p.voice=false
   p.log=event.label+' · no entry'
 }else if(cmd==='clear'){
   if(!fail)return 'No fault to clear'
   if(fail.gate&&q?.gate===fail.gate)return 'Recover the rail party before resetting the drive'
   if(p.pressure!==101)return 'Equalise pressure before resetting the hatch'
   p.failure='';p.release='';p.log=fail.label+' restored'
 }else if(cmd==='voice'){
   if(!q)return 'No party checked in'
   p.voice=true;p.log='Vale has voice · Chen tending the casualty · escape air available'
 }else if(cmd==='pressure'){
   if(!fail?.gate||p.release||sys.g[fail.gate].progress)return 'Seal the hatch first'
   if(p.pressure!==101)return 'Pressure offset already applied'
   p.pressure=96;p.log='Drill · differential 5 kPa · dogs held'
 }else if(cmd==='equalize'){
   if(!fail?.gate||p.release||p.pressure===101)return 'Pressure already equal'
   p.equalizing=true;p.log='Balancing the two sides'
 }else if(cmd==='release'){
   if(!fail?.gate||p.release)return 'No jammed drive'
   if(!['inside','outside'].includes(choice))return 'Choose a release side'
   if(choice==='inside'&&!q)return 'No party inside'
   if(p.pressure!==101)return 'Pressure mismatch · equalise before release'
   if(q&&!p.voice)return 'Establish voice contact first'
   const g=sys.g[fail.gate]
   if(g.progress||g.open)return 'Wait for full seal'
   p.release=choice
   if(!sys.request(g.id,true)){p.release='';return g.blocked||'Release held'}
   p.log=(choice==='inside'?'Chen':'Vale')+' released the dogs · secure leaf open'
 }else if(cmd==='retrieve'){
   if(!q||q.recovering)return 'No party awaiting retrieval'
   if(!p.voice)return 'Call the party on voice first'
   const r=tubeExit(s,q.point)
   if(!r)return 'No exit · clear the obstruction or release the hatch'
   const g=sys.g[r.gate]
   if(!g.open&&!sys.request(r.gate,true))return g.blocked||'Cannot open exit'
   const path=r.path.slice().reverse()
   // Continue half a metre beyond the coaming onto the gallery.
   const [x,z]=center(r.gate)
   path.push(r.gate.startsWith('jtkeel')?[x,z-.5]:[x-Math.sign(x)*.5,z])
   Object.assign(q,{recovering:true,detached:true,path,gate:r.gate,remaining:r.distance+.5})
   p.log='Chen bringing the casualty to Vale · tool case stowed clear'
 }else return 'Unknown safety order'
 return ''
}
export function tickPassage(s,dt){
 const p=s.passage,q=p?.party
 if(!p)return
 if(p.equalizing){
   p.pressure=Math.min(101,p.pressure+dt)
   if(p.pressure===101){p.equalizing=false;p.log='101 kPa both sides · hand release available'}
 }
 if(!q?.recovering||s.gateIndex[q.gate].progress<1)return
 let step=.65*dt
 while(step>0&&q.path.length){
   const [x,z]=q.point,[u,t]=q.path[0]
   const d=Math.hypot(u-x,t-z)
   if(d<=step){q.point=q.path.shift();step-=d}
   else {q.point=[mix(x,u,step/d),mix(z,t,step/d)];step=0}
 }
 q.remaining=Math.max(0,q.remaining-.65*dt)
 if(!q.path.length){
   p.party=null;p.voice=false
   p.log='Vale reports both clear · '+tubeNames[q.gate]
 }else q.label=branch(...q.point).circuit
}
