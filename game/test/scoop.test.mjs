import assert from 'node:assert/strict'
import test from 'node:test'
import { initPower, rating, tickPower } from '../power.mjs'
import { initScoop, paintScoop, tickScoop } from '../scoop.mjs'

const dt = 1 / 60
const start = { actions: [{ type: 'scoop' }] }
const guide = { actions: [{ type: 'assist' }] }
const both = { actions: [...start.actions, ...guide.actions] }
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' expected ' + b)
function game(seed = 7) {
  const s = {
    mode: 'campaign', seed, place: 'jovian', events: [], target: 'stream',
    flight: { p: [0, 0, 0], v: [0, 0, 0], q: [0, 0, 0, 1], speed: 0, thrust: .4, assist: true },
    entities: [{ id: 'stream', r: 80, p: [0, 0, -320], dead: false }],
    nav: { jumping: false }, voyage: { docked: false }, approach: { active: false }, view: 'chase',
  }
  initPower(s)
  s.power.propellant *= .72
  initScoop(s)
  return s
}

function run(s, frames, input = {}) {
  for (let i = 0; i < frames && s.scoop.active; i++) tickScoop(s, dt, input)
}

test('requires selected live Pelagos stream, clear helm, range and speed', () => {
  for (const change of [
    s => { s.place = 'orbit' }, s => { s.target = 'station' }, s => { s.entities.length = 0 },
    s => { s.entities[0].dead = true }, s => { s.flight.p[2] = 361 }, s => { s.flight.speed = 45 },
    s => { s.flight.v[1] = -45 }, s => { s.landed = true }, s => { s.voyage.docked = true },
    s => { s.view = 'walk' }, s => { s.nav.jumping = true }, s => { s.approach.active = true },
  ]) {
    const s = game()
    change(s)
    const before = structuredClone(s.power)
    tickScoop(s, dt, start)
    assert.ok(!s.scoop.active && !s.scoop.complete)
    assert.equal(s.events[0].tone, 'warn')
    assert.equal(s.events[0].text, s.scoop.hint)
    assert.deepEqual(s.power, before)
  }
  const s = game()
  s.flight.speed = 44.99
  s.flight.p[2] = 360
  tickScoop(s, dt, guide)
  assert.ok(!s.scoop.active)
  tickScoop(s, dt, start)
  assert.ok(s.scoop.active && !s.scoop.guided)
  assert.equal(s.flight.thrust, 0)
})

test('steering has inertia, throttle holds trim, relief protects saturated intakes', () => {
  const s = game(), q = s.scoop
  tickScoop(s, dt, both)
  assert.ok(q.guided && s.flight.assist)
  run(s, 3, { yaw: 1, pitch: -1, throttle: 1 })
  assert.ok(!q.guided && !s.flight.assist)
  assert.ok(q.x > 0 && q.altitude < 1200 && q.speed > 280)
  assert.ok(q.bank > 0 && q.bank < .3 && q.pitch < 0 && q.pitch > -.16)
  const trim = q.speed, x = q.x
  run(s, 30)
  assert.equal(q.speed, trim)
  assert.ok(q.x > x)
  run(s, 240, { yaw: 1, pitch: -1, throttle: 1 })
  assert.equal(q.speed, 400)
  assert.ok(q.altitude >= 1116 && q.altitude < 1120)
  assert.ok(q.x <= 120 && q.x > 116)
  assert.ok(q.pressure > q.high && q.open < .2)
  assert.match(q.hint, /slow down/)
  assert.equal(q.flow, 0)
  tickScoop(s, dt, guide)
  run(s, 60 * 35)
  assert.ok(q.complete && !q.active && !s.flight.assist)
})

test('a full three-axis reversal shares the 10 g acceleration budget', () => {
  const s = game(), q = s.scoop
  let lateral = 0, vertical = 0
  for (let i = 0; i < 600; i++) {
    const { x, altitude, speed } = q
    const sign = i < 250 ? 1 : -1
    tickScoop(s, dt, { yaw: sign, pitch: sign, throttle: sign, actions: i ? [] : start.actions })
    const vx = (q.x - x) / dt, vy = (q.altitude - altitude) / dt
    const acceleration = Math.hypot(vx - lateral, vy - vertical, q.speed - speed) / dt
    assert.ok(acceleration <= 98.06651, 'Acceleration exceeded at tick ' + i + ': ' + acceleration)
    lateral = vx
    vertical = vy
  }
})

