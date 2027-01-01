import { byId, clamp, dist, len, seedRandom } from './math.mjs'
import { rating } from './power.mjs'

// The frozen flight frame stays at the stream buoy. All motion below is local
// to the moving cloud layer, in metres, seconds and radians (right / up positive).
const LEVEL = 1200, WIND = 280, HALF_WIDTH = 44, HALF_HEIGHT = 29
const SIDE = 68, CLIMB = 44, MAX_ACCEL = 10 * 9.80665
const X_LIMIT = 120, HEIGHT_LIMIT = 84
const QUOTA = 200_000 // kg of recoverable carbon and water through the separators
const FULL_FLOW = 8800
const unit = value => clamp(value, 0, 1)
const axis = value => clamp(value || 0, -1, 1)
const ram = (density, altitude) => 32 * density * Math.exp((LEVEL - altitude) / 332)
function smooth(t) {
  const x = unit(t)
  return x * x * (3 - 2 * x)
}
const tonnes = kg => (kg / 1000).toFixed(1) + ' t'
const mass = kg => kg > 0 && kg < 1000 ? Math.round(kg) + ' kg' : tonnes(kg)

export function initScoop(s) {
  s.scoop = {
    active: false, outbound: false, complete: false, progress: 0, hint: 'Select the Pelagos stream.',
    pass: 0, phase: 0, time: 0, distance: 0, guided: false, brakeReady: false, exit: 0,
    x: 0, altitude: LEVEL, speed: WIND, bank: 0, pitch: 0, open: 0,
    targetX: 0, targetAltitude: LEVEL, pressure: 32, low: 25, high: 39,
    quality: 0, steady: 0, best: 0, flow: 0, collected: 0,
  }
}

// Faster flight brings the next upwelling closer. The sight and collectors
// sample the same seeded ribbon of gas at different distances ahead.
function current(phase, distance) {
  const t = distance / WIND
  const swell = smooth((t - .65) / 3.25)
  return {
    x: swell * (56 * Math.sin(.39 * t + phase) + 17 * Math.sin(.73 * t - phase)),
    altitude: LEVEL + swell * (38 * Math.sin(.31 * t - phase) + 12 * Math.sin(.69 * t + phase)),
    density: 1 + swell * (.12 * Math.sin(.42 * t + phase + 1.8) + .035 * Math.cos(1.2 * t)),
    centre: 32 + swell * (8.6 * Math.sin(.46 * t + phase) + 2.4 * Math.sin(.82 * t - phase)),
    width: 7.5 + 1.6 * Math.cos(.42 * t + phase),
  }
}

function blocked(s, entering) {
  if (s.place !== 'jovian') return 'The collection stream is at Pelagos.'
  if (s.nav?.jumping || s.approach?.active) return 'Finish the manoeuvre before skimming.'
  if (s.landed || s.voyage?.docked) return 'Depart before deploying the scoops.'
  if (s.view === 'walk' || s.voyage?.outside) return 'Return to the helm to skim.'
  const stream = byId(s, 'stream')
  if (!stream || stream.dead) return 'Collection stream lost.'
  // Once inside the stream, a change of selected contact cannot move it.
  if (!entering) return ''
  if (s.target !== 'stream') return 'Select the Pelagos stream.'
  if (dist(s.flight.p, stream.p) > stream.r + 600) return 'Approach within 600 m of the stream. G guides you in.'
  if (Math.max(s.flight.speed ?? 0, s.flight.v ? len(s.flight.v) : 0) >= 45) return 'Brake below 45 m/s to enter the stream.'
  return ''
}

function log(s, text, tone = 'info') {
  s.events.push({ type: 'log', text, tone, speaker: 'Wing control' })
}

