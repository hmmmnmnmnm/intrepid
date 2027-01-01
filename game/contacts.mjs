import { add, clamp, dist, dot, len, mul, norm, rotate, seedRandom, sub } from './math.mjs'

// Tithe Salvage's unattended machines still enforce the exclusion zone.
const models = {
  Clasp: { r: 27, hp: 26, damage: 8, speed: .39, sway: .050 },
  Auger: { r: 29, hp: 32, damage: 9, speed: .31, sway: .073 },
  Crown: { r: 34, hp: 42, damage: 12, speed: .23, sway: .040 },
}
const formation = ['Clasp', 'Auger', 'Crown', 'Clasp', 'Auger']
const warning = 2, interval = 2.5, period = interval * formation.length
const lanes = [
  [.015, .040], [-.22, .10], [.23, -.075], [.38, .155], [-.39, -.14],
  [-.085, -.205], [.095, .26], [-.42, .26], [.46, -.215], [-.55, .04],
  [.57, .025], [-.64, -.205], [.67, .24],
  [-.82, .03], [.82, -.03], [-.96, -.25], [.96, .25], [-1.02, .22],
  [1.02, -.22], [-1.18, -.03], [1.18, .03],
]

export function initContacts(s) {
  s.contacts = { wave: 0, place: '', time: 0 }
}

function inFlight(s) {
  return !s.paused && !s.landed && !s.nav?.jumping && s.place !== 'berth' && s.place !== 'warp'
    && (!s.mission?.result || s.mission.result === 'playing')
}

function active(e, wave) {
  return e.kind === 'drone' && e.wave === wave && e.hostile && !e.dead && e.hp > 0
}

function solid(e) {
  return !e.dead && (e.kind === 'rock' || e.kind === 'derelict' || e.kind === 'station')
}

// Keep the sightline from the bridge clear, especially just after scanning the wreck.
function clearance(s, end) {
  const start = s.flight.p, ray = sub(end, start)
  const lengthSq = Math.max(1, dot(ray, ray))
  let gap = Infinity
  for (const body of s.entities) {
    if (!solid(body)) continue
    const t = clamp(dot(sub(body.p, start), ray) / lengthSq, 0, 1)
    gap = Math.min(gap, dist(body.p, add(start, mul(ray, t))) - body.r)
  }
  return gap
}

export function spawnWave(s, n = 4) {
  const c = s.contacts, ship = s.flight
  if (!inFlight(s) || (c.place === s.place && s.entities.some(e => active(e, c.wave)))) return []

  // Sandbox rematches retire only our own tombstones. IDs never repeat across jumps.
  for (let i = s.entities.length - 1; i >= 0; i--) {
    const e = s.entities[i]
    if (e.kind === 'drone' && e.wave === c.wave && e.dead) s.entities.splice(i, 1)
  }
  c.wave++
  c.place = s.place
  c.time = 0
  c.warned = false
  c.right = rotate(ship.q, [1, 0, 0])
  c.up = rotate(ship.q, [0, 1, 0])
  const random = seedRandom(s.seed ^ Math.imul(c.wave, 0x9e3779b9))
  const side = random() < .5 ? -1 : 1
  const bearings = lanes.map(([x, y]) => rotate(ship.q, norm([side * x, y, -1])))
  const count = Number.isFinite(n) ? clamp(Math.floor(n), 3, 5) : 4
  const wave = []
  for (let i = 0; i < count; i++) {
    const model = formation[i], { r, hp } = models[model]
    const range = 920 + 130 * i, hold = 720 + 85 * i
    let best = 0, gap = -Infinity
    for (let j = 0; j < bearings.length; j++) {
      const room = clearance(s, add(ship.p, mul(bearings[j], range)))
      if (room > gap) { best = j; gap = room }
      if (gap > 40) break
    }
    const [axis] = bearings.splice(best, 1)
    wave.push({
      id: `drone-${c.wave}-${i + 1}`, kind: 'drone', name: `Tithe ${model} 0${i + 1}`,
      model, wave: c.wave, r, hp, maxHp: hp, hostile: true, scanned: false, dead: false,
      p: add(ship.p, mul(axis, range)), v: sub(ship.v, mul(axis, 42)),
      axis, hold, post: add(ship.p, mul(axis, hold)), phase: random() * Math.PI * 2,
      fireAt: 7 + interval * i, charge: 0, flash: 0,
    })
  }
  s.entities.push(...wave)
  return wave
}

