import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {systems} from './systems.js'
import {doorFocus} from './door-focus.js'

test('nearby control frames both leaves from the approach side, including after opening',()=>{
 const scene=new T.Scene()
 const leaf=()=>({tags:{gate:'crossing'},obj:new T.Mesh(new T.BoxGeometry(.5,2,.1))})
 const parts=[leaf(),leaf()]
 parts[0].obj.position.x=-.25
 parts[1].obj.position.x=.25
 const frame=doorFocus(scene,parts,{crossing:{kind:'door'}})
 const [mark]=scene.children
 frame('crossing',{z:2})
 assert(mark.visible&&mark.position.z>.05)
 assert.deepEqual(mark.scale.toArray(),[1,2,1])
 parts[0].obj.position.x=-1
 frame('crossing',{z:-2})
 assert(mark.position.z<-.05)
 assert.equal(mark.position.x,0)
 frame('',{})
 assert(!mark.visible)
})

test('a worker can select any facing door without stepping into the crossing',()=>{
 const state={mode:'walk',zone:'deck',position:[0,0,50.94],pose:{}}
 const sys=systems(state)
 sys.configure('earth',true)
 for(const [heading,door] of [[90,'plantS'],[-90,'plantP'],[180,'splitFore']]){
   state.heading=heading
   assert.equal(sys.focus(),door)
 }
 state.position=[0,0,61.12]
 assert.equal(sys.focus(),'liftIn')
 state.heading=0
 assert.equal(sys.focus(),'splitAft')
})