function begin(s, input) {
  const q = s.scoop
  if (!q.pass || q.progress >= 1) {
    q.phase = 2 * Math.PI * seedRandom((s.seed ?? 0) + q.pass)()
    q.pass++
    q.progress = q.collected = q.time = q.distance = q.best = 0
    q.x = 0
    q.altitude = LEVEL
    q.speed = WIND
    // Repeat passes cannot revoke a completed campaign objective.
    if (s.mode === 'sandbox') q.complete = false
  }
  q.active = true
  q.brakeReady = !input.brake
  s.flight.thrust = 0
  log(s, 'Recover water and crack methane. Hydrogen feeds the torches. G guides the pass.')
}

function leave(s, reason) {
  const q = s.scoop
  q.active = q.guided = q.outbound = s.flight.assist = false
  q.open = q.exit = q.flow = q.steady = q.quality = q.bank = q.pitch = 0
  if (reason) {
    q.hint = reason
    log(s, reason, 'warn')
  } else {
    q.complete = true
    q.hint = q.collected > 0
      ? 'Pass complete. ' + mass(q.collected) + ' of carbon and water stored.'
      : 'Pass complete. Tanks full. Surplus diverted.'
    log(s, q.hint + ' Best hold ' + q.best.toFixed(1) + ' s.', 'good')
  }
}

function steer(q, band, dt, input) {
  const yaw = axis(input.yaw), pitch = axis(input.pitch), throttle = axis(input.throttle)
  if (yaw || pitch || throttle) q.guided = false
  if (input.actions?.some(a => a?.type === 'assist')) q.guided = !q.guided

  // Ram pressure scales with local density and the square of relative speed.
  const trim = WIND * Math.sqrt(band.centre / ram(band.density, q.altitude))
  const acceleration = q.guided ? clamp(trim - q.speed, -56, 56) : throttle * 56
  q.speed = clamp(q.speed + dt * acceleration, 170, 400)

  // Share the 10 g envelope between all three axes. Bank and pitch encode
  // the relative crosswind and climb speeds, so a release eases to level.
  const vx = SIDE * q.bank / .30, vy = CLIMB * q.pitch / .16
  // Taper manual demand near the edges so the pilot can turn back smoothly.
  const tx = q.guided ? band.x : yaw < 0 ? -X_LIMIT : X_LIMIT
  const ty = q.guided ? band.altitude : LEVEL + (pitch < 0 ? -HEIGHT_LIMIT : HEIGHT_LIMIT)
  const dx = clamp((tx - q.x) / .95, -SIDE, SIDE) * (q.guided ? 1 : Math.abs(yaw)) - vx
  const dy = clamp((ty - q.altitude) / .95, -CLIMB, CLIMB) * (q.guided ? 1 : Math.abs(pitch)) - vy
  const budget = Math.sqrt(MAX_ACCEL ** 2 - acceleration ** 2) * dt
  const response = Math.min(1 - Math.exp(-dt * 6), budget / (Math.hypot(dx, dy) || 1))
  const nextX = vx + dx * response, nextY = vy + dy * response
  q.bank = nextX / SIDE * .30
  q.pitch = nextY / CLIMB * .16
  q.x = clamp(q.x + dt * nextX, -X_LIMIT, X_LIMIT)
  q.altitude = clamp(q.altitude + dt * nextY, LEVEL - HEIGHT_LIMIT, LEVEL + HEIGHT_LIMIT)
  q.pressure = ram(band.density, q.altitude) * (q.speed / WIND) ** 2
  q.low = band.centre - band.width
  q.high = band.centre + band.width
  q.targetX = band.x
  q.targetAltitude = band.altitude
}

const crossTrack = q => (q.targetX - q.x) / HALF_WIDTH
const climb = q => (q.targetAltitude - q.altitude) / HALF_HEIGHT
export const streamOffset = q => [crossTrack(q), -climb(q)]
const deviation = q => Math.hypot(crossTrack(q), climb(q))
const pressureError = q => Math.max(0, q.pressure - q.high, q.low - q.pressure)
const spilling = q => q.pressure > q.high + 9

