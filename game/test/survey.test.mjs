import test from 'node:test'
import assert from 'node:assert/strict'
import { dist, dot, norm, sub } from '../math.mjs'
import { initSurvey, tickSurvey } from '../survey.mjs'

const dt = 1 / 60
const scan = { scan: true }
const deploy = { actions: [{ type: 'probe' }] }

function contact(id, p = [0, 0, -900]) {
  return { id, name: id, p, v: [0, 0, 0], r: 21, scanned: false, dead: false }
}

function game(...entities) {
  const s = {
    place: 'rings', view: 'cockpit', time: 0, entities, target: entities[0]?.id ?? '',
    flight: { p: [0, 0, 0], v: [0, 0, 0], q: [0, 0, 0, 1] },
    power: { services: 40 }, stats: { scans: 0 }, events: [], nav: { jumping: false },
    mission: { targetId: 'relay', result: 'playing' }
  }
  initSurvey(s)
  return s
}

function tick(s, input = {}, count = 1) {
  for (let i = 0; i < count; i++) {
    s.time += dt
    tickSurvey(s, dt, input)
  }
}

test('ship scan includes the 1,500 m and 40° limits and records one immutable fix', () => {
  const a = 40 * Math.PI / 180
  const relay = contact('relay', [1500 * Math.sin(a), 0, -1500 * Math.cos(a)])
  const s = game(relay)
  tick(s, scan, 143)
  assert.ok(s.survey.canScan)
  assert.ok(Math.abs(s.survey.angle - 40) < 1e-9)
  assert.ok(s.survey.progress > .99 && !relay.scanned)
  tick(s, scan)
  assert.ok(relay.scanned)
  assert.equal(s.survey.progress, 1)
  assert.equal(s.survey.last.source, 'Ship')
  assert.match(s.survey.last.text, /bearing/)
  tick(s, scan, 180)
  tick(s, deploy)
  assert.equal(s.stats.scans, 1)
  assert.equal(s.survey.probes, 6)
  const fixes = s.events.filter(e => e.type === 'scan')
  assert.equal(fixes.length, 1)
  assert.ok(s.events.some(e => e.type === 'log' && e.tone === 'good'))
  relay.p[1] = 800
  relay.v[0] = 12
  assert.equal(s.survey.last.p[1], 0)
  assert.equal(s.survey.last.v[0], 0)
  assert.equal(fixes[0].p[1], 0)
  assert.equal(fixes[0].to[1], 0)
})

test('the sealed Tern recording halves acquisition time for ship and probe, leaving their range and transit alone', () => {
  for (const records of [{}, {tern:true, directive14:true}, {tern:true, directive14:false}]) {
    const factor = records.tern && !records.directive14 ? 2 : 1
    const s = game(contact('relay')), p = game(contact('relay'))
    s.voyage = p.voyage = {records}
    tick(s, scan, 144 / factor - 1)
    assert.equal(s.stats.scans, 0)
    tick(s, scan)
    assert.equal(s.stats.scans, 1)
    tick(p, deploy)
    for (let i = 0; i < 300 && p.survey.active[0]?.phase !== 'scanning'; i++) tick(p)
    assert.equal(p.survey.active[0]?.phase, 'scanning')
    tick(p, {}, 96 / factor - 1)
    assert.equal(p.stats.scans, 0)
    tick(p)
    assert.equal(p.stats.scans, 1)
    assert.equal(p.survey.last.source, 'D1')
  }
})

test('range, aim, release and retargeting never transfer a partial lock', () => {
  const a = contact('relay', [0, 0, -1500.01]), b = contact('wreck', [800, 0, 0])
  const s = game(a, b)
  tick(s, scan, 180)
  assert.match(s.survey.hint, /1\.5 km/)
  assert.equal(s.events.length, 1, 'no warning flood from held F')
  a.p = [0, 0, -1500]
  tick(s, scan, 72)
  assert.ok(Math.abs(s.survey.progress - .5) < 1e-9)
  tick(s)
  assert.equal(s.survey.progress, 0)
  tick(s, scan, 100)
  s.target = 'wreck'
  tick(s, scan, 90)
  assert.equal(s.survey.progress, 0)
  assert.match(s.survey.hint, /40°/)
  s.flight.q = [0, -Math.SQRT1_2, 0, Math.SQRT1_2]
  s.power.services = 100
  tick(s, scan, 95)
  assert.equal(s.stats.scans, 0)
  tick(s, scan)
  assert.ok(b.scanned && !a.scanned)
  assert.match(s.survey.last.text, /cradle/)
})

