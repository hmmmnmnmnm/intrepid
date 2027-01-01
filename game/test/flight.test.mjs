import assert from 'node:assert/strict'
import test from 'node:test'
import {initFlight, tickFlight} from '../flight.mjs'
import {add, dist, dot, forward, len, mul, norm, rotate, sub} from '../math.mjs'

const dt = 1 / 60, gravity = 9.80665
const engage = {actions:[{type:'assist'}]}
const near = (n, expected, tolerance=1e-6) =>
  assert.ok(Math.abs(n - expected) <= tolerance, `${n} expected ${expected} ± ${tolerance}`)

function scene(contact={}) {
  const s = {
    view:'cockpit', landed:false, nav:{jumping:false}, events:[],
    power:{drive:360, propellant:1115140}, damage:{drive:1},
    target:'gate', entities:[{id:'gate', kind:'buoy', r:12, p:[0,0,-5000], v:[0,0,0], ...contact}]
  }
  initFlight(s)
  return s
}

function run(s, seconds, input={}) {
  for (let i=0; i<seconds*60; ++i) tickFlight(s, dt, input)
}

function facing(f, target) {
  return dot(forward(f.q), norm(sub(target.p, f.p)))
}

// Contacts move after flight in the fixed tick. Check the entire approach,
// including the closest pass and the speed inside the interaction window.
function rendezvous(s, seconds, boost=false) {
  const f = s.flight, target = s.entities[0]
  f.speed = len(f.v)
  let closest = Infinity, peak = 0, canInteract = false
  for (let i=0; i<seconds*60; ++i) {
    const before = f.v.slice()
    tickFlight(s, dt, i ? {boost} : {boost, ...engage})
    target.p = add(target.p, mul(target.v, dt))
    const range = dist(f.p, target.p)
    closest = Math.min(closest, range)
    peak = Math.max(peak, f.speed)
    canInteract ||= target.kind === 'pod' ? range < 400 && f.speed < 25 : range < 650 && f.speed < 45
    assert.ok(dist(before, f.v) <= 10 * gravity * dt + 1e-9)
    assert.ok(f.assist && f.thrust >= 0 && f.thrust <= 1)
    assert.ok(f.speed <= (boost ? 540 : 280) + 1e-9)
  }
  assert.ok(facing(f, target) > .99999)
  assert.ok(dist(f.v, target.v) < .05)
  return {closest, peak, canInteract, range:dist(f.p, target.p)}
}

test('10 g into cruise and boost, inertial glide through a turn, full brake without reversal', () => {
  const s = scene(), f = s.flight
  run(s, 1, {throttle:1})
  near(f.speed, 10 * gravity)
  near(f.p[2], -5 * gravity)
  near(f.thrust, 1)
  run(s, 3, {throttle:1})
  near(f.speed, 280, .01)
  run(s, 4, {throttle:1, boost:true})
  near(f.speed, 540, .01)
  run(s, 1, {yaw:1})
  assert.ok(f.speed > 500 && f.speed < 540)
  near(f.v[0], 0)
  assert.ok(forward(f.q)[0] > .9)
  run(s, 6, {brake:true, throttle:1})
  near(f.speed, 0)
  near(f.thrust, 0)
})

test('pitch up, yaw right and right bank in ship space, with fine aim and short release', () => {
  const s = scene(), f = s.flight
  tickFlight(s, dt, {yaw:1})
  const first = -f.omega[1]
  run(s, .5, {yaw:1})
  assert.ok(first > 0 && first < -f.omega[1] && -f.omega[1] < 1.5)
  const heading = forward(f.q)
  assert.ok(heading[0] > .5)
  run(s, .3)
  assert.ok(len(f.omega) < .01 && dist(heading, forward(f.q)) < .08)
  const fine = scene()
  run(fine, .5, {yaw:1, focus:true})
  assert.ok(forward(fine.flight.q)[0] > 0 && forward(fine.flight.q)[0] < heading[0] / 2)
  const up = scene(), bank = scene()
  run(up, .5, {pitch:1})
  run(bank, .5, {roll:1})
  assert.ok(forward(up.flight.q)[1] > .4)
  assert.ok(rotate(bank.flight.q, [1,0,0])[1] < -.2 && len(bank.flight.omega) < .8)
  run(s, 8, {yaw:1, pitch:-1, roll:1})
  near(Math.hypot(...f.q), 1, 1e-12)
})