function separate(s, dt) {
  const q = s.scoop
  // Relief shutters protect the intakes. A poor run loses time, never hull.
  const aperture = spilling(q) ? .18 : 1
  q.open += clamp(aperture - q.open, -2 * dt, dt)
  const offset = deviation(q), error = pressureError(q)
  q.quality = (1 - smooth((offset - .36) / 1.48)) * (1 - smooth(error / 9))
  q.steady = offset <= 1 && !error && q.open >= .95 ? q.steady + dt : 0
  q.best = Math.max(q.best, q.steady)
  q.flow = FULL_FLOW * q.quality * q.open * (1 + .3 * unit(q.steady / 3))

  // Crack methane for carbon, separate water and feed hydrogen directly to
  // the torches. Full tanks use the bypass and can still complete a survey.
  const processed = Math.min(QUOTA * (1 - q.progress), q.flow * dt)
  const stored = Math.min(processed, Math.max(0, rating.propellant - s.power.propellant))
  s.power.propellant += stored
  q.collected += stored
  q.progress = unit(q.progress + processed / QUOTA)
  q.outbound = q.progress >= 1
}

// The annunciator and the helm instruction always request the same correction.
const orders = {
  vent: ['S   /   RELIEF OPEN', 'Relief open. Hold S to slow down.'],
  up: ['↑   CLIMB', '↑ Climb into the stream.'],
  down: ['↓   DESCEND', '↓ Descend into the stream.'],
  right: ['STEER RIGHT   →   D', 'D · Steer right into the stream.'],
  left: ['A   ←   STEER LEFT', 'A · Steer left into the stream.'],
  slow: ['S   /   REDUCE SPEED', 'S · Slow down to lower pressure.'],
  fast: ['W   /   ADD SPEED', 'W · Speed up to raise pressure.'],
}

function correction(q) {
  if (spilling(q)) return orders.vent
  const dx = crossTrack(q), dy = climb(q)
  if (Math.abs(dy) > .65 && Math.abs(dy) > Math.abs(dx)) return dy > 0 ? orders.up : orders.down
  if (Math.abs(dx) > .65) return dx > 0 ? orders.right : orders.left
  if (q.pressure > q.high) return orders.slow
  if (q.pressure < q.low) return orders.fast
}

function advice(q) {
  if (q.exit > 0) return 'Keep holding X to break off.'
  if (q.outbound) return 'Pass complete. Retracting scoops.'
  if (q.guided) return 'Guided skim. Steer to take control.'
  const order = correction(q)
  if (order) return order[1]
  return q.steady >= 3 ? 'Steady flow. Collection up 30%.' : 'Track the ring. W/S trims intake pressure.'
}

export function tickScoop(s, dt, input = {}) {
  const q = s.scoop
  if (s.paused || !(dt > 0)) return
  if (!q.active) {
    const start = input.actions?.some(a => a?.type === 'scoop')
    if (!start && (s.place !== 'jovian' || s.target !== 'stream' || q.complete)) return
    const reason = blocked(s, true)
    q.hint = reason || (q.progress > 0 && q.progress < 1 ? 'Resume the collection pass.' : 'Ready for a collection pass.')
    if (!start) return
    if (reason) return log(s, reason, 'warn')
    begin(s, input)
  } else {
    const reason = blocked(s, false)
    if (reason) return leave(s, reason)
  }

  q.time += dt
  q.distance += q.speed * dt
  // Approach braking can still be held on entry. Require a fresh hold to exit.
  if (!input.brake) q.brakeReady = true
  q.exit = q.brakeReady && input.brake && !q.outbound ? unit(q.exit + dt / 1.2) : 0
  if (q.exit >= 1) return leave(s, 'Scoops retracted. Resume at the stream.')
  if (q.exit > 0 || q.outbound) {
    q.bank *= Math.exp(-5 * dt)
    q.pitch *= Math.exp(-5 * dt)
    q.flow = q.quality = q.steady = 0
    q.open = Math.max(0, q.open - dt)
    if (q.outbound && !q.open) return leave(s)
  } else {
    steer(q, current(q.phase, q.distance), dt, input)
    separate(s, dt)
  }
  s.flight.assist = q.guided
  q.hint = advice(q)
}

