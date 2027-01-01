import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { createEffects } from '../effects.mjs'

// Reuse the viewer's Three installation, or the one on NODE_PATH in a bare
// game checkout. Simulation-only test runs need no graphics dependencies.
const require = createRequire(new URL('../../viewer/package.json', import.meta.url))
let THREE
try {
  THREE = require('three')
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error
}

function check(name, run) {
  test(name, { skip: !THREE && 'Requires the viewer Three.js dependency' }, t => {
    const group = new THREE.Group()
    group.position.set(10, 28, -33)
    group.rotation.y = .48
    const fx = createEffects(THREE, group)
    t.after(fx.dispose)
    const s = {
      place: 'rings', time: 2, combat: { bolts: [] },
      flight: { p: [100, -200, 300], v: [0, 0, -20], q: [0, 0, 0, 1] },
    }
    run({ fx, group, s, trails: group.getObjectByName('Flight trails'),
      light: group.getObjectByName('Plasma light'), field: group.getObjectByName('Shield facets') })
  })
}

const xyz = (mesh, name, i = 0) => new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes[name], i).toArray()
const idle = group => group.children.every(child => !child.visible)

check('rounds stay in inertial space, trail velocity and distinguish hostile fire', ({ fx, s, trails, light, group }) => {
  s.combat.bolts.push(
    { p: [110, -201, -800], v: [0, 0, -1000], kind: 'round', ttl: 1 },
    { p: [200, -210, -700], v: [0, 0, 1000], enemy: true, ttl: .3 },
    { p: [0, 0, 0], ttl: 0 }, { p: [NaN, 0, 0] },
  )
  const before = structuredClone(s)
  fx.update(s, 1/60)
  assert.deepEqual(s, before)
  assert.deepEqual(group.position.toArray(), [10, 28, -33])
  assert.equal(group.rotation.y, .48)
  assert.equal(trails.geometry.instanceCount, 2)
  assert.equal(light.geometry.instanceCount, 2)
  assert.deepEqual(xyz(trails, 'aHead'), s.combat.bolts[0].p)
  assert.deepEqual(xyz(light, 'aCentre', 1), s.combat.bolts[1].p)
  assert.deepEqual(xyz(trails, 'aTail'), [110, -201, -755])
  assert.deepEqual(xyz(trails, 'aTail', 1), [200, -210, -745])
  const colour = light.geometry.attributes.aLight
  assert(colour.getZ(0) > colour.getX(0) && colour.getX(1) > colour.getZ(1))
  s.combat.bolts.length = 0
  fx.update(s, 1/60)
  assert(idle(group))
})

check('a launch draws one travelling shot and instantaneous fire stops at its endpoint', ({ fx, s, trails }) => {
  const from = [100, -200, 250], to = [100, -200, -600]
  s.combat.bolts.push({ p: [100, -200, 230], v: [0, 0, -1200], kind: 'round', ttl: 1 })
  fx.event({ type: 'fire', from, to }, s)
  fx.update(s, .02)
  assert.equal(trails.geometry.instanceCount, 1)
  assert.deepEqual(xyz(trails, 'aHead'), s.combat.bolts[0].p)
  s.combat.bolts.length = 0
  fx.event({ type: 'fire', from: to, to: from, enemy: true }, s)
  fx.update(s, .05)
  assert.deepEqual(xyz(trails, 'aHead'), [100, -200, -175])
  fx.update(s, .06)
  assert.deepEqual(xyz(trails, 'aHead'), from)
  fx.update(s, .04)
  assert.equal(trails.geometry.instanceCount, 0)
})

check('a guided missile leaves its actual turns behind for a short time', ({ fx, s, trails, group }) => {
  const bolt = { id: 0, kind: 'missile', v: [0, 0, -400], ttl: 3 }
  s.combat.bolts.push(bolt)
  for (const p of [[100, -200, 100], [100, -200, 80], [115, -200, 67]]) {
    bolt.p = p
    fx.update(s, .05)
  }
  s.combat.bolts.length = 0
  fx.update(s, .05)
  assert.equal(trails.geometry.instanceCount, 2)
  assert.deepEqual(xyz(trails, 'aTail'), [100, -200, 100])
  assert.deepEqual(xyz(trails, 'aHead'), xyz(trails, 'aTail', 1))
  assert.deepEqual(xyz(trails, 'aHead', 1), [115, -200, 67])
  fx.update(s, .3)
  assert(idle(group))
})

