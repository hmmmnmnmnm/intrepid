// A new geographic fix comes from a different listening post. Caldera's
// cell and telescope share a sky, as do the anchorage and the scooping pass.
export const ports={
  orbit:'The fifth pulse is coming against the drift. It keeps time with our own transponder.',
  jovian:'Every opening of the storm eye brings the return one second closer. The dish is on receive only.',
  earth:'One hull on radar. Dozens of pilots read back the clearance in Mara’s voice.',
  deep:'The return fades under running water. The keeper has plumbed a tap into the receiver.'
}
export const notices={
  orbit:'K. Vale wants a berth. Her note asks us to take the other applicant if two of her turn up.',
  jovian:'A skimmer found a boarding pass in a wet jacket. Your name. Next week’s date.',
  earth:'Two bids for a missing weather log. A drifting cache in the belt holds the first page.',
  deep:'The keeper is growing a curtain of leaves to hide a world that asked to be left alone.'
}
export function skyCount(s){
  const r=s.voyage?.records
  if(!r)return 0
  return Number(!!r.tern)+Number(!!(r['orbit-scope']||s.trade?.cell||r.buoy||s.mission?.buoy))+
    Number(!!(r['jovian-scope']||r.stormTrace||s.scoop?.complete))+
    Number(!!s.evidence?.vesper)+Number(!!(s.evidence?.nacre||r.fourLog))+Number(!!(r.reply||s.mission?.reply||r['earth-scope']))+
    Number(!!r['deep-scope'])+Number(!!r.hydrophone)+Number(!!r.darkroom)
}

const steps=[
  {id:'bearing',station:'avionics',room:'avionics',name:'Avionics',label:'Cross the bearings',need:1},
  {id:'breath',station:'med',room:'med bay',name:'Med bay',label:'Read suit telemetry',need:2},
  {id:'thread',station:'robot',room:'port robot bay',name:'Port robot bay',label:'Guide crawler 08',need:3},
  {id:'contact',station:'avionics',room:'avionics',name:'Avionics',label:'Decide on contact',need:3}
]
export const whisperClosed=r=>!!(r?.knocked||r?.listened)
const tally={id:'tally',station:'robot',room:'port robot bay',name:'Port robot bay',label:'Speak with Tally'}
export function tallyLead(s){
  const r=s.voyage?.records
  if(s.mode==='sandbox'&&r?.secondWatch&&!r.tallyPublic&&!r.tallySealed)return tally
}
export function tallyNote(r){
  if(r.tallyHeard)return r.tallyPublic?'The council put Tally on the register of persons. She wrote back about the spelling. Her first commission is the seal for the orbital court.':
    'The assessor asked Tally where she wanted to live. “Here,” she said. The yard took the inventory plate off her shoulder. She made it into a brooch.'
  if(r.tallyPublic)return 'Petition signed in Tally’s name. A copy of her drawing travels to council when we next dock.'
  if(r.tallySealed)return 'Private petition sealed. A synthetic rights assessor will meet us at the next docking.'
  if(r.secondWatch)return 'Tally has been hiding washers under a charging cradle. She wants us to come alone. L → Port robot bay, then I.'
}
function tickTally(s,r){
  if(r.tallyHeard)return
  if(r.tallyPublic||r.tallySealed){
    if(s.voyage.docked&&s.events.some(e=>e.type==='dock')){
      r.tallyHeard=true
      s.events.push({type:'log',speaker:'Kestrel',text:tallyNote(r),tone:'good'})
    }
  }else if(!r.toldTally&&tallyLead(s)&&!s.voyage.outside&&!s.damage.breach){
    r.toldTally=true
    s.events.push({type:'log',speaker:'Intrepid',text:'Tally has asked to speak with the captain. She’s never asked for anything before. L → Port robot bay, then I.'})
  }
}