// Pilot display. Coordinates stay in CSS pixels. The shell owns the canvas,
// the cloud field, the corners for orders and utilities, and the radio lane.
const CYAN = '#76e3df', AMBER = '#ffc068', IVORY = '#f3eedc', RED = '#ff8277'
const DIM = '#a6c1c9', INK = '#030b16dc', GLASS = '#041524cd', HAIR = '#9bc9d35e'
const MONO = 'ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace'
const FACE = 'Deck, Arial, sans-serif'

function label(c, value, x, y, size, color, width, align = 'center', font = MONO) {
  c.font = '600 ' + size + 'px ' + font
  c.textAlign = align
  c.fillStyle = color
  c.fillText(value, x, y, width)
}

function stroke(c, color, width = 1, outline = false) {
  if (outline) {
    c.strokeStyle = INK
    c.lineWidth = width + 2.3
    c.stroke()
  }
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}

function line(c, x, y, u, v, color, width = 1, outline = false) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(u, v)
  stroke(c, color, width, outline)
}

function pane(c, x, y, w, h) {
  const cut = Math.min(11, h * .24, w * .08)
  c.beginPath()
  c.moveTo(x + cut, y)
  c.lineTo(x + w, y)
  c.lineTo(x + w, y + h - cut)
  c.lineTo(x + w - cut, y + h)
  c.lineTo(x, y + h)
  c.lineTo(x, y + cut)
  c.lineTo(x + cut, y)
  c.fillStyle = GLASS
  c.fill()
  stroke(c, HAIR)
}

function intakes(c, q, x, y) {
  // Hinges open with the physical doors. Feed marks follow the local wind.
  const color = spilling(q) ? RED : q.flow ? CYAN : DIM
  for (const side of [-1, 1]) {
    const root = x + side * 4
    line(c, root, y - 7, root, y + 6, DIM, 1.6)
    line(c, root, y + 6, root + side * (2 + q.open * 8), y - 7, color, 2.2)
    if (q.flow) {
      const tick = (q.distance / 15) % 7
      line(c, root + side * 4, y - 10 + tick, root + side * 4, y - 7 + tick, color, 1.6)
    }
  }
}

function header(c, q, x, y, w, h) {
  pane(c, x, y, w, h)
  const pad = Math.min(w * .05, 18)
  const narrow = h < 50
  const pct = Math.floor(q.progress * 100) + '%'
  const left = x + pad, right = x + w - pad
  const flow = tonnes(q.flow) + '/s'
  const size = narrow ? 12 : Math.round(h * .18)
  const inset = !narrow && w >= 240 ? 39 : 0
  if (inset) intakes(c, q, left + 14, y + h * .24)
  label(c, narrow || w < 216 ? 'PELAGOS' : 'PELAGOS   /   SKIM ' + String(q.pass).padStart(2, '0'),
    left + inset, y + h * (narrow ? .38 : .24), size, AMBER, w * .63 - inset, 'left', FACE)
  label(c, pct, right, y + h * (narrow ? .38 : .24), size + 4, IVORY, w * .24, 'right')
  if (narrow) {
    if (w >= 165) label(c, flow, x + w * .56, y + h * .38, 11, CYAN, w * .27)
  } else {
    const amount = (q.progress * QUOTA / 1000).toFixed(1) + ' / ' + QUOTA / 1000 + ' t'
    label(c, w < 216 ? mass(q.collected) : amount + ' filtered', left, y + h * .77, size - 1, IVORY, w * .6, 'left')
    label(c, flow, right, y + h * .77, size, CYAN, w * .28, 'right')
  }
  const lineY = y + h * (narrow ? .72 : .47)
  const span = right - left, segment = span / 20
  c.fillStyle = '#294250'
  c.fillRect(left, lineY, span, 5)
  c.fillStyle = CYAN
  c.fillRect(left, lineY, q.progress * span, 5)
  c.fillStyle = INK
  for (let i = 1; i < 20; i++) c.fillRect(left + i * segment - 1, lineY, i % 5 ? 1.5 : 3, 5)
}

