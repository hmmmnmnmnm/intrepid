import {activeMail,dropAt,handOver,windowSlip} from './dead-letter.mjs'

// Low Water is an optional expedition after the rescue or in open flight.
// All permanent findings live in voyage.records, which also makes old
// flight-recorder saves useful. The cargo tally remains the market's.
export const ESTUARY=['skiff','hydrophone','orchard']
export const heard=(s,id)=>!!(s.evidence?.found?.[id]||s.voyage?.records?.[id]||
  s.voyage?.records?.[s.place+'-'+id])

const logs={
  skiff:'The skiff is dry as bone. All six flotation vests have salt on the inside.',
  hydrophone:'It’s a tide table. The same water level on two worlds, six years apart.',
  orchard:'That last sound came out of the helmet on my belt. There’s nothing wired up to it.',
  sounding:'The cache held the other half of a tide table. The survey skiff in the Estuary has been calling this rock for six years.'
}
const prizes={earth:620,deep:1260}
const lead=(s,text,speaker='Orr · Ops',tone='info')=>s.events.push({type:'log',speaker,text,tone})
export const resolved=r=>!!(r?.archive||r?.refuge)
export const fieldDone=r=>!!r&&ESTUARY.every(id=>r[id])
const complete=r=>!!(r?.sounding&&fieldDone(r))
function offer(s){
  const r=s.voyage?.records
  return s.mode==='sandbox'&&s.voyage?.docked&&complete(r)&&!resolved(r)&&
    (s.place==='earth'||s.place==='deep')
}

// A delivery is a deliberate transmission at the port observatory. Coming
// alongside or visiting the market never chooses an ending for the player.
export function reception(s){
  if(!offer(s))return
  if(s.place==='earth')return {
    title:'Publish the tide tables',instrument:'Meridian · open archive',
    text:'The Institute offers 620 cr to put the coordinates on every chart. Thousands of ships will hear the original recording. Lantern will withdraw its sanctuary bid.',
    instruction:'Transmit to publish. Or take 1 TEU of seed cultures to the telescope at Lantern Depot for 1,260 cr.',
    kind:'read',submit:'Publish · 620 cr'
  }
  if(!s.trade.cargo.seeds)return {
    title:'A living screen',instrument:'Lantern · listening watch',
    text:'We can hide their tide signal in the rustle of a living canopy. We need one container of seed cultures to plant it. The port exchange can supply them.',
    instruction:'Bring 1 TEU of seed cultures to this telescope. Your survey stays aboard.',
    kind:'read',submit:'Understood'
  }
  return {
    title:'Seal the orchard',instrument:'Lantern · listening watch',
    text:'The watch will plant the screen and suppress the coordinates. Meridian will never receive the charts. The greenhouse keeper has left one bench empty for the first answer.',
    instruction:'Transfer 1 TEU of seed cultures with the sealed charts. Lantern offers 1,260 cr.',
    kind:'read',submit:'Seal · 1,260 cr'
  }
}

export function readPort(s,id){
  if(id==='notice'&&dropAt(s))return handOver(s)
  const key=s.place+'-'+id, r=s.voyage.records
  if(id==='scope'&&offer(s)){
    const t=s.trade,paid=prizes[s.place],seal=s.place==='deep'
    if(seal&&!t.cargo.seeds){
      lead(s,'Pick up a container of seed cultures from the Exchange. Our offer stands.','Lantern')
      return
    }
    if(seal){
      t.cost.seeds-=Math.round(t.cost.seeds/t.cargo.seeds)
      t.cargo.seeds--
    }
    r[seal?'refuge':'archive']=r[key]=true
    t.credits+=paid
    const report=seal
      ? 'The canopy is down. We’ve put 1,260 cr on your account. When the wind drops, it still sounds like water.'
      : '620 cr received. Three other skiffs just requested the charts. All three gave the same registration.'
    lead(s,report,seal?'Lantern':'Meridian','good')
    return
  }
  if(r[key])return
  r[key]=true
  if(id==='notice'&&s.mode==='sandbox'&&!r.lowWater){
    r.lowWater=true
    r['charter-'+s.place]=true
    lead(s,'Survey charter on the board. A listening station lost its weather log. First lead is in a prospector cache in the asteroid belt.','Freight office')
  }else{
    lead(s,portFiles[key]?.log || (id==='scope'
      ? 'Recorded five pulses from a patch of empty sky. Their timing matches Intrepid’s transponder.'
      : 'Found a request for passage signed K. Vale. There is no issue date.'))
  }
}

export function fileSurvey(s,id){
  if(s.mode!=='sandbox'||s.voyage.records[id])return
  const r=s.voyage.records
  r.lowWater=r[id]=true
  lead(s,logs[id],id==='orchard'?'Mara · Helm':'Orr · Ops')
  if(complete(r))lead(s,'Two bids for our survey. The archive at Meridian or a sanctuary at Lantern. Read the terms in the log.','Freight office','good')
}