export function leadSignal(s){
  const r=s.voyage?.records
  if(!r||whisperClosed(r))return tallyLead(s)
  const next=!r.bearing?steps[0]:!r.breath?steps[1]:!r.thread?steps[2]:steps[3]
  if(skyCount(s)>=next.need)return next
}
export function signalHere(s){
  if(s.view!=='walk'||s.voyage?.outside||s.damage?.breach)return
  const next=leadSignal(s)
  return next&&s.room===next.room?next:undefined
}
export function message(r){
  if(r.knocked)return 'Across the docking collar, every empty ship answers us. Two knocks apiece. A moment later each one adds a third.'
  if(r.listened)return 'I kept the circuit open. They waited until my receivers went dark. Then I felt two taps, very gently, on the inside of my skin.'
}
export function fieldLead(s){
  const r=s.voyage.records, n=skyCount(s)
  if(r.secondWatch)return message(r)
  if(whisperClosed(r))return (r.knocked?'Two taps sent.':'We went quiet.')+' Intrepid will listen again when the next station clamps close.'
  const next=leadSignal(s)
  if(!next)return n?'Get a bearing from another sky. Skim Pelagos, finish a surface survey, board Sable or use another port telescope.':'Buy the Caldera survey cell or use a station telescope. The earlier Tern Basin record also carries a bearing.'
  if(s.damage?.breach)return 'Seal the breach before working on Intrepid’s memory.'
  if(s.voyage.outside)return 'Return to the ship. The next reading is in '+next.name+'.'
  if(s.approach?.active||s.scoop?.active||s.nav?.jumping)return 'Finish the manoeuvre to visit '+next.name+'.'
  return next.label+' in '+next.name+'. Choose the station, then press I.'
}
export function witnessNotes(s){
  const r=s.voyage.records,gathered=Object.keys(ports).filter(k=>r[k+'-scope'])
  const lines=[
    ['bearing','The blind rack','Three pickups converge on my memory. The patient my autodoctor heard was on the other end of the call.'],
    ['breath','A working suit','Something knew the sound of breathing before it understood what lungs were for. The air line runs to the port robot bay.'],
    ['thread','Crawler 08','Less than twenty metres of tether paid out. The depth gauge reports 810 m. The far wall bears the outline of our own keel.']
  ]
  if(whisperClosed(r))lines.push([r.knocked?'knocked':'listened','First contact',fieldLead(s)])
  if(gathered.length>=2)lines.push([gathered[0]+'-scope','Paired dishes','Remove the light travel time and the two records coincide. One listener, looking at us from two skies.'])
  if(gathered.length===4)lines.push(['deep-scope','Four dishes','Under the noise is the click of a landing shoe. The fourth footfall comes from a shadow of Intrepid, trying to walk.'])
  return lines
}

// Three receivers locate a single node on the six-by-four optical bus.
// Distances are squared integers so touch, mouse and keys agree exactly.
const signalSeed=s=>(s.voyage?.signalSeed??s.seed)>>>0
export const sensors=[[-1,0],[6,0],[2,5]]
export const squared=(i,[u,v])=>(i%6-u)**2+(Math.floor(i/6)-v)**2
export const fixOf=s=>3+((signalSeed(s)*7+5)%19)
export const busName=i=>'ABCD'[Math.floor(i/6)]+(1+i%6)

// Pressure falls on ingress, the warm return reaches the pickup one sample
// later. Two false transmissions each reproduce just one of those features.
const originals=[
  [1,4,6],[0,3,6],[1,3,5],[0,2,5],[1,3,6],[0,3,5]
]
export function leads(s){
  const p=originals[signalSeed(s)%originals.length]
  const mask=xs=>xs.reduce((a,x)=>a|(1<<x),0)
  const pulse=mask(p)
  const traces=[{pulse,gas:pulse,heat:pulse<<1},{pulse,gas:pulse,heat:pulse},{pulse,gas:0,heat:pulse<<1}]
  const i=signalSeed(s)%3
  return traces.slice(i).concat(traces.slice(0,i))
}
export const isLife=t=>t.gas===t.pulse&&t.heat===(t.pulse<<1)

