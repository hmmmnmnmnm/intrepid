import {dist, len, sub, targetOf} from './math.mjs'

// The lost number four belonged to an earlier fit. The six reusable drones
// on this flight still return to their own rack. Its recorder is a separate
// object with one irrecoverable choice, settled at the next real harbour.
export const recoveredFee=260
export const leftFour=r=>!!(r?.fourHome||r?.fourWatch)
export function validFour(r){
  return !(r.fourHome&&r.fourWatch)&&(!leftFour(r)||r.fourLog)&&(!r.fourReceipt||leftFour(r))
}
export function serviceFour(s,e){
  return s.place==='moon'&&e?.id==='four'&&e.scanned&&!e.dead&&!leftFour(s.voyage?.records)&&
    !s.landed&&!s.nav?.jumping&&!s.approach?.active&&!s.scoop?.active&&s.view!=='walk'&&
    dist(s.flight.p,e.p)<=390&&len(sub(s.flight.v,e.v))<25
}
export function hintFour(s,e){
  if(s.voyage.records.fourWatch)return 'Listening watch set. Return to orders with T.'
  if(!e.scanned)return s.survey.canScan?'Scan Four with F. T returns to orders.':
    'Optional · G closes on Four. B sends a probe within 6 km.'
  return serviceFour(s,e)?'Bring Four home for 260 cr or leave it listening for a second return.':
    'Match drift within 390 m at less than 25 m/s. G guides the intercept.'
}
function report(s,text){
  s.events.push({type:'log',speaker:'Intrepid',text,tone:'good'},{type:'checkpoint'})
}
export function handleFour(s,order){
  if(s.place!=='moon'||s.target!=='four'||order!=='recoverFour'&&order!=='watchFour')return
  const e=targetOf(s),r=s.voyage.records
  if(!r.fourLog||!serviceFour(s,e))return
  const watch=order==='watchFour'
  r[watch?'fourWatch':'fourHome']=true
  if(!watch)e.dead=true
  s.flight.assist=false
  s.target=''
  s.events.push({type:'inspect',id:'four'})
  report(s,watch?
    'I left Four my spare ear. The packet boat will carry her last reading to our next port.':
    'Four is on my belly rack. The oldest image in her buffer shows us coming to pick her up.')
}
export function tickFour(s){
  const r=s.voyage.records
  if(r.fourReceipt)return
  if(s.place==='moon'&&!r.fourLog&&s.events.some(e=>e.type==='scan'&&e.target==='four')){
    r.fourLog=true
    report(s,'My old storm probe. Eighteen months of weather. In the last frame another hull is touching her, very gently. Can we get closer?')
  }
  if(!leftFour(r)||!s.voyage.docked||!s.events.some(e=>e.type==='dock'))return
  r.fourReceipt=true
  if(r.fourHome)s.trade.credits+=recoveredFee
  report(s,r.fourHome?'Survey paid 260 cr for the weather plates. I kept the last one. Count the landing shoes.':
    'The packet boat brought Four’s log. Someone turned her dish by hand to keep us in sight. I felt it when they let go.')
}
export function fourNotes(s){
  const r=s.voyage.records
  if(!r.fourLog&&s.place!=='moon')return
  if(!r.fourLog)return '“I lost Probe Four here two years ago in a flare. Would you take a look?” Open N → Local. Select Lost probe 04. G flies, F scans, T resumes the search.'
  if(!leftFour(r))return 'The last flare photograph shows a second hull with our registration. Approach Lost probe 04 over Nacre to recover the weather archive or set a listening watch.'
  if(!r.fourReceipt)return r.fourHome?'Four is aboard. Survey will pay 260 cr at the next docking.':'Four is still listening. Ask for the courier pouch at the next port.'
  return r.fourHome?'Archive delivered · 260 cr. Two hulls on the plate. Three landing shoes on ours. Four on the other.':
    'The courier brought a new photograph. A handprint in the rime on the dish. A plain band on one finger, just like Lin’s.'
}
