import {test} from 'node:test'
import assert from 'node:assert/strict'
import {project} from './endurance.js'

test('independent patrol matches the 76-day order',()=>{
 const p=project({posture:'patrol'})
 assert.equal(p.days,76)
 assert.equal(p.energy,199.2)
 assert.equal(p.left.toFixed(2),'984.93')
 assert.equal(p.diamond.toFixed(3),'9.701')
 assert.equal(p.shiftMN,0)
 assert.ok(p.pass)
 assert.deepEqual(project({posture:'patrol',mixed:true}),p)
})

test('joint ledger accepts both turns with the reinforced feeds and refuses them on continuous thrust',()=>{
 for(const posture of ['escort','screen','intercept']){
   const p=project({posture,cycles:1})
   assert.equal(p.days,90)
   assert.equal(p.left.toFixed(2),'835.91')
   assert.equal(p.diamond.toFixed(3),'9.641')
   assert.equal(p.shiftMN.toFixed(1),'327.2')
   assert.ok(p.pass)
   const mixed=project({posture,cycles:1,mixed:true})
   assert.ok(mixed.left>p.left)
   assert.equal(mixed.shiftMN.toFixed(1),'332.1')
   assert.ok(mixed.pass&&mixed.shiftMN<p.thrustLimit)
   for(const mixed of [true,false]){
     const no=project({posture,cycles:1,mixed,legacy:true})
     assert.ok(!no.pass&&no.shiftMN>no.thrustLimit)
   }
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

import ratings from '../../docs/viewer/vigilant/guide/ratings.js'
import manifest from './ship.json' with {type:'json'}
test('paired 120 s sprint measures Δv, braking, reserve and automatic cutback',()=>{
 const x=ratings.pursuit('r11'),y=ratings.pursuit('intrepid')
 assert.equal(ratings.dry,manifest.refit.fitted)
 assert.equal(ratings.profiles.r11.prop,manifest.refit.propellant)
 assert.equal(ratings.profiles.r11.sprint,manifest.refit.sprintMN)
 assert.equal(x.first,11)
 assert.equal(x.dv.toFixed(3),'12.945')
 assert.equal(y.dv.toFixed(3),'11.427')
 assert.ok(x.stopSeconds>131.99&&x.stopSeconds<132.01&&x.stopLeft>=240)
 assert.ok(x.km>y.km&&x.tonnes<y.tonnes)
 assert.ok(Math.abs(ratings.pursuit('r11',121).dv-x.dv-.0980665)<1e-8)
})
test('after relief, food, heat and diversion limits apply independently',()=>{
 const joint={posture:'escort',survivor:true,cycles:1}
 assert.equal(project(joint).food,46)
 for(const under of [{crew:6},{crew:8},{heat:80},{dash:'fast'},{officer:'Relief'},{hold:true}])assert.equal(project({...joint,...under}).pass,false)
 assert.ok(project({...joint,dash:'slow'}).pass)
 assert.ok(project({...joint,dash:'fast'}).rescue.margin<0)
})

test('isolating the fourth converter takes its rod off the bus and blocks the high-load crossing',()=>{
 const failure={outage:true,load:'full'}
 const p=project({...failure,posture:'escort'})
 assert.equal(p.capacity,1350)
 assert.equal(p.usable,13.26)
 assert.equal(p.spare,-390)
 assert.equal(p.pass,false)
 assert.ok(p.reasons.includes('Restore fourth plant'))
 assert.ok(project({...failure,load:'drive'}).pass)
 assert.equal(project({...failure,load:'drive'}).spare,110)
})
