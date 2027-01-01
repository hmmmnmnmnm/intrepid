import test from 'node:test'
import assert from 'node:assert/strict'
import { stageOf, tickCampaign } from '../campaign.mjs'
import { createGame, loadGame, saveGame, step } from '../core.mjs'
import { controls } from '../helm.mjs'
import { byId, dist } from '../math.mjs'

const dt = 1 / 60
const recover = { type: 'interact', id: 'pod' }
const reload = s => loadGame(saveGame(s))
const count = (s, type) => s.events.filter(e => e.type === type).length

// Keep only the last frame's events for assertions, as the shell consumes them.
function tick(s, actions = [], scan = false, brake = false) {
  s.events = []
  s.events = step(s, dt, { actions, scan, brake })
  if (s.mode === 'campaign') assert.equal(stageOf(s.mission.phase), s.mission.stage)
  for (const line of [s.mission.objective, s.mission.hint]) {
    assert.ok(line && line.length <= 85, line)
  }
}

function until(s, done, seconds, scan = false) {
  for (let i = 0; i < seconds * 60 && !done(); i++) tick(s, [], scan)
  assert.ok(done(), `${s.place} · ${s.mission.phase} · ${s.mission.hint}`)
}

// Fly the route using the pilot's own controls. T resumes the plotted course
// after exploring an optional contact. The ship must brake before interacting.
function fly(s, id) {
  if (s.target !== id) {
    tick(s, [s.mission.targetId === id ? { type: 'objectiveTarget' } : { type: 'select', id }])
  }
  assert.equal(s.target, id)
  if (!s.flight.assist) tick(s, [{ type: 'assist' }])
  const target = byId(s, id)
  until(s, () => dist(s.flight.p, target.p) < target.r + 270 && s.flight.speed < 20, 100)
}

// Set up exact edge cases for the recovery interlocks.
function nearPod(s, range, speed = 0) {
  const [x, y, z] = byId(s, 'pod').p
  s.flight.p = [x, y, z + range]
  s.flight.assist = false
  s.flight.omega = [0, 0, 0]
  s.flight.q = [0, 0, 0, 1]
  s.flight.speed = speed
  s.flight.v = [0, 0, -speed]
}

function observe(s, id, probe = false) {
  if (probe) {
    if (s.target !== id) tick(s, [{ type: 'select', id }])
    if (!s.flight.assist) tick(s, [{ type: 'assist' }])
    until(s, () => s.survey.canProbe, 45)
    tick(s, [{ type: 'probe' }])
  } else fly(s, id)
  until(s, () => byId(s, id).scanned, 12, !probe)
}

function jump(s, destination) {
  assert.equal(s.mission.jumpTo, destination)
  assert.equal(s.mission.targetId, 'gate')
  fly(s, 'gate')
  tick(s, [{ type: 'jump' }])
  assert.equal(s.nav.jumping, true)
  until(s, () => !s.nav.jumping, 8)
  assert.equal(s.place, destination)
  assert.equal(s.mission.jumpTo, '')
}

function orbit(s) {
  tick(s, [{ type: 'takeoff' }])
  assert.equal(s.place, 'orbit')
  assert.equal(s.mission.phase, 'exchange')
  assert.equal(s.target, 'station')
}

function beginApproach(s, type) {
  if (type === 'dock') fly(s, 'station')
  if (type === 'land') fly(s, 'site')
  tick(s, [{ type }])
  assert.ok(s.approach.active, s.approach.hint)
  assert.equal(s.mission.jumpTo, '')
}

function finishApproach(s) {
  if (!s.approach.guided) tick(s, [{ type: 'assist' }])
  until(s, () => !s.approach.active, 45)
}

function approach(s, type) {
  beginApproach(s, type)
  finishApproach(s)
}

function pelagos(s, freight = false) {
  approach(s, 'dock')
  assert.equal(s.mission.phase, 'cell')
  tick(s, [{ type: 'buy', id: 'cell' }])
  if (freight) tick(s, [{ type: 'haul' }])
  assert.equal(s.mission.phase, 'undock')
  assert.equal(s.mission.jumpTo, '')
  approach(s, 'undock')
  assert.equal(s.mission.phase, 'outbound')
  jump(s, 'jovian')
  assert.equal(s.mission.stage, 1)
  assert.equal(s.target, 'stream')
}