test('guidance follows changing stream, altitude and broad pressure bands on each seed', () => {
  for (const seed of [0, 1, 7, 42, 917, 0xffffffff]) {
    const s = game(seed), q = s.scoop
    const { diamond, propellant } = s.power
    const before = structuredClone(s.flight)
    tickScoop(s, dt, start)
    tickScoop(s, dt, guide)
    let x = 0, altitude = 0, high = -Infinity, low = Infinity, fast = 0, slow = Infinity
    for (let n = 0; n < 60 * 35 && q.active; n++) {
      const progress = q.progress
      tickScoop(s, dt)
      assert.ok(q.progress >= progress && q.progress <= 1)
      assert.ok(q.high - q.low > 11)
      assert.ok(q.open >= 0 && q.open <= 1 && q.quality >= 0 && q.quality <= 1)
      x = Math.max(x, Math.abs(q.x))
      altitude = Math.max(altitude, Math.abs(q.altitude - 1200))
      high = Math.max(high, q.high)
      low = Math.min(low, q.high)
      fast = Math.max(fast, q.speed)
      slow = Math.min(slow, q.speed)
    }
    assert.ok(x > 40 && altitude > 25 && high - low > 11 && fast - slow > 30)
    assert.ok(q.complete && !q.active && !q.guided)
    assert.equal(q.progress, 1)
    assert.equal(q.open, 0)
    assert.equal(q.flow, 0)
    assert.ok(q.time > 15 && q.time < 35)
    near(s.power.propellant - propellant, 200_000)
    near(q.collected, 200_000)
    assert.equal(s.power.diamond, diamond)
    assert.deepEqual(s.flight.p, before.p)
    assert.deepEqual(s.flight.q, before.q)
    assert.equal(s.events.filter(e => e.tone === 'good').length, 1)
  }
})

test('manual piloting can finish the pass faster than unguided coasting', () => {
  const s = game(), idle = game(), q = s.scoop
  tickScoop(s, dt, start)
  tickScoop(idle, dt, start)
  // Tap the keys in response to the visible targets at human cadence.
  const tap = (error, zone) => Math.abs(error) > zone ? Math.sign(error) : 0
  for (let i = 0; i < 160 && q.active; i++) {
    run(s, 15, {
      yaw: tap(q.targetX - q.x, 12),
      pitch: tap(q.targetAltitude - q.altitude, 8),
      throttle: tap((q.low + q.high) / 2 - q.pressure, 3),
    })
    run(idle, 15)
  }
  assert.ok(q.complete && !q.guided)
  assert.ok(q.best >= 3)
  assert.ok(idle.scoop.progress < .6)
  assert.ok(q.collected > idle.scoop.collected * 1.5)
})

test('the bypass works at tank capacity and repeated sandbox passes do not top up rods', () => {
  const s = game()
  s.mode = 'sandbox'
  s.power.propellant = rating.propellant - 8
  tickScoop(s, dt, both)
  run(s, 60 * 35)
  assert.ok(s.scoop.complete)
  near(s.scoop.collected, 8)
  assert.equal(s.power.propellant, rating.propellant)
  tickScoop(s, dt, both)
  assert.ok(s.scoop.active && !s.scoop.complete && s.scoop.progress < .01)
  run(s, 60 * 35)
  assert.ok(s.scoop.complete && s.scoop.pass === 2)
  assert.equal(s.scoop.collected, 0)
  assert.equal(s.power.propellant, rating.propellant)
  assert.equal(s.power.diamond, 10.4)
})

test('a held approach brake does not abort, a fresh hold breaks off, and progress is retained', () => {
  const s = game()
  tickScoop(s, dt, { ...both, brake: true })
  run(s, 150, { brake: true })
  assert.ok(s.scoop.active)
  run(s, 3)
  run(s, 80, { brake: true })
  const { progress, collected } = s.scoop
  assert.ok(progress > 0 && !s.scoop.complete && !s.scoop.active)
  tickScoop(s, dt, both)
  assert.ok(s.scoop.active && s.scoop.progress >= progress && s.scoop.collected >= collected)
  s.place = 'earth'
  const propellant = s.power.propellant
  run(s, 3)
  assert.ok(!s.scoop.active && !s.scoop.open)
  assert.equal(s.power.propellant, propellant)
})

