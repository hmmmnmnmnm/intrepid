import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {systems} from './systems.js'
import {createEva} from './eva.js'
import {createSCS} from './scs.js'
import {route} from './views.js'

function setup(env,open=[]){
 const s={mode:'walk',zone:'deck',pose:{},position:[0,-1.24,61.8]}
 const camera=new PerspectiveCamera(),sys=systems(s),eva=createEva(s,sys,camera)
 createSCS(s,[],sys)
 sys.configure(env,true,open)
 function stand(zone,z){
   s.zone=zone;s.position=[0,-1.24,z]
   camera.position.fromArray(s.position);sys.tick(0)
 }
 function run(t){
   for(let i=0;i<Math.round(t*20);i++){
     eva.update(.05,new Set(),[0,0])
     sys.tick(.05)
   }
 }
 return {s,sys,eva,stand,run,g:sys.g}
}

test('An inner door cannot order a lift return across an occupied threshold',()=>{
 for(const id of ['liftIn','liftAft'])for(const [zone,z] of [['car',63.18],['apron',62.78],['deck',66.42]]){
   const {sys,g,stand,run}=setup('berth',['lift'])
   stand(zone,z)
   assert.equal(sys.request('lift',false),false)
   assert.ok(g[id].blocked,id+' must explain the return hold')
   assert.equal(sys.request(id,true),false)
   run(13)
   assert.equal(g.lift.progress,1)
   assert.equal(g[id].progress,0)
   stand('car',64.2)
   assert.ok(sys.request(id,true))
   run(9)
   assert.equal(g[id].progress,0)
   run(4)
   assert.equal(g.lift.progress,0)
   assert.equal(g[id].progress,1)
 }
})

test('Pending lift and docking cycles can be actively cancelled without clearing an obstruction',()=>{
 for(const id of ['lift','dock'])for(const cancel of [true,false]){
   const lift=id==='lift'
   const {sys,g,stand,run}=setup(lift?'berth':'dock',lift?[]:['station'])
   const move=held=>stand(lift?'car':'deck',lift?(held?63.4:64.4):(held?68.9:69.67))
   move(false)
   assert.ok(sys.request(id))
   run(.6);move(true)
   assert.ok(g[id].pending)
   assert.equal(g[id].blocked,'')
   if(cancel){
     assert.ok(sys.request(id))
     assert.equal(g[id].pending,false)
   }else run(1)
   move(false)
   run(12)
   assert.equal(g[id].progress,0)
   assert.ok(sys.request(id))
   run(12)
   assert.equal(g[id].progress,1)
 }
})

test('A stalled inner leaf cannot leave EVA waiting for the immobilised operator to step clear',()=>{
 const {s,sys,eva,stand,run,g}=setup('earth',['liftAft','dockIn'])
 s.position=route('suits').eye
 assert.equal(eva.command('suit'),'')
 stand('deck',67.01)
 assert.ok(sys.request('liftAft',false))
 run(.2)
 stand('deck',66.71)
 run(.1)
 assert.ok(g.liftAft.progress>0&&g.liftAft.progress<1)
 assert.match(eva.command('vent'),/clear|step/i)
 assert.equal(s.eva.locked,false)
 assert.ok(g.dockIn.open)
 stand('deck',67.01)
 assert.equal(eva.command('vent'),'')
 run(6)
 assert.equal(s.eva.phase,'vacuum')
 for(let i=0;i<2;i++){
   assert.equal(eva.command('hatch'),'')
   run(6)
   assert.equal(g.dock.progress,1)
   assert.equal(sys.request('liftAft'),false)
   assert.equal(sys.request('dockIn'),false)
   assert.equal(eva.command('hatch'),'')
   run(5)
   assert.equal(g.dock.progress,0)
 }
 assert.equal(eva.command('fill'),'')
 run(5)
 assert.equal(s.eva.pressure,101)
 assert.equal(s.eva.locked,false)
 assert.ok(sys.request('liftAft'))
 assert.ok(sys.request('dockIn'))
 run(2)
 assert.equal(g.liftAft.progress,1)
 assert.equal(g.dockIn.progress,1)
})
