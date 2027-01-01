import {seedRandom} from './math.mjs'

// Order 41 • A field reconstruction. Only decisions and an initial seed
// go in its recorder. Reloading a failed test reproduces both dice.
export const crew={
  lin:{name:'Lin Qiao',short:'Lin',role:'Captain',skill:'COM 6 · Command 4',rating:10,
    edge:'Recognises expired writs. Can make Bulwark stand down under Compact law.',
    bio:'Born in 1981. She remembers passports. After seventy years at the admiralty bench she can hear a bad contract in the way a crew avoids saying one word.'},
  ada:{name:'Ada Mensah',short:'Ada',role:'Pilot',skill:'AGI 6 · Pilot 4 + 2',rating:12,
    edge:'Saves 15 min on surface routes. Her optics cut through nightfall.',
    bio:'Her eyes work in the thermal band. She swears every landing pad in the Reach smells different through the filters.'},
  tomas:{name:'Tomas Herrera',short:'Tomas',role:'Surgeon',skill:'LOG 6 · Medicine 4 + 2',rating:12,
    edge:'Carries a powered splint. Can stabilise a casualty on the ledge without a roll.',
    bio:'Born in 2012. The body he wears looks thirty-eight. He has worked through three generations of emergency suits and still writes notes on the cuffs.'},
  k7:{name:'K-7 Kestrel',short:'Kestrel',role:'Survey droid',skill:'LOG 7 · Systems 4',rating:11,
    edge:'Reads isolated equipment in the field. Can silence a perimeter alarm without losing time.',
    bio:'A citizen with a sensor crown and a welder for a left hand. Has a habit of saving the sound of each world before the humans get out of the carrier.'}
}
export const sites={
  orbit:'High orbit', west:'West shelf',silt:'Silt flat',ridge:'Ridge road',
  relay:'Relay 04',camp:'Camp East',coulee:'NE coulee',fan:'Gravel fan',
  ledge:'East ledge',seam:'Acoustic seam',home:'Caldera 09'
}
// Flight records contain choices, not calculated rolls. Edition 0.4 changed
// the effect bands, so replay earlier dispatches under their original rules.
export const FIELD_RULES=2
export function testRoll({action,other,effect,modifier,tn,edge=0,pushed=false},rules=FIELD_RULES){
  const face=edge>0?Math.max(action,other):edge<0?Math.min(action,other):action
  const total=face+modifier
  const ok=face===20||face!==1&&total>=tn
  const margin=2*Math.max(0,Math.floor((total-tn)/5))
  const bonus=(rules===1?margin:Math.min(margin,4))+(face===20?4:0)
  const quality=face===1?1:effect+bonus
  const band=quality>=19?3:quality>=15?2:quality>=(rules===1?6:5)?1:0
  const tier=ok?band:Math.max(0,band-Number(pushed))
  const label=(ok?['Bare success','Success','Strong success','Exceptional']:['Hard failure','Clean failure','Silver lining','Glancing failure'])[tier]
  return {action,other,effect,modifier,tn,edge,face,ok,total,quality,tier,label,pushed}
}

