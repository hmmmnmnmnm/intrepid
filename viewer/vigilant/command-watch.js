// The watch lives on the ship. A camera change or a shared exercise URL
// cannot staff a seat, acknowledge a warning or take back the conn.
import {crewHazard,landingGates} from './safe-passage.js'
import {stations} from './orders.js'

export function newWatch(){
 return {park:false,adeyemi:false,landingClosed:false,repair:false,casualty:false,
   command:false,alarm:0,challenge:'',clearance:'',expires:0}
}
export const relief=s=>s.order?.officer==='Relief'
export const manned=s=>s.watch.park&&s.watch.adeyemi&&s.order.crew>=8
export const conn=s=>relief(s)?'Park · 07':(s.order.officer||'Tan')+' · '+(s.watch.command?'Command':'Helm')
export const station=s=>s.seat?.id||'systems'
export function flightAuthority(s){
 return relief(s)?manned(s)&&station(s)==='battleHelm':!station(s).startsWith('battle')
}
export function flightLock(s,source){
 if(relief(s))return source==='battleHelm'&&manned(s)?'':'Park holds the conn · use Relief helm 07'
 return source.startsWith('battle')?'Transfer the conn in Mission first':''
}
export function coast(s){
 const w=s.watch
 w.command=false;w.challenge='';w.clearance='';w.expires=0
 s.os.drive.setting=0
}
export function transfer(s,officer,flight){
 const w=s.watch
 if(officer==='Relief'&&!manned(s))return 'Mission · Park and Adeyemi must both report at Relief'
 if(officer==='Okoro'&&(s.order.crew===8||w.repair||w.casualty))return 'Okoro is unavailable for command'
 if(!['Tan','Okoro','Relief'].includes(officer))return 'Unknown officer'
 if(officer===s.order.officer)return ''
 coast(s)
 const b=s.os.bridge
 b.pulse=null;b.hold=false;b.rcs=true
 flight?.release()
 s.order.officer=officer
 if(relief(s))s.order.hold=true
 return ''
}
export function restoreConn(s,next){
 const w=s.watch
 if(w.repair||w.casualty)next.crew=10
 if((w.park||w.adeyemi)&&next.crew<8)next.crew=s.order.crew
 if(relief(s)){next.officer='Relief';next.hold=true}
 else if(next.officer==='Relief'||next.officer==='Okoro'&&(w.repair||w.casualty)){
   next.officer='Tan';next.hold=true
 }
 if(next.officer!==s.order.officer)coast(s)
 return next
}
export function watchOrder(s,value,sys,inhibit){
 const w=s.watch
 switch(value){
  case 'park':case 'adeyemi':
   if(s.order.crew<8)return 'The ferry crew cannot spare two for Relief'
   if(w.landingClosed)return '01-P06 cut off · no movement to or from Relief'
   if(relief(s))return 'Hand the conn back before leaving Relief'
   if(s.os.inhibit.alcoveP&&!s.gateIndex.alcoveP.open)return 'Restore the Relief bridge seal first'
   w[value]=!w[value];break
  case 'landing':
   if(!w.landingClosed){
     sys.tick(0)
     const open=landingGates.filter(k=>s.gateIndex[k].open)
     for(const k of open)if(s.gateIndex[k].blocked)return s.gateIndex[k].blocked
     for(const k of open)if(!sys.request(k,false))return 'Clear the landing first'
   }
   w.landingClosed=!w.landingClosed
   break
  case 'repair':case 'casualty':
   if(s.order.crew<10)return 'Restore the escort watch for this drill'
   if(s.order.officer==='Okoro')return 'Return the conn to Tan before calling Okoro'
   if(value==='repair'&&w.casualty)return 'Close the casualty call before resuming paired repairs'
   w[value]=!w[value]
   if(w.casualty){w.repair=false;s.order.hold=true;coast(s);w.alarm++}
   break
  case 'override':case 'confirm':{
   const reason=inhibit()||flightLock(s,station(s))
   if(reason)return reason
   const risk=crewHazard(s)
   if(!risk||s.os.drive.setting)return 'Override requires an occupied route and a stopped burn'
   if(value==='override'){w.challenge=risk;w.clearance='';w.alarm++}
   else{
     if(w.challenge!==risk||w.expires<=s.os.time)return 'Review the crew warning again'
     w.clearance=risk;w.challenge=''
   }
   w.expires=s.os.time+15
   break
  }
  case 'cancel':coast(s);break
  default:return 'Unknown watch order'
 }
 return ''
}
// A clearance covers one continuous burn and exactly the reported party.
// The plant's hard inhibits are checked first, even during an override.
export function crewHold(s){
 const risk=crewHazard(s),w=s.watch
 if(w.challenge!==risk||w.expires<=s.os.time)w.challenge=''
 if(w.clearance!==risk||(!s.os.drive.setting&&w.expires<=s.os.time))w.clearance=''
 return risk&&!w.clearance?risk:''
}
export function thrustOrder(s,setting,source){
 const d=s.os.drive,w=s.watch
 if(!setting){coast(s);return ''}
 const authority=flightLock(s,source)
 if(authority)return authority
 if(w.command&&source!=='captain'&&setting>d.setting)return 'Command has thrust priority · coast to return it to Helm'
 const hold=crewHold(s)
 if(hold){w.alarm++;return 'Burn held · '+hold+' · Systems → Drive'}
 if(setting>d.setting)w.alarm++
 if(source==='captain'&&setting>d.setting)w.command=true
 d.setting=setting
 return ''
}
export function watchReading(s){
 const w=s.watch,b=s.os.bridge
 const [x,,z]=stations[b.route].offset
 const bearing=(Math.round(Math.atan2(x,-z)*180/Math.PI)+360)%360
 const hazard=crewHazard(s)
 return {
   conn:conn(s),alarm:hazard?(w.clearance?'OVERRIDE · ':'HOLD · ')+hazard:'',
   course:stations[b.route].name+' '+String(bearing).padStart(3,'0')+'° REL',
   fix:b.fix?b.fix.hdg+'° / '+Math.floor(b.fix.t)+' s':'NONE',
   medical:w.casualty?'VARGA · CALL OKORO':w.repair?'OKORO · BELL ON NAV':'CLEAR',
   repair:w.repair,casualty:w.casualty
 }
}
