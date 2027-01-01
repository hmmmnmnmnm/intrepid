import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,loadGame,saveGame,step} from '../core.mjs'
import {byId} from '../math.mjs'
import {fileAboard,findAboard} from '../shipboard.mjs'
import {sensors,squared,fixOf,leads,isLife,duct,crawl,route,limit,checkSignal,leadSignal,
  skyCount,fieldLead,tallyNote,tickSignals} from '../whispers.mjs'
import {serviceFour,handleFour,tickFour,fourNotes,recoveredFee} from '../four.mjs'

function aboard(seed=7){
  const s=createGame('campaign',seed)
  Object.assign(s,{view:'walk',room:'avionics'})
  return s
}
function cable(s){
  const d=duct(s)
  return d.stops.slice(1).flatMap((stop,i)=>route(d,d.stops[i],stop))
}

test('all address fixes are unique, every monitor has one live feed and every conduit has enough tether',()=>{
  const nodes=new Set(),paths=new Set(),patients=new Set()
  for(const seed of [...Array(114).keys(),0xffffffff]){
    const s={seed},goal=fixOf(s)
    const choices=Array.from({length:24},(_,i)=>i)
    assert.deepEqual(choices.filter(i=>sensors.every(p=>squared(i,p)===squared(goal,p))),[goal])
    assert.equal(leads(s).filter(isLife).length,1)
    const live=leads(s).findIndex(isLife)
    assert.ok(checkSignal(s,'breath',live)&&!checkSignal(s,'breath',(live+1)%3))
    const d=duct(s),path=cable(s)
    assert.ok(path.length<limit&&checkSignal(s,'thread',path))
    assert.deepEqual(crawl(d,path).visited.filter(i=>d.stops.includes(i)),d.stops)
    assert.ok(!checkSignal(s,'thread',path.slice(0,-1)))
    assert.ok(!checkSignal(s,'thread',['turn',...path]))
    assert.ok(!checkSignal(s,'thread',Array(limit+1).fill('up')))
    assert.ok(!checkSignal(s,'bearing',String(goal)))
    nodes.add(goal)
    paths.add(path.join())
    patients.add(live)
  }
  assert.deepEqual([nodes.size,paths.size,patients.size],[19,4,3])
})

test('arrival, survey cell and telescope do not triple count the same sky. Aboard checks require the correct station',()=>{
  const s=aboard(),r=s.voyage.records
  assert.equal(leadSignal(s),undefined)
  r['orbit-scope']=r.buoy=true
  s.trade.cell=true
  assert.equal(skyCount(s),1)
  assert.equal(findAboard(s).id,'bearing')
  for(const [owner,field,blocked,clear] of [[s,'view','cockpit','walk'],[s.damage,'breach',true,false],
    [s.voyage,'outside',true,false],[s,'room','bridge','avionics']]){
    owner[field]=blocked
    fileAboard(s,'bearing',fixOf(s))
    assert.ok(!r.bearing)
    owner[field]=clear
  }
  fileAboard(s,'bearing',0)
  assert.ok(!r.bearing)
  fileAboard(s,'bearing',fixOf(s))
  assert.ok(r.bearing&&!leadSignal(s))
  assert.match(fieldLead(s),/another sky/)
  s.scoop.complete=true
  tickSignals(s)
  s.scoop.complete=false
  r['jovian-scope']=true
  assert.equal(skyCount(s),2)
  assert.equal(leadSignal(s).id,'breath')
  assert.equal(s.events.filter(e=>e.type==='inspect').length,1)
  s.evidence.nacre=r.fourLog=true
  assert.equal(skyCount(s),3)
})

