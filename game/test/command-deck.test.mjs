import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,step} from '../core.mjs'
import {readings,createCommandDeck} from '../command-deck.mjs'
import {rating} from '../power.mjs'
import {targetOf} from '../math.mjs'

const lift=()=>{
  const s=createGame()
  step(s,1/60,{actions:[{type:'takeoff'}]})
  return s
}

test('a cold bridge reads the active tanks, locks and sealed cargo separately',()=>{
  const s=createGame()
  s.time=3678.5
  s.trade.contract={qty:2}
  s.trade.cargo.optics=3
  const before=structuredClone(s)
  const r=readings(s)
  assert.equal(r.state,'Landed')
  assert.equal(r.course,'Pad 09')
  assert.equal(r.value,'Locked')
  assert.equal(r.clock,'01:01:18')
  assert.equal(Math.round(r.fuel*100),72)
  assert.equal(r.watts,s.power.draw)
  assert.deepEqual(r.manifest,{freight:3,sealed:2,free:3})
  assert.deepEqual(before,s)
})

test('closing is the signed radial speed relative to a moving contact',()=>{
  const s=lift(),contact=targetOf(s)
  contact.p=[100,0,-240]
  contact.v=[0,1,-13]
  s.flight.v=[0,200,-26]
  assert.equal(readings(s).value,'260 M')
  assert.equal(readings(s).closing,12)
  s.flight.v=[0,0,0]
  assert.equal(readings(s).closing,-12)
  contact.dead=true
  assert.equal(readings(s).value,'No fix')
  assert.equal(readings(s).closing,0)
})

test('docking, landing, scooping and superluminal passage give the pilot distinct telemetry',()=>{
  const s=lift()
  Object.assign(s.approach,{active:true,guided:true,surface:false,clearance:27})
  assert.equal(readings(s).unit,'Clearance')
  assert.equal(readings(s).value,'27 M')
  s.approach.surface=true
  assert.equal(readings(s).unit,'Altitude')
  s.approach.active=false
  Object.assign(s.scoop,{active:true,guided:true,pressure:23.51,open:.48,speed:212})
  let r=readings(s)
  assert.equal(r.value,'23.5 kPa')
  assert.equal(r.speed,212)
  assert.equal(r.thrust,.48)
  assert.equal(r.state,'Guided')
  s.scoop.active=false
  Object.assign(s.nav,{jumping:true,destination:'moon',progress:.61})
  r=readings(s)
  assert.equal(r.course,'Nacre')
  assert.equal(r.speed,rating.fieldC)
  assert.equal(r.value,'61%')
  s.nav.jumping=false
  s.voyage.docked=true
  assert.equal(readings(s).state,'Moored')
  assert.equal(readings(s).speed,0)
})

test('console shares surfaces, sleeps out of sight and restores the original sampler on shutdown',()=>{
  const s=lift(),still={anisotropy:8},mat={name:'lcd.console4.001',map:still}
  const mesh={isMesh:true,material:mat}
  let paints=0,released=0
  const ctx=new Proxy({}, {get:(o,k)=>o[k]||(()=>{})})
  class CanvasTexture{
    set needsUpdate(v){if(v)paints++}
    dispose(){released++}
  }
  const T={CanvasTexture,Raycaster:class{},Vector2:class{}}
  const doc={createElement:()=>({getContext:()=>ctx})}
  const deck=createCommandDeck(T,{traverse(f){f(mesh);f(mesh)}},doc,(_,source)=>assert.equal(source,still))
  deck.update(s,false)
  assert.equal(mat.map,still)
  deck.update(s,true)
  s.time+=.08
  deck.update(s,true)
  assert.equal(paints,1)
  s.time+=.24
  deck.update(s,true)
  assert.equal(paints,2)
  deck.update(s,false)
  s.time+=20
  deck.update(s,false)
  assert.equal(paints,2)
  assert.equal(deck.pick({},0,0),undefined)
  deck.update(s,true)
  assert.equal(paints,3)
  deck.dispose()
  assert.equal(released,1)
  assert.equal(mat.map,still)
})