test('invalid launches spend nothing and an off-axis contact at 6 km accepts one probe', () => {
  const e = contact('buoy', [0, 0, 6000.01])
  const s = game(e)
  tick(s, deploy)
  assert.match(s.survey.hint, /6 km/)
  e.p[2] = 6000
  for (const state of [{ landed: true }, { view: 'walk' }, { target: '' }, { target: 'missing' }]) {
    const invalid = Object.assign(game(e), state)
    tick(invalid, deploy)
    assert.equal(invalid.survey.canProbe, false)
    assert.equal(invalid.survey.probes, 6)
    assert.ok(invalid.survey.hint.length)
  }
  e.dead = true
  tick(s, deploy)
  assert.equal(s.survey.probes, 6)
  e.dead = false
  tick(s, deploy)
  tick(s, deploy)
  assert.equal(s.survey.probes, 5)
  assert.equal(s.survey.active.length, 1)
  assert.equal(s.events.filter(e => e.type === 'probe').length, 1)
  assert.match(s.survey.hint, /D1/)
  tick(s, {}, 60 * 18)
  assert.equal(s.survey.probes, 6)
  assert.equal(s.stats.scans, 1)
})

test('a remote relay scan survives selection changes and leaves the next objective to campaign', () => {
  const relay = contact('relay', [300, 160, -4300])
  const cache = contact('cache'), wreck = contact('wreck', [-2900, 400, -9400])
  const s = game(relay, cache, wreck)
  tick(s, deploy)
  s.target = 'cache'
  tick(s, scan, 144)
  assert.ok(cache.scanned)
  assert.match(s.survey.last.text, /manifest/)
  tick(s, {}, 60 * 5)
  assert.ok(relay.scanned && !wreck.scanned)
  assert.equal(s.survey.last.source, 'D1')
  assert.equal(s.target, 'cache')
  assert.equal(s.mission.targetId, 'relay')
  s.target = s.mission.targetId = 'wreck'
  tick(s, {}, 60 * 7)
  assert.equal(s.survey.target, 'wreck')
  assert.equal(s.survey.progress, 0)
  assert.equal(s.stats.scans, 2)
  assert.equal(s.survey.probes, 6)
})

test('ship and probe work on one selected contact without awarding it twice', () => {
  const s = game(contact('wreck'))
  tick(s, deploy)
  tick(s, scan, 144)
  assert.equal(s.survey.last.source, 'Ship')
  tick(s, {}, 60 * 10)
  assert.equal(s.stats.scans, 1)
  assert.equal(s.events.filter(e => e.type === 'scan').length, 1)
  assert.equal(s.survey.probes, 6)
})

test('moving contact stays in the optical axis throughout the sweep, including after reload', () => {
  const s = game(contact('wreck', [200, 50, -2400]))
  const fly = state => {
    state.entities[0].p[0] += 1.5
    tick(state)
  }
  tick(s, deploy)
  for (let i = 0; i < 360 && s.survey.progress < .3; i++) fly(s)
  assert.ok(s.survey.progress >= .3 && s.survey.progress < .4)
  const resumed = JSON.parse(JSON.stringify(s))
  const start = s.survey.active[0].p
  for (let i = 0; i < 60 * 10; i++) {
    const p = s.survey.active[0], e = s.entities[0]
    if (p?.phase === 'scanning') {
      assert.ok(Math.abs(dist(p.p, e.p) - e.r - 26) < 1e-8)
      assert.ok(dot(p.dir, norm(sub(e.p, p.p))) > .999999)
    }
    fly(s)
    fly(resumed)
  }
  assert.ok(dist(start, s.events.find(e => e.type === 'scan').from) > 10)
  assert.equal(JSON.stringify(s), JSON.stringify(resumed))
  assert.equal(s.stats.scans, 1)
  assert.equal(s.survey.probes, 6)
})

