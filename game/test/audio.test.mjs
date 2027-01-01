import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAudio } from '../audio.mjs'

// Keep a trace of node connections and AudioParam automation. The clock
// advances explicitly and the tests never open an audio device.
function param() {
  const calls = []
  function record(value, time) {
    assert.ok(Number.isFinite(value) && Number.isFinite(time))
    assert.ok(!calls.length || time >= calls.at(-1).time)
    calls.push({ value, time })
    this.value = value
  }
  return {
    calls, setValueAtTime: record, linearRampToValueAtTime: record,
    exponentialRampToValueAtTime(value, time) {
      assert.ok(value > 0 && this.value > 0)
      record.call(this, value, time)
    },
    setTargetAtTime(value, time, constant) {
      assert.ok(constant > 0)
      record.call(this, value, time)
    }
  }
}

function node(fields) {
  return {
    ...fields, outputs: [],
    connect(to) { this.outputs.push(to); return to },
    disconnect() { this.outputs.length = 0 }
  }
}

class Context {
  currentTime = 0
  state = 'suspended'
  resumes = 0
  suspends = 0
  closes = 0
  destination = {}
  buffers = []
  gains = []
  sources = []
  async resume() { ++this.resumes; this.state = 'running' }
  async suspend() { ++this.suspends; this.state = 'suspended' }
  async close() { ++this.closes; this.state = 'closed' }
  createBuffer(channels, length, rate) {
    assert.equal(channels, 1)
    const data = new Float32Array(length)
    const buffer = { duration: length / rate, getChannelData: () => data }
    this.buffers.push(buffer)
    return buffer
  }
  createGain() {
    const gain = node({ gain: param() })
    this.gains.push(gain)
    return gain
  }
  createBiquadFilter() { return node({ frequency: param(), Q: param() }) }
  createWaveShaper() { return node({}) }
  createDelay() { return node({ delayTime: param() }) }
  createStereoPanner() { return node({ pan: param() }) }
  createOscillator() { return this.source({ frequency: param() }) }
  createBufferSource() { return this.source({ playbackRate: param() }) }
  source(fields) {
    const source = node({
      ...fields,
      start(time, offset = 0) {
        assert.equal(this.startAt, undefined)
        assert.ok(time >= 0 && offset >= 0)
        if (this.buffer) assert.ok(offset < this.buffer.duration)
        this.startAt = time
        this.offset = offset
      },
      stop(time = 0) {
        assert.notEqual(this.startAt, undefined)
        this.endAt = time
      }
    })
    this.sources.push(source)
    return source
  }
  advance(dt) {
    this.currentTime += dt
    for (const source of this.sources) {
      if (!source.ended && source.endAt <= this.currentTime) {
        source.ended = true
        source.onended?.()
      }
    }
  }
  get master() { return this.gains.find(n => n.outputs.includes(this.destination)).gain }
  get world() { return this.gains.find(n => n.outputs[0]?.curve).gain }
  get beds() { return this.sources.filter(source => source.loop).map(voice) }
  get shots() { return this.sources.filter(source => !source.loop && !source.ended) }
}

function voice(source) {
  const filter = source.buffer ? source.outputs[0] : source
  const envelope = filter.outputs[0]
  return {
    gain: envelope.gain, frequency: filter.frequency,
    pan: envelope.outputs.find(out => out.pan)?.pan
  }
}

function setup(t, Device = Context) {
  const prev = globalThis.AudioContext
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const contexts = []
  globalThis.AudioContext = class extends Device {
    constructor() { super(); contexts.push(this) }
  }
  const audio = createAudio()
  t.after(() => {
    if (prev) globalThis.AudioContext = prev
    else delete globalThis.AudioContext
    audio.dispose()
  })
  const s = {
    paused: false, view: 'cockpit', place: 'orbit', room: 'bridge',
    flight: { p: [20, 8, 150], q: [0, 0, 0, 1], omega: [0, 0, 0], speed: 0, thrust: 0 },
    nav: { jumping: false, progress: 0 }, damage: { drive: 1, shield: 100, hull: 100 },
    mission: { result: 'playing' }
  }
  return { audio, s, contexts }
}

test('only a gesture can open audio, even if the saved mute setting changes', t => {
  const { audio, s, contexts } = setup(t)
  audio.update(s, .016)
  audio.event({ type: 'takeoff' }, s)
  audio.mute(true)
  audio.mute(false)
  assert.equal(contexts.length, 0)
  audio.mute(true)
  audio.unlock()
  assert.equal(contexts[0].buffers.length, 0)
  audio.mute(false)
  audio.unlock()
  audio.unlock()
  const [ctx] = contexts
  assert.equal(contexts.length, 1)
  assert.equal(ctx.resumes, 1)
  assert.ok(ctx.master.value > 0)
  assert.equal(ctx.buffers.length, 1)
  audio.event({ type: 'jump' }, s)
  audio.dispose()
  audio.dispose()
  audio.unlock()
  audio.update(s)
  assert.equal(contexts.length, 1)
  assert.equal(ctx.closes, 1)
  assert.ok(ctx.sources.every(source => source.endAt === 0))
})

test('a failed device or denied resume leaves flight playable and the next gesture can retry', async t => {
  let attempts = 0
  const { audio, s, contexts } = setup(t, class extends Context {
    constructor() { super(); if (++attempts === 1) throw new Error('Unavailable') }
    async resume() {
      if (++attempts === 3) throw new Error('Denied')
      return super.resume()
    }
  })
  audio.unlock()
  audio.update(s)
  assert.equal(contexts.length, 0)
  audio.unlock()
  await Promise.resolve()
  const [ctx] = contexts
  audio.event({ type: 'fire' }, s)
  assert.equal(ctx.shots.length, 0)
  audio.unlock()
  audio.event({ type: 'fire' }, s)
  assert.ok(ctx.shots.length > 0)
})

test('a missing API stays silent and a prefixed mono device can still play cues', t => {
  const { audio, s, contexts } = setup(t, class extends Context { createStereoPanner = undefined })
  const previous = globalThis.webkitAudioContext
  t.after(() => {
    if (previous) globalThis.webkitAudioContext = previous
    else delete globalThis.webkitAudioContext
  })
  const Device = globalThis.AudioContext
  delete globalThis.AudioContext
  delete globalThis.webkitAudioContext
  audio.unlock()
  audio.event({ type: 'damage' }, s)
  assert.equal(contexts.length, 0)
  globalThis.webkitAudioContext = Device
  audio.unlock()
  audio.update(s, .1)
  audio.event({ type: 'blast', p: [34, 0, 0] }, s)
  assert.ok(contexts[0].shots.length > 0)
  assert.equal(voice(contexts[0].shots[0]).pan, undefined)
})

test('pause and mute fade, cancel scheduled shots, and suspend once unless quickly resumed', t => {
  const { audio, s, contexts } = setup(t)
  audio.unlock()
  const [ctx] = contexts
  audio.event({ type: 'jump' }, s)
  assert.ok(ctx.shots.some(source => source.startAt > .4))
  s.paused = true
  audio.update(s)
  assert.equal(ctx.master.value, 0)
  ctx.advance(.06)
  t.mock.timers.tick(60)
  assert.equal(ctx.shots.length, 0)
  s.paused = false
  audio.update(s)
  t.mock.timers.tick(100)
  assert.equal(ctx.suspends, 0)
  audio.mute(true)
  s.paused = true
  audio.update(s)
  audio.mute(false)
  audio.unlock()
  audio.event({ type: 'blast' }, s)
  t.mock.timers.tick(100)
  assert.equal(ctx.suspends, 1)
  assert.equal(ctx.shots.length, 0)
  assert.equal(ctx.state, 'suspended')
  s.paused = false
  audio.update(s)
  assert.equal(ctx.state, 'running')
  assert.equal(ctx.buffers.length, 1)
  audio.mute(true)
  audio.dispose()
  t.mock.timers.tick(150)
  assert.equal(ctx.suspends, 1)
})

