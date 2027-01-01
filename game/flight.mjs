import {add, clamp, dot, forward, len, mul, rotate, sub, targetOf, unrotate} from './math.mjs'

const MAX_ACCEL = 10 * 9.80665
const CRUISE = 280, BOOST = 540
const SIDE = .44, REVERSE = .62
const SLEW = 1.85, AIM_TIME = .19

export function initFlight(s) {
  s.flight = {
    p:[0,0,0], v:[0,0,0], q:[0,0,0,1], omega:[0,0,0],
    speed:0, thrust:0, assist:false
  }
}

function limit(v, max) {
  const speed = len(v)
  return speed > max ? mul(v, max / speed) : v
}

// Predict the sightline through the steering lag. Yaw first for aft contacts
// so a small height difference doesn't send the cockpit through a half-loop.
function track(f, offset, velocity) {
  const lead = add(offset, mul(sub(velocity, f.v), AIM_TIME))
  const [x,y,z] = unrotate(f.q, lead)
  if (z > Math.abs(y)) return [0, x < 0 ? SLEW : -SLEW, 0]
  const arm = Math.hypot(x, y)
  if (arm < 1e-9) return [0,0,0]
  const rate = Math.min(SLEW, Math.atan2(arm, -z) / AIM_TIME)
  return [rate * y / arm, -rate * x / arm, 0]
}

function turn(f, demand, dt) {
  // Ease into a held key, but arrest a short aiming tap quickly.
  const tau = f.assist ? .045 : len(demand) ? .1 : .055
  f.omega = add(demand, mul(sub(f.omega, demand), Math.exp(-dt / tau)))
  const rate = len(f.omega)
  if (rate < 1e-9) {
    f.omega = [0,0,0]
    return
  }

  // Body rates in rad/s, so the incremental rotation goes on the right.
  const [x,y,z,w] = f.q
  const half = rate * dt / 2
  const [a,b,c] = mul(f.omega, Math.sin(half) / rate)
  const d = Math.cos(half)
  const q = [
    w*a + x*d + y*c - z*b,
    w*b + y*d + z*a - x*c,
    w*c + z*d + x*b - y*a,
    w*d - x*a - y*b - z*c
  ]
  const magnitude = Math.hypot(...q)
  f.q = q.map(n => n / magnitude)
}

function approach(f, target, offset, speed, accel, dt) {
  const range = len(offset)
  const axis = range > 1e-9 ? mul(offset, 1 / range) : forward(f.q)
  const clearance = target.hostile ? 500 : target.r + (target.kind === 'pod' ? 120 : 240)
  const gap = range - clearance

  // Invert distance = v²/(2a) + v*t. Reserve acceleration to correct drift
  // and taper the last half second of closure smoothly into station keeping.
  const braking = .74 * accel
  const margin = .5 * braking
  const safe = Math.sqrt(margin * margin + 2 * braking * Math.abs(gap)) - margin
  const alignment = clamp((dot(axis, forward(f.q)) - .2) / .7, 0, 1)
  const closing = gap > 0 ? safe * alignment : -safe

  // Match transverse motion first. Spend the remaining cruise speed on
  // closing, so we intercept a crossing contact instead of chasing its wake.
  const along = dot(target.v, axis)
  const transverse = sub(target.v, mul(axis, along))
  const budget = Math.sqrt(Math.max(0, speed * speed - dot(transverse, transverse)))
  const radial = clamp(along + closing, -budget, budget)
  const delta = sub(add(limit(transverse, speed), mul(axis, radial)), f.v)
  const step = accel * dt
  const excess = dot(f.v, axis) - radial
  if (excess * gap <= 0) return limit(delta, step)

  // Don't spend braking authority cancelling sideways drift on a late capture.
  const brake = clamp(excess, -step, step)
  const side = add(delta, mul(axis, excess))
  const remaining = Math.sqrt(Math.max(0, step * step - brake * brake))
  return sub(limit(side, remaining), mul(axis, brake))
}

function pilot(f, throttle, strafe, lift, speed, accel, dt) {
  if (!throttle && !strafe && !lift) {
    // Hands off leaves a long inertial glide. X uses the full braking budget.
    const damping = 1 - Math.exp(-.35 * dt * accel / MAX_ACCEL)
    return limit(mul(f.v, -damping), .32 * accel * dt)
  }
  const thrust = [SIDE * strafe, SIDE * lift, -throttle * (throttle > 0 ? 1 : REVERSE)]
  const desired = mul(limit(thrust, 1), speed)
  const delta = sub(desired, unrotate(f.q, f.v))
  const [x,y,z] = delta
  // An ellipsoidal acceleration limit keeps the manoeuvring jets gentler,
  // even when the pilot combines translation and a hard turn.
  const effort = Math.hypot(x / SIDE, y / SIDE, z > 0 ? z / REVERSE : z)
  const command = Math.min(1, Math.hypot(throttle, strafe, lift))
  const blend = Math.min(1 - Math.exp(-dt / .14), command * accel * dt / (effort || 1))
  return rotate(f.q, mul(delta, blend))
}

export function tickFlight(s, dt, input = {}) {
  if (s.paused || !(dt > 0)) return
  const f = s.flight
  if (s.landed || s.nav?.jumping || s.place === 'warp' || s.view === 'walk') {
    f.thrust = 0
    return
  }
  const {pitch=0, yaw=0, roll=0, throttle=0, strafe=0, lift=0, brake, boost, focus} = input
  const wasAssisted = f.assist
  if (input.actions?.some(a => a?.type === 'assist')) f.assist = !f.assist
  if (pitch || yaw || roll || throttle || strafe || lift || brake) f.assist = false
  const target = f.assist && targetOf(s)
  if (wasAssisted !== f.assist) {
    const text = !f.assist ? 'Manual control.' : target ? 'Flight assist engaged.' : 'Holding. Select a contact to approach.'
    s.events.push({type:'log', tone:'info', text})
  }

  const authority = s.power.propellant > 0 ? clamp(s.power.drive / 360, 0, 1) * clamp(s.damage.drive, 0, 1) : 0
  const accel = MAX_ACCEL * authority
  const speed = boost ? BOOST : CRUISE
  let dv
  if (target) {
    const offset = sub(target.p, f.p)
    turn(f, track(f, offset, target.v), dt)
    dv = approach(f, target, offset, speed, accel, dt)
  } else {
    const axes = limit([pitch, -yaw, 0], 1)
    turn(f, mul([1.25 * axes[0], 1.4 * axes[1], -.74 * roll], focus ? .4 : 1), dt)
    // Keep assist armed through a lost contact and reacquire the new selection.
    dv = brake || f.assist ? limit(mul(f.v, -1), accel * dt)
      : pilot(f, throttle, strafe, lift, speed, accel, dt)
  }
  f.p = add(f.p, mul(add(f.v, mul(dv, .5)), dt))
  f.v = add(f.v, dv)
  f.speed = len(f.v)
  f.thrust = clamp(len(dv) / (MAX_ACCEL * dt), 0, 1)
}