// Three projected sections define the mouth and the next two bends. The
// moving light between them travels at the measured stream speed.
const rim = Array.from({ length: 48 }, (_, i) => [Math.cos(i * Math.PI / 24), Math.sin(i * Math.PI / 24)])

function section(c, ring, start, count) {
  for (let i = 0; i <= count; i++) {
    const [u, v] = rim[(start + i + 48) % 48]
    const x = ring.x + u * ring.rx, y = ring.y + v * ring.ry
    if (!i) c.moveTo(x, y)
    else c.lineTo(x, y)
  }
}

function sight(c, q, cx, cy, w, h) {
  const rx = Math.min(122, w * .155), ry = Math.min(46, h * .18)
  const tint = deviation(q) <= 1 ? CYAN : AMBER
  function project(depth) {
    const scale = 1 / (1 + 1.35 * depth)
    const band = depth ? current(q.phase, q.distance + 275 * depth) : null
    const dx = band ? (band.x - q.x) / HALF_WIDTH : crossTrack(q)
    const dy = band ? (band.altitude - q.altitude) / HALF_HEIGHT : climb(q)
    const roomX = w / 2 - rx - 4, roomY = h / 2 - ry - 4
    return {
      x: cx + scale * clamp(dx * rx, -roomX, roomX),
      y: cy - scale * clamp(dy * ry, -roomY, roomY) - (1 - scale) * h * .13,
      rx: rx * scale, ry: ry * scale,
    }
  }
  const gate = project(0), mid = project(1), far = project(2)
  const glint = project(2 - (q.distance / 275) % 2)
  c.beginPath()
  for (const index of [4, 20, 28, 44]) {
    const [u, v] = rim[index]
    c.moveTo(far.x + far.rx * u, far.y + far.ry * v)
    c.lineTo(mid.x + mid.rx * u, mid.y + mid.ry * v)
    c.lineTo(gate.x + gate.rx * u, gate.y + gate.ry * v)
  }
  stroke(c, '#e1fcff66', 1)
  c.beginPath()
  section(c, mid, 0, 48)
  section(c, far, 0, 48)
  stroke(c, '#d5ffff80', 1.2)
  c.globalAlpha = .15 + .4 * q.quality
  c.beginPath()
  section(c, glint, 0, 48)
  stroke(c, CYAN, 1.5)
  c.globalAlpha = 1
  c.beginPath()
  section(c, gate, 0, 48)
  c.fillStyle = deviation(q) <= 1 ? '#76e3df13' : '#ffc06810'
  c.fill()
  stroke(c, tint, 1.3, true)
  c.beginPath()
  for (let i = 0; i < 48; i += 12) section(c, gate, i - 2, 4)
  stroke(c, tint, 3.6, true)

  // The fixed ivory wing is the pilot. The ship banks under the ring.
  const wing = Math.min(48, w * .15, h * .38)
  const cos = Math.cos(q.bank), sin = Math.sin(q.bank)
  c.beginPath()
  for (const sign of [-1, 1]) {
    const d = wing * sign
    c.moveTo(cx + d * cos, cy + d * sin)
    c.lineTo(cx + d * .4 * cos, cy + d * .4 * sin)
    c.lineTo(cx + d * .22 * cos + 4 * sin, cy + d * .22 * sin - 4 * cos)
  }
  stroke(c, IVORY, 2.8, true)
  c.beginPath()
  c.arc(cx, cy, 3, 0, 2 * Math.PI)
  stroke(c, IVORY, 2, true)
}