test('unmuting while suspend is in flight still wakes the device', async t => {
  let suspended
  const { audio, contexts } = setup(t, class extends Context {
    suspend() {
      return new Promise(resolve => {
        suspended = () => { this.state = 'suspended'; resolve() }
      })
    }
  })
  audio.unlock()
  const [ctx] = contexts
  audio.mute(true)
  t.mock.timers.tick(100)
  audio.mute(false)
  suspended()
  await Promise.resolve()
  assert.equal(ctx.state, 'running')
  assert.ok(ctx.master.value > 0)
})

test('one compact noise field feeds a fixed set of smoothly changing machinery layers', t => {
  const { audio, s, contexts } = setup(t)
  audio.unlock()
  const [ctx] = contexts
  const data = ctx.buffers[0].getChannelData(0)
  assert.ok(data.byteLength < 512 * 1024)
  let energy = 0, delta = 0, sum = 0
  for (let i = 0; i < data.length; ++i) {
    sum += data[i]
    energy += data[i] ** 2
    delta += (data[i] - data.at(i - 1)) ** 2
  }
  assert.ok(Math.abs(sum / data.length) < .02)
  assert.ok(energy / data.length > .005 && energy / data.length < .15 && delta < energy)
  assert.ok(ctx.beds.length > 1 && ctx.beds.length <= 8)
  const levels = () => ctx.beds.map(b => b.gain.value)
  function mix() { ctx.advance(.06); audio.update(s, .06); return levels() }
  const idle = mix()
  const writes = ctx.beds.map(b => b.gain.calls.length)
  for (let i = 0; i < 20; i++) audio.update(s, 1 / 60)
  assert.deepEqual(ctx.beds.map(b => b.gain.calls.length), writes)
  s.flight.thrust = 1
  const burn = mix()
  assert.ok(Math.max(...burn) > Math.max(...idle) * 2)
  assert.ok(ctx.shots.length > 0)
  s.nav.jumping = true
  s.nav.progress = .5
  const transit = mix()
  assert.notDeepEqual(transit, burn)
  s.nav.progress = .99
  assert.ok(Math.max(...mix()) < .05)
  s.nav.jumping = false
  s.place = 'jovian'
  s.flight.speed = 480
  const air = mix()
  assert.notDeepEqual(air, burn)
  s.damage.breach = true
  assert.notDeepEqual(mix(), air)
  assert.equal(ctx.beds.length, idle.length)
  assert.ok(ctx.sources.every(src => !src.buffer || src.buffer === ctx.buffers[0]))
})

// Estimate steady-state band energy on the procedural source at its own
// rate. This checks the pitch/level balance independently of an audio device.
function bandEnergy(source) {
  const x = source.buffer.getChannelData(0)
  const { frequency, gain } = voice(source)
  const w = 2 * Math.PI * frequency.value * source.buffer.duration / (x.length * source.playbackRate.value)
  const alpha = Math.sin(w) / (2 * source.outputs[0].Q.value)
  const feed = alpha / (1 + alpha), a = 2 * Math.cos(w) / (1 + alpha), b = (alpha - 1) / (1 + alpha)
  let y1 = 0, y2 = 0, energy = 0
  for (let i = 2; i < x.length; i++) {
    const y = feed * (x[i] - x[i - 2]) + a * y1 + b * y2
    energy += y * y
    y2 = y1
    y1 = y
  }
  return gain.value ** 2 * energy / x.length
}

test('burn adds structural bass and a separate midrange exhaust with mix headroom', t => {
  const { audio, s, contexts } = setup(t)
  audio.unlock()
  const [ctx] = contexts
  function levels(thrust) {
    s.flight.thrust = thrust
    ctx.advance(.1)
    audio.update(s, .1)
    let low = 0, mid = 0
    for (const src of ctx.sources.filter(source => source.loop)) {
      if (voice(src).frequency.value < 120) low += bandEnergy(src)
      else mid += bandEnergy(src)
    }
    return { low, mid, rms: ctx.master.value * Math.sqrt((low + mid) / 2) }
  }
  const idle = levels(0), cockpit = levels(1)
  s.view = 'chase'
  const chase = levels(1)
  assert.ok(idle.rms > .001 && idle.rms < .025)
  assert.ok(cockpit.low > 8 * idle.low && cockpit.mid > 2 * idle.mid)
  assert.ok(cockpit.rms > idle.rms * 2 && chase.rms > cockpit.rms && chase.rms < .13)
})

test('berth inhibits the torches, manoeuvring jets follow yaw, and trimming avoids ignition chatter', t => {
  const { audio, s, contexts } = setup(t)
  audio.unlock()
  const [ctx] = contexts
  function tick(thrust, yaw) {
    s.flight.thrust = thrust
    s.flight.omega[1] = yaw
    ctx.advance(.06)
    audio.update(s, .06)
    return ctx.beds.map(b => b.pan.value)
  }
  s.landed = true
  tick(1, .5)
  assert.equal(ctx.shots.length, 0)
  s.landed = false
  const left = tick(0, -.5), right = tick(0, .5)
  assert.ok(left.some((pan, i) => pan < -.5 && right[i] > .5))
  tick(.41, 0)
  const lit = ctx.sources.length
  assert.ok(ctx.shots.length > 0)
  for (const thrust of [.1, .41, .06, .7]) tick(thrust, 0)
  assert.equal(ctx.sources.length, lit)
})

test('all contract cues have finite attack and release, release their nodes and leave game state intact', t => {
  const { audio, s, contexts } = setup(t)
  const before = structuredClone(s)
  audio.unlock()
  const [ctx] = contexts
  audio.event({ type: 'log', text: 'radio' }, s)
  audio.event({ type: 'checkpoint' }, s)
  assert.equal(ctx.shots.length, 0)
  for (const type of ['fire', 'missile', 'impact', 'blast', 'shield', 'scan', 'probe', 'jump', 'arrival',
    'repair', 'objective', 'damage', 'takeoff', 'dock', 'alarm', 'select', 'win', 'loss']) {
    audio.event({ type, p: [0, 0, 0], amount: 0 }, s)
    const voices = ctx.shots
    assert.ok(voices.length > 0 && voices.length < 9, type)
    for (const source of voices) {
      const { gain, frequency, pan } = voice(source)
      assert.ok(source.endAt > source.startAt && source.endAt < ctx.currentTime + 3)
      if (source.buffer) assert.ok(source.offset + source.endAt - source.startAt <= source.buffer.duration)
      assert.ok(frequency.calls.every(({ value }) => value > 0 && value < 8000))
      assert.ok(Math.abs(pan.value) <= 1)
      assert.equal(gain.calls[0].value, 0)
      assert.ok(gain.calls[1].value > 0)
      assert.deepEqual(gain.calls.at(-1), { value: 0, time: source.endAt })
    }
    ctx.advance(3)
    assert.ok(voices.every(source => source.outputs.length === 0))
  }
  assert.deepEqual(s, before)
})

test('incoming fire follows the origin, ship rotation and range, separate from player fire', t => {
  const { audio, s, contexts } = setup(t)
  audio.unlock()
  const [ctx] = contexts
  function shot(x) {
    ctx.advance(.5)
    audio.event({ type: 'fire', enemy: true, from: [x, 8, 150], to: s.flight.p }, s)
    const { pan, gain } = voice(ctx.shots[0])
    return { side: pan.calls[0].value, peak: gain.calls[1].value }
  }
  const close = shot(60)
  assert.ok(close.side > .5)
  assert.ok(shot(3020).peak < close.peak * .6)
  s.flight.q = [0, 1, 0, 0]
  assert.ok(shot(60).side < -.5)
  const incoming = ctx.shots.length
  audio.event({ type: 'fire' }, s)
  assert.ok(ctx.shots.length > incoming)
})

test('shield hits sweep away from the attacker and use the delivered amount', t => {
  const { audio, s, contexts } = setup(t)
  audio.unlock()
  const [ctx] = contexts
  function hit(amount) {
    ctx.advance(.6)
    audio.event({ type: 'shield', p: s.flight.p, from: [-100, 8, 150], amount }, s)
    return voice(ctx.shots[0])
  }
  const light = hit(2)
  assert.ok(light.pan.calls[0].value < 0 && light.pan.value > 0)
  assert.ok(hit(32).gain.calls[1].value > light.gain.calls[1].value)
})

