import {transfer,flightAuthority,flightLock,relief} from './command-watch.js'
// Commands from the fitted hardware use the same governor, isolations,
// mission orders and mechanical requests as the rest of the ship.
import {bridgeControls} from './bridge-layout.js'
import {exerciseRefusal} from './ordnance.js'
import {bridgeState,stations} from './orders.js'

export const byControl=new Map(bridgeControls.map(c=>[c.id,c]))
export const throttle=[0,.25,1,5,10]
export function thrustKey(e){
 const label=e.shiftKey?(e.code==='KeyT'?'ENGINE':''):
   e.key===','?'LESS':e.key==='.'?'MORE':e.key==='0'?'COAST':''
 return label&&byControl.get('captain.thrust.'+label)
}
export function driveMode(d){
 return !d.run?'OFFLINE':!d.setting?'COAST':d.g+.001<d.setting?'LIMIT':'SET'
}
const scales=[5,10,15,25,50,100,200]
const range=[.5,1,2,5,10,20,50]
const minutes=[1,2,5,10,15,30,60]
const channels={BRG:'Bridge',ALL:'All stations',AUX:'Auxiliary',NET:'Escort net'}
const branch=['AP','AS','HP','FP','FS','HS','BUS']
const sectors=['Fore','Aft','Upper','All','Lower','Outboard','Quarter']
const plots=['Port','Starboard','Battery','Common','Bow','Cells','Power']
const bearings=['Forward','Port','Starboard','All','Aft','Upper','Lower']
const dial=(b,id)=>b.dials[id]||0
const pick=(b,id,values)=>values[3+dial(b,id)]
const gain=b=>1+dial(b,'pilot.right.GAIN')*.2
const trim=b=>4+dial(b,'pilot.left.TRIM')
const db=n=>n===-3?'mute':(n*4)+' dB'
const percent=n=>Math.round(100*n)+'%'
const passage=(s,k)=>percent(s.pose[k]||0)
const step=(list,k,d)=>list[(list.indexOf(k)+list.length+d)%list.length]
const route=b=>stations[b.route]
const leg=b=>Math.hypot(...route(b).offset)
const eta=b=>pick(b,'navigation.right.TIME',minutes)
const supply=b=>pick(b,'systems.left.POWER',branch)
const bed=b=>'B'+(4+dial(b,'systems.right.FLOW'))
const filter=b=>pick(b,'sensor.right.FILTER',sectors)
const sector=b=>pick(b,'operations.right.TRACK',bearings)
const tactical=b=>pick(b,'captain.tactical.TACTICAL',plots)
const channel=b=>channels[b.voice]
const formatTime=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const contact=s=>bridgeState(s.order,s.pose,s.os).contact
const links=s=>['P','S'].map(k=>k+' '+passage(s,'picket'+k)).join('  ')
export const plotScale=s=>Object.hasOwn(s.os.bridge.dials,'captain.left.RANGE')?pick(s.os.bridge,'captain.left.RANGE',scales):0
function available(o,bank){
 if(bank==='All')return o.sensors
 return 2-Number(!!o.isolated['svctrack'+bank+'P'])-Number(!!o.isolated['svctrack'+bank+'S'])
}
function targets(s){
 const b=s.os.bridge,bank=filter(b),scan=contact(s)
 if(scan==='NO SIGNAL'||bank!=='All'&&!available(s.os,bank))return 'NO SIGNAL'
 const km=pick(b,'sensor.left.SCALE',range)*b.gain
 return scan==='CLEAR'||Number(scan.split(' ')[2])<=km?scan:'OUT OF RANGE'
}
// Training tracks carry range only. Use the exercise bearing for the
// director's sector filter and leave the common contact report intact.
function directed(s){
 const b=s.os.bridge,arc=sector(b),track=targets(s)
 if(!track.endsWith(' km'))return track
 const bearing=s.order.posture==='intercept'?'Forward':'Port'
 if(arc!=='All'&&arc!==bearing)return 'OUTSIDE ARC'
 return Number(track.split(' ')[2])<=pick(b,'operations.left.RANGE',range)?track:'OUT OF RANGE'
}
export function report(o,info){
 const b=o.bridge,line=formatTime(o.time)+' '+info
 b.cursor={}
 b.log.unshift(line)
 if(b.log.length>12)b.log.pop()
 b.record[b.voice]=line
 if(b.voice==='ALL')for(const k of Object.keys(channels))b.record[k]=line
}
function resetPulse(b){b.pulse=null}
export function bridgeStateInit(){
 return {last:'',serial:0,dials:{},pages:{},cursor:{},log:[],voice:'BRG',tactical:'ACK',
   route:'starboard',link:true,relay:true,defence:true,ack:'',record:{},
   scan:null,lock:'',gain:1,loop:'P',bank:'forward',mark:null,fix:null,
   hold:false,rcs:true,axis:'pitch',pulse:null}
}