function course(c, q, x, y, w, h) {
  const order = correction(q)
  let cue = 'A / D   ·   FOLLOW THE RING', tint = IVORY
  if (q.exit) {
    cue = 'HOLD X   ·   EXIT ' + Math.floor(q.exit * 100) + '%'
    tint = AMBER
  } else if (q.outbound) {
    cue = 'PASS COMPLETE  /  STOWING'
    tint = CYAN
  } else if (order && !q.guided) {
    cue = order[0]
    tint = spilling(q) ? RED : AMBER
  } else if (q.guided || (q.time > 2 && q.steady > .2)) {
    cue = (q.guided ? 'GUIDED' : 'STEADY') + '   /   +' + Math.floor(Math.min(30, q.steady * 10)) + '% FLOW'
    tint = CYAN
  }
  pane(c, x - w / 2, y, w, h)
  label(c, cue, x, y + h / 2, Math.min(15, h * .46), tint, w - 16)
  if (q.steady) {
    const half = (w / 2 - 8) * unit(q.steady / 3)
    line(c, x - half, y + h - 1, x + half, y + h - 1, CYAN, 2)
  }
}

function instruments(q) {
  const vertical = climb(q), slow = q.pressure < q.low, fast = q.pressure > q.high
  return [{
    name: 'ALTITUDE', value: Math.round(q.altitude) + ' m', raw: q.altitude,
    detail: 'Aim ' + Math.round(q.targetAltitude) + ' m',
    min: 1100, max: 1300, low: q.targetAltitude - HALF_HEIGHT, high: q.targetAltitude + HALF_HEIGHT,
    cue: vertical > .65 ? '↑  CLIMB' : vertical < -.65 ? '↓  DESCEND' : '↑ ↓  LEVEL',
    color: Math.abs(vertical) > .65 ? AMBER : CYAN,
  }, {
    name: 'PRESSURE', value: q.pressure.toFixed(1) + ' kPa', raw: q.pressure,
    detail: 'Air ' + Math.round(q.speed) + ' m/s',
    min: 0, max: 100, low: q.low, high: q.high,
    cue: slow ? 'W  FASTER' : fast ? 'S  SLOWER' : 'W/S  IN BAND',
    color: spilling(q) ? RED : fast || slow ? AMBER : CYAN,
  }]
}

// The moving cyan stripe is the acceptable interval. The ivory pointer
// follows the sensor. Each scale stays fixed even at the stops.
function tape(c, data, x, y, w, h, dir) {
  pane(c, x, y, w, h)
  const size = clamp(Math.min(h / 19, w / 8), 10, 16)
  const middle = x + w / 2
  const detail = w >= 115 && h >= 180
  const top = y + h * .32, run = h * (detail ? .41 : .46)
  const position = v => top + run * (1 - unit((v - data.min) / (data.max - data.min)))
  const rail = middle + dir * w * .075, width = w * .155
  const lo = position(data.low), hi = position(data.high), reading = position(data.raw)
  label(c, data.name, middle, y + h * .081, size, DIM, w - 12)
  label(c, data.value, middle, y + h * .193, size * 1.65, IVORY, w - 12)
  c.fillStyle = '#1e3545'
  c.fillRect(rail, top, width * dir, run)
  c.fillStyle = '#318384'
  c.fillRect(rail, hi, width * dir, lo - hi)
  for (const py of [lo, hi]) line(c, rail, py, rail + width * dir, py, CYAN, 1.8)
  for (let i = 0; i <= 20; i++) {
    const value = data.min + i * (data.max - data.min) / 20
    const v = position(value)
    const major = dir > 0 ? value % 50 === 0 : value % 20 === 0
    line(c, rail, v, rail - dir * width * (major ? .6 : .24), v, major ? DIM : HAIR)
    if (major) label(c, String(value), rail - dir * width * .8, v, size * .9, DIM, w * .37, dir > 0 ? 'right' : 'left')
  }
  const tip = rail + dir * (width + 3)
  line(c, rail - dir * 2, reading, tip, reading, IVORY, 2.2, true)
  c.beginPath()
  c.moveTo(tip, reading)
  c.lineTo(tip + dir * width * .6, reading - 5)
  c.lineTo(tip + dir * width * .6, reading + 5)
  c.lineTo(tip, reading)
  c.fillStyle = IVORY
  c.fill()
  label(c, data.cue, middle, y + h * (detail ? .835 : .91), size * 1.13, data.color, w - 10)
  if (detail) label(c, data.detail, middle, y + h * .932, size, DIM, w - 12)
}