test('crew radio is keyed by speaker, and a breach ducks the bed until the warning clears', t => {
  const { audio, s, contexts } = setup(t)
  audio.unlock()
  const [ctx] = contexts
  const mix = () => { ctx.advance(.1); audio.update(s, .1) }
  mix()
  audio.event({ type: 'log', speaker: 'Engineering' }, s)
  const count = ctx.shots.length
  assert.ok(count > 0)
  audio.event({ type: 'log', speaker: 'Bridge' }, s)
  assert.equal(ctx.shots.length, count)
  ctx.advance(.4)
  s.damage.breach = true
  mix()
  const vent = ctx.shots.find(src => src.endAt > ctx.currentTime + 1)
  assert.ok(vent)
  const levels = () => ctx.beds.map(b => b.gain.value)
  const normal = levels()
  mix()
  assert.ok(levels().every((gain, i) => gain <= normal[i] * .65))
  ctx.advance(1.4)
  mix()
  assert.equal(ctx.shots.length, 0)
  s.damage.breach = false
  mix()
  assert.ok(ctx.shots.some(src => src.startAt > ctx.currentTime + .2))
  ctx.advance(1)
  mix()
  assert.equal(ctx.shots.length, 0)
})

test('walking uses deck displacement, ignores cuts and lifts, and changes sound across a seal', t => {
  const { audio, s, contexts } = setup(t)
  audio.unlock()
  const [ctx] = contexts
  s.view = 'walk'
  s.walkEye = [0, 1.62, 35]
  function move(dx = 0) {
    s.walkEye[0] += dx
    ctx.advance(.1)
    audio.update(s, .1)
  }
  move()
  const bridge = ctx.beds.map(b => b.gain.value)
  s.walkEye[1] += 1
  move()
  s.walkEye[2] = 53
  move()
  assert.equal(ctx.shots.length, 0)
  for (let i = 0; i < 5; i++) move(.2)
  const first = voice(ctx.shots[0]).pan.value
  for (let i = 0; i < 5; i++) move(.2)
  assert.ok(first * voice(ctx.shots[0]).pan.value < 0)
  ctx.advance(.4)
  s.room = 'engineering'
  move()
  assert.notDeepEqual(ctx.beds.map(b => b.gain.value), bridge)
  assert.ok(ctx.shots.some(source => source.startAt > ctx.currentTime + .2))
  ctx.advance(1)
  move()
  assert.equal(ctx.shots.length, 0)
})

test('a burst of simultaneous hits cannot drown out the alarm or create unbounded voices', t => {
  const { audio, s, contexts } = setup(t)
  audio.unlock()
  const [ctx] = contexts
  for (let i = 0; i < 80; i++) {
    for (const type of ['fire', 'impact', 'blast', 'shield', 'missile']) audio.event({ type }, s)
    if (i % 20 === 0) ctx.advance(.061)
  }
  const before = ctx.shots.length
  s.damage.hull = 17
  audio.update(s, .016)
  assert.ok(ctx.shots.length > before && ctx.shots.length <= 32)
  const count = ctx.sources.length
  for (let i = 0; i < 100; i++) audio.event({ type: 'alarm' }, s)
  assert.equal(ctx.sources.length, count)
  ctx.advance(5)
  audio.update(s, .016)
  assert.ok(ctx.shots.length > 0 && ctx.shots.length <= 4)
})

function expedition(t, place, outside = false) {
  const { audio, s, contexts } = setup(t)
  Object.assign(s, {
    place, landed: outside, view: outside ? 'walk' : 'cockpit',
    voyage: { outside, landedAt: outside ? place : '', docked: false },
    shore: { p: [0, 1.68, -48], yaw: 0, near: '' },
    approach: { active: false, progress: 0, kind: '' },
    scoop: { active: false, progress: 0, complete: false },
    evidence: { found: {}, vesper: false, nacre: false }
  })
  audio.unlock()
  const [ctx] = contexts
  function tick(dt = .1) {
    ctx.advance(dt)
    audio.update(s, dt)
    return ctx.beds.map(band => band.gain.value)
  }
  return { audio, s, ctx, tick }
}

test('market and accepted trades play during a panel pause without waking flight or bypassing mute', async t => {
  const { audio, s, contexts } = setup(t)
  s.voyage = { docked: true }
  await audio.event({ type: 'market' }, s)
  assert.equal(contexts.length, 0)
  audio.unlock()
  const [ctx] = contexts
  audio.update(s)
  audio.event({ type: 'fire' }, s)
  await audio.event({ type: 'market' }, s)
  s.paused = true
  audio.update(s)
  ctx.advance(.07)
  assert.ok(ctx.shots.length > 0 && ctx.shots.every(source => source.buffer))
  assert.equal(ctx.world.value, 0)
  ctx.advance(.4)
  t.mock.timers.tick(480)
  assert.equal(ctx.state, 'suspended')
  await audio.event({ type: 'trade', ok: false }, s)
  assert.equal(ctx.state, 'suspended')
  // The shell takes one temporarily unpaused simulation tick for a purchase.
  await audio.event({ type: 'trade', id: 'cell' }, { ...s, paused: false })
  assert.equal(ctx.state, 'running')
  assert.equal(ctx.world.value, 0)
  assert.ok(ctx.master.value > 0 && ctx.shots.length >= 2)
  const count = ctx.shots.length
  audio.event({ type: 'fire' }, s)
  assert.equal(ctx.shots.length, count)
  audio.mute(true)
  ctx.advance(.1)
  t.mock.timers.tick(100)
  await audio.event({ type: 'market' }, s)
  assert.equal(ctx.shots.length, 0)
  assert.equal(ctx.state, 'suspended')
  audio.mute(false)
  s.paused = false
  audio.update(s)
  t.mock.timers.tick(500)
  assert.equal(ctx.state, 'running')
  assert.ok(ctx.world.value > 0)
})

test('opening the market after suspension uses one short UI response and leaves the device asleep', async t => {
  const { audio, s, ctx, tick } = expedition(t, 'orbit')
  s.voyage.docked = true
  tick()
  s.paused = true
  tick()
  t.mock.timers.tick(100)
  await audio.event({ type: 'market' }, s)
  assert.equal(ctx.world.value, 0)
  assert.ok(ctx.shots.length > 0)
  ctx.advance(.5)
  t.mock.timers.tick(500)
  assert.equal(ctx.state, 'suspended')
  assert.equal(ctx.shots.length, 0)
  assert.equal(ctx.buffers.length, 1)
})

test('exchange receipts acknowledge a sale once, even if the shell also confirms the trade', async t => {
  const { audio, s, ctx, tick } = expedition(t, 'orbit')
  s.paused = s.voyage.docked = true
  tick()
  t.mock.timers.tick(100)
  const receipt = { type: 'log', speaker: 'Exchange', tone: 'warn' }
  await audio.event(receipt, s)
  assert.equal(ctx.state, 'suspended')
  await audio.event({ ...receipt, tone: 'info' }, s)
  const count = ctx.shots.length
  assert.ok(count > 0)
  assert.equal(ctx.world.value, 0)
  await audio.event({ type: 'trade' }, s)
  assert.equal(ctx.shots.length, count)
})

test('a slow device resume still leaves time for the complete field key', async t => {
  const { audio, s, ctx, tick } = expedition(t, 'moon', true)
  s.paused = true
  tick()
  t.mock.timers.tick(100)
  ctx.resume = () => new Promise(resolve => setTimeout(() => {
    ctx.state = 'running'
    resolve()
  }, 600))
  const key = audio.event({ type: 'tap', long: true }, s)
  t.mock.timers.tick(600)
  await key
  assert.equal(ctx.shots.length, 1)
  ctx.advance(.33)
  t.mock.timers.tick(330)
  assert.equal(ctx.shots.length, 0)
  assert.equal(ctx.state, 'running')
  t.mock.timers.tick(100)
  assert.equal(ctx.state, 'suspended')
  const stale = audio.event({ type: 'tap', long: false }, s)
  audio.mute(true)
  t.mock.timers.tick(600)
  await stale
  t.mock.timers.tick(100)
  assert.equal(ctx.shots.length, 0)
  assert.equal(ctx.state, 'suspended')
})

