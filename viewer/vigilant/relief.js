// The three rows below are both the drawing and the UV hit map. The final
// authority check always happens in SCS, even for a close-up on the glass.
import {bridgeState} from './orders.js'
import {report} from './bridge.js'
import {manned,relief,transfer,watchOrder} from './command-watch.js'

export const reliefRows={
 'RELIEF HELM':[['left','LEFT'],['right','RIGHT'],['up','UP'],['down','DOWN'],['port','BANK L'],['starboard','BANK R'],['less','LESS'],['more','MORE'],['coast','COAST']],
 navigation:[['park','07 ACK'],['conn','TAKE CONN'],['route','COURSE'],['fix','FIX'],['voice','VOICE']],
 sensor:[['adeyemi','08 ACK'],['track','TRACK'],['guard','TRAIN'],['stow','PARK'],['report','REPORT']]
}
const controls=new Map(Object.entries(reliefRows).flatMap(([panel,row])=>
 row.map(([action])=>[action,panel==='sensor'?'battleDefence':'battleHelm'])))
export function reliefHit(tags,uv){
 if(tags.system!=='relief'||!uv||uv.y<.852||uv.y>1)return
 const row=reliefRows[tags.screen?.slice(6)]
 if(!row)return
 const i=Math.floor(uv.x*row.length)
 if(row[i])return 'relief:'+row[i][0]
}
const axes={left:['A',.57],right:['D',.57],up:['W',.49],down:['S',.49],port:['Q',.86],starboard:['E',.86]}
export function reliefOrder(s,value,sys,flight,change,throttle){
 const seat=controls.get(value)
 if(!seat)return 'Unknown Relief control'
 if(s.seat?.id!==seat)return seat==='battleHelm'?'Take Relief helm 07 first':'Take Relief defence 08 first'
 if(s.eva?.locked)return 'Recover the EVA team first'
 const {bridge:b,drive:d}=s.os
 function local(){
   if(value==='coast')return change('thrust:0',seat)
   if(value==='park'||value==='adeyemi')return watchOrder(s,value,sys)
   if(value==='conn')return transfer(s,'Relief',flight)
   if(!relief(s)||!manned(s))return 'Acknowledge both seats and transfer the conn first'
   if(axes[value]){
     if(!d.run||s.landed||s.environment==='dock')return 'Helm offline'
     const [code,rate]=axes[value]
     b.pulse={code:'Key'+code,seconds:4*Math.PI/(180*rate)}
   }else if(value==='less'||value==='more'){
     const detent=throttle[throttle.indexOf(d.setting)+(value==='less'?-1:1)]
     if(detent===undefined)return 'Throttle end stop'
     return change('thrust:'+detent,seat)
   }else if(value==='route'){
     b.route=({port:'starboard',starboard:'trail',trail:'port'})[b.route]
   }else if(value==='fix'){
     b.fix={t:s.os.time,hdg:s.instruments.heading,env:s.environment}
   }else if(value==='voice'){
     b.voice=({BRG:'ALL',ALL:'AUX',AUX:'NET',NET:'BRG'})[b.voice]
   }else if(value==='guard'||value==='stow'){
     if(!sys.request('battery',value==='guard'))return s.gateIndex.battery.blocked||'Battery unavailable'
   }else if(value==='track'){
     if(!b.localTrack&&bridgeState(s.order,s.pose,s.os).contact==='NO SIGNAL')return 'Restore a tracker or deploy a picket'
     b.localTrack=!b.localTrack
   }else if(value==='report'){
     const {trained,contact}=bridgeState(s.order,s.pose,s.os)
     b.ack='08 · '+(contact==='NO SIGNAL'?'No signal':b.localTrack?'Tracking':'Scanning')+' · '+trained+'/16 trained'
     report(s.os,b.ack)
   }
   return ''
 }
 const reason=local()
 if(!reason){b.serial++;b.last='relief.'+value}
 return reason
}
