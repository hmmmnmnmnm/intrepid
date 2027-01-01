import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,step,loadGame,saveGame} from '../core.mjs'
import {fieldWork,reception,readingsAt,ESTUARY,portFile} from '../low-water.mjs'
import {hold} from '../trade.mjs'
import {byId,dist} from '../math.mjs'
import {controls} from '../helm.mjs'

function helm(seed=10){
  let s=createGame('sandbox',seed)
  const send=(type,attrs={})=>step(s,1/60,{actions:[{type,...attrs}]})
  const inspect=id=>send('inspect',{id})
  const resume=()=>{s=loadGame(saveGame(s))}
  function wait(done,frame){
    for(let i=0;i<7200&&!done();i++)step(s,1/60,frame)
    assert.ok(done(),[s.place,s.target,s.approach.phase,s.mission.hint].join(' / '))
  }
  const fly=id=>{
    send('select',{id})
    if(!s.flight.assist)send('assist')
    wait(()=>s.flight.speed<1&&dist(s.flight.p,byId(s,id).p)<byId(s,id).r+245)
  }
  const approach=kind=>{
    send(kind)
    assert.ok(s.approach.active,s.approach.hint)
    if(!s.approach.guided)send('assist')
    wait(()=>!s.approach.active)
    resume()
  }
  const travel=place=>{send('travel',{place});assert.equal(s.place,place)}
  const visit=place=>{
    travel(place)
    fly('station')
    approach('dock')
    send('disembark')
    assert.ok(s.voyage.docked&&s.voyage.outside)
  }
  const recover=()=>{
    travel('belt')
    fly('cache')
    wait(()=>byId(s,'cache').scanned,{scan:true})
    resume()
    assert.ok(s.voyage.records.sounding)
  }
  function field(){
    travel('atmosphere')
    fly('site')
    approach('land')
    inspect('skiff')
    assert.ok(!s.voyage.records.skiff)
    send('disembark')
    for(const id of ['orchard','skiff','hydrophone']){
      inspect(id)
      assert.equal(readingsAt(s,id),true)
      assert.equal(s.evidence.found[id],undefined)
      resume()
    }
    send('board')
    assert.equal(controls(s)[0][0],'launch')
    approach('launch')
  }
  return {get s(){return s},send,inspect,resume,travel,visit,recover,field}
}

test('the two recording halves can be recovered in either order',()=>{
  const a=helm()
  a.recover()
  assert.equal(fieldWork(a.s).sector,'atmosphere')
  assert.equal(a.s.mission.targetId,'gate')
  a.field()
  assert.equal(fieldWork(a.s).choice,true)
  const b=helm(412)
  b.field()
  assert.equal(fieldWork(b.s).sector,'belt')
  b.recover()
  assert.deepEqual(a.s.voyage.records,b.s.voyage.records)
  assert.equal(a.s.mission.jumpTo,'')
  assert.equal(b.s.mission.jumpTo,'')
})

test('publishing takes a deliberate record on the concourse even after an earlier scope visit',()=>{
  const a=helm()
  a.visit('earth')
  const before=a.s.trade.credits
  a.inspect('scope')
  assert.ok(readingsAt(a.s,'scope'))
  a.send('board')
  a.recover()
  a.field()
  a.visit('earth')
  assert.equal(a.s.trade.credits,before)
  assert.equal(readingsAt(a.s,'scope'),false)
  assert.match(reception(a.s).submit,/620/)
  a.inspect('scope')
  a.resume()
  a.inspect('scope')
  assert.equal(a.s.trade.credits,before+620)
  assert.equal(a.s.voyage.records.archive,true)
  assert.ok(fieldWork(a.s).done)
  assert.ok(readingsAt(a.s,'scope'))
  a.send('board')
  a.visit('deep')
  assert.equal(reception(a.s),undefined)
  assert.equal(a.s.trade.credits,before+620)
})

test('a failed sanctuary bid can be retried after trading and consumes exactly one container',()=>{
  const a=helm()
  a.field()
  a.recover()
  a.visit('deep')
  assert.ok(reception(a.s))
  const start=a.s.trade.credits
  a.inspect('scope')
  assert.ok(!a.s.voyage.records.refuge)
  assert.equal(a.s.trade.credits,start)
  a.send('board')
  a.send('buy',{id:'seeds',qty:2})
  assert.equal(a.s.trade.cargo.seeds,2)
  const {credits,cost}=a.s.trade
  const basis=cost.seeds
  a.send('disembark')
  a.resume()
  assert.match(reception(a.s).submit,/1,260/)
  a.inspect('scope')
  a.resume()
  assert.equal(a.s.trade.cargo.seeds,1)
  assert.equal(a.s.trade.cost.seeds,Math.floor(basis/2))
  assert.equal(hold(a.s.trade).free,7)
  assert.equal(a.s.trade.credits,credits+1260)
  assert.ok(a.s.voyage.records.refuge)
  assert.equal(a.s.mission.title,'Independent charter')
  a.inspect('scope')
  assert.equal(a.s.trade.credits,credits+1260)
  a.s.voyage.records.archive=true
  assert.throws(a.resume,/survey record/)
})

test('local notices are separate and a visit outside the charter does not grant rewards',()=>{
  const s=createGame('campaign')
  const stories=new Set()
  for(const place of ['orbit','jovian','earth','deep']){
    s.place=place
    stories.add(portFile(s,'notice',{title:'Freight'}).title)
    assert.equal(reception(s),undefined)
  }
  assert.equal(stories.size,4)
  assert.equal(fieldWork(s),undefined)
  assert.equal(ESTUARY.length,3)
})