test('voyage transitions and explicit events agree without doubling clamps, struts or suit seals', t => {
  const { audio, s, ctx, tick } = expedition(t, 'orbit')
  tick()
  function transition(type, apply) {
    ctx.advance(2)
    apply()
    audio.event({ type }, s)
    const count = ctx.shots.length
    assert.ok(count > 0 && count < 9, type)
    tick(.01)
    assert.equal(ctx.shots.length, count, type)
  }
  transition('dock', () => { s.voyage.docked = true })
  transition('undock', () => { s.voyage.docked = false })
  s.place = 'rocky'
  tick()
  transition('land', () => { s.landed = true; s.voyage.landedAt = 'rocky' })
  transition('disembark', () => { s.voyage.outside = true; s.view = 'walk' })
  transition('board', () => { s.voyage.outside = false; s.view = 'cockpit' })
  transition('launch', () => { s.landed = false; s.voyage.landedAt = '' })
  ctx.advance(2)
  s.landed = true
  tick()
  assert.ok(ctx.shots.length > 0)
  ctx.advance(2)
  tick()
  assert.equal(ctx.shots.length, 0)
})

test('the last docking clamps seat across the same-tick debrief pause and then suspend', t => {
  const { audio, s, ctx, tick } = expedition(t, 'earth')
  tick()
  s.voyage.docked = true
  s.mission.result = 'won'
  audio.event({ type: 'dock' }, s)
  audio.event({ type: 'win' }, s)
  s.paused = true
  audio.update(s, 0)
  ctx.advance(.08)
  assert.equal(ctx.world.value, 0)
  assert.ok(ctx.shots.some(src => src.startAt > ctx.currentTime))
  ctx.advance(.39)
  t.mock.timers.tick(480)
  assert.equal(ctx.state, 'suspended')
  assert.equal(ctx.shots.length, 0)
})

test('the approach director uses dock for touchdown and takeoff for the later handoff', t => {
  const { audio, s, ctx, tick } = expedition(t, 'moon')
  tick()
  s.landed = true
  s.voyage.landedAt = s.place
  s.approach = { phase: 'complete', place: s.place, kind: 'land', outbound: false }
  audio.event({ type: 'dock', p: s.flight.p }, s)
  const touchdown = ctx.shots.length
  assert.ok(ctx.shots.some(src => src.endAt - src.startAt > .8))
  tick(.01)
  assert.equal(ctx.shots.length, touchdown)
  ctx.advance(2)
  s.landed = false
  s.voyage.landedAt = ''
  s.approach = { active: true, phase: 'depart', place: s.place, kind: 'launch', outbound: true }
  tick()
  assert.ok(ctx.shots.some(src => !src.buffer))
  ctx.advance(7)
  Object.assign(s.approach, { active: false, phase: 'complete', progress: 1 })
  audio.event({ type: 'takeoff', p: s.flight.p }, s)
  assert.ok(ctx.shots.length > 0 && ctx.shots.every(src => src.buffer && src.endAt - src.startAt < .2))
})

test('station power, guided capture, landing jets and a gas skim reuse the six flight layers', t => {
  const { s, ctx, tick } = expedition(t, 'jovian')
  s.flight.speed = 470
  s.flight.thrust = 1
  s.voyage.docked = true
  const moored = tick()
  assert.equal(ctx.shots.length, 0)
  s.flight.speed = s.flight.thrust = 0
  // The umbilical drifts slightly even while the ship is at rest.
  assert.ok(tick().every((level, i) => Math.abs(level - moored[i]) < .003))
  s.approach.active = true
  for (const kind of ['dock', 'undock', 'land', 'launch']) {
    s.approach.kind = kind
    s.approach.progress = 0
    const start = tick()
    s.approach.progress = .67
    assert.notDeepEqual(tick(), start, kind)
  }
  s.approach.active = s.voyage.docked = false
  s.flight.speed = 470
  const air = tick()
  assert.ok(Math.max(...air) > Math.max(...moored))
  ctx.advance(1)
  s.scoop.active = true
  const entry = tick()
  const count = ctx.sources.length
  assert.ok(ctx.shots.length > 0)
  s.scoop.progress = .5
  const middle = tick()
  s.scoop.progress = 1
  const exit = tick()
  assert.ok(Math.max(...middle) > 1.7 * Math.max(...entry))
  assert.ok(Math.max(...middle) > 1.7 * Math.max(...exit))
  assert.equal(ctx.sources.length, count)
  ctx.advance(1)
  s.scoop.active = false
  s.scoop.complete = true
  tick()
  assert.ok(ctx.shots.some(src => src.startAt >= ctx.currentTime + .25))
  assert.equal(ctx.beds.length, 6)
  assert.equal(ctx.buffers.length, 1)
})

test('Pelagos pressure, collection rate and steering error are audible at fixed progress', t => {
  const { s, ctx, tick } = expedition(t, 'jovian')
  Object.assign(s.scoop, { active: true, progress: .4, open: 1, pressure: 32, high: 39,
    flow: 11440, x: 0, targetX: 44 })
  const loaded = tick()
  const wash = ctx.beds[4]
  assert.ok(wash.pan.value > .3)
  const frequency = wash.frequency.value
  Object.assign(s.scoop, { open: .18, pressure: 51, flow: 0, targetX: -44 })
  const bypass = tick()
  assert.ok(wash.pan.value < -.3 && wash.frequency.value > frequency + 600)
  assert.ok(bypass[0] < loaded[0] / 2 && bypass[3] < loaded[3] / 2)
  assert.equal(ctx.shots.length, 0)
  // The first survey remains complete even if the repeat is aborted.
  s.scoop.active = false
  s.scoop.complete = true
  tick()
  assert.equal(ctx.shots.length, 1)
  assert.equal(ctx.shots[0].startAt, ctx.currentTime)
})

test('the gear locks at the landscape threshold once, including after a mid-approach restore', t => {
  const { s, ctx, tick } = expedition(t, 'rocky')
  s.approach = { active: true, kind: 'land', progress: .60 }
  tick()
  assert.equal(ctx.shots.length, 0)
  s.approach.progress = .62
  tick()
  const count = ctx.sources.length
  assert.ok(ctx.shots.some(source => source.startAt > ctx.currentTime + .3))
  s.approach.progress = .81
  tick()
  assert.equal(ctx.sources.length, count)
  s.paused = true
  tick()
  s.paused = false
  tick()
  assert.equal(ctx.shots.length, 0)
})

test('steady environmental levels leave headroom and the suit falls quiet in vacuum', t => {
  const { s, ctx, tick } = expedition(t, 'rocky', true)
  function level() {
    tick()
    const power = ctx.sources.filter(src => src.loop).reduce((sum, src) => sum + bandEnergy(src), 0)
    return ctx.master.value * Math.sqrt(power / 2)
  }
  const wind = level()
  s.voyage.landedAt = s.place = 'moon'
  const vacuum = level()
  s.shore.p[2] = -91
  const outpost = level()
  s.place = 'jovian'
  s.voyage.docked = true
  s.landed = s.voyage.outside = false
  s.voyage.landedAt = ''
  s.view = 'chase'
  const port = level()
  s.voyage.docked = false
  s.scoop.active = true
  s.scoop.progress = .5
  const skim = level()
  assert.ok(vacuum > .0005 && vacuum < outpost && vacuum < wind)
  assert.ok(Math.max(wind, outpost, port) < .02 && skim > port && skim < .07)
})

test('suited steps follow the local shore pose, stay muffled and ignore stale interior eye movement', t => {
  const { s, ctx, tick } = expedition(t, 'rocky', true)
  s.walkEye = [2, 1.64, 36]
  tick()
  for (let i = 0; i < 6; i++) {
    s.walkEye[0] += .25
    s.shore.p[1] += .02
    tick()
  }
  assert.equal(ctx.shots.length, 0)
  const step = () => {
    for (let i = 0; i < 5; i++) { s.shore.p[2] -= .25; tick() }
    assert.ok(ctx.shots.length > 0)
    for (const shot of ctx.shots) {
      const { gain, frequency } = voice(shot)
      assert.ok(frequency.calls[0].value < 950)
      if (!shot.buffer) assert.ok(gain.calls[1].value < .04)
    }
    return voice(ctx.shots[0]).pan.value
  }
  assert.ok(step() * step() < 0)
  s.shore.p[2] = -124
  ctx.advance(.4)
  tick()
  assert.equal(ctx.shots.length, 0)
})

