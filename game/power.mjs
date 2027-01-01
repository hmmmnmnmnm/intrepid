import { clamp } from './math.mjs'

// GW on the common bus, kg in the tanks and cartridges. Both rods feed equally.
export const rating = Object.freeze({
  plant: 450, rod: 5.2, propellant: 1_115_140, jump: 100, fieldC: 450,
  drive: 360, defence: 500, services: 40,
})
export const limits = Object.freeze({
  drive: rating.drive, shields: rating.defence, weapons: rating.defence, services: rating.services,
})
export const orders = {
  balanced: { drive: 360, shields: 250, weapons: 200, services: 40 },
  engines:  { drive: 360, shields: 100, weapons:   0, services: 40 },
  combat:   { drive: 360, shields: 200, weapons: 300, services: 40 },
  shields:  { drive: 360, shields: 400, weapons: 100, services: 40 },
  survey:   { drive: 180, shields: 250, weapons:  50, services: 40 },
}

export const kgPerGWSecond = 1e9 / (0.99999999 * 299_792_458 ** 2)
// Each second of the short playable transit represents an hour on the plant clock.
const passageRate = 3600

export function initPower(s) {
  s.power = {
    ...orders.balanced, propellant: rating.propellant, diamond: 2 * rating.rod,
    jump: 0, returnDrive: 0, draw: orders.balanced.services, flow: 0, trimmed: '',
  }
}

function log(s, text, tone = 'warn') {
  s.events.push({ type: 'log', speaker: 'Engineering', tone, text })
}

function route(s, actions) {
  const p = s.power
  // Edit the departure order even in transit. Only the field is on the drive
  // circuit until arrival. Keep this setpoint in the save, not in the panel.
  if (p.jump) p.drive = p.returnDrive
  for (const a of actions) {
    if (a?.type === 'power' && typeof a.preset === 'string' && Object.hasOwn(orders, a.preset)) {
      Object.assign(p, orders[a.preset])
      p.trimmed = ''
      const label = a.preset[0].toUpperCase() + a.preset.slice(1)
      log(s, label + ' preset · ' + p.drive + ' GW drive · ' + (p.shields + p.weapons) + ' GW defence', 'info')
    } else if (a?.type === 'allocate') {
      const { system, value } = a
      if (typeof system !== 'string' || !Object.hasOwn(limits, system) || !Number.isFinite(value)) continue
      p[system] = clamp(Math.round(value), 0, limits[system])
      // 360 + 500 + 40 = 900. Protect drive and services. Within defence,
      // the last control moved wins and only its sibling yields the excess.
      if (system === 'shields' || system === 'weapons') {
        const other = system === 'shields' ? 'weapons' : 'shields'
        p.trimmed = p[other] > rating.defence - p[system] ? other : ''
        if (p.trimmed) p[other] = rating.defence - p[system]
      }
    }
  }
  p.jump = s.nav?.jumping || s.place === 'warp' ? rating.jump : 0
  p.returnDrive = p.jump ? p.drive : 0
  if (p.jump) p.drive = 0
}

function torchFlow(p, thrust) {
  // Flight reports delivered thrust, already derated for power and damage.
  // FLIGHT.md: variable exhaust, 100x field gain, 80% jet efficiency.
  const mass = 1_000_000 + p.propellant
  const force = Math.min(200e6, 10 * 9.80665 * mass) * Math.min(thrust, p.drive / rating.drive)
  return force ** 2 / (2 * 100 * 0.8 * p.drive * 1e9)
}

function offline(p) {
  p.drive = p.shields = p.weapons = p.services = p.jump = p.returnDrive = 0
  p.diamond = p.draw = p.flow = 0
  p.trimmed = ''
}

function checkReserve(s, name, before, after, capacity) {
  if (before > 0 && after <= 0) log(s, name + ' depleted')
  else if (before > capacity * 0.2 && after <= capacity * 0.2) log(s, name + ' at 20% reserve')
}

export function tickPower(s, dt, input = {}) {
  const p = s.power
  if (p.diamond <= 0) return offline(p)
  route(s, input.actions ?? [])

  // An allocation is a breaker limit. Meter torches under thrust, shields
  // during recharge and weapons on fire, including automatic defensive fire.
  const thrust = s.flight?.thrust ?? 0
  const burning = !s.landed && s.view !== 'walk' && p.drive > 0 && p.propellant > 0 && thrust > 0
  const firing = input.fire || s.events.some(e => !e.enemy && (e.type === 'fire' || e.type === 'missile'))
  p.flow = burning ? torchFlow(p, thrust) : 0
  const other = p.services + p.jump + (s.damage?.shield < 100 ? p.shields : 0) + (firing ? p.weapons : 0)
  const { diamond, propellant } = p
  // If either supply runs dry partway through a tick, stop both torch feeds
  // at that instant. Other loads can still run on the remaining rod mass.
  const tankTime = burning ? propellant / p.flow : Infinity
  const rodTime = burning ? diamond / ((other + p.drive) * kgPerGWSecond) : Infinity
  const burn = burning ? Math.min(dt, tankTime, rodTime) : 0
  const energy = other * dt * (p.jump ? passageRate : 1) + p.drive * burn
  p.propellant = burn === tankTime ? 0 : propellant - p.flow * burn
  p.diamond = burn === rodTime ? 0 : Math.max(0, diamond - energy * kgPerGWSecond)
  if (!p.propellant) p.flow = 0
  p.draw = other + (p.flow ? p.drive : 0)
  if (!p.diamond) offline(p)
  checkReserve(s, 'Torch propellant', propellant, p.propellant, rating.propellant)
  checkReserve(s, 'Diamond rods', diamond, p.diamond, 2 * rating.rod)
}