// Selected fields replace just the lower information line. The measured
// thrust, pressure, thermal limits and mission interlocks remain visible.
export function chartPlan(b){
 if(!['ROUTE','PLOT','ETA'].includes(b.pages.navigation))return
 return {station:b.route,scale:pick(b,'navigation.left.SCALE',scales),duration:eta(b)}
}
export function bridgeField(s,seat,page=s.os?.bridge?.pages[seat]){
 const o=s.os,b=o?.bridge
 if(!page)return ''
 const {order,pose}=s,d=o.drive
 const reports=b.record[b.voice]
 const setting=k=>k==='BUS'?o.capacity+' GW':(k[0]==='H'?o.loops[k[1]]:o.plants[k])?'online':'isolated'
 const linked=()=>b.link&&b.relay&&b.defence
 const report=()=>b.log[b.cursor[seat]||0]||'No entries'
 switch(page){
  case 'THRUST':{
   const mode=driveMode(d)
   return d.g.toFixed(2)+' g · '+d.thrust.toFixed(1)+' MN · '+(d.setting?(mode==='LIMIT'?'Limited · ':'')+'Set '+d.setting+' g':mode)
  }
  case 'VECTOR':return d.thrust.toFixed(1)+' MN · '+d.g.toFixed(2)+' g · Δv '+d.deltaV.toFixed(1)+' m/s'
  case 'TRIM':return 'Step ≈'+trim(b)+'° · Gain '+gain(b).toFixed(1)+'×'
  case 'AXES':return (b.hold?'Hold':'Free')+' · RCS '+(b.rcs?'on':'off')+' · '+b.axis
  case 'DRIFT':return 'Flow '+d.flow.toFixed(2)+' kg/s · Δv '+d.deltaV.toFixed(1)+' m/s'
  case 'ROUTE':return 'Plan · '+route(b).name+' · '+leg(b).toFixed(1)+' m'
  case 'MARK':return 'Mark '+formatTime(b.mark.t)+' · Δv '+b.mark.dv.toFixed(1)+' m/s'
  case 'PLOT':return 'Plan · '+route(b).name+' · '+pick(b,'navigation.left.SCALE',scales)+' m/div'
  case 'FIX':return b.fix?'Fix '+formatTime(b.fix.t)+' · '+b.fix.hdg+'° · '+b.fix.env:'No fix recorded'
  case 'ETA':return 'Plan '+eta(b)+' min · '+(leg(b)/(60*eta(b))).toFixed(3)+' m/s required'
  case 'ESCORT':return 'Station · '+stations[order.station].name
  case 'TRACKS':return b.link&&b.relay?'Drill · '+targets(s)+' · '+o.sensors+' arrays':'Track link off'
  case 'CONN':return order.officer+' · '+order.crew+' crew · '+bridgeState(order,pose,o).refusal
  case 'ORDERS':return order.posture+' · '+stations[order.station].name+' · LR '+(order.hold?'hold':bridgeState(order,pose,o).refusal)
  case 'NET':return channel(b)+' · '+(reports||'No reports')
  case 'VOICE':return channel(b)+' · Receive '+db(dial(b,'captain.voice.VOICE'))
  case 'COMMS':return channel(b)+' · Sidetone '+db(dial(b,'captain.right.COMMS'))
  case 'WING':return 'Pickets · '+links(s)
  case 'LINK':return 'Conn '+(b.link?'on':'off')+' · Relay '+(b.relay?'on':'off')+' · Defence '+(b.defence?'on':'off')
  case 'ACK':return b.ack?'Logged · '+b.ack:'No report'
  case 'MAP':{
   const p=tactical(b)
   return p==='Power'?o.power+' / '+o.capacity+' GW':p==='Cells'?bridgeState(order,pose,o).ready+' ready':
    p==='Bow'?bridgeState(order,pose,o).shield:p==='Battery'?bridgeState(order,pose,o).trained+' / 16 trained':
    p==='Common'?'Common plot · '+stations[order.station].name:p+' picket · '+passage(s,'picket'+p[0])
  }
  case 'LOG':return report()
  case 'POWER':return 'Selected · '+supply(b)+' · '+setting(supply(b))
  case 'PLANT':return o.units+' online · '+o.rods.toFixed(3)+' kg diamond'
  case 'HEAT':return 'Heat '+o.heat.toFixed(1)+'% · '+Math.round(o.surplus)+' MW spare'
  case 'BUS':return 'Margin '+(o.capacity-o.power)+' GW · '+supply(b)+' '+setting(supply(b))
  case 'FLOW':return 'Bed '+bed(b)+' · '+['P','S'].map(k=>k+' '+o.stock[bed(b)+k].toFixed(2)+' t '+(o.feeds[bed(b)+k]?'open':'closed')).join(' · ')+' · '+d.flow.toFixed(2)+' kg/s'
  case 'LOAD':return 'Drive '+d.power+' · Defence '+o.defence+' · Aux '+(o.power-d.power-o.defence)+' GW'
  case 'TEMP':return 'Loop '+b.loop+' '+setting('H'+b.loop)+' · '+o.area+' m²'
  case 'ALERT':return o.alert||'Mother · limits clear'
  case 'ARRAY':return filter(b)+' · '+available(o,filter(b))+' active · '+o.sensors+' total'
  case 'GAIN':return 'Gain '+b.gain+'× · '+(pick(b,'sensor.left.SCALE',range)*b.gain)+' km'
  case 'SCAN':return 'Scan '+formatTime(b.scan.t)+' · '+b.scan.bank+' · '+b.scan.track
  case 'LOCK':return b.lock&&b.lock===targets(s)?'Tracking · '+b.lock:b.lock?'Track lost · '+targets(s):'No track held'
  case 'SCOPE':return 'Scope · '+pick(b,'sensor.left.SCALE',range)+' km · '+targets(s)
  case 'TRACK':return 'Drill · '+(linked()?directed(s):'LOCAL ONLY')
  case 'ARC':return sector(b)+' · '+pick(b,'operations.left.RANGE',range)+' km · '+(linked()?'linked':'local')
  case 'GUARD':return bridgeState(order,pose,o).trained+' / 16 trained · '+o.defence+' GW'
  case 'CELLS':{
    const cells=bridgeState(order,pose,o).cells.filter(c=>c.bank===b.bank)
    return b.bank+' · '+cells.map(c=>c.side+' '+(c.inhibited?'isolated':c.loaded+' / '+c.stroke+'%')).join(' · ')
  }
  case 'TEST':{
    const status=bridgeState(order,pose,o)
    return 'Drill · '+order.used+' used · '+(exerciseRefusal(s,status)||status.exposed+' exposed')
  }
  case 'RANGE':return 'Range · '+pick(b,'captain.left.RANGE',scales)+' m/div'
 }
 return ''
}