test('wind falls away in lunar vacuum and distant structure moves with the heading inside Nacre', t => {
  const { s, ctx, tick } = expedition(t, 'rocky', true)
  const wind = tick()
  s.place = s.voyage.landedAt = 'moon'
  s.shore.p[2] = -68
  const vacuum = tick()
  const energy = gains => gains.reduce((total, x) => total + x * x, 0)
  assert.ok(energy(wind) > energy(vacuum))
  assert.ok(vacuum.filter(x => x === 0).length >= 3)
  s.shore.p[2] = -84
  s.shore.yaw = -Math.PI / 2
  const inside = tick()
  assert.ok(energy(inside) > energy(vacuum))
  const pans = ctx.beds.map(b => b.pan.value)
  s.shore.yaw = Math.PI / 2
  tick()
  assert.ok(ctx.beds.some((bed, i) => bed.pan.value < -.55 && pans[i] > .55))
  tick(17)
  assert.ok(ctx.shots.some(src => src.endAt - src.startAt > 2))
  assert.ok(ctx.shots.every(src => src.buffer && voice(src).gain.calls[1].value < .5))
})

test('a resonator inspection leaves space for exactly five taps and holds silence after the last', t => {
  const { audio, s, ctx, tick } = expedition(t, 'rocky', true)
  s.shore.near = 'resonator'
  tick()
  audio.event({ type: 'inspect', p: [3, 1, -48] }, s)
  s.evidence.found.resonator = true
  audio.event({ type: 'log', speaker: 'Mara' }, s)
  audio.event({ type: 'objective' }, s)
  tick()
  assert.equal(ctx.world.value, 0)
  const taps = ctx.shots
  assert.equal(taps.length, 5)
  assert.ok(taps.every(src => src.buffer && voice(src).pan.value > 0))
  assert.ok(taps[0].startAt - ctx.currentTime > .35)
  assert.deepEqual(taps.map(src => src.endAt - src.startAt > .2), [false, false, false, true, true])
  for (let i = 1; i < taps.length; ++i) assert.ok(taps[i].startAt > taps[i - 1].endAt)
  tick(2.3)
  assert.equal(ctx.world.value, 0)
  assert.equal(ctx.shots.length, 0)
  tick(.6)
  assert.equal(ctx.world.value, 0)
  tick(.7)
  assert.equal(ctx.world.value, 1)
  assert.equal(ctx.shots.length, 0)
})

test('the manual field key and the reply use matching short and long contacts across a console pause', async t => {
  const { audio, s, ctx, tick } = expedition(t, 'rocky', true)
  s.shore.near = 'resonator'
  tick()
  s.paused = true
  tick()
  t.mock.timers.tick(100)
  const marks = []
  for (const long of [false, false, false, true, true]) {
    await audio.event({ type: 'tap', long }, s)
    assert.equal(ctx.world.value, 0)
    const key = ctx.shots.at(-1)
    marks.push(Math.round((key.endAt - key.startAt) * 1000))
    ctx.advance(.38)
    t.mock.timers.tick(380)
  }
  assert.ok(marks[3] > 2.5 * marks[2])
  s.evidence.found.resonator = true
  s.paused = false
  tick()
  assert.deepEqual(ctx.shots.map(src => Math.round((src.endAt - src.startAt) * 1000)), marks)
  t.mock.timers.tick(500)
  assert.equal(ctx.state, 'running')
  assert.equal(ctx.buffers.length, 1)
})

test('muting the open reader discards its pending evidence response', t => {
  const { audio, s, ctx, tick } = expedition(t, 'rocky', true)
  tick()
  s.paused = true
  tick()
  audio.mute(true)
  s.evidence.found.resonator = true
  audio.mute(false)
  s.paused = false
  tick()
  assert.equal(ctx.shots.length, 0)
  assert.equal(ctx.world.value, 1)
})

test('the contact feed bypasses the dimmed room, including any groan still decaying in the walls', t => {
  const { audio, s, ctx, tick } = expedition(t, 'moon', true)
  s.shore.p[2] = -121
  tick()
  tick(17)
  const groan = ctx.shots[0]
  const output = source => source.outputs[0].outputs[0].outputs.find(n => n.pan).outputs[0]
  assert.equal(output(groan).gain, ctx.world)
  audio.event({ type: 'inspect', id: 'recorder' }, s)
  const signal = ctx.shots.filter(src => src.startAt > ctx.currentTime + .5)
  assert.equal(signal.length, 5)
  assert.ok(signal.every(src => output(src).curve))
  assert.equal(ctx.world.value, 0)
  assert.ok(ctx.master.value > 0)
  tick(4)
  assert.equal(ctx.world.value, 1)
})

test('a save on the moon never replays evidence, and boarding or pausing cancels pending taps', t => {
  const { audio, s, ctx, tick } = expedition(t, 'moon', true)
  s.shore.p[2] = -130
  s.evidence.found = { airlock: true, lab: true, quarters: true }
  tick()
  assert.equal(ctx.shots.length, 0)
  s.evidence.found.recorder = true
  tick()
  const taps = ctx.shots
  assert.equal(taps.length, 5)
  s.voyage.outside = false
  s.view = 'cockpit'
  tick()
  assert.ok(taps.every(src => src.endAt < src.startAt))
  ctx.advance(11)
  s.voyage.outside = true
  s.view = 'walk'
  tick()
  ctx.advance(1)
  audio.event({ type: 'inspect', id: 'recorder' }, s)
  assert.equal(ctx.shots.length, 5)
  s.paused = true
  tick()
  s.paused = false
  assert.ok(tick().some(v => v > 0))
  assert.equal(ctx.shots.length, 0)
})

test('only the last evidence return leaves receding footsteps beyond the sealed lift', t => {
  const { s, ctx, tick } = expedition(t, 'moon', true)
  s.evidence.echoAt = 'lab'
  tick()
  // Evidence consumes the reading while delivering Orr’s boarding line.
  s.evidence.echoAt = ''
  s.voyage.outside = false
  s.view = 'cockpit'
  tick()
  const steps = ctx.shots.filter(src => src.startAt > ctx.currentTime + 1)
  assert.equal(steps.length, 4)
  for (let i = 1; i < steps.length; i++) {
    assert.ok(steps[i].startAt > steps[i - 1].endAt)
    assert.ok(voice(steps[i]).gain.calls[1].value < voice(steps[i - 1]).gain.calls[1].value)
  }
  s.voyage.outside = true
  tick(3)
  s.voyage.outside = false
  tick(2)
  assert.ok(ctx.shots.every(src => src.startAt < ctx.currentTime + 1))
})

test('the echo aboard is rare and returns to ordinary compartment activity', t => {
  const { s, ctx, tick } = expedition(t, 'rings')
  s.view = 'walk'
  s.room = 'lounge'
  s.walkEye = [0, 1.54, 13]
  s.evidence.vesper = true
  tick()
  tick(17)
  assert.equal(ctx.shots.length, 5)
  tick(20)
  assert.equal(ctx.shots.length, 2)
  tick(1)
  assert.equal(ctx.shots.length, 0)
})

test('the orbital concourse has ventilation, ordinary boots and local records instead of open-air wind', t => {
  const { audio, s, ctx, tick } = expedition(t, 'jovian', true)
  s.landed = false
  Object.assign(s.voyage, { docked: true, landedAt: '', records: {} })
  s.shore.torch = true
  s.flight.speed = 540
  const port = tick()
  assert.ok(port.some(level => level === 0))
  assert.ok(ctx.beds.some(band => band.frequency.value > 360 && band.frequency.value < 410 && band.gain.value > .15))
  for (let i = 0; i < 4; i++) { s.shore.p[2] -= .25; tick() }
  assert.ok(ctx.shots.some(src => !src.buffer && voice(src).gain.calls[1].value > .04))
  ctx.advance(.4)
  s.shore.torch = false
  audio.event({ type: 'select' }, s)
  tick()
  assert.equal(ctx.shots.length, 1)
  s.voyage.records['jovian-notice'] = true
  tick()
  assert.ok(ctx.shots.length >= 2)
  tick(1)
  assert.equal(ctx.shots.length, 0)
  s.voyage.records['jovian-scope'] = true
  tick()
  assert.equal(ctx.shots.length, 5)
  // The fifth trace crosses the telescope's scan in the other direction.
  assert.deepEqual(ctx.shots.map(src => Math.sign(voice(src).pan.value)), [-1, -1, -1, -1, 1])
})

