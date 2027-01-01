import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,loadGame,saveGame,step} from '../core.mjs'
import {rating,orders} from '../power.mjs'
import {controls,helmHint} from '../helm.mjs'
import {hold,tradeQuote,tickTrade,PORTS} from '../trade.mjs'
import {tenderQuote,lot,reserve,pumpPrices} from '../fuel.mjs'

function port(place='orbit'){
  const s=createGame('sandbox',7)
  step(s,1/60,{actions:[{type:'travel',place}]})
  // Begin at the approach marker. Let the actual collar establish its
  // reference frame so the saved ship can cast off again after a reload.
  const e=s.entities.find(e=>e.id==='station')
  s.flight.p=[e.p[0],e.p[1],e.p[2]+e.r+200]
  s.target=e.id
  step(s,1/60,{actions:[{type:'dock'}]})
  if(!s.approach.guided)step(s,1/60,{actions:[{type:'assist'}]})
  for(let i=0;i<3600&&!s.voyage.docked;i++)step(s)
  assert.ok(s.voyage.docked,place)
  return s
}

const run=(s,...orders)=>tickTrade(s,1/60,{actions:orders.map(type=>({type}))})
const quote=(s,type)=>tradeQuote(s,{type})

test('every fuel pier protects the opening load and settles real pump prices without minting credits',()=>{
  assert.deepEqual(Object.keys(pumpPrices).sort(),Object.keys(PORTS).sort())
  for(const place of Object.keys(PORTS)){
    const s=port(place),t=s.trade,p=s.power,bank=t.credits,kg=p.propellant
    assert.ok(kg>=reserve && kg<reserve+lot)
    const market=pumpPrices[place]
    assert.ok(market.ask>market.bid)
    run(s,'sellFuel')
    assert.equal(t.credits,bank)
    assert.equal(p.propellant,kg)
    assert.match(t.receipt.text,/reserve/)
    run(s,'buyFuel')
    assert.equal(p.propellant,kg+lot)
    assert.equal(t.credits,bank-market.ask)
    assert.equal(quote(s,'sellFuel').price,market.bid)
    run(s,'sellFuel','sellFuel')
    assert.equal(p.propellant,kg)
    assert.equal(t.credits,bank-market.ask+market.bid)
    assert.equal(t.profit,t.credits-bank)
    assert.equal(t.sold,0)
    assert.equal(hold(t).free,8)
  }
})

test('certified surplus at Lantern sells separately from the APC bay, bonded freight and port receipt',()=>{
  const s=port('deep')
  s.power.propellant=reserve+lot*3-1
  run(s,'haul')
  const load=structuredClone(s.trade.contract)
  assert.ok(load)
  run(s,'sellFuel','sellFuel','sellFuel')
  assert.equal(s.trade.credits,900+84*2)
  assert.equal(s.power.propellant,reserve+lot-1)
  assert.deepEqual(s.trade.contract,load)
  assert.equal(hold(s.trade).sealed,2)
  const restored=loadGame(saveGame(s))
  assert.equal(restored.power.propellant,s.power.propellant)
  assert.equal(restored.trade.profit,168)
  assert.equal(restored.trade.credits,1068)
  assert.deepEqual(restored.trade.contract,load)
})

test('last partial fill is metered to the actual tank, and repeated pump orders recheck funds',()=>{
  const s=port('jovian')
  s.power.propellant=rating.propellant-25_000
  assert.equal(quote(s,'buyFuel').price,31)
  s.trade.credits=30
  run(s,'buyFuel')
  assert.equal(s.power.propellant,rating.propellant-25_000)
  assert.equal(s.trade.credits,30)
  s.trade.credits=32
  run(s,'buyFuel','buyFuel')
  assert.equal(s.trade.credits,1)
  assert.equal(s.power.propellant,rating.propellant)
  const t=port()
  t.trade.credits=100
  const before=t.power.propellant
  run(t,'buyFuel','buyFuel')
  assert.equal(t.trade.credits,14)
  assert.equal(t.power.propellant,before+lot)
  assert.ok(tradeQuote(t,{type:'buyFuel',qty:4}).reason)
})

test('fuel is available at a live counter, never remotely from a notice, closed pier or passing ship',()=>{
  const s=port(),kg=s.power.propellant
  s.voyage.outside=true
  s.view='walk'
  s.shore={near:'notice'}
  run(s,'buyFuel')
  assert.equal(s.power.propellant,kg)
  s.shore.near='exchange'
  step(s,1/60,{actions:[{type:'buyFuel'}]})
  assert.equal(s.power.propellant,kg+lot)
  s.voyage.docked=false
  run(s,'buyFuel')
  assert.equal(s.power.propellant,kg+lot)
  s.voyage.docked=true
  s.mission.result='won'
  run(s,'buyFuel')
  assert.equal(s.power.propellant,kg+lot)
})

test('reactor service retains a live power order and does not sell fresh rods twice',()=>{
  const s=port()
  Object.assign(s.power,orders.survey,{diamond:2*rating.rod-1})
  run(s,'replaceRods','replaceRods')
  assert.equal(s.power.drive,orders.survey.drive)
  assert.equal(s.power.diamond,2*rating.rod)
  assert.equal(s.trade.credits,840)
  assert.equal(s.trade.profit,0)
})

test('empty tanks and cold plants can recover even on an empty credit line, once',()=>{
  for(const credits of [0,11,900]){
    const s=createGame()
    step(s,1/60,{actions:[{type:'takeoff'}]})
    s.trade.credits=credits
    s.power.propellant=s.power.diamond=0
    step(s)
    assert.equal(s.power.drive,0)
    assert.equal(controls(s)[0][0],'tender')
    assert.match(helmHint(s),/tender/)
    const input={actions:[{type:'tender'},{type:'tender'}]}
    const events=step(s,1/60,input)
    assert.equal(events.filter(e=>e.speaker?.includes('Relief tender')).length,1)
    assert.equal(s.trade.credits,Math.max(0,credits-90))
    assert.equal(s.power.propellant,120000)
    assert.equal(s.power.diamond,1.04)
    assert.equal(s.power.drive,orders.balanced.drive)
    assert.equal(tenderQuote(s),undefined)
    assert.notEqual(controls(s)[0][0],'tender')
    const resumed=loadGame(saveGame(s))
    step(resumed,1/60,{throttle:1})
    assert.ok(resumed.flight.speed>0)
    assert.ok(resumed.power.propellant<s.power.propellant)
  }
})

test('a relief call never overwrites the other tank, interrupts a transfer or pays out credits',()=>{
  const s=port()
  assert.equal(tenderQuote(s),undefined)
  s.power.propellant=0
  for(const key of ['approach','scoop']){
    s[key].active=true
    assert.equal(tenderQuote(s),undefined)
    s[key].active=false
  }
  s.nav.jumping=true
  run(s,'tender')
  s.nav.jumping=false
  s.view='walk'
  run(s,'tender')
  assert.equal(s.power.propellant,0)
  s.view='cockpit'
  const before=s.power.diamond
  run(s,'tender','sellFuel')
  assert.equal(s.power.diamond,before)
  assert.equal(s.power.propellant,120_000)
  assert.equal(s.trade.credits,810)
  s.power.diamond=.02
  run(s,'tender')
  assert.equal(s.power.propellant,120_000)
  assert.equal(s.power.diamond,1.04)
})