test('the engineering monitor reads the live pressure and weld, then returns avionics to the stock face',()=>{
  const s=lift(),still={anisotropy:2},mat={name:'lcd.10',map:still}
  const texts=[],ctx=new Proxy({fillText:t=>texts.push(t)}, {get:(o,k)=>o[k]||(()=>{})})
  class CanvasTexture{dispose(){}}
  const T={CanvasTexture,Raycaster:class{},Vector2:class{}}
  const doc={createElement:()=>({getContext:()=>ctx})}
  const deck=createCommandDeck(T,{traverse(f){f({isMesh:true,material:mat})}},doc,()=>{})
  Object.assign(s.damage,{breach:true,pressure:.73})
  deck.update(s,true)
  assert.equal(mat.map,still)
  deck.update(s,false,true)
  assert.ok(mat.map instanceof CanvasTexture)
  assert.ok(texts.includes('73')&&texts.includes('BREACH'))
  s.time+=1
  Object.assign(s.damage,{manual:true,repair:.62})
  deck.update(s,false,true)
  assert.ok(texts.includes('LOCAL WELD')&&texts.includes('62%')&&texts.includes('TEST SEAL'))
  deck.update(s,false)
  assert.equal(mat.map,still)
  Object.assign(s.damage,{breach:false,pressure:1,manual:false,repair:0})
  deck.update(s,false,true)
  assert.ok(texts.includes('SEALED'))
  deck.dispose()
  assert.equal(mat.map,still)
})

test('helm is bow-relative, keeps aft fixes off the horizon and has no false polar heading',()=>{
  const s=lift(),m=targetOf(s)
  s.flight.q=[0,0,0,1]
  s.flight.p=[0,0,0]
  m.p=[55,11,-200]
  let r=readings(s)
  assert.equal(r.heading,0)
  assert.ok(r.director.x>0&&r.director.y<0)
  assert.ok(r.contacts.at(-1).selected&&r.contacts.at(-1).x>0&&r.contacts.at(-1).y<0)
  m.p=[0,0,70]
  assert.deepEqual(readings(s).director,{aft:true})
  const a=Math.PI/12
  s.flight.q=[0,0,-Math.sin(a),Math.cos(a)]
  assert.ok(Math.abs(readings(s).bank-30)<1e-6)
  s.flight.q=[0,-Math.SQRT1_2,0,Math.SQRT1_2]
  assert.ok(Math.abs(readings(s).heading-90)<1e-6)
  s.flight.q=[Math.SQRT1_2,0,0,Math.SQRT1_2]
  r=readings(s)
  assert.ok(Math.abs(r.pitch-90)<1e-6)
  assert.equal(r.heading,null)
  assert.equal(readings(s,true).pitch,0)
  s.flight.v=[0,45.4,0]
  assert.equal(readings(s).speed,45.4)
})

test('capture, scoop and jump suppress stale flight contacts and agree with the directors',()=>{
  const s=lift(),m=targetOf(s)
  const station=s.entities.find(e=>e.id!==m.id)
  Object.assign(s.approach,{id:station.id,active:true,guided:false,phase:'settle',
    closing:-.9,clearance:13.3,tolerance:2,offset:[2,1]})
  let r=readings(s)
  assert.equal(r.course,station.name.split(' · ')[0])
  assert.deepEqual(r.offset,[1,-.5])
  assert.equal(r.closing,-.9)
  assert.ok(r.auto&&!r.director&&!r.contacts)
  s.approach.active=false
  Object.assign(s.scoop,{active:true,altitude:1300,targetAltitude:1329,x:44,targetX:0,
    pitch:Math.PI/6,bank:-Math.PI/4,flow:2500,pressure:55})
  r=readings(s)
  assert.deepEqual(r.offset,[-1,-1])
  assert.ok(Math.abs(r.bank+45)<1e-6&&Math.abs(r.pitch-30)<1e-6)
  assert.equal(r.phase,'High')
  assert.ok(!r.contacts)
  s.scoop.active=false
  Object.assign(s.nav,{jumping:true,destination:'earth',progress:.72})
  r=readings(s)
  assert.equal(r.course,'Earth')
  assert.ok(!r.director&&!r.contacts&&!r.offset&&r.heading===null)
})

