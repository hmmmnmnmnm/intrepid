import {add, sub, mul, dot, len, norm, clamp, rotate, unrotate, forward, byId, targetOf} from './math.mjs'

const RAIL_RANGE = 3200, RAIL_SPEED = 3000
const SEEKER_RANGE = 4200, MISSILE_SPEED = 2100, MISSILE_LIFE = 4
const SHIP_RADIUS = 33, DEFENCE_WINDOW = .45
const cone = degrees => Math.cos(degrees * Math.PI / 180)
const TRACK = cone(40), TRAVERSE = cone(30), SNAP = cone(14)
const hostile = e => e?.kind === 'drone' && e.hostile && !e.dead
// Hardpoints are ship-local offsets from midships (station 44).
const mount = (ship, local) => add(ship.p, rotate(ship.q, local))

export function initCombat(s) {
  s.combat = {
    heat: 0, missiles: 72, bolts: [], incoming: [], lock: 0, lockId: '',
    defence: true, overheated: false, railCooldown: 0, missileCooldown: 0,
    defenceCooldown: 0, barrel: -1, nextId: 1, place: s.place, notices: {}
  }
}

// Reasons are fixed strings. Holding Space mustn't drown out orders or a separate R refusal.
function blocked(s, text) {
  const notices = s.combat.notices
  if (notices[text] > s.time) return
  notices[text] = s.time + 2.5
  s.events.push({type: 'log', tone: 'warn', text})
}

// G is a toggle. Don't ask the pilot to disengage an approach already underway.
function guidance(ship, weapon, limit, range) {
  if (range > limit) {
    const action = ship.assist ? 'Closing' : 'G to close'
    return `Beyond ${weapon} range. ${action} to ${limit / 1000} km.`
  }
  return `Outside ${weapon} arc. ${ship.assist ? 'Assist aligning.' : 'G to align.'}`
}

function launch(s, bolt, to) {
  bolt.id = s.combat.nextId++
  s.combat.bolts.push(bolt)
  const from = [...bolt.p]
  s.events.push({type: bolt.kind === 'missile' ? 'missile' : 'fire', enemy: bolt.enemy,
    p: from, from, to: [...to]})
}

// Lead a crossing contact in the launcher's frame. Rails inherit the ship's velocity.
function lead(offset, drift, speed) {
  const a = speed * speed - dot(drift, drift), b = dot(offset, drift)
  const t = a > 0 ? (b + Math.sqrt(b*b + a*dot(offset, offset))) / a : 0
  return {t, v: mul(norm(add(offset, mul(drift, t))), speed)}
}

// First sphere entry, in seconds. Contacts and flight have already moved this tick.
// Rewind them for swept hits, or pass zero to forecast a future interception.
function entry(bolt, body, radius, rewind = 0) {
  const d = sub(body.p, bolt.p), v = sub(bolt.v, body.v)
  if (rewind) for (let i = 0; i < 3; i++) d[i] -= body.v[i] * rewind
  const c = dot(d, d) - radius * radius
  if (c <= 0) return 0
  const b = dot(d, v), a = dot(v, v), disc = b*b - a*c
  return b > 0 && disc >= 0 ? (b - Math.sqrt(disc)) / a : Infinity
}

function impact(s, bolt, victim, t) {
  const p = add(bolt.p, mul(bolt.v, t))
  s.events.push({type: 'impact', p, enemy: bolt.enemy, amount: bolt.damage})
  if (bolt.enemy) {
    s.damage.hits.push({amount: bolt.damage, p, source: 'drone'})
    return
  }
  victim.hp = Math.max(0, victim.hp - bolt.damage)
  if (victim.hp) return
  victim.dead = true
  s.stats.kills++
  s.events.push({type: 'blast', p: [...victim.p]})
  const left = s.entities.filter(hostile).length
  const next = left ? ` ${left} remaining. Tab to cycle.` : ''
  s.events.push({type: 'log', tone: 'good', text: `${victim.name} destroyed.${next}`})
}

