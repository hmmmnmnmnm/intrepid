import test from 'node:test'
import assert from 'node:assert/strict'
import {CAPACITY, CELL_PRICE, GOODS, PORTS, hold, initTrade, rates, tickTrade, tradePort, tradeQuote} from '../trade.mjs'

const buy = (id, qty = 1) => ({type: 'buy', id, qty})
const sell = (id, qty = 1) => ({type: 'sell', id, qty})
const cell = {type: 'buy', id: 'cell'}
const haul = {type: 'haul'}
const home = {type: 'sellAtHome', enabled: true}
const yard = {type: 'dockRepair'}

function ship(place = 'orbit', mode = 'sandbox') {
  const s = {
    mode, place, voyage: {docked: true, outside: false}, approach: {active: false},
    paused: false, nav: {jumping: false}, events: [], mission: {result: 'playing', stage: 0},
    flight: {p: [42, 3, -800]}, stats: {repairs: 0},
    damage: {hull: 100, shield: 72, drive: 1, pressure: 1, breach: false, hits: []},
  }
  initTrade(s)
  tick(s)
  return s
}

function tick(s, ...actions) {
  s.events = []
  tickTrade(s, 1/60, {actions})
  return s.events
}

function dock(s, place) {
  s.voyage.docked = false
  tick(s)
  s.place = place
  s.voyage.docked = true
  return tick(s)
}

test('Caldera fits the permanent mission cell without consuming an APC freight slot', () => {
  const s = ship('orbit', 'campaign'), t = s.trade
  const credits = t.credits
  assert.equal(t.cell, false)
  assert.equal(CAPACITY, 8)
  assert.deepEqual(hold(t), {freight: 0, sealed: 0, free: 8})
  tick(s, cell, cell, sell('cell'))
  assert.equal(t.cell, true)
  assert.equal(t.credits, credits - CELL_PRICE)
  tick(s, buy('filters', 8), buy('tea'), haul)
  assert.deepEqual(hold(t), {freight: 8, sealed: 0, free: 0})
  assert.equal(t.cargo.filters, 8)
  dock(s, 'jovian')
  tick(s, sell('filters', 8))
  assert.equal(t.cell, true)
  assert.equal(t.credits, credits - CELL_PRICE + t.profit)
  assert.deepEqual(s.mission, {result: 'playing', stage: 0})
})

test('the survey grant covers only the shortfall, even with a full hold and no cash', () => {
  for (const balance of [0, 37, CELL_PRICE - 1]) {
    const s = ship()
    tick(s, buy('tea', 8))
    s.trade.credits = balance
    const [event] = tick(s, cell)
    assert.equal(event.type, 'log')
    assert.match(event.text, new RegExp(`grant covered ${CELL_PRICE - balance} cr`))
    assert.equal(s.trade.credits, 0)
    assert.equal(s.trade.cell, true)
    assert.equal(hold(s.trade).free, 0)
  }
  const s = ship('deep')
  tick(s, cell)
  assert.equal(s.trade.cell, false)
})

test('orders require a safe berth, from aboard or at the concourse ticket window', () => {
  const s = ship()
  for (const patch of [{voyage: {docked: false}}, {nav: {jumping: true}}, {landed: true},
    {approach: {active: true}}, {place: 'rings'}, {voyage: {docked: true, outside: true}, shore: {near: 'lift'}}]) {
    const blocked = {...structuredClone(s), ...patch}
    assert.equal(tradePort(blocked), '')
    const events = tick(blocked, cell, haul, buy('tea'), yard)
    assert.ok(events.every(e => e.tone === 'warn'))
    assert.equal(blocked.trade.credits, s.trade.credits)
    assert.equal(blocked.trade.cell, false)
    assert.equal(hold(blocked.trade).free, 8)
  }
  s.voyage.outside = true
  s.shore = {near: 'exchange'}
  assert.equal(tradePort(s), 'orbit')
  tick(s, cell, buy('tea'))
  assert.equal(s.trade.cell, true)
  assert.equal(s.trade.cargo.tea, 1)
  s.shore.near = 'cafe'
  tick(s, sell('tea'))
  assert.equal(s.trade.cargo.tea, 1)
})

