import { add, byId, clamp, cross, dist, dot, forward, len, mul, norm, rotate, sub, targetOf } from './math.mjs'

const SHIP_RANGE = 1500, PROBE_RANGE = 6000, RACKS = 6
const CONE = Math.cos(40 * Math.PI / 180)
const EJECT_TIME = .85, DOCK_TIME = 1.15
const smooth = t => t * t * (3 - 2 * t)
// The sealed TB-07-C recording lets the correlator reject delayed copies
// on the first sweep. A filed trace remains in the Compact archive.
const reference = s => s.voyage?.records?.tern && !s.voyage.records.directive14 ? 2 : 1
const fraction = t => t >= 1 - 1e-10 ? 1 : t

export function initSurvey(s) {
  s.survey = {
    place: s.place, target: '', range: null, angle: null, hint: 'Select a contact',
    canScan: false, canProbe: false, progress: 0, direct: 0, held: false,
    probes: RACKS, nextBay: 1, active: [], last: null
  }
}

function log(s, text, tone = 'info') {
  s.events.push({ type: 'log', tone, text })
}

function reading(e) {
  switch (e.id) {
    case 'relay': return 'Distress bearing decoded'
    case 'wreck': return 'Escape cradle empty'
    case 'cache': return 'Stores manifest recovered'
    case 'four': return 'SC-07 signature · eighteen months of storm plates'
    case 'pod': return 'Life signs detected'
    case 'buoy': return 'Drift reference acquired'
    case 'gate': return 'Transit carrier identified'
    default: return e.r ? `${Math.round(2 * e.r)} m across` : 'Signature logged'
  }
}

// Campaign reads the contact flag in this tick and owns the next selection.
function complete(s, e, probe) {
  if (e.scanned) return
  e.scanned = true
  s.stats.scans++
  const source = probe?.id ?? 'Ship'
  const text = `${source} scan · ${e.name || e.id} · ${reading(e)}`
  s.survey.last = {
    target: e.id, source, place: s.place, time: s.time, text,
    range: dist(s.flight.p, e.p), p: [...e.p], v: e.v ? [...e.v] : [0, 0, 0]
  }
  s.events.push({
    type: 'scan', target: e.id, source, text, p: [...e.p],
    from: [...(probe?.p ?? s.flight.p)], to: [...e.p]
  })
  log(s, text, 'good')
}

// The three bow stations in ship.json are 5.6, 9.4 and 13.2 m aft of
// station zero. Start just outside the shutter, then arc up clear of the bow.
function rack(s, bay, t) {
  const row = (bay - 1) >> 1, side = bay % 2 ? -1 : 1
  const lift = smooth(Math.max(0, (t - .28) / .72))
  const x = side * (4.1 + row * .72 + 17 * smooth(t))
  return add(s.flight.p, rotate(s.flight.q, [x, 3.191 + 11 * lift, -36.3 + 3.8 * row - 12 * lift]))
}

function launch(s, e) {
  const survey = s.survey
  // Rotate through the port/starboard pairs, skipping any still in flight.
  const bays = Array.from({ length: RACKS }, (_, i) => (survey.nextBay - 1 + i) % RACKS + 1)
  const bay = bays.find(n => !survey.active.some(p => p.bay === n))
  if (!bay) return
  survey.nextBay = bay % RACKS + 1
  const probe = {
    bay, id: 'D' + bay, target: e.id, p: rack(s, bay, 0),
    dir: forward(s.flight.q), up: rotate(s.flight.q, [0, 1, 0]),
    phase: 'launch', elapsed: 0, age: 0, speed: 0, progress: 0
  }
  survey.probes--
  survey.active.push(probe)
  s.events.push({ type: 'probe', p: [...probe.p], target: e.id, id: probe.id })
  log(s, `${probe.id} away · Tracking ${e.name || e.id}`)
  return probe
}

function enterPhase(p, name) {
  p.prior = p.dir
  p.anchor = null
  p.speed = 0
  p.phase = name
  p.elapsed = 0
}

// Match the actual point's motion, including rotation of the bow rack. On
// return, blend fully into the ship's frame even if it's still accelerating.
function approach(p, point, standOff, dt) {
  const near = clamp(1 - (dist(point, p.p) - standOff) / 600, 0, 1)
  const match = p.phase === 'return' ? Math.max(near, Math.min(1, p.elapsed / 8)) : near
  const drift = sub(point, p.anchor ?? point)
  p.anchor = [...point]
  const start = add(p.p, mul(drift, smooth(match)))
  const delta = sub(point, start), range = len(delta)
  if (range > 1e-8) p.dir = mul(delta, 1 / range)
  const gap = Math.abs(range - standOff)
  const accel = 1050
  // Slew onto the new heading before lighting the main jets.
  const throttle = smooth(Math.min(1, p.elapsed / .4))
  p.speed = Math.min(1250, p.speed + throttle * accel * dt, Math.sqrt(2 * accel * gap))
  if (gap <= p.speed * dt + .05) {
    p.p = sub(point, mul(p.dir, standOff))
    p.speed = 0
    return true
  }
  p.p = add(start, mul(p.dir, (range < standOff ? -1 : 1) * p.speed * dt))
  return false
}

