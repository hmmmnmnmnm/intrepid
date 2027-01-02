import {test} from 'node:test'
import assert from 'node:assert/strict'
import {flightControls} from '../control/flight.js'
import {systems} from './systems.js'
import {readOrder,bridgeState} from './orders.js'
import {createSCS} from './scs.js'
import {bridgeFlight} from './bridge.js'
import {restoreConn,watchReading} from './command-watch.js'
import {crewHazard,landingGates} from './safe-passage.js'
import {instrument} from './instruments.js'

function setup(seat='captain'){
 const s={order:readOrder(),environment:'earth',pose:{},mode:'walk',zone:'deck',position:[0,-1.2,48],seat:{id:seat}}
 const sys=systems(s)
 sys.configure('earth')
 const flight=flightControls(s)
 const {os,command,tick}=createSCS(s,[],sys,flight)
 const set=(...actions)=>{
   for(const id of actions){
     const reason=command(id)
     assert.equal(reason,'',id+' · '+reason)
     sys.tick(0);tick(0)
   }
 }
 const advance=(n,keys=[])=>{
   for(let i=0;i<n;i++){
     bridgeFlight(s,flight,.025,new Set(keys),[0,0],false)
     sys.tick(.025);tick(.025)
   }
 }
 return {s,sys,os,d:os.drive,set,command,tick,advance}
}
const more='bridge:captain.thrust.MORE:1',pilot='bridge:pilot.port.THROTTLE:1'