function readout(c, q, full, x, y, w, h, controls) {
  pane(c, x, y, w, h)
  const size = clamp(Math.min(w / 13, h * .23), 10, 16)
  const cx = x + w / 2
  if (controls && h < 25) {
    label(c, q.outbound ? 'RETRACTING' : (q.guided ? 'G  MANUAL' : 'G  GUIDE') + ' / HOLD X', cx, y + h / 2, 10, AMBER, w - 8)
  } else if (controls && q.outbound) {
    label(c, 'RETRACTING', cx, y + h * .32, size, CYAN, w - 10)
    label(c, Math.floor((1 - q.open) * 100) + '%', cx, y + h * .71, size, IVORY, w - 10)
  } else if (controls) {
    const mode = q.guided ? 'GUIDED' : 'MANUAL'
    const toggle = q.guided ? 'G  MANUAL' : 'G  GUIDE'
    const action = w > 158 ? mode + '   /   ' + toggle : toggle
    label(c, action, cx, y + .32 * h, size, q.guided ? CYAN : AMBER, w - 10)
    label(c, w > 148 ? 'HOLD X TO LEAVE' : 'HOLD X', cx, y + .71 * h, size * .9, DIM, w - 10)
    if (q.exit) line(c, x + 4, y + h - 3, x + 4 + q.exit * (w - 16), y + h - 3, AMBER, 3)
  } else {
    const stored = full ? 'TANKS FULL' : '+' + mass(q.collected)
    const mode = spilling(q) ? 'RELIEF OPEN' : full ? 'BYPASS' : 'C + H₂O'
    label(c, (w > 170 ? mode + '   ' : '') + stored, cx, y + h * .32, size, spilling(q) ? RED : IVORY, w - 10)
    const feed = q.flow > 0 ? 'H₂ → TORCHES' : 'FEED IDLE'
    label(c, w > 170 ? feed : Math.round(q.speed) + ' m/s', cx, y + h * .71,
      size * .9, q.flow > 0 ? CYAN : DIM, w - 10)
  }
}

function shortTape(c, data, x, y, w, h) {
  pane(c, x, y, w, h)
  const size = clamp(h * .3, 10, 15)
  const pos = v => x + 9 + (w - 18) * unit((v - data.min) / (data.max - data.min))
  const gaugeY = y + h * .71
  const compact = w < 130
  const valueWidth = (w - 17) * (compact ? .68 : .46)
  label(c, data.value, x + 7, y + h * .32, size, IVORY, valueWidth, 'left')
  label(c, compact ? data.cue.split('  ')[0] : data.cue, x + w - 7, y + h * .32, size,
    data.color, w - 17 - valueWidth, 'right')
  line(c, pos(data.min), gaugeY, pos(data.max), gaugeY, HAIR, 4)
  line(c, pos(data.low), gaugeY, pos(data.high), gaugeY, CYAN, 6)
  line(c, pos(data.raw), gaugeY - 5, pos(data.raw), gaugeY + 5, IVORY, 3, true)
}