function collect(s) {
  fly(s, 'stream')
  tick(s, [{ type: 'scoop' }])
  assert.ok(s.scoop.active)
  tick(s, [{ type: 'assist' }])
  until(s, () => !s.scoop.active, 45)
  assert.ok(s.scoop.complete)
  assert.equal(s.target, 'gate')
  assert.equal(s.mission.jumpTo, 'rocky')
}

function surface(s, world, ids) {
  assert.equal(s.target, 'site')
  assert.equal(s.mission.phase, world)
  approach(s, 'land')
  assert.equal(s.mission.phase, world + 'Field')
  tick(s, [{ type: 'disembark' }])
  assert.ok(s.voyage.outside)
  for (const id of ids) {
    s.shore = { near: id }
    assert.match(s.mission.objective, /inspect/i)
    assert.equal(s.mission.jumpTo, '')
    tick(s, [{ type: 'inspect', id }])
    assert.ok(s.evidence.found[id])
  }
  assert.ok(s.evidence[world])
  assert.equal(s.evidence.next, 'lift')
  assert.equal(s.mission.phase, world + 'Return')
  assert.equal(s.mission.jumpTo, '')
  tick(s, [{ type: 'board' }])
  assert.equal(s.mission.phase, world + 'Launch')
  assert.equal(s.mission.jumpTo, '')
  approach(s, 'launch')
}

function followKit(s, extra = false) {
  collect(s)
  jump(s, 'rocky')
  assert.equal(s.mission.stage, 2)
  surface(s, 'vesper', extra ? ['fossil', 'resonator', 'mast'] : ['mast', 'resonator'])
  jump(s, 'moon')
  assert.equal(s.mission.stage, 3)
  surface(s, 'nacre', extra ? ['airlock', 'lab', 'recorder', 'quarters'] : ['airlock', 'quarters', 'recorder'])
  jump(s, 'rings')
  assert.equal(s.mission.stage, 4)
  assert.equal(s.target, 'relay')
}

test('takeoff, docking, a cell purchase and a completed scoop each require their real outcome', () => {
  let s = createGame()
  assert.equal(s.mission.stage, 0)
  assert.match(s.events.find(e => e.type === 'log').text, /Kit Vale.*Five taps/)
  assert.equal(stageOf('unknown'), undefined)
  tick(s, [{ type: 'jump', place: 'earth' }])
  assert.equal(s.mission.phase, 'launch')
  orbit(s)
  tick(s, [{ type: 'dock' }, { type: 'buy', id: 'cell' }])
  assert.equal(s.mission.phase, 'exchange')
  assert.equal(s.mission.jumpTo, '')
  beginApproach(s, 'dock')
  assert.equal(s.mission.hint, s.approach.hint)
  assert.equal(s.mission.phase, 'exchange')
  finishApproach(s)
  assert.equal(s.mission.phase, 'cell')
  approach(s, 'undock')
  assert.equal(s.mission.phase, 'exchange')
  pelagos(s)
  fly(s, 'stream')
  tick(s, [{ type: 'scoop' }])
  assert.ok(s.scoop.active)
  assert.equal(s.mission.hint, s.scoop.hint)
  assert.equal(s.mission.jumpTo, '')
  s = reload(s)
  for (let i = 0; i < 90 && s.scoop.active; i++) tick(s, [], false, true)
  assert.ok(!s.scoop.active && !s.scoop.complete)
  assert.equal(s.mission.phase, 'scoop')
  assert.equal(s.mission.jumpTo, '')
  collect(s)
})

test('leaving a field site early is recoverable, and a second landing never erases the evidence', () => {
  let s = createGame()
  orbit(s)
  pelagos(s)
  collect(s)
  jump(s, 'rocky')
  approach(s, 'land')
  approach(s, 'launch')
  assert.equal(s.target, 'site')
  assert.equal(s.mission.jumpTo, '')
  surface(s, 'vesper', ['resonator', 'fossil'])
  assert.equal(s.mission.jumpTo, 'moon')
  approach(s, 'land')
  assert.equal(s.mission.phase, 'vesperLaunch')
  tick(s, [{ type: 'disembark' }])
  s = reload(s)
  tick(s)
  assert.equal(s.mission.phase, 'vesperReturn')
  assert.equal(count(s, 'log'), 0)
  assert.equal(s.mission.jumpTo, '')
})

