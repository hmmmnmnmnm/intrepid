import test from 'node:test'
import assert from 'node:assert/strict'
import {byId} from '../math.mjs'
import {createGame,saveGame,loadGame,step} from '../core.mjs'
import {newBasin,advance,carryReport,score} from '../tern.mjs'
import {canHear,caseFor,docketNote,earned,hear,hearingFee,validHearing} from '../court.mjs'

function papers(seed,flags={}){
  return {seed,voyage:{records:{tern:true,...flags}}}
}
function order(s,...types){
  return step(s,1/60,{actions:types.map(type=>typeof type==='string'?{type}:type)})
}
function berth(s,place){
  order(s,{type:'travel',place})
  s.flight.p=byId(s,'station').p.slice()
  s.flight.p[2]+=410
  order(s,'dock','assist')
  const events=[]
  for(let n=0;n<2400&&!s.voyage.docked;n++)events.push(...order(s))
  assert.ok(s.voyage.docked)
  return events
}
function captain(){
  const q=newBasin(3)
  for(const id of 'lin ada launch west camp writ fan writLaw hoist return file'.split(' ')){
    if(q.report)advance(q,'continue')
    assert.ok(advance(q,id))
    if(q.pending)advance(q,'stand')
  }
  const s=createGame('sandbox',3)
  s.charter=true
  assert.ok(carryReport(q,s))
  assert.ok(s.voyage.records.ternWrit)
  assert.equal(earned(s.voyage.records),score(q).pp)
  return s
}
const enter=(s,id)=>order(s,{type:'argue',id})

test('there is no hearing at the pad, outside, before Tern, or after a signed settlement',()=>{
  const s=createGame('sandbox')
  berth(s,'orbit')
  assert.ok(!canHear(s))
  enter(s,'forensics')
  assert.equal(s.voyage.hearing,undefined)
  const g=captain()
  enter(g,'forensics')
  assert.equal(g.voyage.hearing,undefined)
  const events=berth(g,'orbit')
  assert.ok(canHear(g))
  assert.equal(events.filter(e=>e.speaker==='Clerk Zhou').length,1)
  order(g,'disembark')
  assert.ok(!canHear(g))
  enter(g,'forensics')
  assert.equal(g.voyage.hearing,undefined)
  order(g,'board')
  assert.ok(canHear(g))
  enter(g,'law')
  assert.equal(g.voyage.hearing,undefined)
  enter(g,'both')
  assert.equal(caseFor(g).points,0)
  assert.match(caseFor(g).options[0].name,/expired writ/)
  assert.equal(caseFor(g).options[0].modifier,13)
})

test('Lin can learn one specialisation for two points. Both require four points',()=>{
  const s=papers(4)
  assert.equal(caseFor(s,['both']),undefined)
  const h=caseFor(s,['forensics','waiver','office'])
  const other=caseFor(s,['inquest','waiver','office'])
  assert.equal(h.options.find(o=>o.id==='cable').modifier,other.options.find(o=>o.id==='cable').modifier+2)
  assert.equal(other.options[0].modifier,h.options[0].modifier+2)
  assert.equal(h.points,0)
  assert.equal(h.ship,2)
  const v=caseFor(s,['forensics','waiver','pier'])
  assert.equal(v.rival,2)
  assert.match(v.rounds.at(-1).text,/no faster-than-light radio/)
  const withLog=papers(4,{ternLog:true})
  const b=caseFor(withLog,['forensics','waiver','office'])
  assert.equal(b.options[2].modifier,h.options[2].modifier+3)
})

test('voiceprints help the ship on the stand, unspent leads help Lin open, neither can be spent twice',()=>{
  const blank=papers(7),proof=papers(7,{ternVoice:true,ternLead:true})
  const move=(s,path,id)=>caseFor(s,path).options.find(o=>o.id===id).modifier
  const path=['forensics','waiver','office']
  assert.equal(move(proof,['forensics'],'law')-move(blank,['forensics'],'law'),2)
  assert.equal(move(proof,path,'flight')-move(blank,path,'flight'),2)
  assert.equal(move(proof,path,'patient'),move(blank,path,'patient'))
  assert.ok(!caseFor(proof,[...path,'flight']).options.some(o=>o.id==='flight'))
})