function advance(s, dt) {
  const bolts = s.combat.bolts
  let keep = 0
  for (const bolt of bolts) {
    const step = Math.min(dt, bolt.ttl)
    let victim, first = Infinity
    if (bolt.enemy) {
      first = entry(bolt, s.flight, SHIP_RADIUS, dt)
    } else if (bolt.kind === 'missile') {
      // Eject clear of the dorsal covers, then turn under thrust. Tab can now
      // designate a different contact without steering a round already away.
      victim = byId(s, bolt.target)
      if (!hostile(victim)) continue
      if (MISSILE_LIFE - bolt.ttl >= .1) {
        const pursuit = lead(sub(victim.p, bolt.p), victim.v, MISSILE_SPEED)
        bolt.v = add(bolt.v, mul(sub(pursuit.v, bolt.v), Math.min(1, 9 * dt)))
      }
      first = entry(bolt, victim, victim.r + 24, dt)
    } else {
      for (const e of s.entities) {
        if (!hostile(e)) continue
        const t = entry(bolt, e, e.r + 18, dt)
        if (t < first) { first = t; victim = e }
      }
    }
    if (first <= step) {
      impact(s, bolt, victim, first)
    } else if (bolt.ttl > dt) {
      bolt.p = add(bolt.p, mul(bolt.v, dt))
      bolt.ttl -= dt
      bolts[keep++] = bolt
    }
  }
  bolts.length = keep
}

// The four watch posts share one firing cycle. Spend it on the most imminent
// collision, leaving crossing fire alone even when it passes closer to a mount.
function intercept(s) {
  const {combat: c, flight: ship} = s
  let index = -1, soonest = Infinity
  for (let i = 0; i < c.bolts.length; i++) {
    const b = c.bolts[i]
    if (!b.enemy) continue
    const t = entry(b, ship, SHIP_RADIUS)
    if (t > DEFENCE_WINDOW || t > b.ttl) continue
    if (t < soonest || (t === soonest && b.damage > c.bolts[index].damage)) {
      index = i
      soonest = t
    }
  }
  if (index < 0) return
  const [shot] = c.bolts.splice(index, 1)
  const [x, y] = unrotate(ship.q, sub(shot.p, ship.p))
  const from = mount(ship, [x < 0 ? -16.66 : 16.66, y < 0 ? -3 : 4, y < 0 ? 18 : 20])
  s.events.push({type: 'fire', p: from, from, to: shot.p, enemy: false, defence: true})
  s.events.push({type: 'impact', p: shot.p, enemy: false, defence: true})
  c.defenceCooldown = 1.6
}

function rail(s, axis, target, range, alignment) {
  const {combat: c, flight: ship} = s
  if (c.overheated) return blocked(s, 'Rails cooling. Fire resumes at 50% heat.')
  if (c.railCooldown > 0) return
  // Give the selected contact priority. A narrow snap cone also lets a pilot
  // sweep up another drone without losing the rescue or navigation selection.
  let aim = range <= RAIL_RANGE && alignment >= TRAVERSE ? target : null
  if (!aim) {
    let best = SNAP
    for (const e of s.entities) {
      if (!hostile(e)) continue
      const d = sub(e.p, ship.p), distance = len(d)
      if (!distance || distance > RAIL_RANGE) continue
      const score = dot(d, axis) / distance
      if (score >= best) { best = score; aim = e }
    }
    if (!aim && hostile(target)) blocked(s, guidance(ship, 'rail', RAIL_RANGE, range))
  }
  const p = mount(ship, [.572 * c.barrel, 5.85, -31.25])
  const ttl = RAIL_RANGE / RAIL_SPEED
  const shot = aim ? lead(sub(aim.p, p), sub(aim.v, ship.v), RAIL_SPEED) : {v: mul(axis, RAIL_SPEED), t: ttl}
  const v = add(shot.v, ship.v)
  // Tracers follow the same inertial path as the round, including lead and drift.
  launch(s, {kind: 'round', p, v, enemy: false, ttl, damage: 16}, add(p, mul(v, Math.min(shot.t, ttl))))
  c.railCooldown = c.barrel < 0 ? .1 : 14/60
  c.barrel *= -1
  c.heat = Math.min(1, c.heat + .08)
  c.overheated = c.heat >= 1
}