test('bad quantities, unknown items and unaffordable or oversized orders never partially fill', () => {
  const s = ship()
  const before = structuredClone(s.trade)
  tick(s, buy('optics', 3), buy('unknown'), buy('__proto__'), buy('cell', 2),
    sell('constructor'), sell('filters'), buy('helium', 8), null, {type: 'repair'})
  for (const qty of [0, -1, 1.2, 9, Infinity, NaN, '1', null]) tick(s, buy('tea', qty), sell('tea', qty))
  assert.deepEqual({...s.trade, receipt: null}, before)
  tick(s, buy('optics', 2))
  assert.equal(s.trade.stock.orbit.optics, 0)
  const cash = s.trade.credits
  tick(s, buy('optics'), sell('optics', 3))
  assert.equal(s.trade.credits, cash)
  assert.equal(s.trade.cargo.optics, 2)
  assert.equal(ship().trade.stock.orbit.optics, 2)
})

test('all markets quote exact cumulative prices and round trips cannot mint credits', () => {
  for (const port of Object.keys(PORTS)) for (const good of GOODS) {
    const s = ship(port), t = s.trade, id = good.id
    const stock = t.stock[port][id], qty = Math.min(stock, CAPACITY)
    const initial = t.credits = 5000
    const batch = rates(t, port, good, qty)
    const first = rates(t, port, good, 1)
    assert.ok(first.buy > first.sell && first.sell > 0)
    tick(s, ...Array.from({length: qty}, () => buy(id)))
    assert.equal(initial - t.credits, batch.buy)
    assert.equal(t.cost[id], batch.buy)
    assert.equal(t.stock[port][id], stock - qty)
    const resale = rates(t, port, good, qty).sell
    assert.ok(resale < batch.buy)
    tick(s, sell(id, 1), sell(id, qty - 1))
    assert.equal(t.stock[port][id], stock)
    assert.equal(t.cost[id], 0)
    assert.equal(t.profit, resale - batch.buy)
    assert.equal(t.credits, initial + t.profit)
  }
})

test('stock recovers while trading elsewhere, with no refresh exploit or surprise at the next port', () => {
  const s = ship(), t = s.trade
  const filters = GOODS.find(g => g.id === 'filters')
  const first = rates(t, 'orbit', filters, 1).buy
  const bid = rates(t, 'jovian', filters, 8).sell
  tick(s, buy('filters', 8))
  const peak = rates(t, 'orbit', filters, 1).buy
  assert.ok(peak > first)
  dock(s, 'orbit')
  assert.equal(rates(t, 'orbit', filters, 1).buy, peak)
  dock(s, 'jovian')
  assert.equal(tradeQuote(s, sell('filters', 8)).price, bid)
  const lowStock = rates(t, 'jovian', filters, 1).sell
  tick(s, sell('filters', 8))
  assert.ok(rates(t, 'jovian', filters, 1).sell < lowStock)
  assert.ok(rates(t, 'orbit', filters, 1).buy < peak)
})

test('all four legs pay for ordinary freight and sealed hauls on repeated circuits', () => {
  const s = ship(), t = s.trade
  tick(s, cell)
  const start = t.credits
  for (let trip = 0; trip < 2; trip++) {
    for (const [id, to] of [['filters', 'jovian'], ['helium', 'earth'], ['seeds', 'deep'], ['optics', 'orbit']]) {
      const prior = t.credits
      tick(s, haul, buy(id, 4), buy(id, 2), buy(id))
      assert.deepEqual(hold(t), {freight: 6, sealed: 2, free: 0})
      const payment = t.contract.reward
      assert.equal(t.contract.to, to)
      dock(s, to)
      assert.equal(t.contract, null)
      tick(s, sell(id, 6))
      assert.ok(t.credits > prior + payment)
      assert.equal(t.credits, start + t.profit)
    }
  }
  assert.equal(t.deliveries, 8)
  assert.equal(t.sold, 48)
  assert.equal(hold(t).free, 8)
})