test('buying a cell on the concourse sends the crew back to the lift before undocking', () => {
  const s = createGame()
  orbit(s)
  approach(s, 'dock')
  s.trade.credits = 0
  tick(s, [{ type: 'disembark' }])
  s.shore = { near: 'exchange' }
  tick(s)
  assert.equal(s.mission.phase, 'cell')
  assert.match(s.mission.hint, /terminal/)
  tick(s, [{ type: 'buy', id: 'cell' }])
  assert.ok(s.trade.cell)
  assert.equal(s.trade.credits, 0)
  s.shore.near = 'lift'
  tick(s)
  assert.match(s.mission.objective, /transfer lift/)
  assert.match(s.mission.hint, /board Intrepid/)
  assert.equal(s.mission.jumpTo, '')
  tick(s, [{ type: 'board' }])
  assert.equal(s.mission.phase, 'undock')
  assert.match(s.mission.objective, /Undock/)
  approach(s, 'undock')
  assert.equal(s.mission.jumpTo, 'jovian')
})

test('an optional port call suspends the outbound course and restores it on undocking', () => {
  let s = createGame()
  orbit(s)
  pelagos(s)
  collect(s)
  assert.equal(s.mission.jumpTo, 'rocky')
  tick(s, [{ type: 'select', id: 'station' }, { type: 'assist' }])
  assert.equal(s.target, 'station')
  assert.match(s.mission.hint, /trade/)
  beginApproach(s, 'dock')
  s = reload(s)
  finishApproach(s)
  assert.equal(s.mission.targetId, '')
  assert.equal(s.mission.jumpTo, '')
  s = reload(s)
  tick(s)
  assert.equal(s.events.length, 0)
  approach(s, 'undock')
  assert.equal(s.target, 'gate')
  assert.equal(s.mission.jumpTo, 'rocky')
  assert.equal(s.stats.jumps, 1)
})

test('five jumps, no side tasks or combat, one breach, a rescue and a real Meridian docking', () => {
  let s = createGame()
  orbit(s)
  pelagos(s)
  followKit(s)
  observe(s, 'relay')
  assert.equal(s.target, 'wreck')
  assert.equal(count(s, 'checkpoint'), 1)
  observe(s, 'wreck', true)
  assert.equal(s.mission.phase, 'repair')
  assert.match(s.mission.hint, /isolate.*Patch/)
  assert.equal(count(s, 'checkpoint'), 0)
  assert.ok(s.damage.breach)
  assert.ok(!s.entities.some(e => e.hostile))
  const hull = s.damage.hull
  s = reload(s)
  tick(s, [{ type: 'repair' }, { type: 'isolate' }, recover])
  assert.equal(s.damage.hull, hull)
  assert.equal(s.stats.rescued, 0)
  assert.equal(s.mission.jumpTo, '')
  until(s, () => !s.damage.breach, 75)
  assert.equal(s.stats.repairs, 1)
  assert.equal(s.target, 'pod')
  assert.equal(count(s, 'checkpoint'), 1)
  nearPod(s, 400)
  assert.equal(controls(s)[0][0], 'assist')
  tick(s, [recover])
  assert.equal(s.stats.rescued, 0)
  nearPod(s, 399.95, 25)
  assert.equal(controls(s)[0][0], 'brake')
  nearPod(s, 399, 26)
  tick(s, [recover])
  assert.match(s.mission.hint, /brake/)
  nearPod(s, 399, 24.99)
  tick(s, [{ type: 'select', id: 'wreck' }, recover])
  tick(s, [{ type: 'objectiveTarget' }, { type: 'interact', id: 'wreck' }])
  tick(s, [{ type: 'view', view: 'walk' }, recover])
  assert.equal(s.stats.rescued, 0)
  assert.equal(s.mission.jumpTo, '')
  tick(s, [{ type: 'view', view: 'cockpit' }])
  nearPod(s, 399.95, 24.99)
  assert.deepEqual(controls(s)[0], ['interact', 'I', 'Recover'])
  tick(s, [recover, recover])
  assert.ok(byId(s, 'pod').dead)
  assert.equal(s.target, 'gate')
  s = reload(s)
  tick(s, [recover])
  assert.equal(s.stats.rescued, 1)
  jump(s, 'earth')
  assert.equal(s.stats.jumps, 5)
  assert.equal(s.mission.stage, 5)
  assert.equal(s.target, 'station')
  fly(s, 'station')
  assert.equal(s.mission.result, 'playing')
  beginApproach(s, 'dock')
  assert.equal(s.mission.result, 'playing')
  finishApproach(s)
  assert.equal(s.mission.phase, 'complete')
  assert.equal(s.mission.result, 'won')
  assert.match(s.mission.hint, /Mara/)
  assert.equal(count(s, 'win'), 1)
  assert.equal(s.events.find(e => e.type === 'win').text, s.mission.hint)
  assert.equal(count(s, 'dock'), 1)
  assert.equal(s.stats.kills, 0)
  assert.deepEqual(reload(s).mission, s.mission)
  tick(s)
  assert.equal(s.events.length, 0)
})

