import {test} from 'node:test'
import assert from 'node:assert/strict'
import {systems} from './systems.js'

test('Concrete below D1 stays clear of overhead door sensors, except the boarding approaches',()=>{
 const s={mode:'walk',zone:'apron',pose:{},position:[0,-7.38,60.66]}
 const sys=systems(s)
 sys.configure('berth',true)
 for(const [id,x,z] of [['splitAft',0,60.66],['workP',-2.4,62.74]]){
   const g=sys.g[id]
   s.zone='apron';s.position=[x,-7.38,z]
   assert.ok(sys.canWalk(x,z))
   assert.ok(sys.request(id,true))
   sys.tick(2)
   assert.equal(sys.occupied(g),false,id+' above the apron')
   assert.ok(sys.request(id,false))
   sys.tick(2)
   assert.equal(g.progress,0)
   assert.ok(sys.request(id,true))
   sys.tick(2)
   s.zone='deck';s.position=[x,-1.24,z]
   assert.ok(sys.occupied(g))
   assert.equal(sys.request(id,false),false)
   s.zone='apron';s.position=[x,-7.38,z]
   sys.tick(21)
   assert.equal(g.progress,0)
 }
 for(const [id,z] of [['liftIn',62.78],['liftAft',66.42]]){
   s.position=[0,-7.38,z]
   assert.ok(sys.occupied(sys.g[id]))
   assert.equal(sys.request('lift',true),false)
 }
})