test('side jets and reverse are gentler and follow the ship frame', () => {
  const s = scene(), f = s.flight
  f.q = [0,-Math.SQRT1_2,0,Math.SQRT1_2]
  run(s, .5, {strafe:1, lift:1})
  assert.ok(f.v[2] > 0 && f.v[1] > 0 && f.speed < 25)
  near(f.v[0], 0)
  run(s, 1, {brake:true})
  run(s, .5, {throttle:-1})
  assert.ok(f.v[0] < -20 && f.speed < 40)
  near(f.v[2], 0)
  const trim = scene()
  run(trim, 1, {throttle:.25})
  near(trim.flight.speed, 2.5 * gravity)
})

test('drive power, damage and propellant govern thrust, braking and drift control', () => {
  const s = scene(), f = s.flight
  s.power.drive = 180
  s.damage.drive = .5
  run(s, 1, {throttle:1})
  near(f.speed, 2.5 * gravity)
  near(f.thrust, .25)
  s.power.drive = 0
  run(s, 1, {brake:true})
  s.power.drive = 360
  s.damage.drive = 0
  run(s, 1)
  s.damage.drive = 1
  s.power.propellant = 0
  tickFlight(s, dt, engage)
  run(s, 1)
  near(f.speed, 2.5 * gravity)
  near(f.thrust, 0)
})

test('landed, walking, paused and jumping cannot move the ship or start assist', () => {
  for (const lock of [{landed:true}, {view:'walk'}, {paused:true}, {nav:{jumping:true}}, {place:'warp'}]) {
    const s = Object.assign(scene(), lock)
    s.flight.v = [2,3,-8]
    s.flight.speed = len(s.flight.v)
    const initial = structuredClone(s.flight)
    run(s, .25, {...engage, throttle:1, yaw:1})
    tickFlight(s, dt, engage)
    assert.deepEqual(s.flight, initial)
  }
})

test('from rest to the departure gate, inside jump limits and holding clearance', () => {
  const s = scene()
  const {closest, peak, canInteract, range} = rendezvous(s, 26)
  near(peak, 280)
  assert.ok(canInteract && closest >= 252 - 1e-6)
  near(range, 252, .02)
  assert.equal(s.events.length, 1)
})

test('reorient from astern, overhead and a rolled drifting approach without flying through', () => {
  for (const [p,v,q] of [
    [[0,0,2400],[0,0,0],[0,0,0,1]],
    [[0,2200,0],[0,0,0],[0,0,0,1]],
    [[300,160,-4300],[88,-45,-130],[.5,-.5,.5,.5]]
  ]) {
    const s = scene({p, r:70, kind:'derelict'})
    Object.assign(s.flight, {v, q})
    const {closest, range} = rendezvous(s, 25)
    assert.ok(closest >= 310 - 1e-5)
    near(range, 310, .01)
    near(s.flight.omega[2], 0)
  }
})

test('boosted rescue from the wreck matches a drifting pod and stays ready for recovery', () => {
  const s = scene({p:[2200,-480,-15700], v:[9,-2,7], kind:'pod', r:8})
  Object.assign(s.flight, {p:[-2900,400,-9400], v:[74,9,-88], q:[0,1,0,0]})
  const {closest, range, peak, canInteract} = rendezvous(s, 30, true)
  near(peak, 540)
  assert.ok(canInteract && s.flight.speed < 25 && closest >= 128 - 1e-5)
  near(range, 128, .01)
})

