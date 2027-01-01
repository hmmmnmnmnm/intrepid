import assert from 'node:assert/strict'
import test from 'node:test'
import {createGame,step,saveGame,loadGame} from '../core.mjs'
import {byId,dist} from '../math.mjs'
import {rating} from '../power.mjs'
import {controls} from '../helm.mjs'

// No repositioning, result overrides, fast travel or synthesized discoveries.
// The field reader supplies its accepted interactions. The native integration
// run separately walks the sites, including the path back to the ship.
test('complete the five-tap survey with trade, flight guidance, saves and no shots',()=>{
  let s=createGame('campaign',610)
  let maxFrame=0
  const phases=new Set(), seen=new Set()
  function update(input={}){
    const events=step(s,1/60,input)
    phases.add(s.mission.phase)
    for(const e of events)seen.add(e.type)
    assert.notEqual(s.mission.result,'lost',s.mission.phase)
    if(++maxFrame%350===0||events.some(e=>e.type==='checkpoint')){
      assert.ok(s.entities.every(e=>!e.hostile))
      assert.equal(s.stats.missiles,0)
      check()
    }
  }
  function check(){
    const json=saveGame(s)
    s=loadGame(json)
    assert.equal(saveGame(s),json)
  }
  function wait(until,seconds,input){
    for(let i=0;i<seconds*60&&!until();i++)update(input)
    assert.ok(until(),[s.place,s.target,s.mission.phase,s.mission.hint,s.approach.phase,s.scoop.hint].join(' / '))
  }
  const doIt=(type,attrs={})=>update({actions:[{type,...attrs}]})
  const main=()=>controls(s)[0]?.[0]
  function fly(id){
    if(s.target!==id)doIt('select',{id})
    assert.equal(s.target,id)
    if(!s.flight.assist)doIt('assist')
    wait(()=>s.flight.speed<1&&dist(s.flight.p,byId(s,id).p)<byId(s,id).r+245,100)
  }
  function approach(type){
    doIt(type)
    assert.ok(s.approach.active,type+' / '+s.approach.hint)
    if(!s.approach.guided)doIt('assist')
    check()
    wait(()=>!s.approach.active,80)
    check()
  }
  function jump(place){
    assert.equal(s.mission.jumpTo,place)
    fly('gate')
    assert.equal(main(),'jump')
    doIt('jump')
    assert.ok(s.nav.jumping)
    check()
    wait(()=>!s.nav.jumping,12)
    assert.equal(s.place,place)
  }
  function survey(place,ids){
    jump(place)
    fly('site')
    assert.equal(main(),'land')
    approach('land')
    assert.equal(main(),'disembark')
    doIt('disembark')
    doIt('takeoff')
    doIt('view',{view:'cockpit'})
    doIt('jump')
    assert.ok(s.voyage.outside&&s.landed&&s.view==='walk')
    for(const id of ids){
      doIt('inspect',{id})
      assert.ok(s.evidence.found[id],id)
      check()
    }
    doIt('board')
    assert.equal(main(),'launch')
    approach('launch')
    assert.ok(!s.voyage.outside&&!s.landed)
  }
  function scan(id){
    fly(id)
    wait(()=>byId(s,id).scanned,12,{scan:true})
    check()
  }
  assert.equal(main(),'takeoff')
  doIt('takeoff')
  doIt('skirmish')
  update({fire:true})
  assert.ok(!s.entities.some(e=>e.hostile)&&!s.combat.bolts.length)
  fly('station')
  assert.equal(main(),'dock')
  approach('dock')
  assert.equal(main(),'market')
  doIt('buy',{id:'cell'})
  doIt('buy',{id:'filters',qty:6})
  doIt('haul')
  assert.ok(s.trade.cell&&s.trade.contract)
  check()
  approach('undock')
  jump('jovian')
  fly('stream')
  assert.equal(main(),'scoop')
  const fuel=s.power.propellant
  doIt('scoop')
  doIt('assist')
  wait(()=>s.scoop.progress>.15,12)
  check()
  doIt('jump')
  assert.ok(!s.nav.jumping)
  wait(()=>!s.scoop.active,50)
  assert.ok(s.scoop.complete&&s.power.propellant>fuel&&s.power.propellant<=rating.propellant)
  fly('station')
  approach('dock')
  doIt('sell',{id:'filters',qty:6})
  assert.equal(s.trade.deliveries,1)
  assert.ok(s.trade.profit>0)
  doIt('haul')
  approach('undock')
  survey('rocky',['mast','fossil','resonator'])
  survey('moon',['airlock','lab','quarters','recorder'])
  jump('rings')
  scan('relay')
  scan('wreck')
  assert.equal(s.damage.breach,true)
  doIt('isolate')
  doIt('repair')
  wait(()=>!s.damage.breach,68)
  fly('pod')
  assert.equal(main(),'interact')
  doIt('interact')
  assert.equal(s.stats.rescued,1)
  jump('earth')
  fly('station')
  approach('dock')
  assert.equal(s.mission.result,'won')
  assert.equal(s.stats.kills,0)
  assert.equal(s.stats.jumps,5)
  assert.equal(s.trade.deliveries,2)
  assert.equal(Object.keys(s.evidence.found).length,7)
  assert.ok(phases.size>=23,[...phases].join(' / '))
  assert.ok(seen.has('checkpoint')&&seen.has('board'))
})
