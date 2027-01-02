import {crewState,crewTick,crewCommand,stationCommand} from './crew.js'
import {coast,crewHold,flightLock,station,thrustOrder,newWatch,watchOrder,transfer} from './command-watch.js'
import {crewHazard} from './safe-passage.js'
import {reliefOrder} from './relief.js'
// Shipboard Control System. The fixed-rate plant owns measured values.
// Mission is a planning exercise. Only its physical poses and crew are shared.
import {startService,testTick,slideLink,tag,release,requestRelease,runCheck,fittingLabel} from './service-state.js'
import {bridgeStateInit,bridgeCommand,throttle} from './bridge.js'
import {exercise} from './ordnance.js'
import {bridgeState} from './orders.js'
import spec from './ship.json' with {type:'json'}
import ratings from '../../docs/viewer/vigilant/guide/ratings.js'
import {beds,fullStock,weigh,draw,floor,diamondStop,reserveStop,active,departureReason,groundReason,couplings,socketByPlant} from './plant.js'
import {filterPath,waterState,supplied,exchange,serviceWater,dispense,recover,branch} from './water.js'
import {inAtmosphere} from '../environments.js'

const ship=ratings.profiles.r11
export const plants=['FP','FS','AP','AS']
export {beds}
export const jobs={
 MEDICAL:['Autodoctor scan demo','medical'],DEPOSITION:['Print impeller','printer'],
 SPINDLE:['Machine pins','lathe'],ROLLER:['Rollers','droneTest'],
 LOAD:['Ergometer demo','exercise'],LIBRARY:['Archive demo · rack sound','library']
}
const switches=(names,value)=>Object.fromEntries(names.map(id=>[id,value]))
const plantBySocket={reactP:'FP',react2P:'AP',reactS:'FS',react2S:'AS'}
function actuator({id,kind}){
 switch(kind){
   case 'beam':case 'rail':return 'battery'
   case 'magazine':return id.slice(0,-1)
   case 'rod':return socketByPlant[plantBySocket[id]]
   case 'gear':return 'gear'
   case 'scoop':return 'scoops'
   default:return Object.hasOwn(spec.gates,id)?id:''
 }
}
export const circuits=new Map(spec.hull.map(f=>[f.station,{...f,gate:actuator(f)}]))
const wet=/^(tap|shower|toilet|washer|tea)/
const rate={tap:.065,shower:.11,toilet:.10,washer:.12}
const duration={tap:15,shower:30,toilet:3,washer:20,tea:3,oven:30}
const kindOf=id=>id.replace(/[A-Z]$/,'')
const seconds=(t,dt)=>Math.max(0,Math.round((t-dt)*10)/10)

