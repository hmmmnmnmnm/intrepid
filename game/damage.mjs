import {clamp} from './math.mjs'

const shieldDelay = 3, chargePerSecond = 6
const fieldSeconds = 60, isolatedSeconds = 45, workshopSeconds = 8
const reservePressure = .65, clampPoint = .5

export function initDamage(s) {
  s.damage = {
    hull:100, shield:100, drive:1, breach:false, hits:[],
    repair:0, bot:false, manual:false, isolated:false, pressure:1, shieldDelay:0
  }
}

function log(s, text, tone='warn', speaker='Engineering') {
  s.events.push({type:'log', text, tone, speaker})
}

function cue(s, type, amount, p) {
  s.events.push({type, amount, p:[...(p ?? s.flight.p)]})
}

// The port torch feed shares the damaged service run. A temporary clamp
// returns some thrust while the permanent seal is being pressure-tested.
function updateSystems(s, dt) {
  const d = s.damage
  if (!d.breach) {
    d.drive = d.hull <= 75 ? .8 : 1
    return
  }
  // Check valves protect crew spaces even on a long walk to the workshop.
  const clamped = d.isolated || d.repair >= clampPoint
  const pressure = d.pressure + dt * (clamped ? .1 : -.015)
  if (d.pressure > reservePressure && pressure <= reservePressure)
    log(s, 'Check valves holding at 65%. Isolate the leak in Engineering (P).')
  d.pressure = clamp(pressure, reservePressure, 1)
  const limit = d.hull <= 25 ? .5 : .7
  d.drive = limit * (clamped ? 1 : .8 * d.pressure)
}

function openSeam(s, text) {
  const d = s.damage
  d.breach = true
  d.pressure = .95
  updateSystems(s, 0)
  cue(s, 'alarm', 1)
  log(s, text + (d.bot || d.manual ? ' Repair in progress.' : ' Send Patch (H) or use the workshop.'))
}

function damageHull(s, amount, p) {
  const d = s.damage
  const loss = Math.min(d.hull, amount)
  d.hull -= loss
  s.stats.damage += loss
  cue(s, 'damage', loss, p)
}

// A lodged fragment works loose inside the shield after the engagement.
// Never heal a battered hull or let a scripted beat kill the player.
export function breach(s) {
  const d = s.damage
  if (s.paused || s.mission.result !== 'playing' || d.breach || d.hull <= 0) return
  if (d.hull > 35) damageHull(s, Math.min(28, d.hull - 35))
  openSeam(s, 'A shard pierced the port seam. Losing air.')
}

function resolveHits(s) {
  const d = s.damage
  const {shield, hull} = d
  for (const hit of d.hits) {
    if (!Number.isFinite(hit?.amount) || hit.amount <= 0) continue
    d.shieldDelay = shieldDelay
    const absorbed = Math.min(d.shield, hit.amount)
    d.shield -= absorbed
    if (absorbed) cue(s, 'shield', absorbed, hit.p)
    if (hit.amount > absorbed) damageHull(s, hit.amount - absorbed, hit.p)
    if (!d.hull) break
  }
  d.hits.length = 0
  if (d.hull <= 0) {
    d.hull = d.drive = d.repair = 0
    d.bot = d.manual = false
    s.mission.result = 'lost'
    cue(s, 'loss', 1)
    log(s, 'Pressure hull failed. Abandon ship.')
  } else if (d.hull <= 50 && !d.breach) {
    openSeam(s, 'Port torch trunk ruptured. Losing air.')
  } else if (hull > 25 && d.hull <= 25) {
    log(s, 'Hull critical. Break contact for repairs.')
  } else if (hull > 75 && d.hull <= 75 && !d.breach) {
    log(s, 'Drive mounts buckled. Thrust limited to 80%. H sends Patch.')
  } else if (shield > 0 && !d.shield) {
    log(s, s.power.shields > 0 ? 'Shields down. Break contact to recharge.'
      : 'Shields down. Route power in Engineering (P).')
  }
}

function commands(s, actions) {
  const d = s.damage
  let isolate = false, bot = false, manual = false
  for (const action of actions) {
    switch (action?.type) {
      case 'breach': breach(s); break
      case 'isolate': isolate = true; break
      case 'repair': bot = true; break
      case 'manualRepair': manual = true; break
    }
  }
  if (isolate && d.breach && !d.isolated) {
    d.isolated = true
    log(s, 'Port trunk isolated. Reserve air online.', 'good')
  }
  if ((!bot && !manual) || d.manual) return
  if (!d.breach && d.hull === 100) {
    log(s, 'Hull sound. Patch on standby.', 'info')
  } else if (manual) {
    // Walk dispatches this at the workshop. Take over the existing job.
    d.bot = false
    d.manual = true
    log(s, 'Workshop linked. Running the repair cycle locally.', 'info')
  } else if (!d.bot) {
    d.bot = true
    const seconds = d.isolated ? isolatedSeconds : fieldSeconds
    log(s, `Leaving P1 with a D8 crawler. Estimate ${seconds} s.`, 'info', 'Patch')
  }
}

function repair(s, dt) {
  const d = s.damage
  const seconds = d.manual ? workshopSeconds : d.isolated ? isolatedSeconds : fieldSeconds
  const before = d.repair
  d.repair += dt / seconds
  // Allow for the rounding error from adding 1/3600 each fixed tick.
  if (d.repair >= 1 - 1e-10) {
    const speaker = d.bot ? 'Patch' : 'Engineering'
    const text = d.breach ? 'Port seam holding pressure. Drive restored. Jump interlock clear.'
      : 'Hull patched. Drive mounts secure.'
    cue(s, 'repair', 100 - d.hull)
    d.hull = 100
    d.drive = d.pressure = 1
    d.breach = d.isolated = d.bot = d.manual = false
    d.repair = 0
    s.stats.repairs++
    log(s, text, 'good', speaker)
  } else if (before < clampPoint && d.repair >= clampPoint && d.bot && d.breach) {
    log(s, 'Clamp seated. Testing the port seam under pressure.', 'info', 'Patch')
  }
}

export function tickDamage(s, dt, input) {
  if (s.paused || s.mission.result !== 'playing') return
  const d = s.damage
  if (d.hits.length || d.hull <= 0) resolveHits(s)
  if (!d.hull) return
  if (input?.actions?.length) commands(s, input.actions)

  const charging = Math.max(0, dt - d.shieldDelay)
  d.shieldDelay = Math.max(0, d.shieldDelay - dt)
  if (d.shield < 100 && charging > 0) {
    const rate = chargePerSecond * Math.max(0, s.power.shields) / 250
    d.shield = Math.min(100, d.shield + charging * rate)
  }
  if (d.bot || d.manual) repair(s, dt)
  updateSystems(s, dt)
}