// Pressure is measured in expedition minutes, never wall-clock time.
// Reading, comparing traces and leaving the flight deck are always safe.
export const clock=q=>{
  const t=737+q.minutes
  return String(Math.floor(t/60)%24).padStart(2,'0')+':'+String(t%60).padStart(2,'0')
}
export function newBasin(seed,version=FIELD_RULES){
  return {seed:seed>>>0,version,history:[],phase:'brief',site:'orbit',minutes:0,team:[],
    marks:{},notes:[],path:['orbit'],stress:{},alert:0,boost:0}
}
const pair=q=>q.team.includes('ada')
const seated=(q,id)=>q.team.includes(id)
const move=(q,site)=>{
  q.site=site
  if(q.path.at(-1)!==site)q.path.push(site)
}
function note(q,id,heading,body){
  if(!q.marks[id])q.notes.unshift({id,heading,body,at:clock(q)})
  q.marks[id]=true
}
const choice=(id,name,hint,min=0,dest)=>({id,name,hint,min,dest})
// An expedition gets one intact voiceprint. Its source depends on where
// the crew first chose to spend an effect on deep intel.
const channel={
  silt:'The left shoe picked up a voice through four metres of ice. “Three greens,” it says. Ada was still counting down to touchdown.',
  coulee:'Behind the courier call sign, a woman is reading our hull number. The recording ends with the sound of a chair rolling back across our bridge.',
  ledge:'We separated a second voice from the carrier intercom. It gives Vance his lines a breath before he says them. It sounds like Intrepid.',
  seam:'The suit mic caught a whisper through Cal’s collar. “Save a place for me.” Cal was holding his breath. The voiceprint belongs to our ship.'
}
const extraOrders=new Set(['quick','record','recordQuick','recordLead'])
function stunts(q){
  if(q.version===1||!q.report?.roll?.ok||q.report.roll.tier<2)return
  const choices=[],two=q.report.roll.tier===3
  const minutes=Math.floor(q.report.minutes/2)
  const fast='Save '+minutes+' min'
  const add=(id,name,lead,quick,record)=>choices.push({id,name,lead,saved:quick?minutes:0,record})
  add('continue',two?'Next test +2 · '+fast:'Next test +2',true,two,false)
  if(!two)add('quick',fast,false,true,false)
  if(!q.marks.voice){
    if(two){
      add('recordQuick','Record the voice · '+fast,false,true,true)
      add('recordLead','Record the voice · Next test +2',true,false,true)
    }else add('record','Record the voice',false,false,true)
  }
  return choices
}
function spend(q,op){
  if(op.id!=='continue')q.history.push(op.id)
  if(op.lead)q.boost=2
  if(op.saved){
    const end=clock(q)
    q.minutes-=op.saved
    // An entry taken during the shortened operation travels with it.
    for(const n of q.notes)if(n.at===end)n.at=clock(q)
  }
  if(op.record){
    const line=channel[q.site],heading='The empty channel · '+sites[q.site]
    note(q,'voice',heading,line)
    q.report={speaker:'Kestrel · Narrowband',line,heading,minutes:0}
  }else delete q.report
}
function check(q,action,lead,skill,base,tn,stake,edge=0){
  // An unstaffed specialty falls to a less skilled member of the field party.
  const aboard=lead==='ship'||q.phase==='orbit'
  const present=aboard||seated(q,lead)
  const who=present?lead:q.team[0]
  const score=present?base:7
  const drag=Number(!aboard&&q.minutes>=360&&!pair(q))
  const mod=q.boost+(action.id==='law'?4:0)+(q.phase==='fan'&&q.marks.writ?2:0)
  return {...action,test:{who,skill,modifier:score+mod,bonus:mod,tn,stake,edge:Math.sign(edge-drag),trained:present}}
}
export const callSign=id=>id==='ship'?'Intrepid':crew[id].short
export function orders(q){
  const c=choice,r=q.marks
  if(q.pending)return [
    c('stand','Accept the result',q.pending.test.stake),
    c('push','Push the roll',callSign(q.pending.test.who)+' takes 2 stress. Roll both dice again. A second failure costs one tier.')
  ]
  if(q.report)return stunts(q)??[c('continue',q.phase==='end'?'Read signed report':'Continue','')]
  switch(q.phase){
    case 'brief':return [
      ...Object.entries(crew).map(([id,p])=>c(id,p.name,p.edge)),
      ...(q.team.length===2?[c('launch','Dispatch two probes','Intrepid takes the opposite bearing. No time cost.')]:[])
    ]
    case 'orbit':return [
      c('west','Land on the west shelf','Solid rock. The ridge shields the ship from the east.',60,'west'),
      check(q,c('silt','Set down beside the mast','Cut across the frozen silt and gain half an hour.',30,'silt'),'ada','Pilot',12,18,'A shoe sinks. Lose 60 min clearing the gear. Alert the valley.')
    ]
    case 'surface':{
      const path=[]
      if(!r.log)path.push(c('relay','Open Relay 04','Read the mast before disturbing the live feed.',q.site==='silt'?30:pair(q)?45:60,'relay'))
      if(!r.camp)path.push(c('camp','Search the domes','Two shelters east of the saddle. One roof is giving way.',pair(q)?45:60,'camp'))
      if(!r.ship)path.push(check(q,c('coulee','Sweep the coulee','Look for whoever left the tracks. A clean image carries weight in a dispute.',30,'coulee'),'k7','Survey',9,16,'A false return costs 15 min and exposes the carrier.',Number(!!r.ridge)))
      if(r.camp||r.log)path.push(c('fan','Follow the suit clicks','Leave the plateau. Allow at least 90 min for the ledge and the drive home.',pair(q)?15:30,'fan'))
      return path
    }
    case 'relay':return [
      c('land','04:24  /  Heat scar','Thermal image from the northern draw.'),
      c('echo','04:28  /  Packet 4109','Twelve seconds on the mast’s acoustic channel.'),
      c('box','04:35  /  Clamp on','The copy unit began feeding the mast.')
    ]
    case 'camp':return [
      c('writ','Examine the dropped writ',seated(q,'lin')?'Lin can read the cancellation mark.':'Ask the ship to check the local archive.',seated(q,'lin')?0:30),
      c('brace','Cut down a stretcher','Strip the carbon stays from the tent for a splint.',15),
      c('core','Photograph the bore log','Find out why someone wanted a cylinder of basalt.',15)
    ]
    case 'fan':return [
      ...(r.proof&&r.bore?[check(q,c('law','Invoke Directive 14','Mast log and bore sample grant +4. Demand the whole core.',30),'lin','Command',10,18,'Vance splits the sample. Lose 30 min securing passage.',Number(!!r.cold)-Number(q.alert>1))]:[]),
      ...(r.writ?[c('writLaw','Stand down Bulwark','A civil governor recognises the expired writ. Vance leaves with a sample.',15)]:[]),
      check(q,c('parley','Negotiate safe passage','Offer Vance a clean exit in exchange for the core.',15),'lin','Command',10,18,'Vance takes the core. Lose 30 min going around him.',Number(!!r.proof)+Number(!!r.cold)-Number(q.alert>1)),
      check(q,c('bypass','Climb the north spur','Slip past the crawler. Leave the cargo sled behind.',30),'ada','EVA',9,16,'Loose scree gives you away. Lose 30 min in cover.',Number(!!r.ridge)-Number(q.alert>1))
    ]
    case 'ledge':return [
      ...(seated(q,'tomas')||r.brace?[c('splint','Stabilise the fracture',r.brace?'Bind Cal’s leg with the shelter stays.':'Herrera has a powered splint in his bag.',15)]:[]),
      check(q,c('hoist','Rig a rescue sling','Use the carrier’s winch and lift both suits clear.',15),'k7','Engineering',11,16,'Re-rig by hand. Lose 30 min of suit heat.',Number(!!r.ridge))
    ]
    case 'seam':return [
      ...(!r.tested?[check(q,c('sound','Lower a sensor','Use the last of the light to find the source. Reserve 45 min to get home.',15,'seam'),'tomas','Science',9,16,'The carrier loses the tether. Bring back the audio only.',1)]:[]),
      c('return','Drive for the ship','Novak has 22% heat left. Reyes has 16%. Return by 18:17 for a warm transfer.',45,q.path[1])
    ]
    case 'file':return [
      c('file','File Directive 14','Send the trace by courier. Quarantine follows. Priority tender service and 5,000 cr in charter escrow.'),
      c('hold','Seal it aboard','Keep the raw trace. Double scan speed in Order 42. No filing advance.')
    ]
    default:return []
  }
}