for(const [reply,petition] of [['listened','tallySealed'],['knocked','tallyPublic']]){
  test('a real station has to hear '+reply+' and a later one receives '+petition,()=>{
    let s=aboard()
    Object.assign(s.voyage.records,{tern:true,'orbit-scope':true,'jovian-scope':true})
    for(const [id,answer] of [['bearing',fixOf(s)],['breath',leads(s).findIndex(isLife)],['thread',cable(s)],['contact',reply]]){
      const next=leadSignal(s)
      assert.equal(next.id,id)
      s.room=next.room
      fileAboard(s,id,answer)
      fileAboard(s,id,answer)
      assert.equal(s.events.filter(e=>e.type==='inspect').length,1)
      s=loadGame(saveGame(s))
    }
    const r=s.voyage.records
    assert.ok(r[reply])
    assert.equal(leadSignal(s),undefined)
    s.events=[{type:'dock'}] // Travelling back to the pad also emits dock.
    tickSignals(s)
    assert.ok(!r.secondWatch)
    s.voyage.docked=true
    tickSignals(s)
    tickSignals(s)
    assert.ok(r.secondWatch)
    assert.match(fieldLead(s),reply==='knocked'?/empty ship/:/inside of my skin/)
    assert.equal(s.events.filter(e=>e.type==='seam').length,1)
    assert.equal(leadSignal(s),undefined)
    s.mode='sandbox'
    s.room='port robot bay'
    assert.equal(findAboard(s).id,'tally')
    fileAboard(s,'tally',true)
    assert.ok(!r.tallySealed&&!r.tallyPublic)
    s.events=[]
    fileAboard(s,'tally',petition)
    tickSignals(s)
    assert.ok(r[petition]&&!r.tallyHeard&&!leadSignal(s))
    s.events=[{type:'dock'}]
    tickSignals(s)
    tickSignals(s)
    assert.ok(r.tallyHeard)
    assert.match(tallyNote(r),petition==='tallyPublic'?/register of persons/:/brooch/)
    assert.equal(s.events.filter(e=>e.type==='log').length,1)
  })
}

test('invalid flight records cannot invent a contact, a second disposition, a prior expedition or an award',()=>{
  const s=aboard()
  for(const records of [{breath:true},{thread:true},{directive14:true},{ternCore:true},{secondWatch:true},
    {tallyHeard:true},{tallyPublic:true},{bearing:true,breath:true,thread:true,knocked:true,listened:true},
    {fourWatch:true},{fourReceipt:true},{fourLog:true,fourHome:true,fourWatch:true}]){
    s.voyage.records=records
    assert.throws(()=>saveGame(s),/ship memory|storm recorder/)
  }
  for(const [records,seed] of [[{},5],[{tern:true},-1],[{tern:true},2**32]]){
    Object.assign(s.voyage,{records,signalSeed:seed})
    assert.throws(()=>saveGame(s),/signal seed/)
  }
})

for(const [order,outcome] of [['recoverFour','fourHome'],['watchFour','fourWatch']]){
  test('Nacre, '+order+' requires a close match. Resolve once at a later port, never on the pad',()=>{
    let s=createGame('sandbox')
    const travel=place=>step(s,1/60,{actions:[{type:'travel',place}]})
    travel('moon')
    const e=byId(s,'four'),cash=s.trade.credits
    assert.match(fourNotes(s),/two years ago/)
    s.target='four'
    e.scanned=true
    s.events=[{type:'scan',target:'four'}]
    tickFour(s)
    assert.ok(s.voyage.records.fourLog&&!serviceFour(s,e))
    s.flight.p=e.p.slice()
    s.flight.p[2]+=270
    s.flight.v=e.v.slice()
    s.flight.v[2]+=25
    handleFour(s,order)
    assert.ok(!s.voyage.records[outcome])
    s.flight.v=e.v.slice()
    assert.ok(serviceFour(s,e))
    step(s,1/60,{actions:[{type:order},{type:order==='watchFour'?'recoverFour':'watchFour'}]})
    assert.equal(s.target,'')
    assert.ok(s.voyage.records[outcome])
    assert.equal(s.survey.probes,6)
    s=loadGame(saveGame(s))
    travel('berth')
    assert.ok(!s.voyage.records.fourReceipt)
    travel('moon')
    const returned=byId(s,'four')
    assert.ok(returned.scanned&&!serviceFour(s,returned))
    assert.equal(returned.dead,outcome==='fourHome')
    assert.equal(s.trade.credits,cash)
    travel('orbit')
    const station=byId(s,'station')
    s.flight.p=station.p.slice()
    s.flight.p[2]+=station.r+220
    step(s,1/60,{actions:[{type:'dock'},{type:'assist'}]})
    for(let n=0;n<3000&&!s.voyage.docked;n++)step(s,1/60)
    assert.ok(s.voyage.docked)
    tickFour(s) // No second settlement if the dock event is delivered again.
    assert.equal(s.trade.credits,cash+(outcome==='fourHome'?recoveredFee:0))
    assert.ok(loadGame(saveGame(s)).voyage.records.fourReceipt)
    assert.match(fourNotes(s),outcome==='fourHome'?/260 cr/:/handprint/)
  })
}