function track(s, p, dt) {
  p.age += dt
  p.elapsed += dt
  if (p.phase === 'launch' || p.phase === 'dock') {
    const docking = p.phase === 'dock'
    const t = Math.min(1, p.elapsed / (docking ? DOCK_TIME : EJECT_TIME))
    p.p = rack(s, p.bay, docking ? 1 - t : t)
    p.dir = forward(s.flight.q)
    p.up = rotate(s.flight.q, [0, 1, 0])
    if (t === 1) {
      if (docking) return false
      enterPhase(p, 'outbound')
    }
    return true
  }
  if (p.phase === 'return') {
    if (approach(p, rack(s, p.bay, 1), 0, dt)) enterPhase(p, 'dock')
    return true
  }
  const e = byId(s, p.target)
  if (!e || e.dead || e.scanned || (p.phase === 'outbound' && p.elapsed > 24)) {
    if (!e?.scanned) log(s, `${p.id} lost contact · Returning`, 'warn')
    enterPhase(p, 'return')
    return true
  }
  const radius = (e.r ?? 0) + 26
  if (p.phase === 'outbound') {
    if (approach(p, e.p, radius, dt)) {
      // Sweep an arc on the near side, keeping the optical head on the centre.
      p.start = p.dir
      const axis = Math.abs(p.dir[1]) < .95 ? [0, 1, 0] : [1, 0, 0]
      p.tangent = norm(cross(axis, p.start))
      enterPhase(p, 'scanning')
    }
  } else {
    p.progress = fraction(p.elapsed * reference(s) / 1.6)
    const arc = smooth(p.progress) * Math.min(.65, 46 / radius)
    p.dir = add(mul(p.start, Math.cos(arc)), mul(p.tangent, Math.sin(arc)))
    p.p = sub(e.p, mul(p.dir, radius))
    if (p.progress === 1) {
      complete(s, e, p)
      enterPhase(p, 'return')
    }
  }
  return true
}

function advanceProbes(s, dt) {
  const survey = s.survey
  for (let i = survey.active.length - 1; i >= 0; i--) {
    const probe = survey.active[i]
    if (track(s, probe, dt)) continue
    survey.active.splice(i, 1)
    survey.probes++
    log(s, `${probe.id} secured · ${survey.probes} ready`)
  }
}

function remoteHint(p, e) {
  if (p.phase === 'launch') return `${p.id} launching`
  if (p.phase === 'scanning') return `${p.id} scanning · ${Math.floor(p.progress * 100)}%`
  const d = dist(p.p, e.p)
  return `${p.id} outbound · ${d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km'}`
}

export function tickSurvey(s, dt, input) {
  if (s.paused || (s.mission?.result && s.mission.result !== 'playing')) return
  const survey = s.survey
  const jumping = s.nav?.jumping || s.place === 'warp'
  const grounded = s.landed || jumping
  if (survey.place !== s.place || grounded) {
    // Inertial positions and even contact IDs can be reused across a jump.
    survey.probes += survey.active.length
    survey.active.length = 0
    survey.place = s.place
    survey.direct = 0
    survey.target = ''
  }
  advanceProbes(s, dt)
  const e = grounded ? undefined : targetOf(s)
  if (survey.target !== e?.id) survey.direct = 0
  survey.target = e?.id ?? ''
  const offset = e && sub(e.p, s.flight.p)
  const range = survey.range = e ? len(offset) : null
  const alignment = range ? clamp(dot(forward(s.flight.q), offset) / range, -1, 1) : 1
  survey.angle = e ? Math.acos(alignment) * 180 / Math.PI : null

  const unavailable = jumping ? 'Survey offline during jump'
    : s.landed ? 'Launch to survey'
    : s.view === 'walk' ? 'Return to the bridge to survey'
    : !e ? 'Tab · Select a contact'
    : e.scanned ? 'Survey complete' : ''
  const aim = range > SHIP_RANGE ? 'F scan within 1.5 km'
    : alignment < CONE - 1e-12 ? 'F scan · Aim within 40°' : ''
  let remote = e && survey.active.find(p => p.target === e.id && p.phase !== 'return' && p.phase !== 'dock')
  const blocked = unavailable || (remote ? remoteHint(remote, e)
    : !survey.probes ? 'All probes away' : range > PROBE_RANGE ? 'Close to 6 km' : '')
  const request = input.actions?.some(a => a?.type === 'probe')
  const pressed = input.scan && !survey.held
  survey.held = !!input.scan
  survey.canScan = !unavailable && !aim
  survey.canProbe = !blocked
  if (request && blocked) log(s, blocked, remote || e?.scanned ? 'info' : 'warn')
  else if (pressed && !survey.canScan && !request && !remote && !e?.scanned) log(s, unavailable || aim, 'warn')

  if (input.scan && survey.canScan) {
    const rate = clamp((s.power?.services ?? 40) / 40, .75, 1.5)
    survey.direct = fraction(survey.direct + dt * rate * reference(s) / 2.4)
    if (survey.direct === 1) complete(s, e)
  } else survey.direct = 0

  if (request && survey.canProbe && !e.scanned) {
    remote = launch(s, e)
    survey.canProbe = false
  }
  if (e?.scanned) survey.canProbe = survey.canScan = false
  survey.progress = e?.scanned ? 1 : survey.direct || remote?.progress || 0
  if (unavailable) survey.hint = unavailable
  else if (e.scanned) survey.hint = 'Survey complete'
  else if (survey.direct) survey.hint = `Scanning · ${Math.floor(100 * survey.direct)}%`
  else if (remote) survey.hint = remoteHint(remote, e) + (survey.canScan ? ' · F scan' : '')
  else {
    const option = !survey.probes ? 'Probes away' : blocked ? 'B within 6 km' : 'B probe'
    survey.hint = `${aim || 'Hold F to scan'} · ${option}`
  }
}