function steer(s, e, dt) {
  const ship = s.flight, c = s.contacts, spec = models[e.model]
  // A slow figure eight in the original firing plane. The tools brace during
  // wind-up. Turning to sight a target never rotates its lane away from the pilot.
  e.phase += dt * spec.speed * (1 - .94 * e.charge)
  const relative = sub(e.p, ship.p)
  const depth = dot(relative, e.axis)
  // Keep a fixed post in inertial space until the pilot leaves this lane.
  // Otherwise a pilot matching our velocity can tow the formation indefinitely.
  const post = sub(e.post, ship.p), along = dot(post, e.axis)
  const across = sub(post, mul(e.axis, along))
  const range = clamp(along, 390, e.hold)
  const chase = clamp((len(ship.v) - 85) / 215, 0, .95)
  const offset = mul(across, Math.min(1, 90 * (1 - chase) / Math.max(1, len(across))))
  e.post = add(ship.p, add(mul(e.axis, range), offset))
  const sweep = mul(c.right, Math.sin(e.phase) * range * spec.sway)
  const lift = mul(c.up, Math.sin(2 * e.phase) * range * spec.sway * .48)
  const sway = add(sweep, lift)
  const aim = add(e.post, sub(sway, mul(e.axis, dot(sway, e.axis))))

  let correction = sub(aim, e.p)
  for (const body of s.entities) {
    if (body === e || (!active(body, c.wave) && !solid(body))) continue
    const buffer = e.r + body.r + (body.kind === 'drone' ? 35 : 100)
    const d = dist(e.p, body.p)
    if (d < buffer) correction = add(correction, mul(sub(e.p, body.p), 2 * (buffer - d) / Math.max(1, d)))
  }
  // Match a fleeing ship, but let assist close to its 500 m stop. Start
  // braking earlier against a fast approach and keep a buffer around the hull.
  const closing = Math.max(0, dot(ship.v, e.axis))
  const give = clamp((depth - 390 - closing * 1.6) / 280, 0, 1)
  const drift = add(mul(ship.v, chase), mul(e.axis, closing * (1 - give - chase)))
  const desired = add(drift, mul(correction, Math.min(.58, 110 / Math.max(1, len(correction)))))
  const change = sub(desired, e.v)
  e.v = add(e.v, mul(change, Math.min(1, dt * 3.2, dt * 220 / Math.max(1, len(change)))))
}

function attack(s, e, dt) {
  const c = s.contacts
  e.flash = Math.max(0, e.flash - dt * 3.5)
  if (e.fireAt - c.time > warning) return
  const range = dist(e.p, s.flight.p)
  // Skip a blocked slot entirely. Returning from cover never releases a
  // backlog or a shot without its full visible warning.
  if (range < 140 || range > 2300 || clearance(s, e.p) <= 0) {
    e.charge = 0
    e.fireAt += period
    return
  }
  if (!c.warned) {
    s.events.push({ type: 'log', tone: 'warn', speaker: 'Sensors',
      text: 'Tithe sentinels fire when the red lens turns white.' })
    c.warned = true
  }
  e.charge = clamp(1 - (e.fireAt - c.time) / warning, 0, 1)
  if (c.time < e.fireAt) return
  s.combat.incoming.push({ from: e.p.slice(), to: s.flight.p.slice(), damage: models[e.model].damage })
  e.flash = 1
  e.charge = 0
  e.fireAt += period
}

export function tickContacts(s, dt, input) {
  if (!inFlight(s)) return
  if (s.mode === 'sandbox' && input?.actions?.some(a => a?.type === 'skirmish')) {
    const wave = spawnWave(s)
    if (wave.length) s.target = wave[0].id
  }
  const c = s.contacts
  if (!c.wave || c.place !== s.place) return
  // Everyone steers from the same position snapshot before any integration.
  let live = false
  for (const e of s.entities) {
    if (!active(e, c.wave)) continue
    live = true
    steer(s, e, dt)
  }
  if (!live) {
    c.place = ''
    return
  }
  c.time += dt
  for (const e of s.entities) {
    if (!active(e, c.wave)) continue
    e.p = add(e.p, mul(e.v, dt))
    attack(s, e, dt)
  }
}
