// DSS Sable carries an optional return route. Keep every discovery in the
// ordinary recorder, and use the real hold for the hand-offs at the ports.
import {byId,dist} from './math.mjs'
import {GOODS,PORTS} from './trade.mjs'

export const stations=['switchboard','post','darkroom','wire']
const log=(s,speaker,text,tone='info')=>s.events.push({type:'log',speaker,text,tone})
const ops='Orr · Ops'
const helm='Mara · Helm'

export function wreckKnown(s){
  return s.place==='rings'&&s.view!=='walk'&&!s.damage?.breach&&!s.nav?.jumping&&
    (s.mode==='sandbox'||['pod','homeward'].includes(s.mission?.phase))&&!!byId(s,'wreck')?.scanned
}

export function canCross(s){
  if(!wreckKnown(s)||s.voyage?.outside||
     s.mission?.result!=='playing'||s.approach?.active||s.scoop?.active||s.flight?.speed>=25)return false
  const wreck=byId(s,'wreck')
  return !wreck.dead&&dist(s.flight.p,wreck.p)<=wreck.r+310&&
    !s.entities.some(e=>e.hostile&&!e.dead)
}

export function boardSable(s){
  if(!canCross(s))return
  Object.assign(s.flight,{v:[0,0,0],omega:[0,0,0],assist:false,speed:0,thrust:0})
  const r=s.voyage.records
  r.sable=true
  s.voyage.wreck=s.voyage.outside=true
  s.view='walk'
  s.room='Sable'
  s.shore=s.walkEye=null
  s.events.push({type:'disembark',place:'rings'})
  log(s,helm,r.switchboard?'The tether held. I’ve got the return line.':'I’ve got your tether. Find the emergency bus. Most of this deck is still on batteries.')
}

export function wreckOrder(r){
  if(!r.switchboard)return 'Restart the sorting deck'
  if(!r.post&&!r.darkroom)return 'Search the dead letters and the plate archive'
  if(!r.post)return 'Find the envelope with your name on it'
  if(!r.darkroom)return 'Develop the plate in the archive'
  if(!r.wire)return 'Listen to the wire recording'
  return 'Return to Intrepid by the transfer line'
}

export function canRead(r,id){
  if(id==='switchboard')return true
  if(id==='post'||id==='darkroom')return !!r.switchboard
  return id==='wire'&&r.post&&r.darkroom
}

export function inspectSable(s,id,answer){
  const r=s.voyage.records
  if(!s.voyage.wreck||!canRead(r,id)||r[id])return false
  if(id==='wire'&&answer!=='seal'&&answer!=='courier')return false
  r[id]=true
  if(id==='switchboard')log(s,ops,'The sorting machine just punched a ticket for you. I’m reading one piece of mail still on the belt.')
  if(id==='post')log(s,helm,'I recognise that crease. You fold all your letters that way.')
  if(id==='darkroom')log(s,ops,'That’s us. The rings have moved since that exposure. Thirty-nine years at least.')
  if((id==='post'||id==='darkroom')&&r.darkroom&&r.post)log(s,helm,'There’s a call for the captain in the listening booth. It sounds like you.')
  if(id==='wire'){
    r[answer]=true
    if(r.seal){
      s.trade.credits+=420
      log(s,'Postal service','Wire cut. Salvage indemnity paid, 420 cr. We have no record of a ship named Sable.','good')
    }else{
      log(s,'Postal service','Route 17 reinstated. Bring a container of lens blanks to the notice board at Caldera. The route is in your case file.','good')
    }
  }
  return true
}

export const circuit=[
  {place:'orbit',take:'optics',give:'filters',pay:180,
   title:'A window for Caldera',
   body:'The blank glass goes into a shuttered booth. You can see the Exchange behind it, deserted. A strip of filter cloth slips under the door.',
   receipt:'Caldera, seen through the glass. The exchange is there but the people are gone.'},
  {place:'jovian',take:'filters',give:'helium',pay:240,
   title:'Sift a little sky',
   body:'The skimmer hands you a spent filter. Tiny envelopes rattle in the mesh. Each one contains a different photograph of the same front door.',
   receipt:'Pressed into the mesh are photographs of a door. I know where the spare key lives.'},
  {place:'earth',take:'helium',give:'tea',pay:280,
   title:'The lantern keeper',
   body:'A cylinder hisses. A child’s voice, slow and low, asks you to leave a pot of tea on the stove. She says she’s almost home.',
   receipt:'The cylinder asked me to keep the tea hot. It sounded like my mother as a child.'},
  {place:'deep',take:'tea',give:'',pay:740,
   title:'Return to sender',
   body:'The freight window opens onto your childhood kitchen. There is steam in the air. A hand reaches through for the tea. Your own hand, aged by thirty-nine years.',
   receipt:'The letter came back. In the corner where a stamp should be, a wet ring left by a cup.'}
]
const commodity=id=>GOODS.find(g=>g.id===id).name.toLowerCase()
const stamped=leg=>'mail-'+leg.place
export const mailNext=r=>r?.courier?circuit.find(leg=>!r[stamped(leg)]):undefined
export const activeMail=r=>!!mailNext(r)&&!!(r.followMail||!r.lowWater||r.archive||r.refuge)
export function dropAt(s){
  const leg=mailNext(s.voyage?.records)
  return leg&&s.voyage.docked&&leg.place===s.place?leg:null
}