function dice(q,test,pushed){
  // Advance by decision number, so no reroll is possible by revisiting a page.
  const turns=q.history.reduce((n,id)=>n+Number(!extraOrders.has(id)),0)
  const rand=seedRandom(q.seed+Math.imul(turns,0x3e29fb73))
  const roll=()=>1+Math.floor(rand()*20)
  return testRoll({...test,action:roll(),other:test.edge?roll():undefined,effect:roll(),pushed},q.version)
}
function complete(q,op,roll){
  const r=q.marks
  const {id,min}=op
  const ok=roll?.ok
  const wait=min
  const before=q.minutes
  q.minutes+=wait
  if(roll){
    q.boost=0
    if(!ok){
      if(roll.tier===0){q.alert++;q.minutes+=15}
      if(roll.tier===2)q.boost=2
    }else if(roll.tier===0){
      q.alert++
      q.minutes+=15
    }else if(roll.tier>1&&q.version===1){
      q.boost=2
      if(roll.tier===3)q.minutes-=Math.min(15,wait)
    }
  }
  function report(speaker,line,heading){
    q.report={speaker,line,heading,minutes:q.minutes-before,roll,test:op.test}
  }
  const loss=amount=>{if(roll?.tier!==3)q.minutes+=amount}
  switch(id){
    case 'launch':
      q.phase='orbit'
      note(q,'beacon','Two ears, one sound','Opposing probes record the same twelve seconds. There is a loose cable against an aluminium pole. The signal comes from Relay 04.')
      report('Intrepid','“Port and starboard agree down to the last grain of wind. I can give you a landing, Captain. I can’t give you a live voice.”','A perfect copy')
      break
    case 'west':
    case 'silt':{
      q.phase='surface'
      const bad=id==='silt'&&!ok&&roll.tier!==3
      if(bad){loss(60);q.alert++}
      move(q,id)
      if(id==='west'){
        note(q,'ridge','Tracks across the road','Paired tracks, 42 cm wide. Too heavy for a survey sled. A buried pinger faces the west road.')
        if(!seated(q,'k7'))q.alert++
      }
      report('Ada',id==='west'?'“Three greens. Two sets of tracks below us. One goes in. Only the heavy one comes out.” '+(seated(q,'k7')?'Kestrel catches a buried pinger before it can transmit.':'A buried pinger blinks as the carrier passes.') :bad?'“Starboard shoe went under. I had to fire a torch to free it. Someone just swept us with a rangefinder.”':'“I can walk on this crust. The ship can’t. Let’s make it quick.”','Boots on Kestrel-4')
      break
    }
    case 'relay':
      move(q,'relay')
      q.phase='relay'
      note(q,'log','Relay 04 · 04:35','A Vanguard recorder is clamped to the mast. Underneath, the write-once buffer is warm. On the live channel, three faint taps to the east.')
      break
    case 'echo':
      q.phase='surface'
      note(q,'proof','Packet 4109 · 04:28','The first copy arrived seven minutes before Vanguard powered its recorder. Someone imitated an imitation.')
      report('Kestrel','“I can account for the loop after 04:35. Who made the one before it?” A second voice on the circuit whispers the last word with him.','Seven minutes too early')
      break
    case 'land':
    case 'box':
      report('Intrepid',id==='land'?'“That is engine heat. I’m looking for a second copy of the wind. The mast wrote an entry every time it heard those twelve seconds.”':'“That switch explains the loop we hear now. Find the first time both taps repeated, before the clamp had power.”','Compare the records')
      break
    case 'camp':
      move(q,'camp')
      q.phase='camp'
      note(q,'camp','Dome A · forced entry','Oxygen bottles untouched. A 1.2 m rock cradle has been cut from the floor. The foil from a field dressing leads east.')
      break
    case 'writ':
    case 'brace':
    case 'core':
      q.phase='surface'
      if(id==='writ'){
        note(q,'writ','VW-4418-K','Four months out of date. The security droid’s civil governor must accept a lawful challenge.')
        report('Lin','“Vanguard paid someone a great deal of money to be here. They forgot to pay the clerk.”','Expired salvage writ')
      }else if(id==='brace'){
        note(q,'brace','Carbon stays','A field splint, long enough for a broken leg. A warm foil mitten was still gripping the frame.')
        report('Herrera','“There’s blood on the left boot print. Cut both stays. We’ll carry whoever made it.”','A trail in the grit')
      }else{
        note(q,'bore','TB-07-C · 42 m','The core trapped a test pulse for eleven minutes. Novak marked three comparison sites. Pelagos. Vesper. Nacre.')
        report('Novak · field tape','“Day five. I played it my daughter laughing. When it came back, she was older.”','A borrowed voice')
      }
      break
    case 'coulee':
      move(q,'coulee')
      q.phase='surface'
      if(ok){
        note(q,'cold','Kestrel-Dart · 04:24','A 28-metre cold patch and the courier’s descent scar. Vance knows we can prove he landed here.')
      }else if(roll.tier!==3){loss(15);q.alert++}
      note(q,'ship','Hull in the draw',ok?'The thermal plate carries Intrepid’s signature.':'The patch of cold moves when the survey beam touches it. We have no admissible image.')
      report('Intrepid',ok?'“I see a courier trying very hard to look like a rock. Rocks don’t usually shut down their pumps when you look at them.”':'“A cold shape moved. I lost it in the lee of the canyon.”',ok?'A ship without a call sign':'Blind side')
      break
    case 'fan':
      move(q,'fan')
      q.phase='fan'
      break
    case 'law':case 'writLaw':case 'bypass':case 'parley':{
      const clean=!roll||ok
      if(!clean)loss(30)
      r.truce=clean
      r.cylinder=(id==='law'||id==='parley')&&ok
      note(q,'pass','Vanguard Lattice',r.cylinder?'Vance releases the core. The security droid lowers its head for a moment as we pass.':clean?'The ledge is clear. Vanguard leaves with a piece of the core.':id==='law'?'Vance split the sample. The lawyers can fight over our half.':'Vance hauled the rock away. Intrepid found a path through the scree.')
      move(q,'ledge')
      q.phase='ledge'
      report('Reyes',!clean&&id==='law'?'The saw shrieks. You have half a cylinder and two people up there on the ledge. Vance leaves the broken rock in the road.':!clean?'The crawler holds the pass. By the time you reach the ledge, the courier is already climbing. A gloved hand waves from a crack in the basalt.':id==='law'?'Vance looks at 04:28. “We didn’t power it until …” He waves the droid aside. High up the canyon, a suit lamp answers.':id==='writLaw'?'“Writ expired,” says Bulwark. The crawler backs off the road. A reflector glints above its tracks.':'A voice in your headset, very close. “Tell me you brought the big carrier.” Cal Reyes grins through a sheet of ice.','Two suits on the ledge')
      break
    }
    case 'splint':case 'hoist':
      if(roll&&!ok)loss(30)
      q.phase='seam'
      move(q,'seam')
      note(q,'alive','18 m above the fan','Iva Novak has kept Cal Reyes warm with vapour from a fissure. His microphone is dead. Every fifteen minutes he taps his chest plate three times.')
      report('Novak','“He did it again eleven minutes ago. Put your hand on the rock.” Three shallow dents in Cal’s chest plate. Through your glove, you feel two knocks. Then the sound of your own landing gear.','Through the rock')
      break
    case 'sound':
      r.tested=true
      if(ok)note(q,'cavity','1.420 GHz · 810 m','A faceted hollow in 380-million-year-old rock. The return has two of the three knocks and the sound of our landing struts locking, four kilometres away.')
      report('Intrepid',ok?'“That last vibration is mine. I know what it feels like when my knees lock. There’s a room down there, Captain. It has straight walls.”':'“The tether is slack. We have the audio. I would like to go home now.”',ok?'Eight hundred metres down':'The line goes quiet')
      break
    case 'return':
      r.warm=q.minutes<=360
      move(q,q.path[1])
      q.phase='file'
      note(q,'home','Two aboard',r.warm?'Two occupied bunks in the guest office. Five people going home.':'The autodoctor saves Cal’s leg overnight. We miss the warm transfer and forfeit the hazard bonus.')
      report('Intrepid',r.warm?'“Autodoctor clear. The guest bunks are down.” In the darkened cabin a boot taps the wall. The answering sound travels up from beneath the deck.':'“I have both heartbeats. Cal is cold. I’ll stay awake with him.” Outside the hangar, night closes over the road.',r.warm?'Five fly home':'Night transfer')
      break
    case 'file':case 'hold':
      q.phase='end'
      move(q,'home')
      r.filed=id==='file'
      note(q,'signed',r.filed?'Directive 14 filed':'Sealed with Intrepid',r.filed?'Quarantine notice goes by courier. Aegis wants to know whether anyone tapped back.':'Two signatures on the vault. The captain’s in ink. Intrepid’s in light.')
      break
  }
}

