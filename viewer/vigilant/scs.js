// Shipboard Control System. The fixed-rate plant owns measured values.
// Mission is a planning exercise. Only its physical poses and crew are shared.
import {bridgeStateInit,bridgeCommand,throttle} from './bridge.js'
import spec from './ship.json' with {type:'json'}
import ratings from '../../docs/viewer/vigilant/guide/ratings.js'
import {inAtmosphere} from '../environments.js'

const ship=ratings.profiles.r11
export const plants=['FP','FS','AP','AS']
export const beds=Array.from({length:14},(_,i)=>'B'+(1+(i>>1))+(i%2?'S':'P'))
export const jobs={
 MEDICAL:['Autodoctor scan','medical'],DEPOSITION:['Print a seal','printer'],
 SPINDLE:['Machine a stem','lathe'],ROLLER:['Test crawler','droneTest'],
 LOAD:['Cycle training','exercise'],LIBRARY:['Play recording','library']
}
const switches=(names,value)=>Object.fromEntries(names.map(id=>[id,value]))
const active=g=>g&&(g.open||g.pending||g.progress>0)
const plantBySocket={reactP:'FP',react2P:'AP',reactS:'FS',react2S:'AS'}
const socketByPlant={FP:'reactP',AP:'reactP2',FS:'reactS',AS:'reactS2'}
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
 const drive={run:true,setting:0,g:0,thrust:0,flow:0,power:0,deltaV:0}
 const os=s.os={
   drive,bridge:bridgeStateInit(),plants:switches(plants,true),loops:{P:true,S:true},feeds:switches(beds,true),
   power:ship.watch,capacity:ship.cap,heat:0,defence:0,surplus:0,fullLoad:0,
   cartridges:switches(plants,ship.rods/4),
   propellant:ship.prop,rods:ship.rods,air:true,airReserve:100,recovery:true,supply:true,
   water:600,waste:0,cassette:0,teaMl:150,microwave:{A:0,B:0,G:0},paused:{},rinse:{},
   mix:{tapP:'mix',tapS:'mix',tapG:'mix'},fixtures:switches(fixtures.map(f=>f.id),0),
   jobs:switches(Object.keys(jobs),0),isolated:{},inhibit:{},offline:0,sensors:12,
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
     if(f.gate)os.inhibit[f.gate]=f.name+' isolated'
     if(f.kind==='tracker')os.sensors--
     if(['thermal','cool','vent'].includes(f.kind))os.coolers[f.id.at(-1)]++
     if(['torch','intake','purge'].includes(f.kind))os.driveLock=f.name+' isolated'
   }
   os.units=plants.filter(id=>os.plants[id]).length
   os.capacity=450*os.units||ship.watch
   os.beds=beds.filter(id=>os.feeds[id]).length
   for(const side of ['P','S'])if(os.loops[side])os.area+=900-225*os.coolers[side]
   os.version++
 }
 function inhibit(){
   if(s.eva?.locked)return 'Recover the EVA team and repressurize the lock'
   if(!drive.run)return 'Start the engines first'
   if(s.landed||s.environment==='dock')return 'Leave the berth or docking station first'
   if(s.environment==='warp')return 'Drop out of warp first'
   if(os.driveLock)return os.driveLock
   if(!os.beds)return 'Open a bed feed first'
   if(os.propellant<=0)return 'Propellant exhausted'
   if(os.heat>=95)return 'Allow the heat store to cool below 95%'
   if(os.area<900)return 'Restore a cooling loop first'
   return ''
 }
 function permitted(env){
   if(s.eva?.locked)return 'Finish the EVA cycle first'
   if(env===s.environment)return ''
   if(env==='warp'&&(!drive.run||os.driveLock))return os.driveLock||'Start the engines before warp'
   if(env==='berth'&&os.inhibit.gear)return os.inhibit.gear
   if(inAtmosphere({environment:env})&&os.inhibit.scoops)return os.inhibit.scoops
   return ''
 }
 function trip(message){
   drive.setting=0
   os.trip=message
 }
 // Mother. Resolve load limits before committing a step so the displays,
 // thermal store and propellant account all see the same delivered power.
 function supervise(dt){
   if(drive.setting){
     const reason=inhibit()
     if(reason)trip(reason)
   }
   const warp=s.environment==='warp'
   if(!os.units)os.capacity=warp?ship.cruise+100:ship.watch
   // Readiness is a real 500 GW exercise load only while the battery
   // is trained. Mother sheds it ahead of a thermal or bus overload.
   const demand=drive.setting>0
   const reason=os.heat>=95?'heat limit':os.capacity<540?'bus limit':
     os.fullLoad>=60?'60 s full load limit':''
   if(gates.battery.open&&reason){
     gates.battery.open=false
     os.trip='Battery parked · '+reason
   }
   os.defence=s.pose.battery===1&&gates.battery.open?500:0
   if(demand&&os.defence)os.fullLoad=Math.round((os.fullLoad+dt)*10)/10
   else os.fullLoad=0
   const services=warp?ship.cruise:demand||os.defence?40:ship.watch
   drive.power=demand?Math.min(ship.torch,os.capacity-services-os.defence):0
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
     const burn=drive.flow?Math.min(dt,os.propellant*1000/drive.flow):0
     os.propellant=Math.max(0,os.propellant-drive.flow*burn/1000)
     drive.deltaV+=drive.g*ratings.g*burn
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
     if(units!==os.units||demand&&!os.propellant||os.fullLoad>=60||os.heat>=95&&(demand||os.defence))supervise(0)
     if(os.air)os.airReserve=Math.min(100,os.airReserve+dt)
     else if((os.airReserve-=dt*(s.order?.crew||10)/60)<=80){
       os.air=true;os.trip='Return air restored · reserve at 80%';os.version++
     }
   }
   os.alert=os.trip||(!os.units?'Emergency power':!os.air?'Air return isolated':!os.supply?'Water supply isolated':
     os.cassette>29.7+1e-8?'Exchange toilet cassette':os.waste>149.7?'Grey tank full':!os.recovery?'Recovery isolated':
     os.rods<.2*ship.rods?'Low diamond reserve':os.propellant<.2*ship.prop?'Low propellant reserve':os.heat>=90?'High heat':os.driveLock||(!os.beds?'All feeds isolated':
     os.offline?os.offline+(os.offline===1?' service circuit isolated':' service circuits isolated'):os.capacity<1800?'Reduced converter capacity':os.area<1800?'Reduced cooling area':os.beds<14?'Reduced bed supply':''))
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
       const full=kind==='toilet'?os.cassette+litres>30+1e-8:kind!=='tea'&&os.waste+litres>150
       if(!os.supply||os.water<litres||full){
         stop(id);os.trip='Water cycle stopped · check supply and recovery';continue
       }
       os.water-=litres
       if(kind==='toilet')os.cassette+=litres
       else if(kind!=='tea')os.waste+=litres
     }
     os.fixtures[id]=seconds(left,dt)
     if(!os.fixtures[id])stop(id)
   }
   if(os.recovery&&os.waste>0){
     const recovered=Math.min(os.waste,.04*dt)
     os.waste-=recovered;os.water+=recovered*.94
   }
   for(const key of ['A','B','G'])os.microwave[key]=os.fixtures['oven'+key]||0
   for(const id in os.jobs)if(os.jobs[id])os.jobs[id]=seconds(os.jobs[id],dt)
 }
 function appliance(id,action){
   const kind=kindOf(id)
   if(action==='stop'){stop(id);return ''}
   if(action==='hold'){
     if(!os.fixtures[id])return 'Start the heater first'
     os.paused[id]=!os.paused[id];return ''
   }
   if(kind==='tea'&&['150','250'].includes(action)){
     if(os.fixtures.tea)return 'Wait for the pour to finish'
     os.teaMl=Number(action);return ''
   }
   if(kind==='tap'&&['cold','mix','warm'].includes(action)){
     os.mix[id]=action
     if(os.fixtures[id])return ''
   }
   if(os.fixtures[id]){
     if(kind==='toilet'||kind==='tea')return 'Cycle in progress'
     if(action==='heat'||action==='release'||os.paused[id])os.paused[id]=false
     else if(action==='set')os.fixtures[id]=duration.oven
     else stop(id)
     return ''
   }
   if(wet.test(id)){
     if(!os.supply||os.water<.3)return 'Restore the potable supply'
     if(kind==='toilet'){
       if(os.cassette>29.7+1e-8)return 'Exchange the toilet cassette'
     }else if(os.waste>149.7&&kind!=='tea')return 'Restore water recovery'
   }
   os.rinse[id]=action==='rinse'
   os.fixtures[id]=os.rinse[id]?1:duration[kind]
   os.paused[id]=action==='set'
   running.add(id)
   return ''
 }
 function service(id){
   const f=circuits.get(id)
   if(!f)return 'Unknown service point'
   if(os.isolated[id]){delete os.isolated[id];return ''}
   if(f.gate&&active(gates[f.gate]))return 'Stow or close '+gates[f.gate].title+' before isolation'
   if(f.kind==='dock'&&(s.eva?.locked||active(gates.station)))return 'Clear the collar first'
   if(f.kind==='gear'&&s.landed)return 'Unload the landing gear first'
   if(f.kind==='rod'&&os.plants[plantBySocket[f.id]])return 'Stop converter '+plantBySocket[f.id]+' first'
   if(['torch','intake','purge'].includes(f.kind)&&drive.run)return 'Shut down engines before isolation'
   if(['thermal','cool','vent'].includes(f.kind)&&os.loops[f.id.at(-1)]&&os.area<=900)return 'Keep one cooling loop available'
   os.isolated[id]=true
   return ''
 }
 function change(command){
   const [id,value]=command.split(':')
   if(Object.hasOwn(os.fixtures,id))return appliance(id,value)
   switch(id){
     case 'cassette':
       if([...running].some(id=>id.startsWith('toilet')))return 'Wait for flushing to finish'
       os.cassette=0;break
     case 'ack':os.trip='';break
     case 'engine':
       if(s.environment==='warp')return 'Leave warp before shutdown'
       if(s.eva?.locked&&!drive.run)return 'Finish the EVA cycle first'
       if(!os.units)return 'Restore converter power first'
       if(!drive.run&&(os.driveLock||!os.beds))return os.driveLock||'Restore a bed feed'
       drive.run=!drive.run;drive.setting=0;break
     case 'thrust':{
       const setting=Number(value)
       if(!throttle.includes(setting))return 'Invalid governor setting'
       const reason=setting&&inhibit()
       if(reason)return reason
       drive.setting=setting;break
     }
     case 'shore':
       if(!s.landed||s.landing)return 'Land on Caldera 09 first'
       if(!['fuelP','fuelS'].every(k=>gates[k].open&&s.pose[k]===1))return 'Connect both water and carbon lines first'
       os.propellant=ship.prop;os.water=600;os.waste=os.cassette=0
       break
     case 'reload':{
       if(!plants.includes(value))return 'Unknown converter'
       const key=socketByPlant[value]
       if(!s.landed||s.landing||!gates[key].open||s.pose[key]!==1)return 'Open the cartridge door at berth'
       if(os.plants[value])return 'Stop converter '+value+' before replacing the cartridge'
       os.cartridges[value]=ship.rods/4
       os.rods=plants.reduce((sum,id)=>sum+os.cartridges[id],0)
       break
     }
     case 'plant':
       if(!plants.includes(value))return 'Unknown converter'
       if(os.plants[value]&&os.capacity<=450)return 'Retain one converter for essential loads'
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
       os.jobs[value]=os.jobs[value]?0:30;break
     case 'service':return service(value)
     case 'air':case 'supply':case 'recovery':os[id]=!os[id];break
     default:return 'Unknown control'
   }
   return ''
 }
 let elapsed=0
 function command(action){
   let reason
   if(action.startsWith('bridge:')){
     const [,id,dir]=action.split(':')
     reason=bridgeCommand(s,change,sys,flight,id,Number(dir))
   }else reason=change(action)
   if(!reason){distribution();hotel(0);supervise(0)}
   return reason
 }
 function tick(dt){
   if(!dt){supervise(0);return}
   elapsed+=dt
   while(elapsed>=.1-1e-9){
     elapsed-=.1;os.time+=.1
     hotel(.1);supervise(.1)
   }
 }
 distribution();supervise(0)
 return {os,command,tick,permitted,inhibit}
}