function overlay(c, w, h, s) {
  const q = s.scoop, full = s.power.propellant >= rating.propellant
  const [altitude, pressure] = instruments(q)
  const scale = clamp(Math.min(w / 1280, h / 720), .78, 1.35)
  const edge = clamp(w * .025, 8, 46), cx = w / 2
  const lane = cx - 80 - edge - 6
  const portrait = w < 670 && (h >= 520 || w < 540)
  const centre = w >= 1080 && h >= 520
  const small = w < 540 && h < 400
  let headerX, headerY, headerW, headerH
  if (small) {
    headerW = lane
    headerX = edge
    headerY = 154
    headerH = 28
  } else if (centre) {
    headerW = Math.min(w - 836, 372 * scale)
    headerX = cx - headerW / 2
    headerY = 20 * scale
    headerH = 80 * scale
  } else if (portrait) {
    headerW = Math.min(w - edge * 2, 370)
    headerX = cx - headerW / 2
    headerY = 154
    headerH = h < 680 ? 38 : 63
  } else {
    headerW = Math.min(w - 413 - edge, 364 * scale)
    headerX = w - edge - headerW
    headerY = 74
    headerH = 63
  }
  header(c, q, headerX, headerY, headerW, headerH)

  const cueH = 29 * scale, bottom = h - 80
  if (h < 520) {
    // Short landscape: put the sight and gauges to either side of the radio.
    const top = portrait && !small ? headerY + headerH + 7 : 155
    const x = w - edge - lane, row = (bottom - top - 10) / 3
    const left = small ? headerY + headerH + 3 : top
    const cue = bottom - left < 60 ? 0 : cueH
    if (cue) course(c, q, edge + lane / 2, left, Math.min(232, lane), cue)
    const span = bottom - left - cue - 4
    sight(c, q, edge + lane / 2, left + cue + 2 + span / 2, lane - 6, Math.min(span, lane / 2))
    shortTape(c, altitude, x, top, lane, row)
    shortTape(c, pressure, x, top + row + 5, lane, row)
    readout(c, q, full, x, bottom - row, lane, row, true)
    return
  }

  const cueY = centre ? Math.max(headerY + headerH + 10, 115 * scale) : portrait ? headerY + headerH + 7 : 154
  course(c, q, cx, cueY, Math.min(w - 28, 254 * scale), cueH)
  const start = Math.max(154, cueY + cueH + 6), end = h / 2 - 6
  const top = portrait ? h / 2 + 5 : Math.max(156, h * .25)
  const tapeW = Math.min(lane, 157 * scale), footW = Math.min(lane, 232 * scale)
  const gap = portrait ? 7 : 24 * scale
  const footH = Math.min(64 * scale, (bottom - top) * .25)
  const tapeH = Math.min(255 * scale, bottom - top - gap - footH)
  const room = portrait ? w - 24 : w - 2 * (edge + tapeW + 22)
  sight(c, q, cx, (start + end) / 2, Math.min(room, (end - start) * 4), end - start)
  tape(c, altitude, edge, top, tapeW, tapeH, 1)
  tape(c, pressure, w - edge - tapeW, top, tapeW, tapeH, -1)
  readout(c, q, full, edge, top + tapeH + gap, footW, footH, false)
  readout(c, q, full, w - edge - footW, top + tapeH + gap, footW, footH, true)
}

export function paintScoop(c, w, h, s) {
  if (!s.scoop?.active || w < 300 || h < 300) return
  c.save()
  try {
    c.globalAlpha = 1
    c.lineJoin = c.lineCap = 'round'
    c.textBaseline = 'middle'
    c.setLineDash([])
    // Intersect each exclusion separately since they overlap in portrait.
    c.beginPath()
    c.rect(0, 0, w, h - 72)
    c.clip()
    for (const [x, y, width, height] of [[0, 0, 400, 148], [w - 315, 0, 315, 65], [w / 2 - 80, h / 2, 160, h / 2]]) {
      c.beginPath()
      c.rect(0, 0, w, h)
      c.rect(x, y, width, height)
      c.clip('evenodd')
    }
    overlay(c, w, h, s)
  } finally {
    c.restore()
  }
}