const lines=[
  '...#..#..',
  '.#.#.#.#.',
  '.#...#...',
  '..##..##.',
  '.#..#....',
  '...##.##.',
  '##....#..'
]
const directions={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]}
export const moves=Object.keys(directions)
export function duct(s){
  // Mirroring the service drawing changes the run without changing its
  // length. The two illuminated junctions must be visited in order.
  const flip=!!(signalSeed(s)&1),rot=!!(signalSeed(s)&2)
  const point=(x,y)=>(rot?6-y:y)*9+(flip?8-x:x)
  const grid=[]
  for(let y=0;y<7;y++)for(let x=0;x<9;x++)grid[point(x,y)]=lines[y][x]
  return {grid,stops:[point(0,0),point(4,2),point(5,4),point(8,6)]}
}
export function crawl(d,path){
  let at=d.stops[0],next=1
  const visited=[at]
  for(const op of path){
    if(!moves.includes(op)||next===4)return
    const [x,y]=directions[op],col=at%9+x,row=Math.floor(at/9)+y
    if(col<0||col>=9||row<0||row>=7||d.grid[row*9+col]==='#')return
    at=row*9+col
    if(at===d.stops[next])next++
    visited.push(at)
  }
  return {at,next,visited}
}
export const limit=18
export function route(d,at,to){
  // Shortest safe path to the next optical repeater. Assist works one
  // junction at a time so the captain can take over at any point.
  const queue=[[at,[]]],seen=new Set([at])
  for(const [i,path] of queue){
    if(i===to)return path
    for(const op of moves){
      const step=crawl({...d,stops:[i]},[op])
      if(step&&!seen.has(step.at)){
        queue.push([step.at,[...path,op]])
        seen.add(step.at)
      }
    }
  }
}
export function checkSignal(s,id,answer){
  if(id==='tally')return answer==='tallyPublic'||answer==='tallySealed'
  if(id==='bearing')return Number.isInteger(answer)&&answer===fixOf(s)
  if(id==='breath')return Number.isInteger(answer)&&answer>=0&&answer<3&&isLife(leads(s)[answer])
  if(id==='thread')return Array.isArray(answer)&&answer.length<=limit&&crawl(duct(s),answer)?.next===4
  return id==='contact'&&(answer==='knocked'||answer==='listened')
}
export function fileSignal(s,id,answer){
  if(!id||signalHere(s)?.id!==id||!checkSignal(s,id,answer))return
  const r=s.voyage.records
  r[id==='contact'||id==='tally'?answer:id]=true
  const text={
    bearing:'I found a call in an empty rack. My autodoctor is keeping someone alive. Please check the Med bay.',
    breath:'I followed the air line. It comes out in the port robot bay, where none of my people need air.',
    thread:'The crawler is home. Something guided it back to me. Come to Avionics. I have a question.',
    tally:tallyNote(r),
    contact:r.knocked?'Two knocks. I signed them with the sound of my own hull. Let’s see if they follow us to the next port.':'I’ll just listen. No one gets to borrow your voice. Let’s see what happens at the next port.'
  }[id]
  s.events.push({type:'inspect',id},{type:'log',speaker:'Intrepid',text:!leadSignal(s)&&id!=='contact'&&id!=='tally'?text+' We need another sky first.':text})
}

export function tickSignals(s){
  const r=s.voyage.records
  if(r.secondWatch)return tickTally(s,r)
  if(s.scoop.complete&&!r.stormTrace)r.stormTrace=true
  if(whisperClosed(r)){
    if(s.voyage.docked&&s.events.some(e=>e.type==='dock')){
      r.secondWatch=true
      s.events.push({type:'log',speaker:'Intrepid',text:message(r),tone:'good'},{type:'seam'})
    }
    return
  }
  if(s.damage.breach||s.approach.active||s.nav.jumping||s.scoop.active||s.voyage.outside)return
  const stage=!r.bearing?'bearing':!r.breath?'breath':!r.thread?'thread':'contact'
  if(r['told-'+stage])return
  const next=leadSignal(s)
  if(!next)return
  r['told-'+stage]=true
  if(s.events.some(e=>e.type==='inspect'&&steps.some(step=>step.id===e.id)))return
  const line=stage==='bearing'?'I have a memory I didn’t make.':stage==='breath'?'I caught our patient on a second sky.':stage==='thread'?'A third bearing. I can show you where the line goes.':'I’d like your help with a reply.'
  s.events.push({type:'log',speaker:'Intrepid',text:line+' Optional · L → '+next.name+', then I.'})
}
export function validSignals(r){
  return (!r.breath||r.bearing)&&(!r.thread||r.breath)&&(!whisperClosed(r)||r.thread)&&
    !(r.tallyPublic&&r.tallySealed)&&(!r.tallyHeard||r.tallyPublic||r.tallySealed)&&
    (!r.tallyPublic&&!r.tallySealed||r.secondWatch)&&!(r.knocked&&r.listened)&&(!r.secondWatch||whisperClosed(r))&&
    (!r.directive14&&!r.ternCore&&!r.ternLog&&!r.ternWarm&&!r.ternCavity&&!r.ternWrit&&!r.ternTruce&&!r.ternLead&&!r.ternVoice&&!r.summons||r.tern)
}
