import test from 'node:test'
import assert from 'node:assert/strict'
import {initDamage, tickDamage, breach} from '../damage.mjs'

const dt = 1 / 60
const idle = {actions:[]}
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8,
  `${actual} expected ${expected}`)
const events = (s, type) => s.events.filter(e => e.type === type)

function ship() {
  const s = {
    mode:'campaign', view:'chase', room:'', flight:{p:[4, 7, -20]}, power:{shields:250},
    stats:{damage:0, repairs:0}, mission:{result:'playing'}, events:[]
  }
  initDamage(s)
  return s
}

function command(s, ...types) {
  tickDamage(s, dt, {actions:types.map(type => ({type}))})
}

function ticks(s, count) {
  for (let i = 0; i < count; i++) tickDamage(s, dt, idle)
}

function recovered(s) {
  const d = s.damage
  assert.equal(s.mission.result, 'playing')
  assert.equal(d.hull, 100)
  assert.equal(d.pressure, 1)
  assert.equal(d.drive, 1)
  assert.equal(d.breach, false)
  assert.equal(d.isolated, false)
  assert.equal(d.bot, false)
  assert.equal(d.manual, false)
  assert.equal(d.repair, 0)
  assert.equal(s.stats.repairs, 1)
  assert.equal(events(s, 'repair').length, 1)
  assert.equal(events(s, 'log').at(-1).tone, 'good')
}

test('a volley consumes shield first, reports actual losses and snapshots hit positions', () => {
  const s = ship(), d = s.damage
  const p = [9, 3, 1]
  d.hits.push({amount:80, p, source:'drone'}, {amount:28, source:'rock'})
  assert.deepEqual(ship().damage.hits, [])
  ticks(s, 1)
  p[0] = s.flight.p[0] = 99
  assert.deepEqual(d.hits, [])
  assert.equal(d.shield, 0)
  assert.equal(d.hull, 92)
  assert.equal(s.stats.damage, 8)
  assert.deepEqual(events(s, 'shield'), [
    {type:'shield', amount:80, p:[9, 3, 1]},
    {type:'shield', amount:20, p:[4, 7, -20]}
  ])
  assert.deepEqual(events(s, 'damage'), [{type:'damage', amount:8, p:[4, 7, -20]}])
  ticks(s, 10)
  assert.equal(s.stats.damage, 8)
})

test('another hit delays recharge, then shield power sets its rate and cap', () => {
  for (const power of [0, 125, 250, 500]) {
    const s = ship(), d = s.damage
    s.power.shields = power
    d.hits.push({amount:40})
    ticks(s, 120)
    d.hits.push({amount:10})
    ticks(s, 180)
    near(d.shield, 50)
    d.hits.push(null, {amount:-3}, {amount:NaN}, {amount:Infinity}, {amount:'40'})
    ticks(s, 60)
    near(d.shield, 50 + 6 * power / 250)
    ticks(s, 60 * 20)
    near(d.shield, power ? 100 : 50)
    assert.equal(d.hull, 100)
    assert.equal(s.stats.damage, 0)
  }
})

test('structural hits limit thrust in stages and open a single leak', () => {
  const s = ship(), d = s.damage
  d.hits.push({amount:125})
  ticks(s, 1)
  assert.equal(d.breach, false)
  assert.ok(d.drive > 0 && d.drive < 1)
  const limited = d.drive
  d.hits.push({amount:25})
  ticks(s, 1)
  assert.ok(d.breach && d.drive < limited)
  const leaking = d.drive
  ticks(s, 120)
  assert.ok(d.drive < leaking)
  command(s, 'isolate')
  assert.ok(d.isolated && d.drive > leaking && d.drive < 1)
  const isolated = d.drive
  d.hits.push({amount:25})
  ticks(s, 60)
  assert.ok(d.drive > 0 && d.drive < isolated)
  assert.equal(d.pressure, 1)
  assert.equal(d.breach, true)
  assert.equal(events(s, 'alarm').length, 1)
  assert.equal(s.stats.damage, 75)
})

test('campaign spall bypasses shields once and cannot strand a one-point hull', () => {
  for (const hull of [100, 40, 1]) {
    const s = ship(), d = s.damage
    d.hull = hull
    breach(s)
    assert.ok(d.breach && d.drive < 1 && d.pressure < 1)
    assert.equal(d.shield, 100)
    assert.ok(d.hull > 0 && d.hull <= hull)
    if (hull === 100) assert.ok(d.hull < hull)
    assert.equal(s.stats.damage, hull - d.hull)
    const after = d.hull
    command(s, 'breach', 'breach')
    ticks(s, 60 * 180)
    assert.equal(d.hull, after)
    assert.equal(s.mission.result, 'playing')
    assert.ok(d.pressure > 0 && d.pressure < 1 && d.drive > 0)
    assert.equal(events(s, 'alarm').length, 1)
    assert.equal(events(s, 'log').length, 2)
    assert.match(events(s, 'log')[0].text, /Patch/)
    command(s, 'repair')
    ticks(s, 60 * 60 - 1)
    recovered(s)
    assert.match(events(s, 'log').at(-1).text, /pressure/i)
  }
})