test('shore cadence tracks the same traversed distance at 30 and 120 Hz', t => {
  const { s, ctx, tick } = expedition(t, 'rocky', true)
  tick()
  for (const hz of [30, 120]) {
    s.shore.p[2] = -48
    tick(.5)
    const first = ctx.sources.length
    for (let i = 0; i < 4 * hz; i++) {
      s.shore.p[2] -= 3.3 / hz
      tick(1 / hz)
    }
    assert.equal(ctx.sources.slice(first).filter(source => !source.buffer).length, 10)
  }
})

test('all clue sites produce finite, short mechanical responses with no player state writes', t => {
  const { audio, s, ctx } = expedition(t, 'rocky', true)
  for (const id of ['mast', 'fossil', 'resonator', 'airlock', 'quarters', 'lab', 'recorder', 'notice', 'scope']) {
    s.shore.near = s.shore.next = id
    s.shore.bearing = -Math.PI / 3
    const before = structuredClone(s)
    audio.event({ type: 'inspect', id }, s)
    assert.deepEqual(s, before)
    assert.ok(ctx.shots.length > 0 && ctx.shots.length <= 5, id)
    for (const source of ctx.shots) {
      assert.ok(source.buffer && source.endAt < ctx.currentTime + 3)
      const { gain, pan } = voice(source)
      assert.ok(gain.calls[1].value <= 1 && Math.abs(pan.value) <= 1)
    }
    ctx.advance(12)
    audio.update(s, .1)
    ctx.advance(3)
  }
})

function estuaryWalk(t, near = '') {
  const walk = expedition(t, 'atmosphere', true)
  const { s } = walk
  const stops = { skiff: [-5.3, -61.5], hydrophone: [7.35, -92.5], orchard: [33.1, -124.8] }
  const [x, z] = stops[near] || [0, -48]
  s.mode = 'sandbox'
  s.room = 'surface'
  s.voyage.records = { lowWater: true }
  Object.assign(s.shore, { place: s.place, p: [x, 1.68, z], near, torch: true })
  return walk
}

test('Estuary sends surf from the western bank into dry grass with the existing six layers', t => {
  const { ctx, s, tick } = estuaryWalk(t, 'hydrophone')
  const before = structuredClone(s)
  tick()
  assert.deepEqual(s, before)
  const [, , , bank, spray] = ctx.beds
  assert.ok(bank.pan.value < -.6)
  s.shore.yaw = Math.PI
  tick()
  assert.ok(bank.pan.value > .6)
  s.shore.yaw = 0
  const surge = [], foam = []
  for (let i = 0; i < 100; i++) {
    tick()
    surge.push(bank.gain.value)
    foam.push(spray.gain.value)
  }
  const crest = values => values.indexOf(Math.max(...values))
  assert.ok(Math.max(...surge) > 2 * Math.min(...surge))
  assert.ok(crest(foam) > crest(surge) + 6)
  assert.equal(ctx.beds.length, 6)
  assert.equal(ctx.buffers.length, 1)
  const power = ctx.sources.filter(src => src.loop).reduce((sum, src) => sum + bandEnergy(src), 0)
  const level = ctx.master.value * Math.sqrt(power / 2)
  assert.ok(level > .001 && level < .02)
})

test('silt holds the toe longer and only the glass orchard answers a passing boot', t => {
  const { ctx, s, tick } = estuaryWalk(t)
  function step(x, z) {
    s.shore.p = [x, 1.68, z + 1]
    tick(.6)
    for (let i = 0; i < 4; i++) {
      s.shore.p[2] -= .25
      tick(.08)
    }
    const release = ctx.shots.find(src => src.startAt > ctx.currentTime + .04)
    return release.endAt - release.startAt
  }
  const dry = step(0, -60)
  assert.equal(ctx.shots.length, 3)
  const wet = step(-16, -91)
  assert.ok(wet > 1.7 * dry)
  assert.equal(ctx.shots.length, 3)
  step(33.1, -124.8)
  const answer = ctx.shots.filter(src => src.startAt > ctx.currentTime + .16)
  assert.equal(answer.length, 2)
  assert.ok(answer.every(src => src.buffer && voice(src).gain.calls[1].value < .22))
  assert.ok(voice(answer[0]).pan.value > 0)
  tick(.7)
  assert.equal(ctx.shots.length, 0)
})

test('a skiff reading plays once on closing the reader, and only an explicit review repeats it', t => {
  const { audio, ctx, s, tick } = estuaryWalk(t, 'skiff')
  tick()
  function reader(record) {
    s.paused = true
    tick()
    t.mock.timers.tick(100)
    if (record) {
      s.voyage.records.skiff = true
      // The shell commits exactly one unpaused simulation tick inside a panel.
      audio.event({ type: 'inspect', id: 'skiff' }, { ...s, paused: false })
    }
    assert.equal(ctx.state, 'suspended')
    assert.equal(ctx.shots.length, 0)
    s.paused = false
    tick()
  }
  reader(true)
  assert.equal(ctx.shots.length, 3)
  const streak = voice(ctx.shots.at(-1)).frequency.calls
  assert.ok(streak[1].value > streak[0].value * 5)
  tick(1.5)
  reader(false)
  assert.equal(ctx.shots.length, 0)
  reader(true)
  assert.equal(ctx.shots.length, 3)
})

test('hydrophone carries two hull contacts under the winch and boarding cuts the line', t => {
  const { audio, ctx, s, tick } = estuaryWalk(t, 'hydrophone')
  tick()
  s.voyage.records.hydrophone = true
  const before = structuredClone(s)
  audio.event({ type: 'inspect', id: 'hydrophone' }, s)
  const log = ctx.shots
  assert.equal(log.length, 4)
  assert.ok(log.every(src => src.buffer && voice(src).gain.calls[1].value < .6))
  const knocks = log.filter(src => src.endAt - src.startAt < .4)
  assert.equal(knocks.length, 2)
  assert.ok(knocks[1].startAt - knocks[0].startAt > .9)
  assert.ok(knocks.every(src => voice(src).pan.value < 0))
  tick(.4)
  assert.equal(ctx.shots.length, log.length, 'a late state update must not play the event twice')
  assert.deepEqual(s, before)
  s.voyage.outside = false
  s.shore = null
  s.view = 'chase'
  tick()
  ctx.advance(.05)
  assert.ok(log.every(src => src.ended))
})

test('the orchard reflects two long and three short marks, ending in the belt helmet', async t => {
  const { audio, ctx, s, tick } = estuaryWalk(t, 'orchard')
  s.shore.yaw = Math.PI
  tick()
  s.paused = true
  tick()
  t.mock.timers.tick(100)
  const length = src => Math.round((src.endAt - src.startAt) * 1000)
  const contacts = []
  for (const long of [true, true, false, false, false]) {
    await audio.event({ type: 'tap', long }, s)
    contacts.push(length(ctx.shots.at(-1)))
    ctx.advance(.38)
    t.mock.timers.tick(380)
  }
  // Bare Low Water records also work if the shell drains the inspect event
  // while the device is asleep.
  s.voyage.records.orchard = true
  s.paused = false
  tick()
  const response = ctx.shots
  assert.equal(ctx.world.value, 0)
  assert.deepEqual(response.map(length), contacts)
  assert.deepEqual(contacts.map(ms => ms > 200), [true, true, false, false, false])
  assert.ok(response.every(src => src.buffer))
  assert.ok(response.slice(0, 4).every(src => voice(src).pan.value < 0))
  assert.ok(voice(response.at(-1)).pan.value > 0)
  tick(2.5)
  assert.equal(ctx.shots.length, 0)
  assert.equal(ctx.world.value, 0)
  tick(1.1)
  assert.equal(ctx.world.value, 1)
})