test('optional records, trade, free exploration and the decision to listen alter the ending', () => {
  for (const [record, listen, ending] of [
    ['', false, /First contact/],
    ['', true, /Pelagos/],
    ['scope', true, /two ships/],
    ['notice', true, /Thank you for the berth/],
  ]) {
    let s = createGame()
    orbit(s)
    observe(s, 'buoy', true)
    assert.ok(s.mission.buoy)
    assert.equal(s.target, 'buoy')
    assert.equal(s.mission.targetId, 'station')
    pelagos(s, true)
    assert.equal(s.trade.contract.to, 'jovian')
    assert.match(s.mission.hint, /delivery/)
    tick(s, [{ type: 'select', id: 'station' }])
    assert.equal(s.target, 'station')
    assert.equal(s.mission.targetId, 'stream')
    approach(s, 'dock')
    assert.ok(s.mission.anchorage)
    assert.equal(s.trade.deliveries, 1)
    if (record) {
      tick(s, [{ type: 'disembark' }])
      s.shore = { near: record }
      tick(s, [{ type: 'inspect', id: record }])
      assert.ok(s.voyage.records['jovian-' + record])
      tick(s, [{ type: 'board' }])
    }
    tick(s, [{ type: 'haul' }, { type: 'buy', id: 'helium' }, { type: 'sellAtHome', enabled: true }])
    assert.equal(s.trade.contract.to, 'earth')
    approach(s, 'undock')
    assert.equal(s.target, 'stream')
    followKit(s, true)
    observe(s, 'cache')
    assert.ok(s.mission.cache)
    s = reload(s)
    tick(s)
    assert.equal(count(s, 'log'), 0)
    observe(s, 'wreck')
    assert.equal(s.mission.phase, 'relay')
    assert.equal(s.damage.breach, false)
    if (record === 'scope') tick(s, [{ type: 'breach' }])
    const hull = s.damage.hull
    observe(s, 'relay')
    assert.equal(count(s, 'checkpoint'), 0)
    tick(s)
    assert.equal(s.mission.phase, 'repair')
    assert.ok(s.damage.breach)
    if (record === 'scope') assert.equal(s.damage.hull, hull)
    else assert.equal(count(s, 'alarm'), 1)
    tick(s, [{ type: 'view', view: 'walk' }, { type: 'manualRepair' }])
    until(s, () => !s.damage.breach, 12)
    assert.equal(s.target, 'pod')
    assert.match(s.mission.hint, /Press C/)
    tick(s, [{ type: 'view', view: 'cockpit' }])
    fly(s, 'pod')
    tick(s, [recover])
    jump(s, 'earth')
    if (record) observe(s, 'station')
    else if (listen) {
      tick(s, [{ type: 'probe' }])
      assert.match(s.mission.hint, /listening/)
      until(s, () => s.mission.reply, 12)
    }
    assert.equal(s.mission.reply, listen)
    approach(s, 'dock')
    assert.equal(s.mission.result, 'won')
    assert.match(s.mission.hint, ending)
    assert.equal(s.trade.deliveries, 2)
    assert.equal(s.trade.sold, 1)
    assert.match(s.mission.debrief, /7\/7 .*2 hauls/)
    if (record) assert.match(s.mission.debrief, /1 port log/)
    assert.ok(s.mission.debrief.endsWith(s.trade.credits + ' cr'))
  }
})

test('sandbox, pause and hull loss never advance the story', () => {
  const free = createGame('sandbox')
  const original = structuredClone(free.mission)
  assert.equal(free.events.length, 0)
  tick(free, [{ type: 'travel', place: 'rings' }])
  for (const e of free.entities) e.scanned = true
  free.events = []
  tickCampaign(free, dt, { actions: [recover] })
  assert.deepEqual(free.mission, original)
  assert.equal(free.events.length, 0)
  const s = createGame()
  s.paused = true
  tick(s, [{ type: 'takeoff' }])
  assert.equal(s.mission.phase, 'launch')
  s.paused = false
  s.damage.hits.push({ amount: 500, p: s.flight.p, source: 'collision' })
  tick(s)
  assert.equal(s.mission.result, 'lost')
  assert.equal(s.mission.phase, 'launch')
  assert.equal(count(s, 'checkpoint'), 0)
})