check('shield pulses follow the ship, freeze on pause and resolve coincident hits', ({ fx, s, field }) => {
  s.flight.q = [0, 1, 0, 0]
  fx.event({ type: 'shield', p: s.flight.p }, s)
  fx.event({ type: 'shield', p: [200, -200, 300] }, s)
  fx.update(s, .08)
  const hits = field.material.uniforms.hits.value
  assert(field.visible)
  assert.equal(hits[0].z, 1)
  assert.equal(hits[1].x, 1)
  const saved = hits.map(h => h.toArray())
  s.paused = true
  fx.update(s, 10)
  assert.deepEqual(hits.map(h => h.toArray()), saved)
  s.paused = false
  s.flight.p[2] -= 3
  fx.update(s, .15)
  assert.deepEqual(field.position.toArray(), s.flight.p)
  fx.update(s, .5)
  assert(!field.visible)
})

check('sector changes and rewinds discard old sparks while preserving new arrival cues', ({ fx, s, group, trails, light }) => {
  const p = [180, -212, -1000]
  fx.event({ type: 'blast', p }, s)
  p[0] = 90
  fx.update(s, .06)
  assert.equal(xyz(light, 'aCentre')[0], 180)
  assert(trails.geometry.instanceCount > 30)
  s.place = 'earth'
  fx.update(s, 1/60)
  assert(idle(group))
  for (const type of ['jump', 'arrival']) {
    s.place = type === 'jump' ? 'rings' : 'orbit'
    s.flight.q = [0, Math.SQRT1_2, 0, Math.SQRT1_2]
    fx.event({ type }, s)
    fx.update(s, .32)
    assert.deepEqual(xyz(light, 'aCentre'), [-350, -200, 300])
    assert(trails.geometry.instanceCount > 50)
    const a = xyz(trails, 'aTail'), b = xyz(trails, 'aHead')
    assert(b[0] > a[0])
    assert.deepEqual(a.slice(1), b.slice(1))
    fx.update(s, 1)
    assert(idle(group))
  }
  fx.event({ type: 'impact', p }, s)
  s.time = 0
  fx.update(s, 1/60)
  assert(idle(group))
})

check('bursts reuse bounded buffers and dispose only their own resources', ({ fx, group, trails, light, s }) => {
  assert.equal(group.children.length, 3)
  assert(idle(group))
  let disposals = 0
  const originals = group.children.map(mesh => {
    assert.equal(mesh.layers.mask, 1)
    assert(mesh.isMesh && mesh.material.depthTest && !mesh.material.depthWrite)
    for (const resource of [mesh.geometry, mesh.material]) {
      resource.addEventListener('dispose', () => { ++disposals })
    }
    return mesh.geometry.attributes
  })
  for (const type of ['fire', 'missile', 'impact', 'blast', 'shield', 'damage', 'scan', 'log']) {
    fx.event({ type }, s)
  }
  fx.update(s, NaN)
  for (let i = 0; i < 40; ++i) {
    fx.event({ type: 'blast', amount: i * 32, p: [0, i, -500] }, s)
    fx.event({ type: 'shield', from: [0, i, -500] }, s)
  }
  fx.update(s, .14)
  for (const batch of [trails, light]) {
    const { attributes, instanceCount } = batch.geometry
    assert(originals.includes(attributes))
    assert(instanceCount > 0 && instanceCount <= attributes.aLight.count)
    assert(attributes.aLight.array.every(Number.isFinite))
    assert.equal(attributes.aLight.data.updateRanges.length, 1)
  }
  fx.update(s, 2)
  assert(idle(group))
  const sibling = new THREE.Group()
  group.add(sibling)
  fx.dispose()
  fx.dispose()
  assert.equal(disposals, 6)
  assert.deepEqual(group.children, [sibling])
})