test('sealed loads need no deposit, do not pay twice and can be released without reward', () => {
  const s = ship(), t = s.trade
  t.credits = 0
  tick(s, haul, haul, sell('filters', 2))
  assert.equal(t.credits, 0)
  assert.equal(hold(t).free, 6)
  dock(s, 'deep')
  assert.equal(t.deliveries, 0)
  tick(s, {type: 'releaseHaul'})
  assert.equal(hold(t).free, 8)
  assert.equal(t.credits, 0)
  tick(s, haul)
  const reward = t.contract.reward
  dock(s, 'orbit')
  dock(s, 'orbit')
  assert.equal(t.credits, reward)
  assert.equal(t.deliveries, 1)
  assert.ok(tradeQuote(s, haul).contract.reward > PORTS.orbit.pay)
})

test('Meridian remains a working exchange in a live campaign, including at the window', () => {
  const s = ship('jovian', 'campaign')
  tick(s, buy('helium', 4), home, {...home, enabled: false})
  dock(s, 'earth')
  assert.equal(s.trade.cargo.helium, 4)
  s.voyage.outside = true
  s.shore = {near: 'exchange'}
  tick(s, sell('helium', 4), buy('seeds', 2))
  assert.ok(s.trade.profit > 0)
  assert.equal(s.trade.sold, 4)
  assert.equal(s.trade.cargo.seeds, 2)
  const before = structuredClone(s.trade)
  s.paused = true
  tick(s, buy('seeds'))
  s.paused = false
  s.mission.result = 'won'
  tick(s, sell('seeds'), haul)
  assert.deepEqual(s.trade, before)
})

test('an opt-in home sale and sealed haul settle before debrief and replay identically from JSON', () => {
  const s = ship('jovian', 'campaign'), initial = s.trade.credits
  tick(s, home, haul, buy('helium', 4), buy('tea', 2))
  const restored = JSON.parse(JSON.stringify(s))
  for (const state of [s, restored]) {
    const logs = dock(state, 'earth')
    assert.equal(logs.length, 2)
    assert.equal(state.trade.deliveries, 1)
    assert.equal(state.trade.sold, 6)
    assert.equal(state.trade.sellAtHome, false)
    assert.equal(state.trade.credits, initial + state.trade.profit)
    assert.equal(hold(state.trade).free, 8)
    tick(state, buy('seeds'))
    dock(state, 'earth')
    assert.equal(state.trade.cargo.seeds, 1)
  }
  assert.deepEqual(restored, s)
})

test('a paid yard repair clears the breach and ongoing work once, preserving shields and pending hits', () => {
  const s = ship('deep')
  Object.assign(s.damage, {hull: 63.5, drive: .7, pressure: .8, breach: true, isolated: true,
    bot: true, manual: false, repair: .42, hits: [{amount: 2, p: [1, 2, 3]}]})
  const price = tradeQuote(s, yard).price
  const cash = s.trade.credits
  const events = tick(s, yard, yard)
  assert.equal(s.trade.credits, cash - price)
  assert.equal(s.trade.profit, 0)
  assert.equal(s.stats.repairs, 1)
  assert.deepEqual(events.filter(e => e.type === 'repair'), [{type: 'repair', amount: 36.5, p: s.flight.p}])
  assert.deepEqual(s.damage, {hull: 100, shield: 72, drive: 1, pressure: 1, breach: false,
    isolated: false, bot: false, manual: false, repair: 0, hits: [{amount: 2, p: [1, 2, 3]}]})
  s.trade.credits = 0
  s.damage.hull = 42
  tick(s, yard)
  assert.equal(s.damage.hull, 42)
  s.trade.credits = cash
  s.damage.hull = 0
  tick(s, yard)
  assert.equal(s.damage.hull, 0)
  assert.equal(s.stats.repairs, 1)
})
