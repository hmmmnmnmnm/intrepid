import test from 'node:test'
import assert from 'node:assert/strict'
import {initCombat, tickCombat} from '../combat.mjs'

const dt = 1/60
const drone = (id, p, extra) => ({
  id, name: id, kind: 'drone', hostile: true, dead: false,
  hp: 100, maxHp: 100, r: 10, p, v: [0, 0, 0], ...extra
})

function scene(...entities) {
  const s = {
    entities, events: [], target: entities[0]?.id || '', view: 'cockpit', time: 0,
    landed: false, place: 'rings', nav: {jumping: false}, power: {weapons: 200},
    flight: {p: [0, 0, 0], v: [0, 0, 0], q: [0, 0, 0, 1]},
    damage: {hits: []}, stats: {kills: 0, missiles: 0}
  }
  initCombat(s)
  return s
}

// Match the shell's order: move bodies first, drain events after every tick.
function run(s, ticks = 1, fire = false, action) {
  const events = []
  for (let i = 0; i < ticks; i++) {
    s.time += dt
    for (const body of [s.flight, ...s.entities]) {
      for (let j = 0; j < 3; j++) body.p[j] += body.v[j] * dt
    }
    tickCombat(s, dt, {fire, actions: action ? [{type: action}] : []})
    events.push(...s.events)
    s.events.length = 0
  }
  return events
}

const messages = events => events.filter(e => e.type === 'log').map(e => e.text)
const incoming = (from, damage, to = [0, 0, 0]) => ({from, damage, to})

test('a selected crossing drone takes priority over the nose contact in a rotated, moving frame', () => {
  const crossing = drone('crossing', [7800, 220, -1650], {v: [100, 55, -270], hp: 16})
  const centre = drone('centre', [9500, 180, -2700])
  const s = scene(crossing, centre)
  s.flight = {p: [10400, 180, -2700], v: [120, 0, 260], q: [0, Math.SQRT1_2, 0, Math.SQRT1_2]}
  const [fire] = run(s, 1, true)
  assert.equal(fire.type, 'fire')
  assert.deepEqual(fire.from, s.combat.bolts[0].p)
  assert.ok(fire.from[0] < s.flight.p[0] && s.combat.bolts[0].v[0] < -2400)
  const velocity = s.combat.bolts[0].v
  const travel = (fire.to[0] - fire.from[0]) / velocity[0]
  for (let i = 0; i < 3; i++) {
    assert.ok(Math.abs(fire.to[i] - fire.from[i] - velocity[i] * travel) < 1e-6)
    assert.ok(Math.abs(fire.to[i] - crossing.p[i] - crossing.v[i] * travel) < 1e-6)
  }
  assert.equal(crossing.hp, 16)
  const events = run(s, 80)
  assert.equal(events.filter(e => e.type === 'blast').length, 1)
  assert.equal(events.filter(e => e.type === 'impact').length, 1)
  assert.equal(s.stats.kills, 1)
  assert.equal(crossing.dead, true)
  assert.equal(crossing.hp, 0)
  assert.equal(centre.hp, 100)
  assert.equal(s.combat.lock, 0)
})

test('a fast round hits the first swept contact, once, even between tick endpoints', () => {
  const far = drone('far', [0, 0, -111.25], {r: 1})
  const near = drone('near', [0, 0, -106.25], {r: 1, hp: 1})
  const s = scene(far, near)
  run(s, 1, true)
  run(s)
  assert.equal(near.hp, 1)
  run(s, 100)
  assert.equal(near.hp, 0)
  assert.equal(far.hp, 100)
  assert.equal(s.stats.kills, 1)
  assert.equal(s.combat.bolts.length, 0)
})

test('snap aim leaves the rescue selection, friendly drones and the pod intact', () => {
  const pod = drone('pod', [36, 0, -200], {kind: 'pod', hostile: false})
  const escort = drone('escort', [70, 0, -400], {hostile: false})
  const threat = drone('threat', [160, 0, -900])
  const s = scene(pod, escort, threat)
  run(s, 90, true)
  assert.equal(s.target, pod.id)
  assert.equal(s.combat.lock, 0)
  assert.deepEqual(s.entities.map(e => e.hp), [100, 100, 0])
  assert.equal(s.stats.kills, 1)
})

test('twin rails reach 3.2 km and free fire does not bend towards distant or aft contacts', () => {
  const edge = drone('edge', [0, 0, -3200])
  const far = drone('far', [0, 0, -3500])
  const aft = drone('aft', [0, 0, 500])
  const s = scene(edge, far, aft)
  const burst = run(s, 10, true).filter(e => e.type === 'fire')
  assert.equal(burst.length, 2)
  assert.ok(burst[0].from[0] * burst[1].from[0] < 0)
  run(s, 70)
  assert.ok(edge.hp < 100)
  edge.dead = true
  s.target = far.id
  assert.match(messages(run(s, 20, true))[0], /range/i)
  s.target = aft.id
  assert.match(messages(run(s, 20, true))[0], /align/i)
  run(s, 80)
  assert.deepEqual([far.hp, aft.hp], [100, 100])
  assert.equal(s.combat.bolts.length, 0)
  assert.equal(s.combat.lock, 0)
})