export function advance(q,id){
  const op=orders(q).find(c=>c.id===id)
  if(!op)return false
  if(q.report){
    if(op.lead!==undefined)spend(q,op)
    else delete q.report
    return true
  }
  if(q.phase==='brief'&&Object.hasOwn(crew,id)){
    if(seated(q,id))q.team=q.team.filter(member=>member!==id)
    else q.team=[...q.team.slice(-1),id]
    return true
  }
  // Store the two locked seats once. Trying a different pair or reading
  // a bad timestamp must never change the next throw.
  if(id==='launch')q.history.push(...q.team)
  if(id==='land'||id==='box'){
    complete(q,op)
    return true
  }
  q.history.push(id)
  if(q.pending){
    const prev=q.pending
    delete q.pending
    const action=prev.op
    if(id==='push'){
      const person=action.test.who
      q.stress[person]=(q.stress[person]||0)+2
      complete(q,action,dice(q,action.test,true))
    }else complete(q,action,prev.roll)
    return true
  }
  if(!op.test){complete(q,op);return true}
  const roll=dice(q,op.test,false)
  if(!roll.ok&&roll.face!==1&&(q.stress[op.test.who]||0)<4){
    q.pending={op,roll,test:op.test}
  }else complete(q,op,roll)
  return true
}