test('pause and a JSON round trip preserve the exact flight trace and power accounting', () => {
  const s = game()
  tickScoop(s, dt, both)
  run(s, 320)
  s.paused = true
  const restored = JSON.parse(JSON.stringify(s))
  run(s, 10, { pitch: 1 })
  assert.deepEqual(s, restored)
  for (const state of [s, restored]) {
    state.paused = false
    run(state, 60 * 35)
    tickPower(state, dt)
    assert.ok(state.power.diamond < 10.4)
    assert.equal(state.power.flow, 0)
  }
  assert.deepEqual(s, restored)
})

test('the shutters close before release and give the helm a single completion cue', () => {
  const s = game(), q = s.scoop
  tickScoop(s, dt, start)
  tickScoop(s, dt, guide)
  assert.ok(q.guided)
  tickScoop(s, dt, guide)
  assert.ok(!q.guided)
  tickScoop(s, dt, guide)
  for (let i = 0; i < 1800 && !q.outbound; i++) tickScoop(s, dt)
  assert.ok(q.outbound && q.active && !q.complete)
  assert.equal(q.progress, 1)
  assert.match(display(s, 1280, 720), /RETRACTING/)
  const atQuota = s.power.propellant
  run(s, 15)
  assert.ok(q.open < 1 && q.open > 0 && q.flow === 0)
  run(s, 60)
  assert.ok(!q.active && q.complete && !q.outbound)
  assert.equal(s.power.propellant, atQuota)
  tickScoop(s, dt)
  assert.equal(s.events.filter(e => e.tone === 'good').length, 1)
  assert.match(s.events.at(-1).text, /carbon and water stored/)
})

// Record CSS-pixel geometry only. The flight shell owns the real canvas.
function display(s, w, h) {
  const labels = [], stack = []
  let clipping = 0
  function point(x, y, name = 'ink') {
    const reserved = (x < 400 && y < 148) || (x > w - 315 && y < 65) ||
      (Math.abs(x - w / 2) < 80 && y > h / 2)
    if (!(x >= 0 && y >= 0 && x <= w && y <= h - 72 && !reserved)) {
      assert.fail(`${w}×${h} ${name} at ${x},${y} outside skim space`)
    }
  }
  const c = {
    font: 'original', globalAlpha: .5,
    save() { stack.push({ ...this }) },
    restore() { Object.assign(this, stack.pop()) },
    clip() { clipping++ }, rect() {}, beginPath() {}, setLineDash() {}, fill() {}, stroke() {},
    moveTo: point, lineTo: point,
    arc(x, y, r) { point(x - r, y - r); point(x + r, y + r) },
    fillRect(x, y, a, b) { point(x, y); point(x + a, y + b) },
    fillText(str, x, y, max) {
      assert.doesNotMatch(str, /undefined|NaN|Infinity/)
      const size = Number(this.font.match(/([\d.]+)px/)[1])
      const width = Math.min(max, size * .6 * str.length)
      const l = x - (this.textAlign === 'left' ? 0 : this.textAlign === 'right' ? width : width / 2)
      point(l, y - .5 * size, str)
      point(l + width, y + .5 * size, str)
      for (const box of labels) {
        const overlap = l < box.r && l + width > box.l && Math.abs(box.y - y) < (box.size + size) * .47
        assert.ok(!overlap, `${w}×${h} ${str} overlaps ${box.str}`)
      }
      labels.push({ l, r: l + width, y, size, str })
    },
  }
  paintScoop(c, w, h, s)
  assert.equal(c.globalAlpha, .5)
  assert.equal(c.font, 'original')
  assert.equal(stack.length, 0)
  assert.equal(clipping, s.scoop.active ? 4 : 0)
  return labels.map(label => label.str).join(' / ')
}

test('the moving sight, bands and key prompts fit outside shell reservations and preserve state', () => {
  const s = game()
  assert.equal(display(s, 1280, 720), '')
  tickScoop(s, dt, start)
  const sizes = [[1920,1080], [1280,720], [1080,720], [1024,600], [800,520],
    [844,390], [667,375], [568,320], [480,320], [320,320],
    [600,800], [390,844], [360,640], [320,568]]
  for (const input of [{}, { yaw: 1, pitch: -1, throttle: 1 }, { yaw: -1, pitch: 1, throttle: -1 }]) {
    run(s, input.pitch ? 280 : 10, input)
    const before = structuredClone(s)
    for (const [w, h] of sizes) {
      const text = display(s, w, h)
      assert.match(text, /PELAGOS/)
      assert.match(text, /kPa/)
      assert.match(text, /G  GUIDE/)
      assert.match(text, /HOLD X/)
    }
    assert.deepEqual(s, before)
  }
})