test('Estuary recordings cannot follow a save, mute, boarding or a change of planet', t => {
  const { audio, s, ctx, tick } = estuaryWalk(t, 'orchard')
  const ids = ['skiff', 'hydrophone', 'orchard']
  for (const id of ids) s.voyage.records[id] = true
  tick()
  assert.equal(ctx.shots.length, 0)
  for (const replace of [true, false]) {
    s.paused = true
    tick()
    audio.event({ type: 'inspect', id: 'orchard' }, { ...s, paused: false })
    if (replace) s.shore = structuredClone(s.shore)
    else { audio.mute(true); audio.mute(false) }
    s.paused = false
    tick()
    assert.equal(ctx.shots.length, 0)
  }
  audio.event({ type: 'inspect', id: 'orchard' }, s)
  const pending = ctx.shots
  assert.equal(pending.length, 5)
  s.place = s.shore.place = s.voyage.landedAt = 'rocky'
  tick()
  assert.ok(pending.every(src => src.endAt < src.startAt))
  assert.equal(ctx.world.value, 1)
  for (const [place, outside, docked] of [
    ['rocky', true, false], ['moon', true, false], ['atmosphere', false, false], ['deep', true, true]
  ]) {
    s.place = place
    Object.assign(s.voyage, { outside, docked, landedAt: docked ? '' : place })
    for (const id of ids) {
      ctx.advance(.4)
      audio.event({ type: 'inspect', id }, s)
      assert.equal(ctx.shots.length, 0, place + ' ' + id)
    }
  }
})

test('running through the listening trees and a long frame stall cannot queue a chorus', t => {
  const { audio, ctx, s, tick } = estuaryWalk(t, 'orchard')
  s.voyage.records.orchard = true
  let peak = 0
  for (let i = 0; i < 300; ++i) {
    s.shore.p[0] = 34 + 6 * Math.sin(.1 * i)
    tick()
    peak = Math.max(peak, ctx.shots.length)
  }
  // Include the two answering branches and occasional air bubbles while
  // leaving room for every other game cue within the shared 32 voices.
  assert.ok(peak >= 5 && peak <= 10)
  ctx.advance(2)
  assert.equal(ctx.shots.length, 0)
  tick(60)
  assert.equal(ctx.shots.length, 2)
  assert.ok(ctx.shots.every(src => src.buffer === ctx.buffers[0]))
  const count = ctx.sources.length
  for (let i = 0; i < 60; ++i) audio.update(s, 0)
  assert.equal(ctx.sources.length, count)
  audio.mute(true)
  ctx.advance(.1)
  t.mock.timers.tick(100)
  assert.equal(ctx.state, 'suspended')
  assert.equal(ctx.beds.length, 6)
  assert.ok(ctx.sources.every(src => src.loop || !src.outputs.length))
})

function sableWalk(t, saved = {}) {
  const rig = expedition(t, 'rings', true)
  const { s } = rig
  s.room = 'DSS Sable'
  s.landed = false
  s.time = 100
  s.voyage = { outside: true, wreck: true, landedAt: '', docked: false, records: { sable: true, ...saved } }
  // Arbitrary origin. The sorter should follow the guide's bearing.
  s.shore = { place: 'rings', p: [51, 1.68, 37], yaw: 0, near: '', next: 'switchboard', torch: true }
  function tick(dt = .1) {
    if (!s.paused) s.time += dt
    return rig.tick(dt)
  }
  function step() {
    const count = rig.ctx.sources.length
    for (let i = 0; i < 4; i++) {
      s.shore.p[2] -= .33
      tick(.075)
    }
    return rig.ctx.sources.slice(count)
  }
  return { ...rig, tick, step }
}

test('Sable at idle has only a regulator with silent intervals, despite stale flight state', t => {
  const { audio, ctx, s, tick } = sableWalk(t)
  Object.assign(s.flight, { speed: 440, thrust: 1 })
  Object.assign(s.damage, { hull: 10, breach: true })
  let inlet = 0, outlet = 0, quiet = 0
  for (let i = 0; i < 120; i++) {
    const levels = tick()
    assert.equal(levels[0] + levels[3] + levels[4], 0)
    assert.ok(Math.max(...levels) < .1)
    if (levels[2]) inlet++
    if (levels[5]) outlet++
    if (levels.every(n => n === 0)) quiet++
  }
  assert.ok(inlet > 15 && outlet > 15 && quiet > 10)
  audio.event({ type: 'log', speaker: 'Mara · Helm' }, s)
  for (const type of ['objective', 'alarm', 'fire', 'scan']) audio.event({ type }, s)
  tick(70)
  assert.equal(ctx.sources.length, 6)
  assert.equal(ctx.shots.length, 0)
})

test('a manual emergency switch clicks through the paused reader without starting the sorter', async t => {
  const { s, audio, ctx, tick } = sableWalk(t)
  s.shore.near = 'switchboard'
  tick()
  s.paused = true
  tick(0)
  t.mock.timers.tick(100)
  await audio.event({ type: 'tap' }, s)
  assert.equal(ctx.world.value, 0)
  const [spring, contact] = ctx.shots
  assert.equal(ctx.shots.length, 2)
  assert.ok(contact.startAt > spring.startAt && contact.endAt < ctx.currentTime + .14)
  ctx.advance(.45)
  t.mock.timers.tick(450)
  assert.equal(ctx.state, 'suspended')
  s.paused = false
  tick()
  tick(1)
  assert.equal(ctx.beds[3].gain.value, 0)
  assert.equal(ctx.shots.length, 0)
})

test('the emergency bus indexes the sorter for nine seconds, using the guide instead of a fixed map', t => {
  const { ctx, s, tick } = sableWalk(t)
  tick()
  Object.assign(s.shore, { next: 'post', bearing: Math.PI / 2, distance: 8 })
  s.voyage.records.switchboard = true
  tick()
  assert.equal(ctx.shots.length, 4)
  let runs = 0, spinning = false
  const motor = ctx.beds[3]
  for (let i = 1; i <= 186; i++) {
    if (i === 55) s.shore.yaw = Math.PI
    tick(.05)
    const turning = motor.gain.value > .0001
    if (turning && !spinning) {
      runs++
      assert.ok(runs === 1 ? motor.pan.value > .65 : motor.pan.value < -.65)
    }
    spinning = turning
  }
  assert.equal(runs, 3)
  assert.equal(motor.gain.value, 0)
  assert.equal(ctx.shots.length, 0)
  const count = ctx.sources.length
  tick(60)
  assert.equal(ctx.sources.length, count)
})

test('a delayed record cannot fire a second breaker sequence after a direct inspection', t => {
  const { audio, s, ctx, tick } = sableWalk(t)
  tick()
  audio.event({ type: 'inspect', id: 'switchboard' }, s)
  const count = ctx.sources.length
  tick(.12)
  s.voyage.records.switchboard = true
  tick(.21)
  assert.equal(ctx.sources.length, count)
  tick(.12)
  assert.ok(ctx.beds[3].gain.value > 0)
})

test('Sable mag boots flex steel, then the pipes copy a short run of real contacts one beat late', t => {
  const { ctx, s, tick, step } = sableWalk(t)
  tick()
  const boot = step()
  assert.equal(boot.length, 3)
  assert.ok(boot.some(src => !src.buffer && voice(src).gain.calls[1].value < .03))
  assert.ok(voice(boot[0]).frequency.calls[0].value > 2000)
  s.voyage.records.switchboard = true
  tick()
  tick(10)
  const delays = []
  for (let i = 0; i < 10; ++i) {
    const foot = step()
    assert.ok(foot.length === 3 || foot.length === 5)
    if (foot.length === 3) continue
    const [heel, , plate, copy, tail] = foot
    delays.push(copy.startAt - heel.startAt)
    assert.ok(voice(copy).pan.value * voice(heel).pan.value < 0)
    assert.ok(voice(copy).gain.calls[1].value < voice(heel).gain.calls[1].value)
    assert.ok(Math.abs((tail.startAt - copy.startAt) - (plate.startAt - heel.startAt)) < 1e-6)
  }
  assert.ok(delays.length === 2 || delays.length === 3)
  assert.ok(delays.every(dt => dt > .45 && dt < .6 && Math.abs(dt - delays[0]) < 1e-6))
  tick(1)
  assert.equal(ctx.shots.length, 0)
})

