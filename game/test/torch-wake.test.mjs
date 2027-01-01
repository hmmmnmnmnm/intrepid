import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import * as stations from '../../viewer/stage/stations.js'
import { createTorchWake } from '../torch-wake.mjs'

const require = createRequire(new URL('../../viewer/package.json', import.meta.url))
let T
try {
  T = require('three')
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error
}

function check(name, run) {
  test(name, { skip: !T && 'Requires the viewer Three.js dependency' }, t => {
    const group = new T.Group()
    const wake = createTorchWake(T, group, stations)
    t.after(wake.dispose)
    const s = { place: 'orbit', view: 'chase',
      flight: { v: [0, 0, -60], q: [0, 0, 0, 1], speed: 60, thrust: 1 } }
    const [face, jets] = group.children
    const tick = (n = 1) => { for (let i = 0; i < n; ++i) wake.update(s, 1/60) }
    run({ group, wake, face, jets, s, tick, u: jets.material.uniforms })
  })
}

check('two single-pass batches register with both sets of louvres', ({ group, face, jets, s, tick, u }) => {
  const { nozzleStation, nozzleWidth, nozzleOffset, design: { engine } } = stations
  const rows = engine.louvres + 1
  const pitch = (engine.exitHeight - .671) / rows
  assert.equal(group.children.length, 2)
  assert(!face.visible && !jets.visible)
  const before = structuredClone(s)
  tick()
  assert.deepEqual(s, before)
  assert.equal(u.aperture.value * 2, nozzleWidth - .554)
  assert.equal(u.pitch.value, pitch)
  for (const mesh of group.children) {
    const { material, geometry, position } = mesh
    assert(mesh.visible && mesh.layers.mask === 1)
    assert(material.transparent && material.depthTest && !material.depthWrite)
    assert(material.forceSinglePass && material.blending === T.AdditiveBlending)
    assert.equal(position.y, 1.25)
    assert(position.z >= nozzleStation && position.z < nozzleStation + .16)
    assert.equal(geometry.instanceCount, 2 * rows)
    const slots = geometry.attributes.slot
    for (let i = 0; i < geometry.instanceCount; ++i) {
      assert.equal(slots.getX(i), Math.fround(i < rows ? -nozzleOffset : nozzleOffset))
      assert.equal(slots.getY(i), Math.fround((i % rows - engine.louvres / 2) * pitch))
    }
  }
  assert(jets.position.z > face.position.z)
  assert(u.reach.value > 12 && u.reach.value < 25)
})

check('rotated ship uses forward impulse and ignores side jets and braking between ticks', ({ s, jets, u, tick }) => {
  // A ninety degree yaw puts ship forward on world -X, across the initial drift.
  const f = s.flight
  f.q = [0, Math.SQRT1_2, 0, Math.SQRT1_2]
  tick()
  assert(!jets.visible)
  f.v[0] -= 1
  tick(30)
  assert(jets.visible && u.burn.value > .99)
  f.v[0] += 1
  tick(60)
  assert(!jets.visible)
  f.v[1] += 1
  tick(30)
  assert(!jets.visible)
  f.v = [-3, 5, -60]
  tick(60)
  assert(Math.abs(u.burn.value - .6) < .001)
})

check('the throat ignites ahead of the wake, then both decay to the viewer discharge', ({ s, u, jets, tick }) => {
  s.flight.thrust = 0
  tick()
  const idle = u.reach.value
  assert(!jets.visible)
  s.flight.thrust = 1
  s.flight.v[2] -= 1
  tick()
  const initialHeat = u.burn.value, initialLength = u.reach.value
  tick(60)
  assert(jets.visible && initialHeat > (initialLength - idle) / (u.reach.value - idle))
  const full = u.reach.value
  s.flight.thrust = 0
  tick()
  assert(u.burn.value > 0 && u.burn.value < 1 && u.reach.value < full)
  tick(60)
  assert(!jets.visible && u.reach.value < idle + .05)
})

check('camera handoff preserves the same burn and flow at 30 and 120 Hz', ({ s, wake, u, jets }) => {
  const other = new T.Group()
  const fast = createTorchWake(T, other, stations)
  const slot = jets.geometry.attributes.slot
  try {
    s.view = 'cockpit'
    s.flight.thrust = 0
    wake.update(s, 0)
    fast.update(s, 0)
    for (const power of [1, .22, 0, .65]) {
      s.flight.thrust = power
      s.flight.v[2] -= power
      wake.update(s, 1/30)
      for (let i = 0; i < 4; ++i) fast.update(s, 1/120)
    }
    assert(!jets.visible)
    s.view = 'chase'
    wake.update(s, 0)
    assert(jets.visible && u.burn.value > 0)
    for (const key of ['burn', 'reach', 'cycle']) {
      assert(Math.abs(u[key].value - other.children[1].material.uniforms[key].value) < 1e-10)
    }
    assert.equal(jets.geometry.attributes.slot, slot)
    assert.equal(slot.version, 0)
  } finally {
    fast.dispose()
  }
})

check('hidden states suppress a hot wake immediately and clear cross-sector velocity history', ({ s, face, jets, wake }) => {
  for (const change of [
    { view: 'cockpit' }, { view: 'walk' }, { landed: true }, { place: 'berth' },
    { place: 'warp' }, { nav: { jumping: true } }, { approach: { active: true } },
    { voyage: { outside: true } }, { voyage: { docked: true } }, { voyage: { landedAt: 'moon' } },
  ]) {
    wake.update(s, 0)
    assert(face.visible && jets.visible)
    wake.update({ ...s, ...change }, 0)
    assert(!face.visible && !jets.visible)
  }
  wake.update(s, 0)
  s.place = 'rings'
  s.flight.v[2] = -5
  wake.update(s, .01)
  assert(jets.material.uniforms.burn.value === 1)
  wake.update(null, .01)
  assert(!face.visible && !jets.visible)
})

check('Pelagos responds to local speed and hydrogen flow while orbital velocity stays fixed', ({ s, tick, jets, u }) => {
  s.place = 'jovian'
  s.flight.thrust = 0
  s.scoop = { active: true, speed: 170, open: 1, flow: 0 }
  tick()
  const low = u.burn.value
  s.scoop.speed = 306
  tick(30)
  const fast = u.burn.value
  s.scoop.flow = 11440
  tick(30)
  assert(jets.visible && low < fast && fast < u.burn.value && u.burn.value < 1)
  s.scoop.active = false
  tick(60)
  assert(!jets.visible)
})

check('pause holds the image, reduced motion still tracks power, and cleanup only removes owned resources',
  ({ group, s, wake, tick, u }) => {
    const resources = group.children.flatMap(m => [m.geometry, m.material])
    let disposed = 0
    for (const r of resources) r.addEventListener('dispose', () => ++disposed)
    const neighbour = new T.Group()
    group.add(neighbour)
    tick()
    const phase = u.cycle.value
    s.paused = true
    s.flight.thrust = .4
    tick(10)
    assert.equal(u.burn.value, 1)
    s.paused = false
    wake.update(s, .2, true)
    assert.equal(u.cycle.value, phase)
    assert(u.burn.value < 1)
    tick()
    assert.notEqual(u.cycle.value, phase)
    assert.equal(disposed, 0)
    wake.dispose()
    wake.dispose()
    wake.update(s, .2)
    assert.deepEqual(group.children, [neighbour])
    assert.equal(disposed, resources.length)
  })
