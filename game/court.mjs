import {seedRandom} from './math.mjs'
import {testRoll,FIELD_RULES} from './tern.mjs'
import {PORTS} from './trade.mjs'

// Caldera Maritime, docket 41-C. The papers arrived by packet boat. A local
// bench hears motions under reciprocity, even if we left Caldera long ago.
// Replay a short list of signatures to reconstruct the vote and dice.
export const canHear=s=>!!(s.voyage?.records?.tern&&s.voyage.docked&&!s.voyage.outside&&
  Object.hasOwn(PORTS,s.place)&&s.mission?.result==='playing')
const entry=(id,name,detail,spec={})=>({id,name,detail,...spec})
const roll=(id,name,detail,skill,modifier,tn=18,edge=0)=>entry(id,name,detail,{skill,modifier,tn,edge})
const charge=h=>h.waiver?0:h.won?180:60
export const hearingFee=(h,courier)=>charge(h)+(courier?120:0)
export const earned=r=>2+Number(!!r.ternTruce)+Number(!!r.directive14)
const stamp=s=>s.voyage.signalSeed??s.seed
// An existing docket without a rules mark predates the effect revision.
const edition=s=>s.voyage.hearing?s.voyage.hearing.version??1:FIELD_RULES
const liveRecords=(r,h)=>[
  roll('flight','Call Intrepid herself',r.ternVoice?'The empty channel carries a second voiceprint. +2 to authenticate her testimony.':'“You asked for my log. You haven’t asked me what I remember.”','Command',10+h.witness+(r.ternVoice?2:0),20),
  roll('patient','Call Dr Novak',r.ternWarm?'She took a statement from Reyes before nightfall. +2 for the second witness.':'Reyes spent the night in surgery. Novak can speak for both of them.','Command',10+h.witness+(r.ternWarm?2:0),21),
  roll('cable','Isolate the loose cable',r.ternLog?'Original mast buffer. +3 for the signed comparison.':'Work from our two orbital recordings. The original buffer stayed on the ridge.','Investigation',9+h.data+(r.ternLog?3:0),21),
  roll('rock','Play back the test pulse',r.ternCore?'We have the intact cylinder. +3 for the sample.':'Ask Kestrel to reconstruct the bore from the landing telemetry.','Investigation',9+h.data+(r.ternCore?3:0),21,r.ternCavity?1:0),
  roll('crew','Read Vance’s deposition',r.ternTruce?'A clean extraction. Even Vance agrees on the time. +2.':'He has withdrawn his offer. Play the suit recording.','Command',10+h.witness+(r.ternTruce?2:0),20),
  roll('serial','Check the notary’s seal','The stamp changes serial number between two consecutive frames.','Investigation',9+h.data,20)
]
const testimony={
  law:'Lin cites Article VII. “Memory belongs to the witness. Let Vanguard show when she signed it away.”',
  waiver:'The clerk strikes out our costs. Vanguard must lodge its original. There’s condensation under the pouch seal.',
  flight:'“I keep the sound of every crew coming home,” says Intrepid. “That was my first memory. You can’t have it.”',
  patient:'Novak lays a survey glove on the bench. “This was empty when it signed the receipt.”',
  cable:'Two knocks. Then a third, much closer. The clerk checks under her desk.',
  rock:'The waveform rises. In the last second, every microphone in the room picks up the sound of the same chair scraping.',
  crew:'Vance keeps asking for a recess. Halfway through the recording he turns and tells someone behind him to stop mouthing the words.',
  serial:'The serial belongs to a seal still in its wrapper. The clerk has it brought in. Something inside is warm.'
}
function options(r,h,seed){
  if(!h.training){
    return [
      entry('forensics','Signal forensics','2 PP · Investigation +2 when examining physical evidence.'),
      entry('inquest','Witness protection','2 PP · Command +2 when questioning witnesses.'),
      ...(h.points===4?[entry('both','Train in both','4 PP · Learn both specialisations before taking the floor.')]:[])
    ]
  }
  if(h.closed)return h.signed?[]:[
    entry('cash','Accept the ruling',charge(h)?'Take '+charge(h)+' cr in costs now. The clerk sends the original by packet boat.':'The clerk sends the original. We waived costs.'),
    entry('carry','Carry the original under seal',hearingFee(h,true)+' cr at the next different station. One document pouch. No cargo slot.')
  ]
  if(!h.opened)return [
    roll('law',r.ternWrit?'Challenge the expired writ':'Invoke Compact Article VII',
      (r.ternWrit?'The writ from Camp East expired four months ago. +2 for the cancellation mark.':'Lin has standing as a Compact Legalist. Argue for the ship’s right to her own memories.')+
      (r.ternLead?' +2 for the lead from Kestrel-4.':''),
      'Persuasion',11+(r.ternWrit?2:0)+(r.ternLead?2:0),21,1),
    entry('waiver','Waive our legal costs','Gain one mark for certain. Forfeit the court award. A courier can still earn the delivery fee.')
  ]
  if(!h.challenge){
    const receipts=[
      entry('office','Caldera registry','Received 11 minutes after signature · certified voiceprint'),
      entry('sled','Vanguard field sled','Received 2 minutes after signature · Kestrel-4'),
      entry('pier','Caldera customs','Received 10 days after signature · bonded pouch')
    ]
    const i=seed%3
    return receipts.slice(i).concat(receipts.slice(0,i))
  }
  // Only one hearing slot per witness. Keep the two disciplines side by
  // side without listing a whole docket on a phone.
  return liveRecords(r,h).filter(o=>!h.used.has(o.id)).slice(0,3)
}
function apply(h,op,seed,rules){
  const id=op.id
  if(!h.training){
    h.training=id
    h.witness=id==='forensics'?0:2
    h.data=id==='inquest'?0:2
    h.points-=h.witness+h.data
    return
  }
  if(h.closed){h.signed=id;return}
  const opening=!h.opened
  h.opened=true
  let die,good=true,points=1,text=testimony[id]
  if(id==='waiver')h.waiver=true
  else if(!opening&&!h.challenge){
    h.challenge=id
    good=id==='office'
    if(!good)points=2
    text=(good?'Objection sustained.':'Vanguard takes two marks. The clerk turns over the registry slip.')+
      ' Caldera heard her eleven minutes after she signed on Kestrel-4. A courier takes more than eight days. There is no faster-than-light radio.'
  }else{
    // The next dice are committed before the choice of witness. Restoring
    // or rereading the docket cannot replace an awkward result.
    const rand=seedRandom(seed^Math.imul(h.rounds.length+1,0x51abe1))
    const d20=()=>1+Math.floor(20*rand())
    die=testRoll({...op,action:d20(),other:d20(),effect:d20()},rules)
    good=die.ok
    points=good?Math.max(1,Math.min(opening?2:3,die.tier)):die.tier===0?2:1
  }
  points=Math.min(points,4-(good?h.ship:h.rival))
  if(good)h.ship+=points
  else h.rival+=points
  h.closed=h.ship===4||h.rival===4
  h.won=h.ship===4
  h.used.add(id)
  h.rounds.push({id,name:op.name,die,good,text,points})
}
export function caseFor(s,history=s.voyage.hearing?.history||[]){
  const r=s.voyage.records,seed=stamp(s)
  const h={points:earned(r),ship:0,rival:0,rounds:[],used:new Set()}
  for(const id of history){
    const op=options(r,h,seed).find(item=>item.id===id)
    if(!op)return
    apply(h,op,seed,edition(s))
  }
  h.options=options(r,h,seed)
  return h
}
export function validHearing(s){
  const f=s.voyage.hearing
  if(f===undefined)return true
  if(!f||!s.voyage.records.tern||!Array.isArray(f.history)||!f.history.length||f.history.length>9)return false
  if(f.version!==undefined&&f.version!==1&&f.version!==FIELD_RULES)return false
  const h=caseFor(s)
  if(!h)return false
  if(h.signed!=='carry')return f.origin===undefined&&f.received===undefined
  const port=id=>typeof id==='string'&&Object.hasOwn(PORTS,id)
  return port(f.origin)&&(f.received===undefined||f.received!==f.origin&&port(f.received))
}

