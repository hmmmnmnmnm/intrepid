import {test} from 'node:test'
import assert from 'node:assert/strict'
import {project} from './endurance.js'

test('independent patrol matches the 76-day order',()=>{
 const p=project({posture:'patrol'})
 assert.equal(p.days,76)
 assert.equal(p.energy,199.2)
 assert.equal(p.left.toFixed(2),'917.76')
 assert.equal(p.diamond.toFixed(3),'9.701')
 assert.equal(p.shiftMN,0)
 assert.ok(p.pass)
 assert.deepEqual(project({posture:'patrol',mixed:true}),p)
})

test('joint ledger distinguishes a viable turn from a mixed burn above rated thrust',()=>{
 for(const posture of ['escort','screen','intercept']){
   const p=project({posture,cycles:1})
   assert.equal(p.days,90)
   assert.equal(p.left.toFixed(2),'777.13')
   assert.equal(p.diamond.toFixed(3),'9.641')
   assert.equal(p.shiftMN.toFixed(1),'317.5')
   assert.ok(p.pass)
   const mixed=project({posture,cycles:1,mixed:true})
   assert.ok(mixed.left>p.left)
   assert.ok(mixed.shiftMN>p.thrustLimit)
   assert.equal(mixed.pass,false)
 }
})

test('a planned recharge costs 14.4 TWh once, with no extra time, propellant or instantaneous load',()=>{
 for(const posture of ['patrol','escort']){
   const off=project({posture}),on=project({posture,cycles:1})
   assert.equal((on.energy-off.energy).toFixed(1),'14.4')
   assert.ok(on.rodShare<off.rodShare)
   for(const key of ['days','left','propShare','power','surplus'])assert.equal(off[key],on[key])
 }
})

test('vacuum preview respects the 60 s order and the available fraction of the heat store',()=>{
 const cold=project({load:'full'})
 assert.equal(cold.power,1740)
 assert.equal(cold.spare,60)
 assert.equal(cold.limit,60)
 assert.equal(cold.seconds.toFixed(1),'76.9')
 assert.equal(cold.recovery,0)
 const warm=project({load:'full',heat:50})
 assert.equal(warm.limit,cold.seconds/2)
 assert.equal(warm.recovery.toFixed(1),'25.3')
 assert.equal(project({load:'full',heat:100}).limit,0)
 for(const [load,power] of [['watch',22],['drive',1240],['defence',540]]){
   const p=project({load,heat:30})
   assert.equal(p.power,power)
   assert.equal(p.diamond,cold.diamond)
   assert.equal(p.surplus<0,load==='defence')
   assert.equal(p.seconds===null,load!=='defence')
 }
})