test('Mother catches MORE, the lever and direct detents with an occupied route, including a new party during a burn',()=>{
 const {s,d,set,command,tick,os}=setup()
 const tube={party:{label:'01-P08 · after exit',gate:'northP'}}
 s.passage=tube
 for(const id of [more,pilot,'thrust:10']){
   assert.match(command(id),/Burn held · Tube party/)
   assert.equal(d.thrust,0)
 }
 assert.equal(s.watch.alarm,3)
 set('ack');assert.match(os.alert,/01-P08/)
 assert.match(command('watch:confirm'),/Review/)
 set('watch:override');tick(16)
 assert.match(command('watch:confirm'),/Review/)
 set('watch:override','watch:confirm');assert.equal(d.setting,0)
 set(more);assert.equal(d.g,.25)
 tick(16);assert.equal(d.setting,.25)
 s.climbing={slot:2};tick(.1)
 assert.equal(d.g,0);assert.match(os.trip,/After ladder/)
 set('ack');assert.match(command(more),/After ladder/)
 s.climbing=null
 set('watch:override','watch:confirm','thrust:1','thrust:0')
 assert.match(command('thrust:1'),/Tube party/)
 s.passage.party=null
 set('thrust:5')
 s.os.crew.cargo.phase='send';tick(0)
 assert.match(crewHazard(s),/cargo/);assert.equal(d.g,0)
})
test('override is tied to the party and burn and never defeats EVA, docking, shutdown, heat or feed',()=>{
 for(const [fault,pattern] of [
  [s=>{s.eva={locked:true}},/EVA/],[s=>{s.environment='dock'},/berth/],
  [s=>{s.landed=true},/berth/],[s=>{s.environment='warp'},/warp/],
  [s=>{s.os.heat=96},/cool/],[s=>{s.os.beds=0},/feed/],[s=>{s.os.drive.run=false},/Start/]
 ]){
   const {s,d,set,command}=setup()
   s.climbing={slot:0}
   set('watch:override','watch:confirm')
   fault(s)
   assert.match(command('thrust:10'),pattern)
   assert.equal(d.thrust,0)
 }
 const {s,set,tick,d,command}=setup()
 s.climbing={slot:0};set('watch:override','watch:confirm')
 s.environment='dock';tick(0)
 assert.equal(s.watch.clearance,'')
 s.environment='earth'
 s.climbing={slot:0};set('watch:override','watch:confirm')
 s.climbing=null;tick(0);s.climbing={slot:0}
 assert.match(command(more),/Port ladder/);assert.equal(d.g,0)
})
test('priority survives seat changes. Coast and the port stop are always available. A repeated stop never starts engines',()=>{
 const {s,d,set,command}=setup()
 set(more,more)
 s.seat.id='pilot'
 for(const id of [pilot,'thrust:10'])assert.match(command(id),/priority/)
 assert.equal(d.g,1)
 set('thrust:0',pilot)
 assert.equal(d.g,.25)
 set('stop','stop');assert.equal(d.run,false)
 set('engine');assert.equal(d.setting,0)
})
test('01-P06 cut off before or after handover. Neither bookmarks nor the captain’s CONN switch staff the two chairs',()=>{
 const {s,sys,set,os,command,advance,d}=setup()
 const request=readOrder(new URLSearchParams('officer=Relief'))
 assert.equal(restoreConn(s,request).officer,'Tan')
 const change='bridge:captain.strip.CONN:-1'
 assert.match(command(change),/Park and Adeyemi/)
 for(const gate of landingGates)assert.ok(sys.request(gate,true))
 advance(80)
 set('watch:landing')
 advance(80)
 for(const gate of landingGates){
   assert.equal(s.pose[gate],0)
   assert.equal(sys.request(gate,true),false)
 }
 for(const id of ['watch:park','watch:adeyemi'])assert.match(command(id),/01-P06/)
 assert.match(command('conn:Relief'),/Park/)
 set('watch:landing','watch:park')
 assert.match(command('conn:Relief'),/Adeyemi/)
 set('watch:adeyemi','thrust:1','watch:landing',change)
 assert.equal(d.setting,0)
 assert.equal(s.order.officer,'Relief')
 assert.equal(bridgeState(s.order,s.pose,os).refusal,'DEFENCE ONLY')
 assert.equal(restoreConn(s,readOrder()).officer,'Relief')
 assert.match(command('bridge:captain.right.RELEASE:1'),/locked/)
 assert.match(command('watch:park'),/01-P06/)
 set('watch:landing')
 assert.match(command('watch:adeyemi'),/Hand the conn back/)
 set('conn:Tan','watch:park','watch:adeyemi')
 assert.equal(s.order.hold,true)
 s.order.crew=6
 assert.match(command('watch:park'),/ferry/)
})
test('Relief acts locally and blocks other stations. Steering, navigation, voice, thrust, pressure and battery travel persist',()=>{
 const {s,os,d,set,command,advance}=setup('battleHelm')
 assert.match(command('relief:left'),/transfer/)
 set('relief:park')
 s.seat.id='battleDefence';set('relief:adeyemi')
 s.seat.id='battleHelm'
 set('relief:conn','watch:landing','relief:right')
 advance(45)
 assert.ok(s.instruments.heading>=3&&s.instruments.heading<=4)
 set('relief:up');advance(45);assert.ok(s.instruments.pitch>=3&&s.instruments.pitch<=4)
 set('relief:starboard');advance(45);assert.ok(s.instruments.bank>=3&&s.instruments.bank<=4)
 set('relief:fix','relief:route','relief:voice','relief:more','relief:more')
 assert.equal(d.g,1);assert.equal(os.bridge.voice,'ALL')
 assert.match(watchReading(s).fix,/[34]°/)
 assert.match(watchReading(s).course,/Trail/)
 s.seat.id='battleDefence'
 assert.match(command('relief:more'),/Take Relief helm/)
 set('relief:track','relief:guard')
 advance(220)
 assert.equal(s.pose.battery,1)
 set('relief:report','relief:stow')
 assert.match(os.bridge.record.ALL,/08 · Tracking/)
 for(const key of ['BRG','ALL','AUX','NET'])assert.equal(os.bridge.record[key],os.bridge.record.ALL)
 advance(220);assert.equal(s.pose.battery,0)
 os.sensors=0;set('relief:report')
 assert.match(os.bridge.record.ALL,/08 · No signal · 0\/16 trained/)
 for(const id of ['captain','pilot','navigation','battleDefence']){
   s.seat.id=id
   assert.match(command('thrust:10'),/Park/)
   const before=s.attitude.clone();advance(20,['KeyA'])
   assert.ok(s.attitude.equals(before))
   assert.equal(d.setting,1)
 }
 assert.match(command(more),/Park/)
 assert.match(command(pilot),/Park/)
 set('stop')
 assert.match(command('engine'),/Park/)
 s.seat.id='battleHelm';set('engine')
 s.climbing={slot:1}
 assert.match(command('relief:more'),/Starboard ladder/)
 set('watch:override','watch:confirm','relief:more')
 assert.equal(d.setting,.25)
 set('relief:coast');assert.equal(d.setting,0)
})
test('Bell sees the same planned course and fix as Park and retains a casualty repeater while covering Okoro',()=>{
 const {s,set,command}=setup('pilot')
 const labels=[]
 const ctx=new Proxy({
   fillText(t){labels.push(String(t))},measureText(t){return {width:String(t).length*15}},
   createLinearGradient(){return {addColorStop(){}}}
 },{get:(o,k)=>o[k]??(()=>{})})
 const old=globalThis.document
 globalThis.document={createElement:()=>({getContext:()=>ctx})}
 try{
   s.instruments.heading=249
   set('bridge:navigation.strip.FIX:1','bridge:navigation.strip.ROUTE:1','watch:repair')
   assert.match(command('conn:Okoro'),/unavailable/)
   s.os.bridge.record.AUX='Repair ready'
   const pilot=instrument('pilot','bridge',s)
   const watch=watchReading(s)
   assert.equal(watch.course,'Trail 201° REL')
   assert.equal(watch.fix,'249° / 0 s')
   assert.ok(labels.includes('PLAN  '+watch.course.toUpperCase()+'    FIX  '+watch.fix))
   assert.ok(labels.includes('MEDICAL · OKORO · BELL ON NAV'))
   labels.length=0
   const nav=instrument('navigation','relief',s)
   assert.ok(labels.includes('Repair ready')&&labels.includes('TAKE CONN'))
   const plan=labels.indexOf('PLAN')
   assert.ok(plan>=0)
   assert.deepEqual(labels.slice(plan,plan+4),['PLAN',watch.course.toUpperCase(),'FIX',watch.fix])
   set('watch:casualty');assert.equal(s.watch.repair,false)
   labels.length=0;pilot.updateWatch(s)
   assert.ok(labels.includes('MEDICAL · VARGA · CALL OKORO'))
   const instruments=[pilot,nav,instrument('RELIEF HELM','relief',s),instrument('captain','bridge',s),instrument('sensor','relief',s)]
   s.passage={party:{label:'01-P08'}}
   const active=watchReading(s)
   assert.equal(active.alarm,'HOLD · Tube party · 01-P08')
   const displayed=[]
   for(const tex of instruments){
     labels.length=0
     tex.updateWatch(s)
     assert.equal(labels.filter(t=>t.includes('01-P08')).length,1,tex.name)
     assert.ok(labels.includes(tex===pilot?active.alarm+' · VARGA · CALL OKORO':active.alarm),tex.name)
     if(tex===pilot)assert.ok(labels.includes('CONN  '+active.conn.toUpperCase()))
     displayed.push(...labels)
     const version=tex.version
     labels.length=0
     tex.updateWatch(s);assert.equal(tex.version,version)
     assert.deepEqual(labels,[],tex.name)
     tex.dispose()
   }
   assert.equal(displayed.filter(t=>t.includes('01-P08')).length,5)
   assert.ok(displayed.includes('MORE')&&displayed.includes('TRAIN'))
 }finally{
   if(old===undefined)delete globalThis.document
   else globalThis.document=old
 }
})