test('a contact a little above dead astern does not turn the cockpit upside down', () => {
  const s = scene({p:[0,60,2400]})
  tickFlight(s, dt, engage)
  for (let i=0; i<3*60; ++i) {
    tickFlight(s, dt)
    assert.ok(rotate(s.flight.q, [0,1,0])[1] > .99)
  }
  assert.ok(facing(s.flight, s.entities[0]) > .99999)
})

test('low drive authority moves the braking point out', () => {
  const s = scene({p:[200,-300,-2800]})
  s.power.drive = 180
  s.damage.drive = .6
  const {closest, range} = rendezvous(s, 30, true)
  assert.ok(closest >= 252 - 1e-5)
  near(range, 252, .01)
})

test('a late approach with cross-track drift prioritises stopping short', () => {
  for (const [inbound, side] of [[100,45], [150,95], [235,85]]) {
    const stopping = inbound * inbound / (2 * 10 * gravity)
    const s = scene({p:[0,0,-(252 + 1.05 * stopping)]})
    s.flight.v = [side,0,-inbound]
    const {closest, range} = rendezvous(s, 12)
    assert.ok(closest >= 252 - 1e-5, `${inbound} m/s inbound, closest ${closest}`)
    near(range, 252, .01)
  }
})

test('intercept and keep an orbiting hostile centred through a sustained firing pass', () => {
  const s = scene({kind:'drone', hostile:true, r:14}), f = s.flight, target = s.entities[0]
  const orbit = t => {
    const a = .18 * t
    target.p = [700*Math.cos(a), 150*Math.sin(a), -2400 + 700*Math.sin(a)]
    target.v = [-126*Math.sin(a), 27*Math.cos(a), 126*Math.cos(a)]
  }
  orbit(0)
  for (let i=0; i<25*60; ++i) {
    tickFlight(s, dt, i ? {fire:true, focus:true} : engage)
    orbit((i+1)*dt)
    if (i >= 2*60) assert.ok(facing(f, target) > .999)
    if (i < 16*60) continue
    assert.ok(f.assist && facing(f, target) > .9999)
    near(dist(f.p, target.p), 500, 1)
    assert.ok(dist(f.v, target.v) < 1)
  }
})

test('lost contact brakes, retargeting reacquires, and close starts back out to clearance', () => {
  const s = scene(), f = s.flight
  tickFlight(s, dt, engage)
  run(s, 1)
  s.entities[0].dead = true
  run(s, 2)
  near(f.speed, 0)
  assert.ok(f.assist)
  const next = {id:'next', p:add(f.p, [0,0,85]), v:[0,0,0], r:12, kind:'pod'}
  s.entities.push(next)
  s.target = next.id
  run(s, 6, {scan:true})
  assert.ok(f.assist && facing(f, next) > .9999)
  near(dist(f.p, next.p), 132, .01)
  tickFlight(s, dt, engage)
  assert.equal(f.assist, false)
})

test('a live target switch during boost survives a JSON save mid-turn', () => {
  const s = scene()
  tickFlight(s, dt, engage)
  run(s, 4, {boost:true})
  const next = {id:'relay', kind:'beacon', p:[2000,300,-900], v:[0,0,0], r:16}
  s.entities.push(next)
  s.target = next.id
  run(s, .25)
  assert.ok(s.flight.speed > 280 && s.flight.speed < 400)
  const resumed = JSON.parse(JSON.stringify(s))
  run(s, 18)
  run(resumed, 18)
  assert.deepEqual(resumed.flight, s.flight)
  assert.ok(resumed.flight.assist && facing(resumed.flight, next) > .99999)
  near(dist(resumed.flight.p, next.p), 256, .01)
})

test('each manual axis and the full brake immediately take over from assist', () => {
  for (const key of ['pitch', 'yaw', 'roll', 'throttle', 'lift', 'strafe', 'brake']) {
    const s = scene()
    tickFlight(s, dt, engage)
    assert.ok(s.flight.assist)
    tickFlight(s, dt, {[key]:1})
    assert.equal(s.flight.assist, false)
  }
})