export function ruling(h){
  return h.won?'Motion carried. Intrepid keeps custody. Vanguard must destroy its copy.':
    'Compromise entered. The court keeps one redacted transcript. Intrepid’s memory remains intact.'
}
export function docketNote(s,h=caseFor(s)){
  const f=s.voyage.hearing
  if(!h.signed)return !canHear(s)?'Take the chair aboard at any station to answer Vanguard’s claim. Your place on the docket is safe.':
    h.closed?'Sign the ruling before you leave the station.':'Vanguard claims eleven minutes of Intrepid’s memory. A reciprocal bench can hear our answer at this port.'
  const fee=hearingFee(h,h.signed==='carry')
  if(h.signed==='cash')return ruling(h)+(fee?' '+fee+' cr paid.':' Costs waived.')
  if(!f.received)return 'Sealed transcript from '+PORTS[f.origin].short+' · deliver to any other station for '+fee+' cr. The clerk left a note. “Don’t let the pouch hear your name.”'
  return PORTS[f.received].short+' signed for the original. '+fee+' cr paid. The other copy had arrived eleven minutes earlier, still warm. It was signed for by the ship.'
}
function receipt(s,text){
  s.events.push({type:'log',speaker:'Caldera Maritime',text,tone:'good'},{type:'checkpoint'})
}
export function hear(s,id){
  if(!canHear(s))return
  const prev=s.voyage.hearing?.history||[]
  const history=prev.concat([id]),h=caseFor(s,history)
  if(!h)return
  const f=s.voyage.hearing={history,version:edition(s)}
  if(h.signed==='carry')f.origin=s.place
  if(h.signed==='cash')s.trade.credits+=hearingFee(h,false)
  if(h.signed)receipt(s,docketNote(s,h))
  else s.events.push({type:'dice'},{type:'checkpoint'})
}
export function tickCourt(s){
  const r=s.voyage.records,f=s.voyage.hearing
  if(!canHear(s))return
  if(f?.origin&&!f.received&&f.origin!==s.place&&s.events.some(e=>e.type==='dock')){
    f.received=s.place
    s.trade.credits+=hearingFee(caseFor(s),true)
    receipt(s,docketNote(s))
  }
  if(!r.summons){
    r.summons=true
    if(!f)s.events.push({type:'log',speaker:'Clerk Zhou',text:'A salvage claim against Intrepid. Captain, they’re asking for part of her memory. L → Hearing when you’re ready.'})
  }
}
