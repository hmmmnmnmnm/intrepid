import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,loadGame,saveGame,step} from '../core.mjs'
import {activeMail,canCross,circuit,dropAt,handOver,mailNext,mailNotes,validMail,windowSlip} from '../dead-letter.mjs'
import {findAboard, specimen} from '../shipboard.mjs'
import {controls,helmHint} from '../helm.mjs'
import {hold} from '../trade.mjs'
import {byId,dist} from '../math.mjs'

function ship(seed=7){
  let s=createGame('sandbox',seed)
  const order=(type,params={})=>step(s,1/60,{actions:[{type,...params}]})
  const inspect=(id,answer)=>order('inspect',{id,answer})
  const resume=()=>{s=loadGame(saveGame(s))}
  function wait(done,input){
    for(let i=0;i<7200&&!done();i++)step(s,1/60,input)
    assert.ok(done(),[s.place,s.target,s.mission.title,s.mission.hint].join(' '))
  }
  function approach(id){
    order('select',{id})
    if(!s.flight.assist)order('assist')
    wait(()=>s.flight.speed<1&&dist(s.flight.p,byId(s,id).p)<byId(s,id).r+243)
  }
  function scan(){
    order('travel',{place:'rings'})
    approach('wreck')
    wait(()=>byId(s,'wreck').scanned,{scan:true})
  }
  function choose(answer){
    scan()
    order('tether')
    inspect('switchboard')
    inspect('darkroom')
    inspect('post')
    inspect('wire',answer)
    resume()
    order('board')
  }
  function port(place){
    order('travel',{place})
    approach('station')
    order('dock')
    if(!s.approach.guided)order('assist')
    wait(()=>s.voyage.docked)
    resume()
  }
  return {state:()=>s,order,inspect,resume,scan,choose,port}
}

test('a scan, a quiet approach and a safe hull are required for a tether crossing',()=>{
  const {order,state,scan}=ship()
  order('travel',{place:'rings'})
  order('tether')
  assert.ok(!state().voyage.outside)
  scan()
  const s=state()
  assert.ok(canCross(s))
  assert.equal(controls(s)[0][0],'tether')
  assert.match(helmHint(s),/tether/)
  const diverted={...s,target:'pod',flight:{...s.flight,assist:true}}
  assert.ok(controls(diverted).some(([action])=>action==='selectWreck'))
  assert.ok(!controls(diverted).some(([action])=>action==='tether'))
  for(const incompatible of [
    {nav:{jumping:true}},
    {view:'walk'},
    {damage:{breach:true}},
    {flight:{...s.flight,speed:25}},
    {flight:{...s.flight,p:[0,0,0]}},
    {entities:s.entities.map(e=>e.id==='wreck'?{...e,scanned:false}:e)},
    {entities:[...s.entities,{id:'drone',hostile:true,dead:false}]},
    {mode:'campaign',mission:{...s.mission,phase:'relay'}}
  ])assert.equal(canCross({...s,...incompatible}),false)
  order('tether')
  assert.ok(s.voyage.wreck&&s.voyage.outside)
  assert.equal(s.flight.speed,0)
  order('travel',{place:'earth'})
  order('skirmish')
  order('view',{view:'cockpit'})
  assert.equal(s.place,'rings')
  assert.equal(s.view,'walk')
  assert.ok(!s.entities.some(e=>e.hostile))
  order('board')
  assert.equal(s.view,'chase')
  assert.ok(!s.voyage.wreck&&!s.voyage.outside)
})

test('the sorter, two independent records and wire keep their order through reloads',()=>{
  const {state,scan,order,resume,inspect}=ship(0)
  scan()
  order('tether')
  const money=state().trade.credits
  inspect('wire','courier')
  inspect('post')
  inspect('darkroom')
  resume()
  assert.equal(state().voyage.records.wire,undefined)
  assert.equal(state().voyage.records.post,undefined)
  assert.equal(state().voyage.records.darkroom,undefined)
  inspect('switchboard')
  inspect('post')
  inspect('wire','seal')
  assert.equal(state().trade.credits,money)
  order('board')
  resume()
  order('tether')
  inspect('darkroom')
  inspect('wire','forged')
  assert.equal(state().voyage.records.wire,undefined)
  inspect('wire','seal')
  resume()
  inspect('wire','seal')
  inspect('wire','courier')
  assert.equal(state().trade.credits,money+420)
  assert.ok(state().voyage.records.seal)
  assert.equal(mailNext(state().voyage.records),undefined)
  assert.equal(mailNotes(state().voyage.records).length,4)
  assert.equal(state().stats.kills,0)
  assert.ok(!state().voyage.records.courier)
})