export function score(q){
  if(q.phase!=='end')return
  const r=q.marks,core=!!(r.cylinder&&r.proof)
  const fees=[
    ['Charter',4500],['Warm recovery',r.warm?1500:0],['Core and log',core?2500:0],
    ['Clean extraction',r.truce?1000:0],['Directive 14',r.filed?5000:0]
  ]
  return {fees,credits:fees.reduce((sum,[,n])=>sum+n,0),pp:2+Number(r.truce)+Number(r.filed),core}
}

// Only a small record crosses the three days between flight orders. The
// charter pays the company, not the much smaller free-trade purse.
export function carryReport(q,s){
  const result=score(q),r=s?.voyage?.records
  if(!result||!r||r.tern||s.mode!=='campaign'&&!s.charter)return false
  const m=q.marks
  // Preserve any instruments already solved on an older watch.
  if(!r.bearing)s.voyage.signalSeed=q.seed
  Object.assign(r,{tern:true,directive14:m.filed,ternLog:!!m.proof,ternCore:!!m.cylinder,
    ternCavity:!!m.cavity,ternWrit:!!m.writ,ternWarm:m.warm,ternTruce:m.truce})
  if(m.voice)r.ternVoice=true
  if(q.version===FIELD_RULES&&q.boost)r.ternLead=true
  return true
}

export function basinSave(q){
  return JSON.stringify({version:q.version,seed:q.seed,route:q.history,team:q.phase==='brief'?q.team:[],report:!!q.report})
}
export function recoverBasin(data){
  try{
    if(typeof data!=='string'||data.length>1600)return
    const {version,seed,route,team,report}=JSON.parse(data)
    if((version!==1&&version!==FIELD_RULES)||seed!==(seed>>>0)||!Array.isArray(route)||route.length>32||
       !Array.isArray(team)||team.length>2||typeof report!=='boolean')return
    const q=newBasin(seed,version)
    if(team.length&&route.length)return
    for(const id of [...route,...team]){
      if(typeof id!=='string'||id==='continue'||id==='box'||id==='land')return
      if(q.report&&!extraOrders.has(id))advance(q,'continue')
      if(!advance(q,id))return
    }
    if(q.report&&!report)advance(q,'continue')
    if(q.history.length!==route.length||q.history.some((c,i)=>route[i]!==c))return
    if(team.length&&q.team.length!==team.length)return
    return q
  }catch{return}
}