test('operations separates dispatched power from the breaker limits and shows the clamp',()=>{
  const s=createGame(),r=readings(s)
  assert.equal(r.routed,850)
  assert.equal(r.watts,40)
  Object.assign(s.power,{draw:140,drive:0,jump:100,returnDrive:360})
  assert.equal(readings(s).routed,590)
  Object.assign(s.damage,{breach:true,repair:.49,pressure:.74})
  assert.equal(readings(s).seal,'AIR LOSS')
  s.damage.repair=.5
  assert.equal(readings(s).seal,'ISOLATED')
  assert.ok(readings(s).breach)
})

test('a paused alarm repaints the bus and overhead without waking unrelated glass',()=>{
  const s=createGame(), context=new Proxy({createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{})})
  const maps=['console0','console3','console4','overhead','console1','limits','9','panorama'].map(key=>({name:'lcd.'+key,map:{}}))
  const stills=maps.map(m=>m.map)
  const T={CanvasTexture:class{version=0;set needsUpdate(v){if(v)this.version++}dispose(){}},Raycaster:class{},Vector2:class{}}
  const doc={createElement:()=>({getContext:()=>context})}
  const deck=createCommandDeck(T,{traverse(f){f({isMesh:true,material:maps})}},doc,()=>{})
  const rev=()=>maps.map(m=>m.map.version??0)
  deck.update(s,true)
  assert.deepEqual(rev(),[1,1,1,1,1,0,0,0])
  s.time=.204
  deck.update(s,true)
  assert.equal(rev()[3],1)
  assert.equal(rev()[1],1)
  s.damage.breach=true
  deck.update(s,true)
  assert.deepEqual(rev().slice(0,2),[1,2])
  assert.equal(rev()[3],2)
  s.damage.isolated=true
  deck.update(s,true)
  assert.equal(rev()[3],3)
  assert.equal(rev()[4],1)
  s.mission.jumpTo='moon'
  deck.update(s,true)
  assert.equal(rev()[4],2)
  deck.update(s,false)
  assert.ok(maps.every((m,i)=>m.map===stills[i]))
  deck.dispose()
})

test('a moored plot sleeps between manifest changes, including trades at the same clock time',()=>{
  const s=createGame(),mat={name:'lcd.console4',map:{}}
  const c=new Proxy({}, {get:(o,k)=>o[k]||(()=>{})})
  const T={CanvasTexture:class{version=0;set needsUpdate(v){if(v)this.version++}dispose(){}},Raycaster:class{},Vector2:class{}}
  const doc={createElement:()=>({getContext:()=>c})}
  const deck=createCommandDeck(T,{traverse(f){f({isMesh:true,material:mat})}},doc,()=>{})
  deck.update(s,true)
  s.time+=3
  deck.update(s,true)
  assert.equal(mat.map.version,1)
  s.trade.cargo.optics=2
  deck.update(s,true)
  assert.equal(mat.map.version,2)
  s.trade.cargo.optics=0
  s.trade.contract={qty:2}
  deck.update(s,true)
  assert.equal(mat.map.version,3)
  deck.dispose()
})

test('the hand chart distinguishes a preview from an assigned destination and an active crossing',()=>{
  const s=createGame()
  s.mission.jumpTo=''
  s.nav.destination='earth'
  assert.deepEqual(readings(s).leg,{from:'CALDERA',to:'',crossing:false,linked:true})
  s.mission.jumpTo='jovian'
  assert.equal(readings(s).leg.to,'PELAGOS')
  s.view='walk'
  assert.equal(readings(s).leg.linked,false)
  s.mode='sandbox'
  assert.equal(readings(s).leg.to,'')
  s.nav.jumping=true
  assert.deepEqual(readings(s).leg,{from:'CALDERA',to:'EARTH',crossing:true,linked:false})
  s.place='earth'
  s.nav.jumping=false
  assert.equal(readings(s).leg.from,'EARTH')
  assert.equal(readings(s).leg.to,'')
})
