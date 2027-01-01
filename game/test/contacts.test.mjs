import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { initContacts, spawnWave, tickContacts } from '../contacts.mjs'
import { createDrones } from '../drone-art.mjs'
import { add, dist, dot, forward, len, mul, norm, sub } from '../math.mjs'

const dt = 1 / 60
const skirmish = { actions: [{ type: 'skirmish' }] }

function state(mode = 'campaign') {
  const s = {
    mode, seed: 7, place: 'rings', landed: false, paused: false, target: '',
    flight: { p: [0,0,0], v: [0,0,0], q: [0,0,0,1] }, entities: [], events: [],
    mission: { result: 'playing' }, nav: { jumping: false }, combat: { incoming: [] },
  }
  initContacts(s)
  return s
}

function advance(s, ticks) {
  for (let i = 0; i < ticks; i++) tickContacts(s, dt, { actions: [] })
}

test('quiet until requested, sandbox rematches do not stack or recycle IDs', () => {
  const s = state()
  tickContacts(s, dt, skirmish)
  assert.deepEqual(s.entities, [])
  const other = { kind: 'drone', id: 'other', hostile: true, hp: 10, p: [0,0,-600] }
  s.entities.push(other)
  advance(s, 1200)
  assert.deepEqual(s.combat.incoming, [])
  s.mode = 'sandbox'
  tickContacts(s, dt, skirmish)
  const first = s.entities.slice(1)
  assert.equal(first.length, 4)
  assert.equal(s.target, first[0].id)
  tickContacts(s, dt, skirmish)
  assert.equal(s.entities.length, 5)
  for (const e of first) e.dead = true
  advance(s, 1200)
  assert.deepEqual(s.combat.incoming, [])
  tickContacts(s, dt, skirmish)
  assert.equal(s.entities.length, 5)
  assert.ok(s.entities.includes(other))
  assert.ok(!first.some(e => s.entities.some(next => next.id === e.id)))
})

test('waves are bounded and face the pilot in an arbitrary inertial frame', () => {
  for (const [n, expected] of [[1, 3], [undefined, 4], [10, 5]]) {
    const s = state()
    s.flight.p = [-2960,404,-9100]
    s.flight.q = [.5,.5,.5,.5]
    const wave = spawnWave(s, n)
    assert.equal(wave.length, expected)
    assert.equal(new Set(wave.map(e => e.id)).size, expected)
    assert.equal(new Set(wave.map(e => e.model)).size, 3)
    assert.ok(dot(wave[0].axis, forward(s.flight.q)) > .998)
    for (const e of wave) {
      const delta = sub(e.p, s.flight.p)
      assert.ok(dot(norm(delta), forward(s.flight.q)) > .9)
      assert.ok(len(delta) > 700 && len(delta) < 1600)
      assert.ok(e.hostile && !e.dead && !e.scanned && e.hp === e.maxHp && e.hp > 0)
    }
    assert.deepEqual(spawnWave(s), [])
  }
})

test('full visible wind-ups, staggered fire, immutable combat queue snapshots', () => {
  const s = state()
  s.entities.push({ kind: 'derelict', r: 265, p: [0,0,-440] })
  const wave = spawnWave(s, 5)
  let last = 0
  const shooters = new Set()
  for (let tick = 1; tick <= 18 * 60; tick++) {
    const previous = wave.map(e => e.charge)
    tickContacts(s, dt)
    assert.ok(wave.filter(e => e.charge > 0).length <= 1)
    if (!s.combat.incoming.length) continue
    assert.ok(tick >= 7 * 60 && tick - last >= 2.4 * 60)
    assert.equal(s.combat.incoming.length, 1)
    const shot = s.combat.incoming.shift()
    const shooter = wave.findIndex(e => e.flash === 1)
    assert.ok(previous[shooter] > .98)
    assert.ok(shot.damage > 0 && shot.damage <= 12)
    assert.deepEqual(shot, { from: wave[shooter].p, to: s.flight.p, damage: shot.damage })
    assert.notEqual(shot.from, wave[shooter].p)
    assert.notEqual(shot.to, s.flight.p)
    shooters.add(shooter)
    last = tick
  }
  assert.equal(shooters.size, 5)
  assert.equal(s.events.filter(e => e.type === 'log').length, 1)
})

test('no shots after death, loss of hostility, sector change, pause, jump or game end', () => {
  const s = state()
  const [lead, ...rest] = spawnWave(s)
  for (const e of rest) e.dead = true
  advance(s, 390)
  assert.ok(lead.charge > .7)
  for (const change of [
    s => { s.entities[0].dead = true }, s => { s.entities[0].hp = 0 },
    s => { s.entities[0].hostile = false }, s => { s.entities.length = 0 },
    s => { s.place = 'earth' }, s => { s.paused = true }, s => { s.landed = true },
    s => { s.nav.jumping = true }, s => { s.mission.result = 'won' },
    s => { s.mission.result = 'lost' },
  ]) {
    const copy = structuredClone(s)
    change(copy)
    advance(copy, 90)
    assert.deepEqual(copy.combat.incoming, [])
  }
})