for (const isolated of [false, true]) {
  const seconds = isolated ? 45 : 60
  test(`field repair takes ${seconds} seconds ${isolated ? 'with' : 'without'} isolation`, () => {
    const s = ship(), d = s.damage
    s.power.shields = d.shield = 0
    command(s, 'repair', ...(isolated ? ['isolate'] : []), 'breach')
    assert.equal(d.isolated, isolated)
    assert.equal(d.bot, true)
    ticks(s, seconds * 30 - 1)
    near(d.repair, .5)
    command(s, 'repair', 'breach')
    ticks(s, seconds * 30 - 2)
    assert.ok(d.breach && d.bot && d.repair > .99 && d.repair < 1)
    assert.equal(d.pressure, 1)
    ticks(s, 1)
    recovered(s)
    assert.equal(d.shield, 0)
    assert.equal(events(s, 'repair')[0].amount, s.stats.damage)
  })
}

test('workshop takes eight seconds and can take over a field job without losing work', () => {
  for (const assisted of [false, true]) {
    const s = ship(), d = s.damage
    breach(s)
    if (assisted) {
      command(s, 'repair')
      ticks(s, 15 * 60 - 1)
      near(d.repair, .25)
    }
    s.view = 'walk'
    s.room = 'eng'
    command(s, 'manualRepair', 'repair')
    assert.ok(d.manual && !d.bot)
    command(s, 'repair', 'manualRepair')
    ticks(s, (assisted ? 6 : 8) * 60 - 3)
    assert.ok(d.manual && d.breach && d.repair > .99)
    ticks(s, 1)
    recovered(s)
  }
})

test('dispatch ignores a healthy hull but repairs non-breach wear', () => {
  const s = ship(), d = s.damage
  d.hits.push({amount:100})
  command(s, 'repair', 'isolate')
  assert.ok(!d.bot && !d.isolated)
  d.hits.push({amount:6})
  command(s, 'repair')
  assert.ok(d.bot && !d.breach)
  ticks(s, 60 * 60 - 1)
  recovered(s)
  assert.equal(s.stats.damage, 6)
})

test('the story inherits an existing combat breach and its active repair', () => {
  const s = ship(), d = s.damage
  d.hits.push({amount:155, source:'drone'})
  command(s, 'repair', 'isolate')
  ticks(s, 15 * 60 - 1)
  breach(s)
  near(d.repair, 1 / 3)
  assert.ok(d.breach && d.isolated && d.bot)
  assert.equal(s.stats.damage, 55)
  assert.equal(events(s, 'alarm').length, 1)
  ticks(s, 30 * 60)
  recovered(s)
  breach(s)
  assert.ok(d.breach && !d.isolated && !d.bot)
  assert.equal(events(s, 'alarm').length, 2)
})

test('pause and victory freeze the queue, timers and scripted damage', () => {
  for (const paused of [true, false]) {
    const s = ship()
    s.damage.hits.push({amount:5})
    ticks(s, 1)
    s.damage.hits.push({amount:250})
    s.paused = paused
    if (!paused) s.mission.result = 'won'
    const before = JSON.parse(JSON.stringify(s))
    breach(s)
    command(s, 'repair')
    assert.deepEqual(s, before)
  }
})

test('save and resume preserves active repairs, shield delay and pressure without events', () => {
  const s = ship()
  command(s, 'breach', 'repair')
  ticks(s, 600)
  s.damage.hits.push({amount:12})
  ticks(s, 1)
  s.events.length = 0
  const saved = JSON.parse(JSON.stringify(s))
  for (const state of [s, saved]) {
    command(state, 'isolate')
    ticks(state, 60 * 45)
    recovered(state)
  }
  assert.deepEqual(saved, s)
})

test('a lethal volley wins over the final repair tick and emits exactly one sandbox loss', () => {
  const s = ship(), d = s.damage
  s.mode = 'sandbox'
  command(s, 'breach', 'repair')
  ticks(s, 60 * 60 - 2)
  d.hits.push({amount:1000}, {amount:10})
  command(s, 'isolate', 'manualRepair', 'breach')
  ticks(s, 60)
  breach(s)
  assert.equal(s.mission.result, 'lost')
  assert.equal(d.hull, 0)
  assert.equal(d.drive, 0)
  assert.equal(d.hits.length, 0)
  assert.ok(!d.bot && !d.manual)
  assert.equal(s.stats.damage, 100)
  assert.equal(s.stats.repairs, 0)
  assert.equal(events(s, 'loss').length, 1)
  assert.equal(events(s, 'repair').length, 0)
})
