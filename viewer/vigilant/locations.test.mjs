import test from 'node:test'
import assert from 'node:assert/strict'
import {environments} from '../environments.js'
import {allViews,accessById,route} from './views.js'
import {catalog} from './tour.js'
import {outside} from './hardware.js'
import {places,moored,viewLocation,linkLocation,replacementView} from './locations.js'
import {systems} from './systems.js'
import {readOrder,readiness} from './orders.js'

// Expected physical requirements, independent of preset skies and tour groups.
// An Access camera looking at the open gear shares the 'gear' preset, whereas
// fitgear2S looks at the stowed pad and works in flight.
const apron=new Set([
 'apronBow','landed','walkout','ride','transferLine','refuel','carbon',
 'canisters','aftercanisters','forwardport','afterstarboard','gear','apronkeel','lift','liftride',
 'fitfuelP','fitfuelS','fitreactP','fitreactS','fitreact2P','fitreact2S','fitlift',
 'fitgear1P','fitgear1S','fitgear2P','fitgear3P','fitgear3S'
])
const dualUse=new Set(['fitB4S','fitscoopP','fitanchor1P'])
const station=new Set(['approach','transfer','fitanchor2S','fitdock','dock','dockshaft'])
const locations=[...environments.map(e=>e.id),'dock']
const exterior=[...accessById.keys()].map(panel=>outside(panel))

test('Intrepid locations retain their IDs and order, with an additional docking location',()=>{
 assert.equal(locations.length,11)
 assert.deepEqual(places.map(p=>p.id),locations)
 assert.deepEqual(locations.filter(moored),['berth','dock'])
 for(const id of [...apron,...station,...dualUse])assert.equal(route(id).id,id)
})

test('every camera and explicit link keeps the chosen location wherever physically possible',()=>{
 assert.ok(allViews.length>=400)
 assert.ok(exterior.length>0)
 // Include regrouped tour rows and the exterior angles reached from Access.
 const views=[...allViews,...catalog,...exterior]
 const before=structuredClone(views)
 for(const view of views){
   const {id,mode}=view
   const required=apron.has(id)?'berth':station.has(id)?'dock':undefined
   for(const env of locations){
     const label=id+' @ '+env
     const takeoff=mode==='orbit'&&env==='berth'&&!dualUse.has(id)
     const expected=required??(takeoff?'earth':env)
     assert.equal(viewLocation(view,env),expected,'select '+label)
     assert.equal(linkLocation(view,env),expected,'link '+label)
     assert.equal(linkLocation(view,expected),expected,'reload '+label)
     // Location selection must not replay a compatible camera. That would
     // lose a user's orbit angle, walking position, tank or section offset.
     const state=Object.freeze({view,mode,zone:view.zone||'deck'})
     if(env==='berth'&&['car','apron'].includes(state.zone))continue // already there
     const fallback=env==='berth'?'landed':env==='dock'?'dock':'orbit'
     assert.equal(replacementView(state,env),expected===env?undefined:fallback,'location '+label)
   }
 }
 assert.deepEqual(views,before)
})

test('bare links use the preset sky and explicit locations override it, including Earth',()=>{
 for(const [id,sky] of Object.entries({
   ringplane:'rings',moonpass:'moon',debris:'belt',cloudbreak:'atmosphere',
   lowpass:'rocky',orbit:'earth',landed:'berth',dock:'dock',transferLock:'dock',
   fitB4S:'berth',fitscoopP:'berth',fitanchor1P:'berth'
 })){
   const view=route(id)
   for(const env of [undefined,null,'','unknown','constructor','__proto__'])
     assert.equal(linkLocation(view,env),sky,id)
 }
 for(const view of allViews){
   const fallback=view.env||'earth'
   assert.equal(linkLocation(view),fallback,view.id)
   assert.equal(linkLocation(view,'invalid'),fallback,view.id)
   assert.equal(linkLocation(view,fallback),fallback,view.id)
 }
 for(const [env,id] of [['deep','ringplane'],['earth','moonpass'],['dock','collar'],['berth','seatPilot']]){
   const view=route(id)
   assert.equal(viewLocation(view,env),env,id)
   assert.equal(linkLocation(view,env),env,id)
 }
})

test('closed locks, stowed fittings and service panels do not request a station or apron',()=>{
 for(const id of ['transferLock',...dualUse,'fitgear2S','svcgear2S','svcanchor2S']){
   const view=route(id)
   assert.equal(view.id,id)
   for(const env of ['deep','moon','earth','warp','dock']){
     assert.equal(viewLocation(view,env),env,id)
     assert.equal(replacementView({view},env),undefined,id)
   }
 }
 // A walker may have left the bookmarked room for a car, apron or tube.
 for(const occupied of [{zone:'car'},{zone:'apron'},{zone:'deck',inTube:true}]){
   const state={view:route('junction'),...occupied}
   assert.equal(replacementView(state,'moon'),'orbit')
   if(occupied.inTube)assert.equal(replacementView(state,'berth'),'landed')
   else assert.equal(replacementView(state,'dock'),'dock')
 }
})

test('restricted surroundings stow mission equipment without moving comparison cameras to Earth',()=>{
 for(const id of ['escort','alongside']){
   const view=route(id)
   assert.equal(view.formation,true)
   for(const env of ['dock','warp','atmosphere','jovian','rocky']){
     const state={view,mode:view.mode,pose:{},order:readOrder()}
     const sys=systems(state)
     sys.configure(viewLocation(view,env),true,['picketP','forward','battery'])
     assert.equal(state.environment,env,id)
     assert.equal(replacementView(state,env),undefined,id)
     assert.equal(readiness(sys.g).active,false,id)
     assert.equal(sys.request('picketS',true),false,id)
   }
 }
})

test('a compatible location change preserves the pilot, the deck pose and the open interior doors',()=>{
 const view=route('seatPilot')
 const state={view,mode:view.mode,zone:'deck',seat:view.seat,position:view.eye.slice(),pose:{},order:readOrder()}
 const sys=systems(state)
 const door=state.gates.find(g=>g.kind==='door'&&!['liftIn','liftAft','dockIn'].includes(g.id))
 sys.configure('deep',true,[door.id])
 assert.equal(door.open,true)
 for(const env of ['moon','berth','dock','deep']){
   assert.equal(replacementView(state,env),undefined,env)
   sys.configure(env,false,[],{keepMission:true})
   assert.equal(door.open,true,env)
   assert.equal(state.seat,'pilot')
   assert.deepEqual(state.position,view.eye)
   assert.equal(state.landed,env==='berth')
 }
})

test('a location change in a tank section preserves the cut, selected bed and partial deployment',()=>{
 const view=route('tankage')
 assert.equal(view.mode,'cutaway')
 const state={view,mode:view.mode,tank:'B2P',section:.84,pose:{},order:readOrder()}
 const sys=systems(state)
 sys.configure('deep')
 assert.ok(sys.request('picketP',true))
 sys.tick(1)
 const progress=state.pose.picketP
 assert.ok(progress>0&&progress<1)
 assert.equal(replacementView(state,'rings'),undefined)
 sys.configure('rings',false,[],{keepMission:true})
 assert.equal(state.pose.picketP,progress)
 assert.equal(state.section,.84)
 assert.equal(state.tank,'B2P')
})