test('a new designation needs its own lock and cannot divert a missile in flight', () => {
  const a = drone('a', [0, 0, -800])
  const b = drone('b', [1700, 0, -3000], {v: [-75, 40, 0]})
  const s = scene(a, b)
  const c = s.combat
  assert.equal(c.missiles, 72)
  assert.match(messages(run(s, 1, false, 'missile'))[0], /lock/i)
  run(s, 40)
  assert.equal(c.lock, 1)
  s.target = b.id
  run(s, 1, false, 'missile')
  assert.ok(c.lock < .1)
  assert.equal(c.missiles, 72)
  run(s, 40)
  const [launch] = run(s, 1, false, 'missile')
  assert.equal(launch.type, 'missile')
  assert.ok(c.bolts[0].v[1] > 0)
  assert.equal(c.missiles, 71)
  assert.equal(s.stats.missiles, 1)
  assert.match(messages(run(s, 1, false, 'missile'))[0], /cycling/i)
  s.target = a.id
  run(s, 170)
  assert.deepEqual([a.hp, b.hp], [100, 0])
  const [second] = run(s, 1, false, 'missile')
  assert.notEqual(second.from[2], launch.from[2])
  run(s, 100)
  assert.equal(c.missiles, 70)
  assert.deepEqual(s.stats, {kills: 2, missiles: 2})
})

test('refusals give actionable reasons, throttle repeated commands and spend no ammo', () => {
  const s = scene()
  const tryR = () => messages(run(s, 1, false, 'missile'))[0]
  const warnings = messages(run(s, 120, false, 'missile'))
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /Tab/)
  assert.equal(messages(run(s, 60, false, 'missile')).length, 1)
  const d = drone('d', [0, 0, -4800])
  s.entities.push(d)
  s.target = d.id
  assert.match(tryR(), /range.*G to close/i)
  s.flight.assist = true
  assert.match(tryR(), /range.*Closing/i)
  d.p = [0, 0, 1000]
  assert.match(tryR(), /Assist aligning/i)
  s.power.weapons = 0
  assert.match(tryR(), /power/i)
  assert.equal(messages(run(s, 60, true)).length, 0)
  s.power.weapons = 200
  s.landed = true
  assert.match(tryR(), /launch/i)
  s.landed = false
  s.view = 'walk'
  assert.match(tryR(), /helm/i)
  assert.equal(s.combat.missiles, 72)
  s.view = 'chase'
  s.combat.missiles = 0
  assert.match(tryR(), /empty/i)
  assert.equal(s.stats.missiles, 0)
  assert.deepEqual(s.combat.bolts, [])
})

test('weapon power governs firing and tracking, sustained heat trips and clears automatically', () => {
  const slow = scene(drone('slow', [0, 0, -1700]))
  const normal = scene(drone('normal', [0, 0, -1700], {hp: 10000}))
  slow.power.weapons = 100
  const count = s => run(s, 40, true).filter(e => e.type === 'fire').length
  assert.ok(count(slow) < count(normal))
  assert.ok(slow.combat.lock < normal.combat.lock)
  for (let i = 0; i < 300 && !normal.combat.overheated; i++) run(normal, 1, true)
  assert.equal(normal.combat.heat, 1)
  const cooling = run(normal, 60, true)
  assert.equal(cooling.some(e => e.type === 'fire'), false)
  assert.equal(messages(cooling).length, 1)
  assert.equal(run(normal, 1, true, 'missile')[0].type, 'missile')
  assert.ok(run(normal, 90, true).some(e => e.type === 'fire'))
  run(normal, 300)
  assert.equal(normal.combat.heat, 0)
  assert.equal(run(normal, 1, true)[0].type, 'fire')
})

test('point defence picks the earliest predicted hit, ignores a miss and can be saturated', () => {
  const s = scene()
  const miss = incoming([0, 60, -100], 2, [0, 60, 0])
  const later = incoming([0, 0, -400], 9)
  const urgent = incoming([180, -30, 0], 7)
  s.combat.incoming.push(miss, later, urgent)
  const volley = run(s)
  assert.equal(s.combat.incoming.length, 0)
  assert.equal(volley.filter(e => e.type === 'fire' && e.enemy).length, 3)
  assert.deepEqual(volley.find(e => e.type === 'fire' && e.defence).to, urgent.from)
  assert.equal(s.damage.hits.length, 0)
  later.from[2] = -8000
  run(s, 330)
  assert.equal(s.combat.bolts.length, 0)
  assert.equal(s.damage.hits.length, 1)
  const [hit] = s.damage.hits
  assert.equal(hit.amount, 9)
  assert.equal(hit.source, 'drone')
  assert.ok(Math.abs(Math.hypot(...hit.p) - 33) < 1e-6)
})

