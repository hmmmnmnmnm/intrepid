import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reading} from './instruments.js'
import {readOrder,applyPosture} from './orders.js'
import {systems} from './systems.js'
import {flightControls} from '../control/flight.js'
import spec from './ship.json' with {type:'json'}

test('helm, relief and navigation follow the flight axes independently of where the crew look',()=>{
  const state={seat:{id:'pilot'},heading:2.5,environment:'moon'}
  const flight=flightControls(state)
  const level=reading('pilot',state)
  assert.equal(level.heading,0)
  flight.update(.3,new Set(['KeyD','KeyW','KeyE']),0,0)
  const helm=reading('pilot',state)
  assert.deepEqual(helm,{...state.instruments,environment:'moon'})
  assert(helm.heading>0&&helm.pitch>0&&helm.bank>0)
  assert.deepEqual(reading('RELIEF HELM',state),helm)
  assert.deepEqual(reading('navigation',state),{environment:'moon',heading:helm.heading})
  flight.reset()
  assert.deepEqual(reading('pilot',state),level)
  assert.equal(reading('FEED 1',state),null)
})

test('the two watches distinguish the order from actual equipment travel',()=>{
  const state={order:readOrder(),pose:{},mode:'orbit'}
  const sys=systems(state)
  sys.configure('earth')
  assert.deepEqual(reading('captain',state).pickets,[0,0])
  assert.equal(reading('captain',state).station,'solo')
  applyPosture(state,sys,'intercept')
  state.order.heat=65
  assert.deepEqual(reading('systems',state),{load:'full',heat:65})
  assert.equal(reading('captain',state).station,'trail')
  assert.deepEqual(reading('operations',state).covers,[0,0,0])
  assert.equal(reading('operations',state).battery,0)
  sys.tick(2.199)
  assert.deepEqual(reading('operations',state).covers,[99,0,0])
  sys.tick(3)
  assert.deepEqual(reading('operations',state).covers,[100,0,0])
  assert.equal(reading('operations',state).battery,100)
  assert.deepEqual(reading('operations',state),reading('captain',state))
  assert.equal(reading('operations',state).open,12)
  assert.deepEqual(reading('sensor',state).pickets,[100,100])
  assert.deepEqual(reading('captain',state).pickets,[100,100])
})

test('dock inspection face, camera and feed remain forward of the port strike drawer',()=>{
  const station=id=>spec.hull.find(row=>row.id===id)
  const s=station('dock').accessPoint[2]
  const view=spec.access.find(row=>row.id===station('dock').station)
  assert.equal(s,65.85)
  assert.equal(view.eye[2],s)
  assert.equal(view.target[2],s)
  assert.equal(spec.conduits.find(c=>c.id==='dock').path[0][2],s)
  assert(station('strikeP').accessPoint[2]-s>.795)
})

test('repair and signals desks follow independent door and picket strokes',()=>{
  const state={order:{station:'port'},pose:{picketP:1,picketS:.46,splitFore:0,splitAft:.998}}
  assert.deepEqual(reading('DC DISPATCH',state),{seals:[0,99]})
  assert.deepEqual(reading('SIGNALS',state),{station:'port',pickets:[100,46]})
})

test('all six plant displays use the same load order and heat study as engineering',()=>{
  const state={order:{load:'full',heat:95}}
  for(const id of ['FP','FS','AP','AS','HP','HS'])assert.deepEqual(reading(id,state),reading('systems',state))
})