test('all six bays can work at once and recover while the ship turns under way', () => {
  const s = game(...Array.from({ length: 7 }, (_, i) => contact('echo' + i, [40 * i, 0, -1300])))
  for (const e of s.entities) {
    s.target = e.id
    tick(s, deploy)
  }
  assert.equal(s.survey.probes, 0)
  assert.equal(s.survey.canProbe, false)
  assert.equal(s.survey.canScan, true)
  assert.equal(new Set(s.survey.active.map(p => p.id)).size, 6)
  for (const p of s.survey.active) assert.equal(Math.sign(p.p[0]), p.bay % 2 ? -1 : 1)
  for (let i = 0; i < 60 * 16; i++) {
    s.flight.p[0] += 4
    s.flight.q = [0, Math.sin(i / 115), 0, Math.cos(i / 115)]
    tick(s)
    assert.equal(s.survey.probes + s.survey.active.length, 6)
  }
  assert.equal(s.stats.scans, 6)
  assert.equal(s.survey.probes, 6)
  assert.ok(!s.entities[6].scanned)
  assert.equal(s.survey.canProbe, true)
  tick(s, deploy)
  assert.equal(s.survey.active[0].id, 'D1')
})

test('loss of contact returns the vehicle, and a new inertial frame cannot inherit its scan', () => {
  const s = game(contact('relay'))
  tick(s, deploy)
  tick(s, {}, 180)
  s.entities[0].dead = true
  tick(s, {}, 60 * 5)
  assert.equal(s.stats.scans, 0)
  assert.equal(s.survey.probes, 6)
  assert.equal(s.events.filter(e => e.type === 'log' && /lost contact/.test(e.text)).length, 1)
  for (const jump of [false, true]) {
    s.entities = [contact('relay')]
    tick(s, deploy)
    tick(s, scan, 60)
    assert.ok(s.survey.progress > 0)
    if (jump) s.nav.jumping = true
    else s.place = 'orbit'
    s.entities = [contact('relay')]
    tick(s)
    assert.equal(s.survey.progress, 0)
    assert.equal(s.survey.active.length, 0)
    assert.equal(s.survey.probes, 6)
    tick(s, {}, 60 * 10)
    assert.equal(s.stats.scans, 0)
  }
})

test('a paused flight freezes the sweep and a completed flight ignores fresh inputs', () => {
  const s = game(contact('relay'), contact('cache'))
  tick(s, deploy)
  tick(s, {}, 60 * 3)
  assert.equal(s.survey.active[0].phase, 'scanning')
  const frame = JSON.stringify(s.survey)
  s.paused = true
  tick(s, scan, 150)
  assert.equal(JSON.stringify(s.survey), frame)
  s.paused = false
  s.view = 'walk'
  tick(s, {}, 60 * 6)
  assert.equal(s.stats.scans, 1)
  assert.equal(s.survey.probes, 6)
  s.mission.result = 'won'
  s.view = 'chase'
  s.target = 'cache'
  tick(s, deploy)
  tick(s, scan, 200)
  assert.equal(s.stats.scans, 1)
  assert.equal(s.survey.probes, 6)
})

test('an unreachable contact times out, freeing its bay without a false scan', () => {
  const s = game(contact('drone'))
  tick(s, deploy)
  for (let i = 0; i < 60 * 55; i++) {
    s.entities[0].p[2] -= 30
    tick(s)
  }
  assert.equal(s.stats.scans, 0)
  assert.equal(s.survey.active.length, 0)
  assert.equal(s.survey.probes, 6)
  s.entities = [contact('buoy')]
  s.target = 'buoy'
  tick(s, deploy)
  assert.equal(s.survey.active[0].id, 'D2')
})