export function sounding(s){
  if(s.mode!=='sandbox')return
  const r=s.voyage.records
  if(!r.sounding&&s.place==='belt'&&s.entities.some(o=>o.id==='cache'&&o.scanned))fileSurvey(s,'sounding')
  if(!r.lowWater&&(s.charter||s.place==='atmosphere'))r.lowWater=true
  if(!r.lowWater||activeMail(r))return
  const m=s.mission
  if(resolved(r)){
    if(m.title==='Low Water'){
      m.targetId=m.jumpTo=''
      m.title='Independent charter'
      m.objective='Trade and explore at will'
      m.hint='L opens your completed survey. N plots a new course.'
    }
    return
  }
  const active=fieldWork(s)
  const local=active.sector===s.place
  const secured=s.voyage.docked||s.landed||s.voyage.outside
  m.title='Low Water'
  m.objective=active.title
  m.hint=active.detail
  m.targetId=secured?'':local?active.contact:'gate'
  // Both bidders stay in the chart. Never preselect a buyer.
  m.jumpTo=local||secured||active.choice?'':active.sector
  if(!s.target&&!s.approach.active&&!s.nav.jumping&&!s.scoop.active&&
      m.targetId&&s.entities.some(e=>e.id===m.targetId&&!e.dead))s.target=m.targetId
}

export function fieldWork(s){
  const r=s.voyage?.records
  if(s.mode!=='sandbox'||!r?.lowWater)return
  if(resolved(r))return {
    title:r.refuge?'The orchard is under seal':'The tide tables are public',
    detail:r.refuge?'Lantern paid 1,260 cr. Under the trees the tide is still coming in.':'Meridian paid 620 cr. A skiff with the same number is on its way.',
    done:true
  }
  if(!r.sounding&&(s.place!=='atmosphere'||fieldDone(r)))return {
    title:'Scan the prospector cache',sector:'belt',contact:'cache',
    detail:'Plot a course to the asteroid belt. Scan the drifting cache or send a probe to recover the water survey.'
  }
  if(!fieldDone(r))return {
    title:'Find the listening post on Estuary',sector:'atmosphere',contact:'site',
    detail:'Land on Estuary. Search the skiff, recover the hydrophone log and cross to the glass orchard.'
  }
  return {
    title:'Choose who hears the signal',sector:s.place==='deep'?'deep':'earth',contact:'station',
    detail:'At the telescope, publish at Meridian in Earth orbit for 620 cr or seal at Lantern in deep space for 1,260 cr and 1 TEU of seed cultures. You can trade for the seeds there.',
    choice:true
  }
}

// The stations see different portions of the same unanswered call.
const portFiles={
  'jovian-notice':{
    title:'Lost in the intake',instrument:'Pelagos · shift change',
    text:'All crews check the first screen before spin-up. A skimmer brought in a blue jacket this morning. There was a boarding pass in the pocket, dated next week.',
    instruction:'The ticket clerk has circled the passenger’s name. It is yours.',
    log:'They found a ticket in my name, tangled in the filters at Pelagos.'
  },
  'jovian-scope':{
    title:'Eye of the storm',instrument:'Pelagos · weather watch',
    text:'A narrow return appears in the eye of the cyclone. Each time the eye opens, the return is one second closer. The instrument is set to receive only.',
    log:'The eye of the storm has been ranging the station.'
  },
  'earth-notice':{
    title:'Closed survey',instrument:'Meridian · contracts',
    text:'A skiff went missing from the Estuary tide station. Six years of weather data turned up in a prospector cache in the asteroid belt. Lantern and the Institute are both bidding for the rest.',
    instruction:'Helm can plot a course to the asteroid belt.',
    log:'Two buyers have posted for the lost tide tables. Try the prospector cache in the belt.'
  },
  'earth-scope':{
    title:'The approaching fleet',instrument:'Meridian · receiving dish',
    text:'Dozens of vessels read back our approach clearance. Traffic control has a single ship on radar. The operator slides a second headset towards you.',
    log:'I listened to dozens of pilots acknowledge our berth. They all sounded like Mara.'
  },
  'deep-notice':{
    title:'Care of the night watch',instrument:'Lantern · greenhouse',
    text:'The keeper will pay well for a container of seed cultures. She is growing a curtain between the stars and a quiet world. She says the world asked her to.',
    instruction:'In the margin, an ink drawing of a skiff in a grove of glass.',
    log:'The keeper needs one container of seeds and a complete copy of the Estuary survey.'
  },
  'deep-scope':{
    title:'The roof of the garden',instrument:'Lantern · listening watch',
    text:'Each time the keeper waters the plants, a return fades from the screen. Someone has fitted a valve to the feed line beside the receiver.',
    log:'A living screen over the telescope can hide a transmission.'
  }
}
export function portFile(s,id,base){
  if(id==='notice'&&dropAt(s))return windowSlip(s)
  if(id==='scope'&&offer(s))return reception(s)
  if(id==='notice'&&s.mode==='sandbox'&&!s.voyage.records?.lowWater)return {...base,...portFiles['earth-notice']}
  return {...base,...portFiles[s.place+'-'+id]}
}
export function readingsAt(s,id){
  return heard(s,id)&&!(id==='scope'&&offer(s))&&!(id==='notice'&&dropAt(s))
}