test('real port approaches and barter complete a profitable postal circuit without taking over a full hold',()=>{
  const {state,choose,order,resume,inspect,port}=ship(22)
  choose('courier')
  assert.equal(state().mission.jumpTo,'orbit')
  port('orbit')
  assert.equal(dropAt(state()).take,'optics')
  assert.ok(!handOver(state()))
  order('disembark')
  assert.match(windowSlip(state()).text,/lens blanks/)
  inspect('notice')
  assert.equal(mailNext(state().voyage.records).take,'optics')
  order('board')
  order('buy',{id:'optics'})
  order('buy',{id:'tea',qty:7})
  const credit=state().trade.credits, basis=state().trade.cost.optics
  const teaBasis=state().trade.cost.tea
  assert.equal(hold(state().trade).free,0)
  assert.ok(basis>0)
  for(const leg of circuit){
    if(leg.place!=='orbit')port(leg.place)
    assert.equal(dropAt(state()),leg)
    order('disembark')
    assert.match(windowSlip(state()).submit,/Release/)
    const before=state().trade.credits
    inspect('notice')
    resume()
    inspect('notice')
    const s=state()
    assert.equal(s.trade.credits-before,leg.pay)
    assert.equal(hold(s.trade).free,leg.give?0:1)
    assert.ok(!dropAt(s))
    if(leg.give)assert.ok(s.trade.cargo[leg.give])
    order('board')
    resume()
  }
  const s=state()
  assert.equal(s.trade.credits,credit+1440)
  assert.equal(s.trade.sold,0)
  assert.equal(s.trade.cost.tea,teaBasis-Math.round(teaBasis/8))
  assert.equal(s.trade.profit,1440-basis-Math.round(teaBasis/8))
  assert.equal(s.trade.cargo.tea,7)
  assert.ok(s.voyage.records['mail-deep'])
  assert.equal(mailNext(s.voyage.records),undefined)
  assert.equal(mailNotes(s.voyage.records).length,8)
  assert.notEqual(s.mission.title,'Dead Letter')
  s.trade.cell=false
  order('view',{view:'walk'})
  s.room='lounge'
  assert.equal(findAboard(s).id,'galleyKey')
  assert.match(specimen(s,'galleyKey').illustration,/matching brass keys/)
  order('fileAboard',{id:'galleyKey'})
  resume()
  assert.ok(state().voyage.records.galleyKey)
  assert.equal(mailNotes(state().voyage.records).length,9)
  assert.equal(findAboard(state()),undefined)
})

test('Low Water and the postal run can be tracked separately without losing their inventories',()=>{
  const {state,choose,order,resume}=ship()
  choose('courier')
  order('travel',{place:'atmosphere'})
  const r=state().voyage.records
  assert.ok(!activeMail(r))
  assert.equal(state().mission.title,'Low Water')
  order('trackRoute')
  resume()
  assert.equal(state().mission.title,'Dead Letter')
  assert.equal(state().mission.jumpTo,'orbit')
  order('trackRoute')
  resume()
  assert.equal(state().mission.title,'Low Water')
  assert.equal(state().mission.targetId,'site')
  assert.equal(mailNext(state().voyage.records).place,'orbit')
})

test('out of sequence routes, forged awards and trips to a nonexistent wreck cannot be restored',()=>{
  const s=createGame()
  for(const bad of [{galleyKey:true},{switchboard:true},{courier:true},{wire:true,seal:true},{darkroom:true},
    {'mail-earth':true},{sable:true,switchboard:true,post:true,darkroom:true,wire:true,seal:true,courier:true}]){
    assert.ok(!validMail(bad))
    s.voyage.records=bad
    assert.throws(()=>saveGame(s),/postal circuit/)
  }
  s.voyage={...s.voyage,outside:true,wreck:true,records:{sable:true}}
  s.view='walk'
  assert.throws(()=>saveGame(s),/transfer/)
})
