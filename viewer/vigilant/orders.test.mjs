import {test} from 'node:test'
import assert from 'node:assert/strict'
import {applyPosture,bridgeState,matches,officerFor,readiness,readOrder,sledStep,stow,writeOrder} from './orders.js'
import {systems} from './systems.js'

function vessel(){
 const state={pose:{},mode:'orbit',order:readOrder()}
 const sys=systems(state)
 sys.configure('earth')
 return {state,sys,g:sys.g}
}

test('postures move the pickets, battery and covers and select the formation and load',()=>{
 const {state,sys,g}=vessel()
 for(const [id,station,load,observers,trained,exposed] of [
   ['escort','starboard','watch',1,false,0],
   ['screen','port','defence',2,true,0],
   ['intercept','trail','full',2,true,12],
   ['patrol','solo','watch',0,false,0]
 ]){
   assert.ok(applyPosture(state,sys,id))
   sys.tick(10)
   assert.deepEqual([state.order.posture,state.order.station,state.order.load],[id,station,load])
   assert.ok(matches(state.order,g))
   assert.equal(state.pose.battery,+trained)
   assert.deepEqual(readiness(g),{observers,exposed,active:id!=='patrol'})
   assert.equal(g.sled.open,false)
 }
})

test('inspection cameras preserve moving equipment and stowage holds the warp lock until complete',()=>{
 const {state,sys,g}=vessel()
 applyPosture(state,sys,'intercept')
 sys.request('aft',true)
 sys.request('strike',true)
 assert.equal(matches(state.order,g),false)
 sys.tick(1)
 const progress=state.pose.picketP
 assert.ok(progress>0&&progress<1)
 sys.configure('earth',true,[],{keepMission:true})
 assert.equal(state.pose.picketP,progress)
 assert.deepEqual(readiness(g),{observers:0,exposed:0,active:true})
 sys.tick(10)
 assert.deepEqual(readiness(g),{observers:2,exposed:132,active:true})
 stow(sys)
 sys.tick(1)
 assert.ok(readiness(g).active)
 sys.tick(10)
 assert.equal(readiness(g).active,false)
})

test('location locks apply to posture, direct commands and imported equipment',()=>{
 for(const env of ['berth','dock','warp','atmosphere','jovian','rocky']){
   const {state,sys,g}=vessel()
   sys.configure(env,true,['picketP','sled','forward','battery'])
   assert.equal(applyPosture(state,sys,'intercept'),false,env)
   assert.equal(sys.request('picketS',true),false,env)
   assert.equal(readiness(g).active,false,env)
   assert.deepEqual(state.order,readOrder())
 }
})

test('Hammerfall requires full withdrawal, recovery, inspection and one recharge',()=>{
 const {state,sys,g}=vessel()
 const step=command=>sledStep(state.order,g.sled,command)
 assert.ok(sys.request('sled',true))
 sys.tick(1)
 step('discharge')
 assert.equal(state.order.spent,false)
 sys.tick(10)
 step('discharge')
 assert.ok(state.order.spent)
 assert.ok(sys.request('sled',false))
 sys.tick(1)
 step('inspect')
 sys.tick(10)
 assert.ok(state.order.check)
 assert.equal(sys.request('sled',true),false)
 step('recharge')
 assert.equal(state.order.cycles,0)
 step('inspect')
 assert.equal(state.order.check,false)
 assert.equal(sys.request('sled',true),false)
 step('recharge')
 step('recharge')
 assert.equal(state.order.cycles,1)
 assert.equal(state.order.spent,false)
 assert.ok(sys.request('sled',true))
})

test('order URL round trip preserves plan, manually selected station and pending checks',()=>{
 const q=new URLSearchParams()
 writeOrder(q,readOrder())
 assert.equal(q.size,0)
 const order={...readOrder(),crew:8,officer:'Relief',used:6,hold:true,isolate:true,dash:'slow',legacy:true,survivor:true,posture:'screen',station:'trail',load:'drive',mixed:true,heat:35,check:true,spent:true,cycles:2}
 writeOrder(q,order)
 assert.deepEqual(readOrder(new URLSearchParams(q.toString())),order)
 assert.deepEqual(readOrder(new URLSearchParams('posture=unknown&load=constructor&station=bad&heat=-5')),readOrder())
 assert.equal(readOrder(new URLSearchParams('heat=48')).heat,50)
})

test('the eight-person watch bill returns command to Tan when the deputy is absent',()=>{
 const full=readOrder(new URLSearchParams('officer=Okoro'))
 assert.equal(full.officer,'Okoro')
 assert.equal(officerFor(8,full.officer),'Tan')
 assert.equal(officerFor(8,'Relief'),'Relief')
 const stale={...full,crew:8}
 const q=new URLSearchParams()
 writeOrder(q,stale)
 assert.equal(q.toString(),'crew=8')
 assert.equal(bridgeState(stale,{}).officer,'Tan')
 assert.deepEqual(readOrder(new URLSearchParams('crew=8&officer=Okoro')),readOrder(q))
})

test('a saved spent sled can be recovered, but a camera cannot deploy it again',()=>{
 const {state,sys,g}=vessel()
 state.order=readOrder(new URLSearchParams('spent=1&check=1'))
 sys.configure('earth',true,['sled'],{restoring:true})
 assert.equal(g.sled.progress,1)
 assert.ok(sys.request('sled',false))
 sys.tick(10)
 sys.configure('earth',true,['sled'],{keepMission:true})
 assert.equal(g.sled.open,false)
 sys.configure('warp',true,['sled'],{restoring:true})
 assert.equal(g.sled.open,false)
 state.order=readOrder()
 sys.configure('earth',true,['sled'])
 assert.ok(state.order.check)
 state.order=readOrder()
 sys.resetMission()
 assert.equal(readiness(g).active,false)
 assert.equal(state.order.check,false)
})