export function createSCS(s,fixtures,sys,flight){
 s.watch=newWatch()
 if(s.order?.officer==='Relief'){s.order.officer='Tan';s.order.hold=true}
 const drive={run:true,setting:0,g:0,thrust:0,flow:0,power:0,deltaV:0}
 const os=s.os={
   drive,bridge:bridgeStateInit(),plants:switches(plants,true),loops:{P:true,S:true},feeds:switches(beds,true),
   power:ship.watch,capacity:ship.cap,heat:0,defence:0,surplus:0,fullLoad:0,
   cartridges:switches(plants,ship.rods/4),stock:{...fullStock},override:{propellant:false,diamond:false},
   propellant:ship.prop,rods:ship.rods,air:true,airReserve:100,...waterState(),
   pull:{P:0,S:0},withdraw:{P:false,S:false},
   teaMl:150,microwave:{A:0,B:0,G:0},paused:{},messSet:{ovenA:false,ovenB:false},rinse:{},
   mix:{tapP:'mix',tapS:'mix',tapG:'mix'},fixtures:switches(fixtures.map(f=>f.id),0),
   crew:crewState(),jobs:switches(Object.keys(jobs),0),isolated:{},service:startService(),inhibit:{},offline:0,sensors:12,
   processor:false,processed:0,time:0,alert:'',trip:'',version:0
 }
 const gates=s.gateIndex
 // Only recount the services after a switch changes. Never scan the 761
 // conduit segments in a simulation tick or traverse the scene graph here.
 function distribution(){
   os.inhibit={}
   os.sensors=12
   os.area=0
   os.coolers={P:0,S:0}
   os.driveLock=''
   const off=Object.keys(os.isolated)
   os.offline=off.length
   for(const id of off){
     const f=circuits.get(id)
     if(f.gate)os.inhibit[gates[f.gate].members?id:f.gate]=fittingLabel(f.station)+' isolated'
     if(f.kind==='tracker')os.sensors--
     if(['thermal','cool','vent'].includes(f.kind))os.coolers[f.id.at(-1)]++
     if(['torch','intake','purge'].includes(f.kind))os.driveLock=fittingLabel(f.station)+' isolated'
   }
   os.units=plants.filter(id=>os.plants[id]).length
   os.capacity=450*os.units||ship.watch
   weigh(os)
   for(const side of ['P','S'])if(os.loops[side])os.area+=900-225*os.coolers[side]
   os.version++
 }
 function inhibit(){
   if(s.track?.lost)return 'Hull lost · start a new watch'
   if(s.eva?.locked)return 'Recover the EVA team and repressurize the lock'
   if(!drive.run)return 'Start the engines first'
   if(s.landed||s.environment==='dock')return 'Leave the berth or docking station first'
   if(s.environment==='warp')return 'Drop out of warp first'
   if(os.driveLock)return os.driveLock
   if(os.propellant<=0)return 'Propellant exhausted'
   if(!os.beds)return 'No fuel on line · open a stocked bed feed'
   if(reserveStop(os))return reserveStop(os)
   if(os.heat>=95)return 'Allow the heat store to cool below 95%'
   if(os.area<900)return 'Restore a cooling loop first'
   return ''
 }
 function permitted(env){
   if(s.track?.lost)return 'Hull lost · start a new watch'
   if(s.eva?.locked)return 'Finish the EVA cycle first'
   if(env===s.environment)return ''
   if(departureReason(gates))return departureReason(gates)
   if(env==='warp'&&diamondStop(os))return diamondStop(os)
   if(env==='warp'&&(!drive.run||os.driveLock))return os.driveLock||'Start the engines before warp'
   if(env==='berth'&&os.inhibit.gear)return os.inhibit.gear
   if(inAtmosphere({environment:env})&&os.inhibit.scoops)return os.inhibit.scoops
   return ''
 }
 function trip(message){
   coast(s)
   os.trip=message
 }
 // Mother. Resolve load limits before committing a step so the displays,
 // thermal store and propellant account all see the same delivered power.
 function supervise(dt){
   if(!drive.setting&&(s.watch.challenge||s.watch.clearance)&&inhibit())coast(s)
   const hold=crewHold(s)
   if(drive.setting){
     const reason=inhibit()||(hold&&'Burn stopped · '+hold)
     if(reason){s.watch.alarm++;trip(reason)}
   }
   const warp=s.environment==='warp'
   if(!os.units)os.capacity=warp?ship.cruise+100:ship.watch
   // The exercise supply is shared. Any fully trained mount (group
   // maximum travel = 1) draws the 500 GW load. Mother can shed it.
   const demand=drive.setting>0
   const reason=os.heat>=95?'heat limit':os.capacity<540?'bus limit':
     os.fullLoad>=60?'60 s full load limit':diamondStop(os)
   if(gates.battery.open&&reason){
     gates.battery.open=false
     os.trip='Battery parked · '+reason
   }
   os.defence=s.pose.battery===1&&gates.battery.open?500:0
   if(demand&&os.defence)os.fullLoad=Math.round((os.fullLoad+dt)*10)/10
   else os.fullLoad=0
   const services=warp?ship.cruise:demand||os.defence?40:ship.watch
   const available=Math.floor(ship.torch*(s.track?.hull??100)/100)
   drive.power=demand?Math.min(available,os.capacity-services-os.defence):0
   // One paired bed feed is sufficient for manoeuvring. At low bus
   // power the governor derates thrust, avoiding unbounded mass flow.
   const mass=ship.dry+os.propellant
   const limit=Math.min(ship.mn*drive.power/ship.torch,os.beds*40)
   drive.thrust=Math.min(limit,drive.setting*ratings.g*mass/1000)
   drive.g=1000*drive.thrust/(mass*ratings.g)
   drive.flow=drive.power?drive.thrust**2*1000/(160*drive.power):0
   const heat=ratings.thermal({area:os.area,torch:drive.power,defence:os.defence,services,jump:warp?100:0})
   os.power=heat.power
   os.surplus=heat.surplus
   os.processor=s.environment==='jovian'&&s.pose.scoops===1&&!os.inhibit.scoops
   if(dt){
     const units=os.units
     const feeds=os.beds
     // Standalone plant studies have no flight clock.
     if(!s.track&&drive.flow)drive.deltaV+=drive.g*ratings.g*draw(os,dt*drive.flow/1000)*1000/drive.flow
     const kg=os.power*ratings.kgGWh*dt/3600/(os.units||1)
     os.rods=0
     for(const id of plants){
       if(os.plants[id]){
         os.cartridges[id]=Math.max(0,os.cartridges[id]-kg)
         if(!os.cartridges[id]){
           os.plants[id]=false;distribution();os.trip=id+' cartridge empty'
           if(!os.units){drive.run=false;trip('Emergency power · no converter available')}
         }
       }
       os.rods+=os.cartridges[id]
     }
     os.heat=Math.max(0,Math.min(100,os.heat-os.surplus*dt/200))
     if(os.processor)os.processed+=spec.refit.serviceLimit*dt/3.6
     if(units!==os.units||feeds!==os.beds||demand&&reserveStop(os)||os.defence&&diamondStop(os)||os.fullLoad>=60||os.heat>=95&&(demand||os.defence))supervise(0)
     // Reseat the air test element before Mother's 80% restart.
     if(os.airReserve<=81&&os.withdraw.P){
       os.withdraw.P=false;os.trip='Reseating air filter · low air reserve'
     }
     for(const side of ['P','S']){
       const target=Number(os.withdraw[side])
       if(os.pull[side]!==target)os.pull[side]=Math.max(0,Math.min(1,os.pull[side]+(target?dt:-dt)/2))
     }
     if(os.air)os.airReserve=Math.min(100,os.airReserve+dt)
     else if((os.airReserve-=dt*(s.order?.crew||10)/60)<=80){
       os.air=true;os.trip='Return air restored · reserve at 80%';os.version++
     }
   }
   os.alert=os.trip||s.track?.warning||(hold&&'Burn held · '+hold)||(s.watch.clearance&&'Crew override · '+crewHazard(s))||(!os.units?'Emergency power':!os.air?'Air return isolated':!os.supply?'Water supply isolated':
     os.cassette>29.7+1e-8?'Exchange toilet cassette':os.waste>149.7?'Grey tank full':!os.recovery?'Recovery isolated':!os.sample?'Sample hold · return closed':
     !os.branches.P||!os.branches.S?'Water branch isolated':
     os.rods<=floor.diamond+1e-9?'Diamond reserve · '+(os.override.diamond?'released':'held for essential loads'):os.propellant<=floor.propellant?'Propellant reserve · '+(os.override.propellant?'released':'held'):os.heat>=90?'High heat':os.driveLock||(!os.beds?'All feeds isolated':
     os.offline?fittingLabel(os.service.held.at(-1))+' · Tag held'+(os.offline>1?' + '+(os.offline-1):''):os.capacity<1800?'Reduced converter capacity':os.area<1800?'Reduced cooling area':os.beds<14?'Reduced bed supply':s.track?.hull<100?'Hull '+s.track.hull+'% · drive limited':''))
 }
 const running=new Set()
 function stop(id){
   running.delete(id);os.fixtures[id]=0;os.paused[id]=false
 }
 function hotel(dt){
   for(const id of running){
     if(os.paused[id])continue
     const kind=kindOf(id),left=os.fixtures[id]
     if(wet.test(id)){
       const litres=(kind==='tea'?os.teaMl/3000:rate[kind])*Math.min(left,dt)
       const black=kind==='toilet'?litres:0,drink=kind==='tea'?litres:0
       const reason=!supplied(os,id)?'Water supply isolated':dispense(os,litres,litres-black-drink,black,drink)
       if(reason){
         stop(id)
         os.trip=fixtures.find(f=>f.id===id).label+' stopped · '+reason
         continue
       }
     }
     os.fixtures[id]=seconds(left,dt)
     if(!os.fixtures[id])stop(id)
   }
   recover(os,dt)
   for(const key of ['A','B','G'])os.microwave[key]=os.fixtures['oven'+key]||0
   crewTick(s,dt)
 }
 function appliance(id,action){
   const kind=kindOf(id)
   const mess=Object.hasOwn(os.messSet,id)
   if(mess&&action==='set'){
     // The mess SET key always arms a fresh timer with the heater off.
     os.fixtures[id]=duration.oven
     os.paused[id]=os.messSet[id]=true
     running.add(id)
     return ''
   }
   if(mess)os.messSet[id]=false
   if(action==='stop'){stop(id);return ''}
   if(action==='release'){
     if(kind!=='oven'||!os.fixtures[id]||!os.paused[id])return 'Set or hold the heater before release'
     os.paused[id]=false;return ''
   }
   // The panel shares a Hold/Resume button. The two local HOLD keys
   // can only pause because each oven has its own RELEASE key.
   if(action==='hold'||mess&&action==='pause'){
     if(!os.fixtures[id])return 'Start the heater first'
     os.paused[id]=action==='pause'||!os.paused[id];return ''
   }
   if(kind==='tea'&&['150','250'].includes(action)){
     if(os.fixtures.tea)return 'Wait for the pour to finish'
     os.teaMl=Number(action);return ''
   }
   const mixing=kind==='tap'&&['cold','mix','warm'].includes(action)
   if(mixing&&os.fixtures[id]){os.mix[id]=action;return ''}
   if(os.fixtures[id]){
     if(kind==='toilet'||kind==='tea')return 'Cycle in progress'
     if(action==='heat'||os.paused[id])os.paused[id]=false
     else if(action==='set')os.fixtures[id]=duration.oven
     else stop(id)
     return ''
   }
   if(wet.test(id)){
     if(!os.supply||os.water<.3)return 'Restore the potable supply'
     if(!supplied(os,id))return 'Restore water branch '+branch(id)
     if(kind==='toilet'){
       if(os.cassette>29.7+1e-8)return 'Exchange the toilet cassette'
     }else if(os.waste>149.7&&kind!=='tea')return 'Restore water recovery'
   }
   if(mixing)os.mix[id]=action
   os.rinse[id]=action==='rinse'
   os.fixtures[id]=os.rinse[id]?1:duration[kind]
   os.paused[id]=action==='set'
   running.add(id)
   return ''
 }
 function service(id){
   const f=circuits.get(id)
   if(!f)return 'Unknown service point'
   if(os.isolated[id])return release(s,id)
   const gate=gates[f.gate],motor=gate?.members?.find(m=>m.station===id)
   if(active(motor||gate))return 'Stow or close '+(motor?.name||gate.title)+' before isolation'
   if(f.kind==='dock'&&(s.eva?.locked||active(gates.station)||s.inTube||
     (s.mode==='walk'&&s.zone==='deck'&&!s.ghost&&Math.hypot(s.position[0],s.position[2]-68.61)<.83)))return 'Clear the collar first'
   if(f.kind==='lift'||f.kind==='dock'){
     const doors=f.kind==='lift'?['liftIn','liftAft']:['dockIn','liftAft']
     if(doors.some(k=>active(gates[k])||sys?.occupied?.(gates[k]))||f.kind==='lift'&&s.zone==='car')return 'Clear and seal the '+f.kind+' thresholds first'
   }
   if(f.kind==='gear'&&s.landed)return 'Unload the landing gear first'
   if(f.kind==='rod'&&os.plants[plantBySocket[f.id]])return 'Stop converter '+plantBySocket[f.id]+' first'
   if(['torch','intake','purge'].includes(f.kind)&&drive.run)return 'Shut down engines before isolation'
   if(['thermal','cool','vent'].includes(f.kind)&&os.loops[f.id.at(-1)]&&os.area<=900)return 'Keep one cooling loop available'
   return tag(os,id)
 }
 function change(command,source=station(s)){
   const [id,value]=command.split(':')
   if(Object.hasOwn(os.fixtures,id))return appliance(id,value)
   switch(id){
     case 'trial':{
       if(!s.track?.free)return 'Select a free flight location'
       if(value==='slow'&&s.track.slow)return s.track.order(value,s.attitude)
       if(drive.setting)return 'Coast before setting trial conditions'
       const reason=inhibit()||flightLock(s,source)||crewHold(s)
       if(reason)return reason
       return s.track.order(value,s.attitude)
     }
     case 'cassette':
       if([...running].some(id=>id.startsWith('toilet')))return 'Wait for flushing to finish'
       exchange(os);break
     case 'ack':os.trip='';break
     case 'stop':
       if(!drive.run){coast(s);break}
       // A second press may never restart a stopped drive.
     case 'engine':
       if(s.environment==='warp')return 'Leave warp before shutdown'
       if(s.eva?.locked&&!drive.run)return 'Finish the EVA cycle first'
       if(!os.units)return 'Restore converter power first'
       if(!drive.run&&(os.driveLock||!os.beds))return os.driveLock||'Restore a bed feed'
       if(!drive.run&&flightLock(s,source))return flightLock(s,source)
       drive.run=!drive.run;coast(s);break
     case 'thrust':{
       const setting=Number(value)
       if(!throttle.includes(setting))return 'Invalid governor setting'
       const reason=setting&&inhibit()
       if(reason)return reason
       return thrustOrder(s,setting,source)
     }
     case 'reserve':
       if(!Object.hasOwn(os.override,value))return 'Unknown reserve'
       if(!os.override[value]&&(value==='propellant'?os.propellant:os.rods)>floor[value]+1e-9)return 'Override available at the 20% floor'
       os.override[value]=!os.override[value]
       break
     case 'shore':
       if(!s.landed||s.landing)return 'Land on Caldera 09 first'
       if(!couplings.every(k=>gates[k].open&&s.pose[k]===1))return 'Connect both water and carbon lines first'
       if(groundReason('fuelP',gates,os))return 'Seal the cartridge doors first'
       Object.assign(os.stock,fullStock)
       os.override.propellant=false
       serviceWater(os)
       break
     case 'reload':{
       if(!plants.includes(value))return 'Unknown converter'
       const key=socketByPlant[value]
       if(!s.landed||s.landing||!gates[key].open||s.pose[key]!==1)return 'Open the cartridge door at berth'
       const refusal=groundReason(key,gates,os)
       if(refusal)return refusal
       os.override.diamond=false
       os.cartridges[value]=ship.rods/4
       os.rods=plants.reduce((sum,id)=>sum+os.cartridges[id],0)
       break
     }
     case 'plant':
       if(!plants.includes(value))return 'Unknown converter'
       if(os.plants[value]&&os.capacity<=450)return 'Retain one converter for essential loads'
       if(!os.plants[value]&&active(gates[socketByPlant[value]]))return 'Seal the '+value+' cartridge door before restart'
       if(!os.plants[value]&&!os.cartridges[value])return 'Replace the empty cartridge'
       if(!os.plants[value]&&os.inhibit[socketByPlant[value]])return 'Restore the cartridge circuit first'
       os.plants[value]=!os.plants[value];break
     case 'loop':
       if(!['P','S'].includes(value))return 'Unknown loop'
       if(os.loops[value]&&(!os.loops[value==='P'?'S':'P']||os.coolers[value==='P'?'S':'P']))return 'Restore the other loop and cooler circuits first'
       os.loops[value]=!os.loops[value];break
     case 'feed':
       if(!beds.includes(value))return 'Unknown bed'
       os.feeds[value]=!os.feeds[value];break
     case 'job':
       if(!Object.hasOwn(jobs,value))return 'Unknown station'
       return stationCommand(s,value)
     case 'meal':case 'privacy':case 'd8':return crewCommand(s,id,value)
     case 'exercise':return exercise(s,value,bridgeState(s.order,s.pose,os))
     case 'service':return service(value)
     case 'requestRelease':return requestRelease(os,value)
     case 'serviceTest':return runCheck(s,circuits.get(value))
     case 'serviceLink':return slideLink(s,value)
     case 'branch':
       if(!Object.hasOwn(os.branches,value))return 'Unknown water branch'
       os.branches[value]=!os.branches[value];break
     case 'filter':{
       if(!Object.hasOwn(os.pull,value))return 'Unknown filter'
       if(value==='P'&&(os.air||!os.withdraw.P&&os.airReserve<=81))return 'Charge air reserve and stop Return air first'
       if(value==='S'&&os.recovery)return 'Stop Reclaim first'
       if(!os.withdraw[value]&&s.mode==='walk'&&s.zone==='service'&&filterPath(value,s.position[0],s.position[2]))return 'Stand clear of filter A3'
       os.withdraw[value]=!os.withdraw[value];break
     }
     case 'air':case 'recovery':{
       const side=id==='air'?'P':'S'
       if(os.pull[side]||os.withdraw[side])return 'Seat filter A3 first'
       os[id]=!os[id];break
     }
     case 'supply':case 'sample':os[id]=!os[id];break
     default:return 'Unknown control'
   }
   return ''
 }
 let elapsed=0
 function command(action){
   if(s.track?.lost)return 'Hull lost · start a new watch'
   let reason
   if(action.startsWith('bridge:')){
     const [,id,dir]=action.split(':')
     reason=bridgeCommand(s,change,sys,flight,id,Number(dir))
   }else if(action.startsWith('watch:'))reason=watchOrder(s,action.slice(6),sys,inhibit)
   else if(action.startsWith('conn:'))reason=transfer(s,action.slice(5),flight)
   else if(action.startsWith('relief:'))reason=reliefOrder(s,action.slice(7),sys,flight,change,throttle)
   else reason=change(action)
   if(!reason){distribution();hotel(0);supervise(0)}
   return reason
 }
 function tick(dt){
   if(s.track?.lost)return
   if(!dt){supervise(0);return}
   // Advance with the delivered acceleration up to each plant boundary.
   // This preserves the 10 Hz load budget without quantising ship motion.
   while(dt>1e-10){
     let step=Math.min(.1-elapsed,dt)
     const t=s.track,flow=drive.flow/1000,feeds=os.beds
     // A burn may end between plant samples, at a feed limit or at contact.
     // Cap travel before advancing, then charge only for the interval flown.
     if(t&&flow){
       if(!os.override.propellant)step=Math.min(step,(os.propellant-floor.propellant)/flow)
       for(const id of beds)if(os.feeds[id]&&os.stock[id]>0)
         step=Math.min(step,os.stock[id]*feeds/flow)
     }
     const before=t?.time
     const hit=t?.advance(step,drive.g*ratings.g,s.attitude)
     if(hit)step=t.time-before
     if(t&&flow){
       const consumed=draw(os,flow*step)
       drive.deltaV+=drive.g*ratings.g*consumed/flow
       if(!hit&&(feeds!==os.beds||reserveStop(os)))supervise(0)
     }
     elapsed+=step;dt-=step
     if(hit){
       coast(s);drive.run=false;gates.battery.open=false
       os.bridge.pulse=null;flight?.release()
       os.trip=hit.target+' impact · '+hit.zone+' · hull '+s.track.hull+'%'
       s.watch.alarm++;os.version++
       supervise(0)
       if(s.track.lost)return
     }
     if(elapsed>=.1-1e-9){
       elapsed=0;os.time+=.1
       hotel(.1);supervise(.1);testTick(os,s.order)
     }
   }
 }
 distribution();supervise(0)
 return {os,command,tick,permitted,inhibit}
}
