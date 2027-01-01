import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene} from 'three'
import {createEva} from './eva.js'
import {mountTether} from './eva-visual.js'
import {createSCS} from './scs.js'
import {systems} from './systems.js'
import {route} from './views.js'
import spec from './ship.json' with {type:'json'}

function setup(){
 const s={mode:'walk',zone:'deck',position:[0,0,0],pose:{}}
 const camera=new PerspectiveCamera(),sys=systems(s),eva=createEva(s,sys,camera)
 const scs=createSCS(s,[]),scene=new Scene(),line=mountTether(scene,camera,s)
 camera.rotation.order='YXZ'
 sys.configure('earth',true)
 function visit(id){
   const view=route(id)
   camera.position.fromArray(view.eye)
   camera.lookAt(...view.target)
   s.position=camera.position.toArray()
   s.zone=view.zone||'deck'
 }
 function step(seconds,held=[]){
   const keys=new Set(held)
   for(let i=0;i<Math.round(seconds*60);i++){
     eva.update(1/60,keys,[0,0])
     s.position=camera.position.toArray()
     sys.tick(1/60)
     scs.tick(1/60)
     line()
     assert.equal(scene.children[0].visible,s.eva.exterior)
     if(s.eva.exterior){
       assert(s.eva.distance<=28+1e-9)
       if(camera.position.y>=spec.bounds[0][1]){
         assert(Math.hypot(camera.position.x,camera.position.z-spec.collar.s)<.01)
       }
     }
   }
 }
 return {s,sys,scs,eva,visit,step,e:s.eva,g:sys.g,act:eva.command}
}

test('Every tagged suit is local to the assigned rack',()=>{
 const {e,eva,act,visit}=setup()
 const tags=Object.values(spec.groups).filter(t=>t.suit)
 assert.equal(tags.length,10)
 for(const {suit} of tags){
   visit(suit<=6?'suits':suit<=8?'reliefBerths':'raft')
   assert(eva.atRack())
   assert.equal(act('suit',suit),'')
   assert.equal(e.suit,suit)
   assert.equal(act('suit'),'')
   assert.equal(e.suit,0)
 }
 visit('suits')
 assert(act('suit',9))
 assert.equal(act('suit'),'')
 assert.equal(e.suit,6)
 visit('transferLock')
 assert(act('suit'))
 assert.equal(e.suit,6)
})

test('A bare, accelerating, moored or unsafe ship cannot cycle the plug',()=>{
 const {s,sys,scs,act,visit,step,e}=setup()
 visit('transferLock')
 assert(act('vent'))
 assert(!sys.request('dock'))
 visit('suits')
 assert.equal(act('suit'),'')
 assert(act('vent'))
 visit('transferLock')
 for(const env of ['warp','atmosphere','jovian','rocky','berth','dock']){
   sys.configure(env,true)
   assert(act('vent'),env)
 }
 sys.configure('moon',true)
 assert.equal(scs.command('thrust:1'),'')
 assert(act('vent'))
 assert.equal(scs.command('thrust:0'),'')
 assert.equal(scs.command('service:svcdock'),'')
 assert(act('vent'))
 visit('svcdock')
 assert.equal(scs.command('service:svcdock'),'')
 visit('transferLock')
 assert(sys.request('battery'))
 assert(act('vent'))
 sys.request('battery',false)
 s.position[2]=spec.collar.s
 assert(act('vent'))
 visit('transferLock')
 assert.equal(act('vent'),'')
 assert(scs.command('thrust:1'))
 assert(scs.command('service:svcdock'))
 assert(scs.permitted('warp'))
 step(1)
 assert(e.pressure<101&&e.pressure>0)
 assert.equal(act('fill'),'')
 step(2)
 assert(!e.locked)
 assert.equal(e.pressure,101)
})

test('Seal, vent, open, jump, manoeuvre, retrieve and refill on the real door controller',()=>{
 const {s,sys,e,act,visit,step,g}=setup()
 visit('suits')
 assert.equal(act('suit',4),'')
 visit('transferLock')
 const stand=s.position
 for(const k of ['dockIn','liftAft'])assert(sys.request(k))
 step(1.5)
 assert.equal(act('vent'),'')
 step(.5)
 assert.equal(e.phase,'sealing')
 assert.equal(e.pressure,101)
 assert(act('hatch'))
 step(2)
 assert.equal(g.dockIn.progress,0)
 assert.equal(g.liftAft.progress,0)
 assert.equal(e.phase,'venting')
 assert(!sys.request('dock'))
 step(3.5)
 assert.equal(e.pressure,0)
 assert.equal(act('hatch'),'')
 assert(act('fill'))
 step(3)
 assert(g.dock.progress>0&&g.dock.progress<1)
 assert(act('jump'))
 step(3)
 assert.equal(s.pose.dock,1)
 assert.equal(act('jump'),'')
 step(1)
 assert(!sys.request('dock',false))
 step(3)
 assert.equal(e.phase,'outside')
 assert(e.exterior&&e.distance>10)
 const x=s.position[0]
 step(2,['KeyD'])
 assert(s.position[0]>x+1)
 for(const key of ['KeyE','KeyW','KeyQ','KeyA']){
   step(6,[key,'ShiftLeft'])
   assert(s.position[1]<spec.bounds[0][1]-1)
 }
 for(const k of ['dock','dockIn','liftAft','battery'])assert(!sys.request(k))
 for(const key of ['fill','hatch','suit','jump'])assert(act(key))
 assert.equal(act('return'),'')
 step(4.2)
 assert.equal(e.phase,'vacuum')
 assert.deepEqual(s.position,stand)
 assert.equal(act('hatch'),'')
 assert(act('fill'))
 step(4.2)
 assert.equal(s.pose.dock,0)
 assert.equal(act('fill'),'')
 step(2)
 assert(!sys.request('dockIn'))
 step(2.1)
 assert.equal(e.pressure,101)
 assert.equal(e.phase,'idle')
 assert(!e.exterior&&!e.locked)
 assert(sys.request('dockIn'))
 assert.equal(e.suit,4)
})