const handover=leg=>leg.pay+' cr'+(leg.give?' and 1 TEU of '+commodity(leg.give):'')
export function windowSlip(s){
  const leg=dropAt(s)
  if(!leg)return
  const owned=s.trade.cargo[leg.take]>0
  return {
    title:leg.title,kind:'read',instrument:PORTS[leg.place].short+' · Postal window 17',
    text:owned?leg.body:'The letter slot is waiting for 1 TEU of '+commodity(leg.take)+'. The station exchange trades in these goods.',
    instruction:owned?'Release 1 TEU of '+commodity(leg.take)+' to receive '+handover(leg)+'.':'Buy a container at the counter and return to the notice board.',
    submit:owned?'Release freight':'Back'
  }
}
export function handOver(s){
  const leg=dropAt(s),t=s.trade,r=s.voyage.records
  if(!leg||!s.voyage.outside||!t.cargo[leg.take])return false
  // The return crate occupies exactly the lock just released. It belongs
  // to the captain and can be sold or replaced like any other cargo.
  const basis=Math.round(t.cost[leg.take]/t.cargo[leg.take])
  t.cost[leg.take]-=basis
  t.cargo[leg.take]--
  if(leg.give)t.cargo[leg.give]++
  t.credits+=leg.pay
  t.profit+=leg.pay-basis
  r[stamped(leg)]=true
  log(s,'Postal service',handover(leg)+' received. '+leg.receipt,'good')
  const next=mailNext(r)
  if(next)log(s,ops,'Next address is '+PORTS[next.place].name+'. We have the '+commodity(next.take)+' in the hold.')
  else log(s,helm,'The pouch came back empty. Except for a key. Captain, I think it fits the lounge.')
  return true
}

export function mailBrief(r){
  const leg=mailNext(r)
  if(leg)return 'Take 1 TEU of '+commodity(leg.take)+' to the notice board at '+PORTS[leg.place].name+'. Payment is '+handover(leg)+'.'
  if(r.seal)return 'You cut the wire. Sable has gone quiet. The Postal Service paid out 420 cr.'
  if(r.wire)return 'Four postal windows. 1,440 cr collected. '+(r.galleyKey?'The return address was yours.':'Try the brass key under the printer in the lounge.')
  if(r.sable)return wreckOrder(r)+'. Investigate the postal deck of Sable in the rings.'
  return 'After scanning the wreck in the rings, hold within 310 m of the hull below 25 m/s. Take the tether across.'
}

export function mailNotes(r){
  const items=[
    ['switchboard','Emergency bus','The sorting machine ran for nine seconds. One letter was still in transit.'],
    ['post','Dead letter office','A letter in my handwriting. It was posted thirty-nine years ago.'],
    ['darkroom','Plate archive','A photograph of Intrepid long before her keel was laid.'],
    ['wire','Listening booth',r.seal?'I cut the wire. There was a little sigh behind me.':'My voice asks me to make four deliveries. The first is at Caldera.']
  ]
  if(r.courier)for(const leg of circuit)items.push([stamped(leg),PORTS[leg.place].short,leg.receipt])
  if(r.galleyKey)items.push(['galleyKey','A spare for the next watch','I left a key and a note. The first order came through again.'])
  return items
}

// Optional mail orders never replace a rescue objective. Independent
// captains can switch back to Low Water at any time in the case file.
export function mailOrders(s){
  const r=s.voyage.records,m=s.mission
  if(!r.sable&&!r.tetherOffer&&wreckKnown(s)){
    r.tetherOffer=true
    log(s,ops,'Sable’s mail lift is still answering. Select the wreck to go aboard, or stay on course.')
  }
  if(s.mode!=='sandbox')return
  if(!activeMail(r)){
    if(m.title==='Dead Letter'){
      m.title='Independent charter'
      m.objective='Trade and explore at will'
      m.hint='L opens the case file. N plots a new course.'
      m.targetId=m.jumpTo=''
    }
    return
  }
  const leg=mailNext(r),local=s.place===leg.place
  const secured=s.voyage.docked||s.landed||s.voyage.outside
  m.title='Dead Letter'
  m.objective='Postal run · '+PORTS[leg.place].name
  m.hint=mailBrief(r)
  m.targetId=secured?'':local?'station':'gate'
  m.jumpTo=local||secured?'':leg.place
  if(!s.target&&m.targetId&&byId(s,m.targetId))s.target=m.targetId
}

export function validMail(r){
  let previous=!!r.courier
  for(const leg of circuit){
    if(r[stamped(leg)]&&!previous)return false
    previous=!!r[stamped(leg)]
  }
  return (!r.switchboard||r.sable)&&(!(r.post||r.darkroom)||r.switchboard)&&
    (!r.wire||r.post&&r.darkroom)&&!!r.wire===(!!r.seal||!!r.courier)&&!(r.seal&&r.courier)&&
    (!r.galleyKey||r['mail-deep'])&&(!r.followMail||r.courier)
}
