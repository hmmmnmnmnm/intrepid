import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { createCurrent } from '../current.mjs'
import { initPower } from '../power.mjs'
import { initScoop, tickScoop } from '../scoop.mjs'

// Use the same Three installation as the ship viewer (NODE_PATH in a bare
// worktree). No DOM, renderer or graphics context is needed.
const require = createRequire(new URL('../../viewer/package.json', import.meta.url))
let T
try {
  T = require('three')
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error
}

const dt = 1 / 60
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < .0001, actual + ' vs ' + expected)
function check(name, run) {
  test(name, { skip: !T && 'Requires the viewer Three.js dependency' }, t => {
    const s = {
      seed: 7, mode: 'campaign', events: [], place: 'jovian', target: 'stream',
      entities: [{ id: 'stream', r: 80, p: [0, 0, -320] }],
      flight: { p: [0, 0, 0], v: [0, 0, 0] },
    }
    initPower(s)
    initScoop(s)
    tickScoop(s, dt, { actions: [{ type: 'scoop' }, { type: 'assist' }] })
    const group = new T.Group(), sibling = new T.Group()
    group.add(sibling)
    const api = createCurrent(T, group)
    t.after(api.dispose)
    const banks = group.getObjectByName('Storm banks')
    const bolt = group.getObjectByName('Sheet lightning')
    run({ s, q: s.scoop, api, group, sibling, banks, bolt, field: banks.parent, u: banks.material.uniforms })
  })
}

check('storm draws in both lenses, owns only its layer and frees every resource once', ({
  group, sibling, api, s, field, u,
}) => {
  group.position.set(4, 1, 42)
  group.rotation.y = .45
  const before = structuredClone(s)
  api.update(s, dt)
  assert.deepEqual(s, before)
  assert.deepEqual(group.position.toArray(), [4, 1, 42])
  assert.equal(group.rotation.y, .45)
  assert.ok(field.visible)
  assert.ok(field.children.length <= 5)
  const tile = u.grain.value, resources = new Set([tile])
  assert.ok(tile.isDataTexture && tile.generateMipmaps)
  assert.ok(tile.image.data.byteLength <= 128 * 128 * 4)
  let triangles = 0
  for (const mesh of field.children) {
    assert.ok(mesh.layers.isEnabled(0) && mesh.layers.isEnabled(1))
    assert.ok(mesh.isMesh && !mesh.frustumCulled)
    const { geometry, material } = mesh
    resources.add(geometry).add(material)
    assert.ok(material.transparent && material.depthTest && !material.depthWrite && material.forceSinglePass)
    for (const a of Object.values(geometry.attributes)) assert.ok(a.array.every(Number.isFinite))
    for (const index of geometry.index.array) assert.ok(index < geometry.attributes.position.count)
    triangles += geometry.index.count / 3 * (geometry.instanceCount ?? 1)
  }
  assert.ok(triangles < 10000)
  api.update({}, dt)
  assert.ok(!field.visible)
  api.update(s, dt)
  assert.ok(field.visible)
  api.update({ scoop: { active: false } }, dt)
  assert.ok(!field.visible)
  assert.ok(group.visible && sibling.visible)
  let freed = 0
  for (const r of resources) r.addEventListener('dispose', () => ++freed)
  api.dispose()
  api.dispose()
  assert.deepEqual(group.children, [sibling])
  assert.equal(freed, resources.size)
})

check('stream shoulders match the live throat and the next two bends of a manual pass', ({ s, q, u, api }) => {
  for (let i = 0; i < 180; ++i) tickScoop(s, dt, { yaw: .4, pitch: -.25 })
  q.speed = 275
  assert.ok(!q.guided && q.x > 0 && q.altitude < 1200)
  api.update(s, dt)
  const path = u.path.value, x = q.x, altitude = q.altitude
  near(u.drift.value.x, -x)
  near(u.drift.value.y, 1200 - altitude)
  near(u.travel.value.z, q.speed)
  for (let bend = 0; bend < 3; ++bend) {
    if (bend) for (let i = 0; i < 60; ++i) tickScoop(s, dt)
    near(path[bend * 4], q.targetX - x)
    near(path[bend * 4 + 1], q.targetAltitude - altitude)
  }
  api.update(s, dt)
  near(u.travel.value.x, q.distance)
  near(u.travel.value.y, q.time)
  assert.equal(u.capture.value, 0)
})

