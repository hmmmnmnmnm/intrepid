import test from 'node:test'
import assert from 'node:assert/strict'
import {directory,trail,walkingLocation} from './inspection.js'
import {systems,inside,liftRect} from './systems.js'

test('Locator follows the room, including overlapping decks and tube entrances',()=>{
  for(const {id,zone,rect,title,point:[x,z]} of directory){
    if(rect)assert.equal(walkingLocation({zone,position:[x,0,z]}),title,id)
  }
  const place=(zone,x,z,flags)=>walkingLocation({zone,position:[x,0,z],...flags})
  assert.equal(place('deck',0,45),'Bridge')
  assert.equal(place('service',0,45),'Inspection passage')
  assert.equal(place('upper',0,45),'Magazine gangway')
  assert.equal(place('deck',-4.8,45),'Bridge passage')
  assert.equal(place('deck',-14.2,51.9),'Relief bridge')
  assert.equal(place('service',7.74,64),'Jeffries tube')
  assert.equal(place('deck',0,68.6,{inTube:true}),'Docking tube')
  assert.equal(place('car',0,64.2),'Boarding lift')
  assert.equal(place('deck',0,45,{ghost:true}),'Free flight')
})

// Follow the Access directions with the nearby control, starting with all
// doors shut. Pre-opening the route would hide prompts for the wrong door.
for(const returning of [false,true]){
  test('Nearby control opens each Access route '+(returning?'back to':'from')+' a ladder',()=>{
    const state={mode:'walk',pose:{},position:[0,0,0],zone:'deck'}
    const sys=systems(state)
    for(const stop of directory){
      const path=trail(stop).path.slice()
      if(returning)path.reverse()
      function stand(x,z){
        state.position=[x,0,z]
        state.zone=stop.zone==='deck'&&inside(liftRect,x,z)?'car':stop.zone
      }
      stand(...path[0])
      sys.configure('earth',true)
      for(let i=1;i<path.length;i++){
        const [x,z]=path[i-1],[u,t]=path[i]
        state.heading=Math.atan2(u-x,z-t)*180/Math.PI
        const steps=Math.round((Math.abs(x-u)+Math.abs(z-t))*20)
        for(let j=1;j<=steps;j++){
          const a=(Math.round(x*20)+j*Math.sign(u-x))/20
          const b=(Math.round(z*20)+j*Math.sign(t-z))/20
          if(!sys.canWalk(a,b)){
            const gate=sys.focus()
            const where=stop.id+' at '+a+', '+b+' prompted '+gate
            assert.ok(sys.request(gate,true),where)
            sys.tick(sys.g[gate].seconds)
            assert.ok(sys.canWalk(a,b),where)
          }
          stand(a,b)
          sys.tick(.04)
        }
      }
    }
  })
}
