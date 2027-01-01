import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame, step, saveGame, loadGame} from '../core.mjs'
import {watchLead, watchNotes, findAboard, specimen, fileAboard} from '../shipboard.mjs'
import {helmHint, controls} from '../helm.mjs'

function onWatch(seed,mode='campaign'){
  const s=createGame(mode,seed)
  s.trade.cell=true
  s.view='walk'
  s.room='lounge'
  return s
}

const enter=(s,id,answer)=>step(s,1/60,{actions:[{type:'fileAboard',id,answer}]})
const serial=p=>p.illustration.match(/fill="#f8bd67">(\d+)</)[1]

test('the fourth order only surfaces after the cell is aboard and cannot override a pressure alarm',()=>{
  const s=onWatch(41)
  s.trade.cell=false
  assert.equal(watchLead(s),undefined)
  enter(s,'ticket')
  assert.ok(!s.voyage.records.ticket)
  s.trade.cell=true
  assert.equal(watchLead(s).room,'lounge')
  for(const patch of [{view:'cockpit'},{view:'chase'},{voyage:{...s.voyage,outside:true}},{damage:{breach:true}},{room:'lab'}]){
    const blocked={...s,...patch}
    assert.equal(findAboard(blocked),undefined)
    assert.equal(specimen(blocked,'ticket'),undefined)
    fileAboard(blocked,'ticket')
    assert.ok(!s.voyage.records.ticket)
  }
  assert.equal(findAboard(s).id,'ticket')
  enter(s,'locker')
  assert.ok(!s.voyage.records.locker)
})

test('both printed slips survive saves and resolve the lab code once, in order, in either game',()=>{
  const codes=new Set()
  for(const seed of [0,1,8,22,0xffffffff])for(const mode of ['campaign','sandbox']){
    let s=onWatch(seed,mode)
    const old=watchNotes(s)
    const order=serial(specimen(s,'ticket'))
    const ticketEvents=enter(s,'ticket')
    assert.equal(ticketEvents.filter(e=>e.type==='inspect'&&e.id==='ticket').length,1)
    s=loadGame(saveGame(s))
    assert.equal(watchLead(s).room,'bay')
    assert.ok(!enter(s,'ticket').some(e=>e.type==='inspect'))
    s.room='bay'
    const seal=serial(specimen(s,'locker'))
    enter(s,'locker')
    s=loadGame(saveGame(s))
    assert.deepEqual(watchNotes(s),old)
    assert.ok(old[0][2].includes(order)&&old[1][2].includes(seal))
    s.room='lab'
    const reader=specimen(s,'ceramic')
    assert.equal(reader.pattern,order+seal)
    assert.match(reader.pattern,/^\d{4}$/)
    codes.add(reader.pattern)
    for(const wrong of [undefined,'',seal+order,Number(reader.pattern),'0000']){
      enter(s,'ceramic',wrong)
      assert.ok(!s.voyage.records.ceramic)
    }
    const ceramicEvents=enter(s,'ceramic',order+seal)
    assert.equal(s.voyage.records.ceramic,true)
    assert.equal(ceramicEvents.filter(e=>e.type==='inspect'&&e.id==='ceramic').length,1)
    s=loadGame(saveGame(s))
    assert.equal(watchLead(s),undefined)
    assert.ok(!enter(s,'ceramic',order+seal).some(e=>e.type==='inspect'))
    assert.deepEqual(s.evidence.found,{})
  }
  assert.equal(codes.size,5)
})

test('the flight recorder rejects either broken link in the chain of custody',()=>{
  const s=onWatch(7)
  for(const records of [{locker:true},{ticket:true,ceramic:true}]){
    s.voyage.records=records
    assert.throws(()=>saveGame(s),/shipboard record/)
  }
})

test('the helm sends a pilot who has just finished a cache scan back to the assigned jump beacon',()=>{
  const s=createGame('sandbox')
  step(s,1/60,{actions:[{type:'travel',place:'belt'}]})
  s.entities.find(e=>e.id==='cache').scanned=true
  s.target='cache'
  step(s,1/60,{})
  assert.equal(controls(s)[0][0],'objectiveTarget')
  assert.match(helmHint(s),/T selects/)
  step(s,1/60,{actions:[{type:'objectiveTarget'}]})
  assert.equal(s.target,'gate')
  assert.ok(controls(s).some(a=>a[0]==='assist'))
  assert.equal(s.mission.jumpTo,'atmosphere')
})