test('losing sight or range cancels the shot, with no catch-up burst', () => {
  for (const cover of [true, false]) {
    const s = state()
    const [lead, ...rest] = spawnWave(s)
    for (const e of rest) e.dead = true
    advance(s, 375)
    assert.ok(lead.charge > .5)
    if (cover) s.entities.push({ kind: 'rock', r: 75, p: mul(lead.p, .5) })
    else s.flight.p = [0,0,4000]
    advance(s, 1)
    assert.equal(lead.charge, 0)
    if (cover) s.entities.pop()
    else s.flight.p = [0,0,0]
    advance(s, 180)
    assert.deepEqual(s.combat.incoming, [])
    advance(s, 660)
    assert.equal(s.combat.incoming.length, 1)
  }
})

test('save and resume preserve steering and attacks, sighting does not move the formation', () => {
  const s = state()
  spawnWave(s)
  advance(s, 374)
  const resumed = JSON.parse(JSON.stringify(s))
  resumed.flight.q = [0,1,0,0]
  advance(s, 900)
  advance(resumed, 900)
  assert.deepEqual(resumed.entities, s.entities)
  assert.deepEqual(resumed.combat.incoming, s.combat.incoming)
})

test('matching velocity settles at the assist stop without towing the player, boost stays in range', () => {
  for (const [direction, slot] of [[0, 0], [0, 4], [1, 0], [-1, 0]]) {
    const s = state()
    const wave = spawnWave(s, 5), ship = s.flight
    const target = wave[slot]
    for (let i = 0; i < (direction ? 900 : 2400); i++) {
      if (direction) ship.v[2] = direction * Math.min(540, i * dt * 98)
      else {
        const ray = sub(target.p, ship.p)
        const goal = add(target.v, mul(norm(ray), Math.min(280, (len(ray) - 500) * .9)))
        const dv = sub(goal, ship.v)
        ship.v = add(ship.v, mul(dv, Math.min(1, dt * 98 / Math.max(1, len(dv)))))
      }
      ship.p = add(ship.p, mul(ship.v, dt))
      tickContacts(s, dt)
      if (!direction && i >= 1200) {
        assert.ok(Math.abs(dist(ship.p, target.p) - 500) < 10)
        assert.ok(len(ship.v) < 30 && len(ship.p) < 1500)
      }
      for (const e of wave) {
        const range = dist(ship.p, e.p)
        assert.ok(range > 300 && range < 1800)
        for (const other of wave) if (other !== e) assert.ok(dist(e.p, other.p) > e.r + other.r)
      }
    }
  }
})

test('Three geometry follows inertial contacts on layer 0 and releases owned resources', t => {
  const require = createRequire(new URL('../../viewer/package.json',import.meta.url))
  let T
  try { T = require('three') } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error
    return t.skip('Three.js unavailable in this checkout')
  }
  const s = state(), group = new T.Group(), other = new T.Group()
  group.add(other)
  group.rotation.set(.45, .75, -.6)
  group.position.set(10, 20, 30)
  const art = createDrones(T, group)
  art.update(s, dt)
  assert.deepEqual(group.children, [other])
  const wave = spawnWave(s, 5)
  art.update(s, dt)
  const resources = new Set()
  const lenses = []
  for (const [i, root] of group.children.slice(1).entries()) {
    assert.deepEqual(root.position.toArray(), wave[i].p)
    const eye = new T.Vector3(0,0,1).applyQuaternion(root.quaternion)
    assert.ok(eye.dot(root.position.clone().normalize()) < -.999)
    let draws = 0
    root.traverse(node => {
      assert.equal(node.layers.mask, 1)
      if (!node.isMesh) return
      draws++
      if (node.material.isMeshBasicMaterial && !node.material.transparent) lenses.push(node.material.color)
      resources.add(node.material)
      resources.add(node.geometry)
      assert.ok(node.geometry.attributes.position.array.every(Number.isFinite))
    })
    assert.ok(draws > 0 && draws <= 4)
  }
  assert.equal(group.children.length, 6)
  assert.ok(lenses[0].r > 10 * lenses[0].g)
  const idle = lenses[1].clone()
  wave[0].charge = .99
  art.update(s, dt)
  assert.ok(lenses[0].g > .5 * lenses[0].r && lenses[0].b > .5 * lenses[0].r)
  assert.ok(lenses[1].equals(idle))
  for (const resource of resources) resource.addEventListener('dispose', () => resources.delete(resource))
  wave[1].dead = true
  art.update(s, dt)
  assert.equal(group.children.length, 5)
  s.entities = []
  art.update(s, dt)
  assert.deepEqual(group.children, [other])
  art.dispose()
  assert.equal(resources.size, 0)
  assert.deepEqual(group.children, [other])
})
