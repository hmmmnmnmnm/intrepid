import {test} from 'node:test'
import assert from 'node:assert/strict'
import {systems} from './systems.js'
import {readOrder} from './orders.js'
import {createSCS} from './scs.js'
import {flightControls} from '../control/flight.js'
import {bridgeControls} from './bridge-layout.js'
import {bridgeField,bridgeFlight,chartPlan,plotScale} from './bridge.js'

function watch(id='pilot'){
 const s={order:readOrder(),environment:'earth',pose:{},mode:'walk',zone:'deck',position:[0,-1.2,48],seat:{id}}
 const sys=systems(s)
 sys.configure('earth')
 const flight=flightControls(s)
 const {os,command,tick}=createSCS(s,[],sys,flight)
 const b=os.bridge
 const press=(key,dir=1)=>command('bridge:'+key+':'+dir)
 function use(key,dir){
   const reason=press(key,dir)
   assert.equal(reason,'',key+' · '+reason)
   sys.tick(0);tick(0)
   const value=bridgeField(s,key.split('.')[0])
   assert.ok(value&&!/NaN|undefined|null/.test(value),key+' · '+value)
   return value
 }
 return {s,b,os,command,press,use,tick,sys,flight}
}

test('each fitted input yields a station reading and every rotary returns to centre',()=>{
 assert.equal(bridgeControls.length,97)
 for(const c of bridgeControls){
   const {s,b,use,press}=watch(c.seat)
   s.order.posture='intercept'
   use(c.id)
   assert.equal(b.serial,1)
   assert.equal(b.last,c.id)
   if(c.kind==='dial'){
     for(const d of [1,1,-1,-1,-1,-1,-1,-1,1,1,1]){
       if(Math.abs(b.dials[c.id]+d)>3)assert.match(press(c.id,d),/End stop/)
       use(c.id,d)
     }
     assert.equal(b.dials[c.id],0)
   }
 }
})

test('throttle, brake, governor and armrest stick share the live plant and flight controller',()=>{
 const {s,b,os,command,press,use,flight}=watch()
 const step=paused=>bridgeFlight(s,flight,.02,new Set(),[0,0],paused)
 use('pilot.port.THROTTLE')
 assert.equal(os.drive.setting,.25)
 assert.ok(os.drive.thrust>0)
 use('pilot.starboard.STICK')
 for(let i=0;i<75;i++)step(false)
 assert.ok(s.instruments.pitch>0)
 assert.equal(b.pulse,null)
 use('pilot.left.HOLD')
 assert.match(press('pilot.right.YAW'),/hold/)
 use('pilot.left.HOLD');use('pilot.right.RCS')
 assert.match(press('pilot.left.BANK'),/RCS/)
 use('pilot.right.RCS')
 use('pilot.starboard.STICK',-2)
 step(true)
 assert.equal(b.pulse,null)
 use('pilot.left.TRIM')
 use('pilot.starboard.TRIM')
 assert.equal(b.dials['pilot.left.TRIM'],0)
 use('pilot.starboard.TRIGGER')
 assert.equal(os.drive.thrust,0)
 assert.equal(command('engine'),'')
 assert.ok(press('pilot.port.THROTTLE'))
 assert.ok(press('pilot.starboard.STICK'))
 assert.equal(os.drive.setting,0)
})

test('command authority, picket isolation, formation and local channel reports persist across seats',()=>{
 const {s,b,use,press,command,sys}=watch('captain')
 use('captain.right.HOLD')
 s.order.crew=8
 assert.match(press('captain.right.RELEASE'),/locked/)
 assert.ok(s.order.hold)
 s.order.crew=10
 s.order.officer='Relief'
 assert.match(press('captain.right.RELEASE'),/locked/)
 use('captain.strip.CONN')
 use('captain.right.RELEASE')
 assert.equal(s.order.hold,false)
 assert.equal(command('service:svcpicketP'),'')
 assert.ok(press('captain.left.WING'))
 assert.equal(sys.g.picketS.open,false)
 assert.equal(command('service:svcpicketP'),'')
 use('captain.left.WING')
 assert.ok(sys.g.picketP.open&&sys.g.picketS.open)
 use('captain.strip.ESCORT')
 assert.equal(s.order.station,'port')
 use('captain.left.RANGE')
 assert.equal(plotScale(s),50)
 use('captain.voice.ALL')
 use('captain.strip.ORDERS')
 use('captain.voice.AUX')
 assert.match(use('captain.strip.NET'),/patrol/)
 use('captain.tactical.ACK')
 assert.match(use('captain.tactical.LOG'),/ACK/)
 assert.match(use('captain.tactical.LOG'),/patrol/)
 assert.equal(b.voice,'AUX')
})

test('navigation plan stays separate from the escort order and uses working armrest rockers',()=>{
 const {s,b,use}=watch('navigation')
 use('navigation.strip.ROUTE')
 use('navigation.port.FWD')
 use('navigation.starboard.AFT')
 assert.deepEqual(chartPlan(b),{station:'trail',scale:50,duration:5})
 assert.equal(s.order.station,'solo')
 use('navigation.strip.FIX')
 assert.equal(chartPlan(b),undefined)
 assert.equal(b.fix.hdg,s.instruments.heading)
})

test('engineering selector changes real bus capacity and respects the last supply interlock',()=>{
 const {os,command,press,use}=watch('systems')
 assert.equal(command('thrust:10'),'')
 use('systems.right.BUS')
 assert.equal(os.plants.FP,false)
 assert.equal(command('plant:FS'),'')
 assert.ok(os.drive.g<8)
 use('systems.right.BUS')
 assert.equal(os.plants.FP,true)
 assert.equal(command('plant:AP'),'')
 assert.equal(command('plant:AS'),'')
 assert.match(press('systems.right.BUS'),/Retain/)
 use('systems.left.POWER',-1)
 use('systems.right.BUS')
 assert.equal(os.loops.P,false)
 assert.ok(command('loop:S'))
})

test('exercise range, relay and isolated tracker circuits affect local and linked reports',()=>{
 const {s,b,command,press,use}=watch('sensor')
 assert.match(press('sensor.strip.LOCK'),/No drill contact/)
 s.order.posture='intercept'
 use('sensor.strip.LOCK')
 assert.ok(b.lock)
 use('sensor.strip.RELAY')
 assert.match(use('operations.strip.TRACK'),/LOCAL ONLY/)
 use('sensor.strip.RELAY')
 assert.match(use('operations.strip.TRACK'),/1.11 km/)
 use('operations.right.TRACK')
 assert.match(use('operations.strip.TRACK'),/OUTSIDE ARC/)
 for(let i=0;i<3;i++)use('sensor.right.FILTER',-1)
 assert.equal(command('service:svctrackForeP'),'')
 assert.equal(command('service:svctrackForeS'),'')
 assert.match(use('sensor.strip.SCAN'),/NO SIGNAL/)
 assert.match(use('captain.strip.TRACKS'),/NO SIGNAL/)
})