export function bridgeCommand(s,change,sys,flight,id,dir=1){
 const c=byControl.get(id)
 if(!c)return 'Unknown Bridge control'
 const {seat,area,label}=c,o=s.os,b=o.bridge,order=s.order
 if(s.eva?.locked)return 'Recover the EVA team first'
 const delta=dir<0?-1:1
 let page=label,error=''
 function setDial(k,n){b.dials[k]=Math.max(-3,Math.min(3,n))}
 function operate(k){error=change(k,seat)}
 function gate(k,to){
   if(!sys?.request(k,to))error=s.gateIndex[k]?.blocked||'Actuator unavailable'
 }
 const send=info=>report(o,info)
 function stop(){resetPulse(b);flight?.release()}
 function pulse(axis,n){
   if(!o.drive.run||s.landed||s.environment==='dock'){error='Helm offline';return}
   if(!b.rcs||b.hold){error=b.hold?'Release attitude hold first':'Enable RCS first';return}
   if(s.seat?.id!=='pilot'){error='Take the Helm seat first';return}
   const [code,rate]=({pitch:['WS',.49],yaw:['DA',.57],bank:['EQ',.86]})[axis]
   b.pulse={code:'Key'+code[Number(n<0)],seconds:trim(b)*Math.PI/(180*rate)}
   b.axis=axis;page='AXES'
 }
 if(label==='LOG'){
   const n=b.log.length
   b.cursor[seat]=n&&b.pages[seat]==='LOG'?((b.cursor[seat]||0)+n+delta)%n:0
 }
 if(c.kind==='dial'||c.kind==='rocker'){
   const rotary=c.kind==='dial'?c:bridgeControls.find(k=>k.seat===seat&&k.kind==='dial'&&k.area===(area==='port'?'left':'right'))
   const n=dial(b,rotary.id)+(c.kind==='dial'?delta:label==='FWD'?1:-1)
   if(Math.abs(n)>3)return 'End stop · turn the other way'
   setDial(rotary.id,n)
   if(seat==='pilot')page='TRIM'
   if(seat==='navigation')page=rotary.label==='TIME'?'ETA':'PLOT'
   if(seat==='captain')page=area==='tactical'?'MAP':label
   if(seat==='systems')page=rotary.label
   if(seat==='sensor')page=rotary.label==='FILTER'?'ARRAY':'SCOPE'
   if(seat==='operations')page='ARC'
 }else if(area==='thrust'||label==='THROTTLE'){
   page=area==='thrust'?'THRUST':'VECTOR'
   if(label==='ENGINE'){
     operate('engine')
     if(!error&&!o.drive.run)stop()
   }else if(label==='COAST')operate('thrust:0')
   else{
     const index=throttle.indexOf(o.drive.setting)+(label==='LESS'?-1:label==='MORE'?1:delta)
     if(index<0||index>=throttle.length)return 'Throttle end stop'
     operate('thrust:'+throttle[index])
   }
 }else if(seat==='pilot'){
   if(relief(s)&&['STICK','BANK','YAW','HOLD','RCS'].includes(label))return flightLock(s,seat)
   switch(label){
    case 'THUMB':b.axis=step(['pitch','yaw','bank'],b.axis,delta);page='AXES';break
    case 'TRIM':if(area==='starboard')setDial('pilot.left.TRIM',0);break
    case 'STICK':pulse(Math.abs(dir)===2?'yaw':b.axis,delta);break
    case 'BANK':case 'YAW':pulse(label.toLowerCase(),delta);break
    case 'TRIGGER':case 'BRAKE':operate('thrust:0');stop();page='DRIFT';break
    case 'DRIFT':operate('thrust:0');break
    case 'HOLD':b.hold=!b.hold;stop();page='AXES';break
    case 'RCS':b.rcs=!b.rcs;stop();page='AXES';break
   }
 }else if(seat==='captain'){
   if(area==='voice'){
     b.voice=label;page='VOICE'
   }else if(area==='tactical'){
     b.tactical=label
     if(label==='LINK'){b.link=!b.link;send('Conn link '+(b.link?'on':'off'))}
     if(label==='ACK'){b.ack=b.link&&b.relay?targets(s):'LOCAL · '+contact(s);send('ACK '+b.ack)}
     if(label==='MAP')setDial('captain.tactical.TACTICAL',0)
   }else switch(label){
    case 'ESCORT':
      if(s.missionStowed)return 'Formation unavailable here'
      order.station=step(Object.keys(stations),order.station,delta);break
    case 'CONN':{
      const officers=['Tan']
      if(order.crew!==8&&!s.watch.repair&&!s.watch.casualty)officers.push('Okoro')
      if(order.crew>=8)officers.push('Relief')
      error=transfer(s,step(officers,order.officer,delta),flight)
      break
    }
    case 'ORDERS':send(order.posture+' · '+order.station);break
    case 'WING':{
      const extend=!s.gateIndex.picketP.open&&!s.gateIndex.picketS.open
      if(o.inhibit.picketP||o.inhibit.picketS)return 'Restore both picket circuits first'
      gate('picketP',extend);if(!error)gate('picketS',extend);break
    }
    case 'LINK':send('Pickets '+links(s));page='NET';break
    case 'RELEASE':
      if(order.officer==='Relief'||order.crew<10)return 'Release locked · full command watch required'
      order.hold=false;send('Release standby');page='ORDERS';break
    case 'HOLD':order.hold=true;send('Release held');page='ORDERS';break
   }
 }else if(seat==='navigation'){
   switch(label){
    case 'ROUTE':b.route=step(['port','starboard','trail'],b.route,delta);break
    case 'MARK':b.mark={t:o.time,dv:o.drive.deltaV};send('Δv '+o.drive.deltaV.toFixed(1)+' m/s');break
    case 'EDIT':b.route=step(['port','starboard','trail'],b.route,-delta);page='ROUTE';break
    case 'FIX':b.fix={t:o.time,hdg:s.instruments.heading,env:s.environment};send('Fix '+b.fix.hdg+'° '+b.fix.env);break
   }
 }else if(seat==='systems'){
   switch(label){
    case 'BUS':if(area==='right'){
      const k=supply(b)
      if(k==='BUS')return 'Select a converter or cooling loop on Power'
      operate(k[0]==='H'?'loop:'+k[1]:'plant:'+k)
    }break
    case 'TEMP':b.loop=b.loop==='P'?'S':'P';break
    case 'ACK':operate('ack');page='ALERT';break
   }
 }else if(seat==='sensor'){
   switch(label){
    case 'GAIN':b.gain=step([.5,1,2],b.gain,delta);break
    case 'SCAN':b.scan={t:o.time,track:targets(s),bank:filter(b)};if(b.relay)send('Scan '+b.scan.track);break
    case 'RELAY':b.relay=!b.relay;page='LINK';break
    case 'PLOT':page='SCOPE';break
    case 'LOCK':{
      const track=targets(s)
      if(!b.lock&&!/km$/.test(track))return 'No drill contact in range · '+track
      b.lock=b.lock?'':track;send(b.lock?'Locked '+track:'Track released');break
    }
   }
 }else if(seat==='operations'){
   switch(label){
    case 'ARC':setDial('operations.right.TRACK',step([-3,-2,-1,0,1,2,3],dial(b,'operations.right.TRACK'),delta));break
    case 'GUARD':gate('battery');break
    case 'PORT':case 'STBD':gate('picket'+label[0]);page='WING';break
    case 'LINK':b.defence=!b.defence;break
    case 'CELLS':b.bank=step(['forward','aft','strike'],b.bank,delta);break
    case 'TEST':operate('exercise:use');break
    case 'ACK':b.ack=b.defence&&b.relay&&b.link?directed(s):'LOCAL · '+contact(s);send('Defence '+b.ack);break
   }
 }
 if(error)return error
 b.pages[seat]=page;b.last=id;b.serial++
 return ''
}

// Integrate a finite stick impulse with the existing flight controller.
// No timer survives losing the seat, an engine stop or opening a dialog.
const noKeys=new Set()
export function bridgeFlight(s,flight,dt,keys,stick,paused){
 const b=s.os.bridge
 if(paused||!s.os.drive.run||s.environment==='dock'||s.landed||!s.seat||!flightAuthority(s)||!b.rcs||b.hold){
   resetPulse(b);flight.release();return
 }
 if(!['pilot','battleHelm'].includes(s.seat.id))resetPulse(b)
 const factor=relief(s)?1:gain(b)
 if(b.pulse){
   const t=Math.min(dt*factor,b.pulse.seconds)
   flight.hold(b.pulse.code,true)
   flight.update(t,noKeys,0,0)
   flight.hold(b.pulse.code,false)
   b.pulse.seconds-=t
   if(b.pulse.seconds<1e-6)resetPulse(b)
 }else flight.update(dt*factor,keys,...stick)
}