function missile(s, target, reason) {
  const {combat: c, flight: ship} = s
  if (!c.missiles) return blocked(s, 'Magazines empty. Space fires the rails.')
  if (reason) return blocked(s, reason)
  if (c.missileCooldown > 0) return blocked(s, 'Missile covers cycling.')
  if (c.lock < 1) return blocked(s, 'Seeker acquiring. Press R at full lock.')
  // Alternate the two 36-cell magazines in mission bays A and C.
  const side = c.missiles % 2 ? 1 : -1
  const p = mount(ship, [side * 1.2, 6, side < 0 ? 14.56 : 27.84])
  const v = add(ship.v, rotate(ship.q, [side * 28, 155, -90]))
  launch(s, {kind: 'missile', p, v, target: target.id, enemy: false, ttl: MISSILE_LIFE, damage: 110}, target.p)
  c.missiles--
  s.stats.missiles++
  c.missileCooldown = 1.4
}

export function tickCombat(s, dt, {fire, actions = []}) {
  const c = s.combat, power = clamp(s.power.weapons / 200, 0, 2.5)
  const recharge = t => t <= dt * power + 1e-9 ? 0 : t - dt * power
  c.railCooldown = recharge(c.railCooldown)
  c.missileCooldown = recharge(c.missileCooldown)
  c.defenceCooldown = recharge(c.defenceCooldown)
  c.heat = Math.max(0, c.heat - dt * .24)
  if (c.heat <= .5) c.overheated = false

  const interlock = s.landed ? 'Dock interlock. Launch before firing.'
    : s.nav?.jumping || s.place === 'warp' ? 'Jump field active. Weapons safed.' : ''
  const toggle = actions.some(a => a?.type === 'defence')
  const launchRequested = actions.some(a => a?.type === 'missile')
  if (interlock || c.place !== s.place) {
    c.place = s.place
    c.bolts.length = 0
    c.lockId = ''
    c.lock = 0
    if (interlock) {
      c.incoming.length = 0
      if (fire || launchRequested || toggle) blocked(s, interlock)
      return
    }
  }
  if (toggle) {
    c.defence = !c.defence
    const text = !c.defence ? 'Point defence off.'
      : power ? 'Point defence armed.' : 'Point defence armed. No weapon power.'
    s.events.push({type: 'log', tone: c.defence && power ? 'info' : 'warn', text})
  }
  advance(s, dt)
  for (const {from, to, damage} of c.incoming) {
    const v = mul(norm(sub(to, from)), 1000)
    launch(s, {kind: 'round', p: [...from], v, enemy: true, ttl: 5, damage}, to)
  }
  c.incoming.length = 0
  if (c.defence && power && !c.defenceCooldown) intercept(s)

  const inhibit = s.view === 'walk' ? 'C to return to the helm before firing.'
    : !power ? 'Weapons offline. P to route power.' : ''
  if (inhibit) {
    c.lock = 0
    c.lockId = ''
    if (fire || launchRequested) blocked(s, inhibit)
    return
  }
  const target = targetOf(s), axis = forward(s.flight.q)
  const offset = hostile(target) ? sub(target.p, s.flight.p) : null
  const range = offset ? len(offset) : Infinity
  const alignment = offset && range ? dot(offset, axis) / range : -1
  const designation = range <= SEEKER_RANGE && alignment >= TRACK ? target.id : ''
  if (!designation || c.lockId !== designation) c.lock = 0
  c.lockId = designation
  if (designation) c.lock = Math.min(1, c.lock + dt * power / .55)
  if (launchRequested) {
    const reason = designation ? '' : !offset ? 'Select a hostile with Tab.'
      : guidance(s.flight, 'missile', SEEKER_RANGE, range)
    missile(s, target, reason)
  }
  if (fire) rail(s, axis, target, range, alignment)
}