test('pre-revision testimony keeps its marks while new cases use revised Effect rules',()=>{
  const s={...papers(28),mission:{result:'playing'},place:'orbit',events:[]}
  s.voyage.docked=true
  hear(s,'forensics')
  hear(s,'law')
  assert.equal(s.voyage.hearing.version,2)
  assert.equal(caseFor(s).rounds[0].points,1)
  delete s.voyage.hearing.version
  assert.equal(caseFor(s).rounds[0].points,2)
  hear(s,'office')
  assert.equal(s.voyage.hearing.version,1)
  assert.equal(caseFor(s).rounds[0].points,2)
  s.voyage.hearing.version='2'
  assert.equal(validHearing(s),false)
})

test('opposing motions end by the seventh exchange. Every ruling offers a settlement and a sealed packet',()=>{
  const results=new Set()
  for(let seed=0;seed<384;seed++){
    const s=papers(seed)
    const path=[seed&1?'inquest':'forensics',seed&2?'waiver':'law',seed&4?'office':'pier']
    let h=caseFor(s,path)
    while(!h.closed){
      assert.ok(h.options.length>0&&h.rounds.length<7)
      const op=h.options[seed%h.options.length]
      assert.ok(!h.used.has(op.id))
      path.push(op.id)
      h=caseFor(s,path)
    }
    assert.notEqual(h.ship===4,h.rival===4)
    assert.deepEqual(h.options.map(o=>o.id),['cash','carry'])
    assert.equal(hearingFee(h,true)-hearingFee(h,false),120)
    assert.equal(caseFor(s,[...path,'cash','carry']),undefined)
    results.add(h.won)
  }
  assert.equal(results.size,2)
})

for(const seal of ['cash','carry']){
  test('a restored docket pays once · '+seal,()=>{
    let s=captain()
    berth(s,'orbit')
    const funds=s.trade.credits,cargo=structuredClone(s.trade.cargo)
    const file=id=>{
      enter(s,id)
      const h=caseFor(s)
      s=loadGame(saveGame(s))
      assert.deepEqual(caseFor(s),h)
    }
    for(const id of ['inquest','law','office'])file(id)
    while(!caseFor(s).closed)file(caseFor(s).options[0].id)
    const h=caseFor(s),fee=hearingFee(h,seal==='carry')
    file(seal)
    assert.equal(s.trade.credits,funds+(seal==='carry'?0:fee))
    assert.deepEqual(s.trade.cargo,cargo)
    const signed=structuredClone(s.voyage.hearing)
    hear(s,'cash')
    assert.deepEqual(s.voyage.hearing,signed)
    order(s,{type:'travel',place:'berth'})
    berth(s,'orbit')
    assert.ok(!s.voyage.hearing.received)
    berth(s,'jovian')
    assert.equal(s.trade.credits,funds+fee)
    assert.equal(s.voyage.hearing.received,seal==='carry'?'jovian':undefined)
    if(seal==='carry')assert.match(docketNote(s),/eleven minutes earlier/)
    s=loadGame(saveGame(s))
    berth(s,'earth')
    assert.equal(s.trade.credits,funds+fee)
    assert.deepEqual(s.trade.cargo,cargo)
  })
}

test('the recorder rejects invented exhibits, repeated testimony and receipts without a real handover',()=>{
  const s=captain()
  for(const history of [[],['constructor'],['law'],['inquest','cash'],['forensics','waiver','office','flight','flight']]){
    s.voyage.hearing={history}
    assert.ok(!validHearing(s))
    assert.throws(()=>saveGame(s),/salvage hearing/)
  }
  const history=['forensics','waiver','office']
  while(!caseFor(s,history).closed)history.push(caseFor(s,history).options[0].id)
  history.push('carry')
  for(const [origin,received] of [['orbit','orbit'],['moon','earth'],['orbit','berth'],[['orbit'],'earth'],['deep',['earth']],[undefined,'orbit']]){
    s.voyage.hearing={history,origin,received}
    assert.ok(!validHearing(s))
  }
})