test('the heavier shot wins a defence tie and lateral flight can evade an entire volley', () => {
  const s = scene()
  s.combat.incoming.push(incoming([0, 0, -400], 3), incoming([400, 0, 0], 12))
  run(s, 120)
  assert.deepEqual(s.damage.hits.map(h => h.amount), [3])
  s.flight.v = [150, 0, 0]
  s.combat.incoming.push(incoming([0, 0, -1400], 7), incoming([0, 100, 1600], 10))
  const evasion = run(s, 310)
  assert.equal(evasion.some(e => e.defence || e.type === 'impact'), false)
  assert.equal(s.damage.hits.length, 1)
  assert.equal(s.combat.bolts.length, 0)
})

test('watch posts protect an unattended helm, respect standby and require power', () => {
  const s = scene()
  s.combat.incoming.push(incoming([0, 0, -500], 8))
  run(s, 1, false, 'defence')
  run(s, 60)
  assert.equal(s.damage.hits.length, 1)
  run(s, 1, false, 'defence')
  s.view = 'walk'
  s.combat.incoming.push(incoming([0, 0, -800], 10))
  assert.ok(run(s, 180, true).some(e => e.defence))
  assert.equal(s.combat.heat, 0)
  s.power.weapons = 0
  s.combat.incoming.push(incoming([0, 0, -600], 12))
  run(s, 60)
  assert.deepEqual(s.damage.hits.map(h => h.amount), [8, 12])
})

test('jump and sector changes discard local rounds and stale seeker locks', () => {
  const s = scene(drone('a', [0, 0, -3000]))
  run(s, 60)
  run(s, 1, true, 'missile')
  assert.equal(s.combat.bolts.length, 2)
  s.place = 'moon'
  s.entities = [drone('a', [0, 0, -500])]
  run(s)
  assert.equal(s.combat.bolts.length, 0)
  assert.ok(s.combat.lock < .1)
  run(s, 60, true)
  s.nav.jumping = true
  s.combat.incoming.push(incoming([0, 0, -50], 20))
  assert.match(messages(run(s, 1, true, 'missile'))[0], /jump/i)
  assert.equal(s.combat.lock, 0)
  assert.deepEqual(s.combat.bolts, [])
  assert.deepEqual(s.combat.incoming, [])
  assert.deepEqual(s.damage.hits, [])
})

test('saving mid-volley reproduces every cue and outcome from JSON alone', () => {
  const s = scene(drone('sweep', [400, 130, -2600], {v: [-180, 0, 30]}))
  run(s, 45)
  s.combat.incoming.push(incoming([0, 200, -1350], 7), incoming([500, 0, -1600], 10))
  run(s, 1, true, 'missile')
  assert.equal(new Set(s.combat.bolts.map(b => b.id)).size, 4)
  const resumed = JSON.parse(JSON.stringify(s))
  assert.deepEqual(run(resumed, 210, true), run(s, 210, true))
  assert.deepEqual(resumed, s)
})

test('five moving contacts in the assist cone can be cleared at balanced power without precision aim', t => {
  const s = scene(
    drone('a', [-640, 20, -1300], {v: [12, 4, 0]}),
    drone('b', [850, 180, -1700], {v: [-15, -12, 0]}),
    drone('c', [300, -200, -2100], {v: [-22, 15, 0]}),
    drone('d', [-520, 220, -2800], {v: [25, 3, 0]}),
    drone('e', [950, -300, -3000], {v: [-20, 0, 0]})
  )
  let lastLaunch = '', strikes = 0
  for (let tick = 0; tick < 60 * 20; tick++) {
    const contact = s.entities.find(e => !e.dead)
    if (!contact) break
    s.target = contact.id
    for (const [i, drone] of s.entities.entries()) {
      if (!drone.dead && tick % 180 === i*36) s.combat.incoming.push(incoming(drone.p, 7))
    }
    const c = s.combat
    const ready = c.lockId === s.target && c.lock === 1 && !c.missileCooldown && lastLaunch !== s.target
    if (ready) lastLaunch = s.target
    const events = run(s, 1, true, ready ? 'missile' : undefined)
    if (events.some(e => e.type === 'impact' && e.amount > 50)) strikes++
  }
  t.diagnostic(`${s.time.toFixed(2)} s, ${strikes}/${s.stats.missiles} missile hits, ${s.damage.hits.length} incoming hits`)
  assert.equal(s.stats.kills, 5)
  assert.ok(strikes > 0, 'a missile should beat sustained rail fire to an active target')
  assert.ok(s.damage.hits.reduce((total, hit) => total + hit.amount, 0) < 100)
})
