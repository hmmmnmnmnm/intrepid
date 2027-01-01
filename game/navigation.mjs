import { add, dist, dot, len, mul, norm, sub } from './math.mjs'

export const GATE_RANGE = 650
export const GATE_SPEED = 45
export const TRANSIT_SECONDS = 6

// The berth is on Caldera. Only open flight sectors can be jump endpoints.
export const ITINERARY = Object.freeze(['orbit', 'jovian', 'rocky', 'moon', 'rings', 'earth'])
export const SECTORS = Object.freeze({
  orbit: 'Caldera', jovian: 'Pelagos', rocky: 'Vesper', moon: 'Nacre',
  rings: 'Rings', earth: 'Earth', belt: 'Asteroid belt', deep: 'Deep space',
  atmosphere: 'Estuary'
})

export function initNavigation(s) {
  s.nav = { destination: ITINERARY[1], jumping: false, progress: 0 }
}

export function shipSpeed(s) {
  // Collisions can change velocity after the flight instruments sampled it.
  return Math.max(s.flight.speed ?? 0, s.flight.v ? len(s.flight.v) : 0)
}

// Check the full line in 3D, not the apparent overlap on the X/Z plot.
// Allow 33 m for the ship. This advisory never changes the helm target.
export function courseHazard(s, target) {
  if (!target) return
  const p = s.flight.p
  const axis = norm(sub(target.p,p))
  let first, nearest = dist(p,target.p)
  for (const e of s.entities) {
    if (e.dead || e === target || (e.kind !== 'rock' && e.kind !== 'derelict')) continue
    const along = dot(sub(e.p,p),axis)
    if (along <= 0 || along >= nearest) continue
    if (dist(e.p,add(p,mul(axis,along))) <= e.r + 33) {
      nearest = along
      first = e
    }
  }
  return first
}

const blocked = reason => ({ ok: false, reason })
const isSector = to => typeof to === 'string' && Object.hasOwn(SECTORS, to)

// The chart is intentionally usable while the shell has paused the clock.
// Resolve simultaneous states in order: a surface walk must never look like
// an interior walk (which offers a shortcut to the command seat).
export function flightHold(s) {
  if (s.mission?.result && s.mission.result !== 'playing') return 'ended'
  if (s.nav.jumping || s.place === 'warp') return 'transit'
  if (s.approach?.active) return 'approach'
  if (s.scoop?.active) return 'scoop'
  if (s.voyage?.outside) return 'outside'
  if (s.view === 'walk') return 'walk'
  if (s.voyage?.docked) return 'docked'
  if (s.place === 'berth') return 'berth'
  if (s.landed || s.voyage?.landedAt) return 'landed'
  return ''
}

const holds = {
  ended: 'Voyage complete.',
  transit: 'Transit in progress.',
  approach: 'Wait for the approach manoeuvre to finish.',
  scoop: 'Finish the collection pass before jumping.',
  outside: 'Return to the lift and board Intrepid first.',
  walk: 'Return to the helm to jump.',
  docked: 'Undock before setting out for the exit buoy.',
  berth: 'Launch from the berth first.',
  landed: 'Launch from the surface first.'
}

// A chart selection can supply a sandbox jump. In the campaign only orders
// can release a corridor; inspecting a future stop cannot unlock a shortcut.
const destination = (s, place) => s.mode === 'sandbox' && place !== undefined ? place : s.mission?.jumpTo

export function jumpStatus(s, place) {
  const hold = flightHold(s)
  if (hold) return blocked(holds[hold])
  const to = destination(s,place)
  if (!isSector(to) || to === s.place) {
    return blocked(s.mode === 'sandbox' ? 'Open the navigation plot to choose a sector.' : 'No outbound course. Follow local orders.')
  }
  if (s.damage.breach) return blocked('Seal the hull breach before jumping.')
  if (!(s.damage.drive >= 0.5)) return blocked('Repair the drive to at least 50%.')
  if (s.power.diamond <= 0) return blocked('Reactor fuel exhausted.')
  if (!(s.power.drive >= 100)) return blocked('Allocate at least 100 GW to drive.')
  const gate = s.entities.find(e => e.id === 'gate' && !e.dead)
  if (!gate) return blocked('No exit buoy signal in this sector.')
  if (!(dist(s.flight.p, gate.p) <= GATE_RANGE)) return blocked(`Approach within ${GATE_RANGE} m of the exit buoy.`)
  if (!(shipSpeed(s) < GATE_SPEED)) return blocked(`Brake below ${GATE_SPEED} m/s to jump.`)
  return { ok: true, reason: 'Inside the corridor. Clear to jump.' }
}

const transfers = new Set(['dock','undock','land','launch','scoop','disembark','board','takeoff','travel'])

export function tickNavigation(s, dt, input) {
  if (s.paused || !(dt > 0)) return
  const nav = s.nav
  if (!nav.jumping) {
    if (isSector(s.mission?.jumpTo)) nav.destination = s.mission.jumpTo
    if (!Array.isArray(input?.actions)) return
    const order = input.actions.find(a => a?.type === 'jump')
    if (!order) return
    const status = jumpStatus(s,order.place)
    // Approach and scoop may not have consumed this tick's commands yet.
    if (status.ok && input.actions.some(a => transfers.has(a?.type))) {
      s.events.push({ type: 'log', tone: 'warn', text: 'Finish the local manoeuvre before jumping.' })
      return
    }
    if (!status.ok) {
      s.events.push({ type: 'log', tone: 'warn', text: status.reason })
      return
    }
    // Lock the course at ignition. A mission update or resuming from a save
    // must not redirect an active jump or fire its departure cues twice.
    nav.destination = destination(s,order.place)
    nav.jumping = true
    nav.progress = 0
    s.events.push({ type: 'jump', p: [...s.flight.p] },
      { type: 'log', tone: 'info', text: `Jump field engaged for ${SECTORS[nav.destination]}.` })
  }

  nav.progress += dt / TRANSIT_SECONDS
  if (nav.progress < 1 - 1e-10) return
  nav.jumping = false
  nav.progress = 0
  s.place = nav.destination
  s.landed = false
  s.stats.jumps++
  // Core loads the new sector at the local origin. Power owns the field draw.
  s.events.push({ type: 'arrival', p: [0, 0, 0] },
    { type: 'log', tone: 'good', text: `${SECTORS[s.place]} reached. Local navigation restored.` })
}