check('the banks pass aft without jumping or reseeding at a row boundary or on reload', ({
  q, s, banks, api, u,
}) => {
  const { bank, shape } = banks.geometry.attributes
  function cells() {
    const found = new Map()
    for (let i = 0; i < bank.count; ++i) {
      const p = new T.Vector3().fromBufferAttribute(bank, i).add(u.drift.value)
      if (i) assert.ok(bank.getZ(i) > bank.getZ(i - 1))
      if (p.z < -80 && p.z > -2800) found.set(shape.getZ(i), p)
    }
    return found
  }
  q.distance = 307
  api.update(s, dt)
  const version = bank.version
  q.distance = 319
  api.update(s, dt)
  const a = cells()
  assert.equal(bank.version, version)
  q.distance = 321
  api.update(s, dt)
  const b = cells()
  assert.ok(a.size > 48 && b.size > 48 && bank.version > version)
  for (const [seed, p] of a) {
    const next = b.get(seed)
    assert.ok(next)
    near(p.x, next.x)
    near(p.y, next.y)
    near(p.z + 2, next.z)
  }
  const saved = structuredClone(s)
  const positions = bank.array.slice(), knots = u.path.value.slice()
  q.distance += 6200
  q.time += 20
  q.pass++
  api.update(s, .2)
  assert.notDeepEqual(bank.array, positions)
  api.update(saved, 0)
  assert.deepEqual(bank.array, positions)
  assert.deepEqual(u.path.value, knots)
  saved.paused = true
  api.update(saved, 7)
  assert.deepEqual(cells(), b)
  near(u.travel.value.y, saved.scoop.time)
})

function lens(fov, aspect, y, z, aim) {
  const camera = new T.PerspectiveCamera(fov, aspect, .07, 62000)
  camera.position.set(0, y, z)
  camera.lookAt(0, aim, -20 - Math.abs(z))
  camera.updateMatrixWorld()
  return camera
}

check('a guided skim keeps banks in both views and rare discharges clear of the central sight', ({
  s, q, banks, bolt, field, u, api,
}) => {
  const lenses = [lens(50, 16 / 9, 26, 105, 8), lens(34, 4, 2.7, -44, 2.7)]
  const { bank } = banks.geometry.attributes
  const p = new T.Vector3()
  let lit = 0, frames = 0, bursts = 0, wasLit = false, best = 0
  const sides = new Set()
  while (q.active && frames < 1800) {
    api.update(s, dt)
    best = Math.max(best, u.capture.value)
    if (!(frames % 30)) {
      for (const lens of lenses) {
        let left = 0, right = 0
        for (let i = 0; i < bank.count; ++i) {
          p.fromBufferAttribute(bank, i).add(u.drift.value)
          if (p.z > -165 || p.z < -2160) continue
          p.applyEuler(field.rotation).project(lens)
          if (Math.abs(p.y) > .96 || Math.abs(p.x) > .96) continue
          if (p.x < -.2) ++left
          if (p.x > .2) ++right
        }
        assert.ok(left > 1 && right > 1)
      }
    }
    const pulse = u.pulse.value
    assert.equal(bolt.visible, pulse.w > 0)
    if (bolt.visible) {
      if (!wasLit) ++bursts
      sides.add(Math.sign(pulse.x))
      ++lit
      for (const lens of lenses) {
        p.copy(pulse).applyEuler(field.rotation).project(lens)
        assert.ok(Math.abs(p.x) > .21 && Math.abs(p.x) < .9 && Math.abs(p.y) < .65)
      }
    }
    wasLit = bolt.visible
    ++frames
    tickScoop(s, dt)
  }
  api.update(s, dt)
  assert.ok(q.complete && !field.visible)
  assert.ok(bursts >= 1 && bursts <= 3 && lit < frames * .08)
  assert.equal(sides.size, 2)
  assert.equal(best, 1)
})