test('the paused reader files one folded sheet and a separate shutter and plate response', t => {
  const { audio, ctx, s, tick } = sableWalk(t, { switchboard: true })
  tick()
  function file(id, bearing) {
    Object.assign(s.shore, { near: id, next: id, bearing })
    s.paused = true
    tick(0)
    ctx.advance(.1)
    t.mock.timers.tick(100)
    const sleeping = { ...s, paused: false }
    s.voyage.records[id] = true
    audio.event({ type: 'log', speaker: 'Orr · Ops' }, sleeping)
    audio.event({ type: 'inspect', id }, sleeping)
    assert.equal(ctx.state, 'suspended')
    assert.equal(ctx.shots.length, 0)
    s.paused = false
    tick(0)
    assert.ok(ctx.shots.every(src => src.buffer && src.endAt < ctx.currentTime + 1.4))
    return ctx.shots
  }
  const sheet = file('post', -.7)
  assert.equal(sheet.length, 4)
  assert.ok(voice(sheet[0]).pan.value < 0)
  assert.ok(sheet.at(-1).startAt - sheet[0].startAt > .6)
  tick(2)
  const plate = file('darkroom', .7)
  assert.equal(plate.length, 3)
  assert.ok(voice(plate[0]).pan.value > 0)
  assert.ok(plate[0].endAt < plate[1].startAt)
  assert.ok(plate[2].endAt - plate[2].startAt > 1)
  tick(2)
  assert.equal(ctx.shots.length, 0)
})

test('the wire plays back the transfer in reverse stereo and leaves a blank interval', t => {
  const { audio, ctx, s, tick } = sableWalk(t, { switchboard: true, post: true, darkroom: true })
  audio.event({ type: 'disembark', place: 'rings' }, s)
  tick(0)
  const arrival = ctx.shots.map(src => ({ ...voice(src), startAt: src.startAt }))
  assert.equal(arrival.length, 3)
  tick(1)
  Object.assign(s.voyage.records, { wire: true, courier: true })
  audio.event({ type: 'inspect', id: 'wire' }, s)
  const reel = ctx.shots
  assert.equal(reel.length, 6)
  const copy = reel.slice(2, 5)
  for (let i = 0; i < 3; i++) {
    assert.ok(Math.abs((copy[i].startAt - copy[0].startAt) - arrival[i].startAt) < 1e-6)
    assert.equal(voice(copy[i]).pan.value, -arrival[i].pan.value)
    assert.ok(voice(copy[i]).gain.calls[1].value < arrival[i].gain.calls[1].value)
  }
  assert.ok(tick(1.4).every(level => level === 0))
  assert.equal(ctx.shots.length, 0)
  assert.ok(tick(.9).every(level => level === 0))
  assert.ok(tick(.5).some(level => level > 0))
})

test('cutting the wire leaves only the player’s boots, including after a reload', t => {
  const { s, ctx, tick, step } = sableWalk(t, { switchboard: true, post: true, darkroom: true })
  tick()
  Object.assign(s.voyage.records, { wire: true, seal: true })
  tick()
  assert.equal(ctx.shots.length, 7)
  assert.ok(ctx.shots.at(-1).endAt < ctx.currentTime + 1.55)
  tick(3)
  assert.equal(step().length, 3)
  tick(3)
  s.shore = structuredClone(s.shore)
  tick(1)
  assert.equal(ctx.shots.length, 0)
  assert.equal(step().length, 3)
})

test('pause holds the active tray and resume never replays its latch or catches up skipped mail', t => {
  const { s, ctx, tick } = sableWalk(t)
  tick()
  s.voyage.records.switchboard = true
  tick()
  tick(.47)
  tick(.42)
  const loaded = ctx.beds[3].gain.value
  assert.ok(loaded > 0)
  s.paused = true
  tick(0)
  ctx.advance(.1)
  t.mock.timers.tick(13000)
  assert.equal(ctx.state, 'suspended')
  assert.equal(ctx.shots.length, 0)
  s.paused = false
  tick(0)
  assert.equal(ctx.state, 'running')
  assert.equal(ctx.beds[3].gain.value, loaded)
  assert.equal(ctx.shots.length, 0)
  tick(30)
  assert.equal(ctx.beds[3].gain.value, 0)
  assert.equal(ctx.shots.length, 0)
})

test('mute cancels pending pipe contacts and forgets Dead Letter actions while the reader is asleep', t => {
  const { s, ctx, audio, tick, step } = sableWalk(t, { switchboard: true, post: true, darkroom: true })
  tick()
  const echoes = step().filter(src => src.startAt > ctx.currentTime + .4)
  assert.equal(echoes.length, 2)
  audio.mute(true)
  ctx.advance(.1)
  t.mock.timers.tick(100)
  assert.ok(echoes.every(src => src.endAt < src.startAt && src.ended))
  assert.equal(ctx.state, 'suspended')
  s.paused = true
  tick(0)
  s.voyage.records.wire = s.voyage.records.courier = true
  audio.event({ type: 'inspect', id: 'wire' }, { ...s, paused: false })
  audio.mute(false)
  assert.equal(ctx.state, 'suspended')
  s.paused = false
  tick()
  assert.equal(ctx.state, 'running')
  assert.equal(ctx.shots.length, 0)
  assert.equal(ctx.buffers.length, 1)
})

test('reeling in the tether stops Sable at the hatch even after the simulation removes the wreck flag', t => {
  const { s, audio, ctx, tick, step } = sableWalk(t, { switchboard: true })
  tick()
  const delayed = step().filter(src => src.startAt > ctx.currentTime + .4)
  assert.equal(delayed.length, 2)
  s.voyage.outside = false
  delete s.voyage.wreck
  s.shore = null
  s.view = 'chase'
  s.room = ''
  const count = ctx.sources.length
  audio.event({ type: 'board', place: 'rings' }, s)
  tick(.02)
  assert.equal(ctx.sources.length - count, 4)
  assert.ok(delayed.every(src => src.ended && src.endAt < src.startAt))
  tick(1)
  audio.event({ type: 'log', speaker: 'Mara · Helm' }, s)
  assert.ok(ctx.shots.length > 0)
})

test('Dead Letter requires rings, a live transfer and a shore position, regardless of saved records', t => {
  const { audio, s, ctx } = sableWalk(t, { switchboard: true })
  const pose = s.shore
  for (const [place, wreck, outside, shore] of [
    ['rings', false, true, pose], ['rings', true, false, pose],
    ['rings', true, true, null], ['moon', true, true, pose]
  ]) {
    Object.assign(s.voyage, { wreck, outside })
    Object.assign(s, { place, shore })
    for (const id of ['switchboard', 'post', 'darkroom', 'wire']) {
      ctx.advance(.4)
      audio.event({ type: 'inspect', id }, s)
      assert.equal(ctx.shots.length, 0)
    }
  }
})

test('running on Sable leaves headroom for other cues and the wreck uses no extra loops or buffers', t => {
  const { audio, s, ctx, tick } = sableWalk(t)
  tick()
  s.voyage.records.switchboard = true
  let peak = 0
  for (let i = 0; i < 340; i++) {
    s.shore.p[0] += .32
    tick(.05)
    peak = Math.max(peak, ctx.shots.length)
  }
  assert.ok(peak >= 7 && peak <= 16)
  const start = ctx.sources.length
  for (let i = 0; i < 100; i++) audio.event({ type: 'inspect', id: 'darkroom' }, s)
  assert.equal(ctx.sources.length - start, 3)
  assert.equal(ctx.beds.length, 6)
  assert.equal(ctx.buffers.length, 1)
  assert.ok(ctx.sources.every(src => !src.buffer || src.buffer === ctx.buffers[0]))
  tick(5)
  assert.ok(ctx.sources.every(src => src.loop || (src.ended && !src.outputs.length)))
})
