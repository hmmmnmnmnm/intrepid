import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { createEngineering } from '../engineering.mjs'
import { initPower, tickPower } from '../power.mjs'

function game() {
  const s = {
    events: [], place: 'orbit', view: 'cockpit', nav: { jumping: false }, flight: { thrust: 0 },
    damage: { hull: 100, shield: 100, drive: 1, breach: false, bot: false, repair: 0 },
  }
  initPower(s)
  return s
}

const allocate = (system, value) => ({ type: 'allocate', system, value })
const order = preset => ({ type: 'power', preset })
const set = (s, ...actions) => tickPower(s, 0, { actions })
const circuits = p => [p.drive, p.shields, p.weapons, p.services]
const near = (actual, expected, tolerance = 1e-8) =>
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' expected ' + expected)

test('departure load and five distinct power orders fit the double plant', () => {
  const s = game(), p = s.power
  assert.deepEqual(circuits(p), [360, 250, 200, 40])
  assert.equal(p.diamond, 10.4)
  assert.equal(p.propellant, 1_115_140)
  const seen = new Set()
  for (const preset of ['combat', 'shields', 'survey', 'engines', 'balanced']) {
    set(s, order(preset))
    assert.ok(p.drive <= 360 && p.services <= 40 && p.shields + p.weapons <= 500)
    assert.ok(circuits(p).reduce((a, b) => a + b) <= 900)
    seen.add(String(circuits(p)))
  }
  assert.equal(seen.size, 5)
  assert.deepEqual(circuits(p), [360, 250, 200, 40])
})

test('last defence order wins without borrowing from services or drive', () => {
  const s = game(), p = s.power
  set(s, allocate('weapons', 340))
  assert.deepEqual(circuits(p), [360, 160, 340, 40])
  assert.equal(p.trimmed, 'shields')
  set(s, allocate('weapons', 440), allocate('shields', 400))
  assert.deepEqual(circuits(p), [360, 400, 100, 40])
  assert.equal(p.trimmed, 'weapons')
  set(s, allocate('shields', 150))
  assert.equal(p.weapons, 100)
  assert.equal(p.trimmed, '')
  set(s, allocate('services', 800), allocate('drive', 900), allocate('weapons', 501))
  assert.deepEqual(circuits(p), [360, 0, 500, 40])
  set(s, allocate('drive', -2), allocate('weapons', -500))
  assert.deepEqual(circuits(p), [0, 0, 0, 40])
})

test('each defence slider stop preserves the shared budget on either drive circuit', () => {
  const s = game(), p = s.power
  s.flight.thrust = 1
  s.damage.shield = 0
  for (let gw = 0; gw <= 500; gw++) {
    s.nav.jumping = gw % 2 === 1
    const actions = [allocate('weapons', 500), allocate('shields', gw)]
    tickPower(s, 1 / 60, { actions, fire: true })
    assert.equal(p.shields, gw)
    assert.equal(p.weapons, 500 - gw)
    assert.equal(p.draw, s.nav.jumping ? 640 : 900)
  }
})

test('bad actions cannot change reserves, inherited keys or numeric state', () => {
  const s = game()
  set(s, null, {}, order('__proto__'), order(['combat']), allocate('constructor', 12),
    allocate('diamond', 0), allocate('propellant', 0), allocate('jump', 1),
    allocate('services', NaN), allocate('drive', Infinity), allocate('weapons', '500'))
  assert.deepEqual(s, game())
})

test('meter actual loads, including point defence, independent of unused allocations', () => {
  const s = game()
  s.flight.thrust = 1
  for (const block of [{ landed: true }, { view: 'walk' }]) {
    const parked = { ...game(), flight: s.flight, ...block }
    tickPower(parked, 1)
    assert.equal(parked.power.draw, 40)
    assert.equal(parked.power.propellant, 1_115_140)
  }
  s.flight.thrust = 0
  s.damage.shield = 65
  s.events.push({ type: 'fire', enemy: true })
  tickPower(s, 1)
  assert.equal(s.power.draw, 290)
  s.events.push({ type: 'fire' })
  tickPower(s, 1)
  assert.equal(s.power.draw, 490)
})

test('full load matches both FLIGHT.md rods and variable-exhaust flow', () => {
  const s = game(), p = s.power
  s.damage.shield = 70
  s.flight.thrust = 1
  tickPower(s, 1, { fire: true, actions: [order('combat')] })
  assert.equal(p.draw, 900)
  near((10.4 - p.diamond) * 1e6, 10.014, 0.001)
  near(1_115_140 - p.propellant, 694.44444444)
  s.flight.thrust = 0.5
  tickPower(s, 1)
  near(p.flow, 694.44444444 / 4)
  tickPower(s, 1, { actions: [allocate('drive', 180)] })
  near(p.flow, 694.44444444 / 2)
  p.propellant = 500_000
  s.flight.thrust = 1
  tickPower(s, 1, { actions: [order('engines')] })
  near(p.flow, (1_500_000 * 98.0665) ** 2 / (2 * 28.8e12))
})

test('450 c replaces the torches, saves the post-jump order and leaves both tanks alone', () => {
  let s = game()
  s.nav.jumping = true
  s.flight.thrust = 1
  set(s, order('combat'), allocate('services', 0))
  for (let frame = 0; frame < 360; frame++) {
    if (frame === 120) set(s, allocate('drive', 270))
    if (frame === 180) s = JSON.parse(JSON.stringify(s))
    tickPower(s, 1 / 60)
    assert.equal(s.power.draw, 100)
    assert.equal(s.power.jump, 100)
    assert.equal(s.power.drive, 0)
  }
  near(s.power.diamond, 10.4 - 100e9 * 6 * 3600 / (0.99999999 * 299_792_458 ** 2))
  assert.equal(s.power.propellant, 1_115_140)
  s.nav.jumping = false
  set(s)
  assert.equal(s.power.jump, 0)
  assert.equal(s.power.drive, 270)
})

test('nominal 90-day field-only passage leaves the flight reference reserve', () => {
  const s = game()
  s.place = 'warp'
  tickPower(s, 90 * 24, { actions: [allocate('services', 0)] })
  near(s.power.diamond, 1.74803308)
  assert.equal(s.power.propellant, 1_115_140)
})

test('a dry tank or empty cartridge ends the burn at the first cutoff', () => {
  const s = game(), p = s.power
  s.flight.thrust = 1
  p.propellant = 1
  tickPower(s, 0)
  const tankTime = 1 / p.flow
  tickPower(s, 1)
  assert.equal(p.propellant, 0)
  assert.equal(p.draw, 40)
  near(10.4 - p.diamond, (40 + 360 * tankTime) * 1e9 / (0.99999999 * 299_792_458 ** 2), 1e-13)
  p.propellant = 1_115_140
  p.diamond = 400e9 * 0.25 / (0.99999999 * 299_792_458 ** 2)
  tickPower(s, 1)
  near(1_115_140 - p.propellant, 694.44444444 * 0.25)
  assert.equal(p.diamond, 0)
})

test('reserve notices are edge triggered and spent rods cannot energize the bus', () => {
  const s = game(), p = s.power
  s.flight.thrust = 1
  p.propellant = 1_115_140 * 0.2 + 1
  p.diamond = 10.4 * 0.2 + 1e-7
  tickPower(s, 1)
  tickPower(s, 1)
  assert.equal(s.events.filter(e => e.tone === 'warn').length, 2)
  p.propellant = 0.1
  tickPower(s, 1)
  assert.equal(p.propellant, 0)
  assert.equal(p.flow, 0)
  p.diamond = 1e-10
  tickPower(s, 1)
  set(s, order('combat'))
  assert.equal(p.diamond, 0)
  assert.deepEqual(circuits(p), [0, 0, 0, 0])
  assert.equal(s.events.length, 4)
})

// The viewer's existing DOM test tooling is optional for the pure game suite.
const require = createRequire(new URL('../../viewer/package.json',import.meta.url))
function consoleFixture(t) {
  try { require.resolve('happy-dom') } catch {
    t.skip('Set NODE_PATH to the viewer dependencies to exercise the engineering panel')
    return
  }
  const { Window } = require('happy-dom')
  const window = new Window()
  t.after(() => window.close())
  const root = window.document.body
  const s = game(), actions = []
  const ui = createEngineering(root, a => actions.push(a))
  ui.update(s)
  const find = selector => root.querySelector(selector)
  const read = key => find('[data-ref="' + key + '"]')
  return { s, actions, ui, window, root, find, read }
}

test('panel shows allocations from the game, dispatches edits and cleans up its own listeners', t => {
  const f = consoleFixture(t)
  if (!f) return
  const { s, actions, ui, window, root, find, read } = f
  const initial = structuredClone(s)
  assert.equal(read('allocated').textContent, '850')
  assert.equal(read('out01').textContent, '20')
  assert.equal(read('rod02').textContent, '5.200 kg rod')
  assert.equal(find('[aria-pressed=true]').dataset.preset, 'balanced')
  const profile = find('[data-preset=combat]')
  profile.click()
  find('[data-circuit=drive][data-nudge="-10"]').click()
  const slider = read('slider-shields')
  slider.value = '425'
  slider.dispatchEvent(new window.Event('input', { bubbles: true }))
  assert.deepEqual(actions, [order('combat'), allocate('drive', 350), allocate('shields', 425)])
  assert.deepEqual(s, initial)
  set(s, ...actions)
  ui.update(s)
  assert.equal(read('slider-shields'), slider)
  assert.equal(read('gw-weapons').textContent, '75')
  assert.match(read('rule').textContent, /Weapons reduced to 75 GW/)
  assert.equal(read('spare').textContent, '10 GW free')
  assert.equal(find('[aria-pressed=true]'), null)
  s.nav.jumping = true
  set(s)
  ui.update(s)
  assert.equal(read('gw-drive').textContent, '100')
  assert.equal(read('slider-drive').disabled, true)
  assert.equal(read('out02').textContent, '70')
  actions.length = 0
  find('[data-cmd=close]').click()
  ui.dispose()
  profile.click()
  assert.deepEqual(actions, [{ type: 'close' }])
  assert.equal(root.children.length, 0)
})

test('breach controls dispatch isolation, robot, workshop travel and local repair as separate actions', t => {
  const f = consoleFixture(t)
  if (!f) return
  const { s, actions, ui, read } = f
  assert.ok(read('isolate').disabled && read('send').disabled)
  Object.assign(s.damage, { breach: true, hull: 68, shield: 0, drive: 0.6 })
  ui.update(s)
  assert.equal(read('pressure').textContent, 'Hull breach')
  read('isolate').click()
  read('send').click()
  Object.assign(s.damage, { isolated: true, bot: true, repair: 0.4 })
  ui.update(s)
  assert.equal(read('pressure').textContent, 'Breach isolated')
  assert.match(read('repair').textContent, /40%/)
  assert.ok(read('isolate').disabled && read('send').disabled)
  read('workshop').click()
  s.view = 'walk'
  s.room = 'eng'
  ui.update(s)
  read('workshop').click()
  s.damage.bot = false
  ui.update(s)
  assert.ok(!read('workshop').disabled && !read('send').disabled)
  s.damage.manual = true
  ui.update(s)
  assert.ok(read('workshop').disabled && read('send').disabled)
  assert.match(read('repair').textContent, /Manual 40%/)
  assert.deepEqual(actions, [
    { type: 'isolate' }, { type: 'repair' }, { type: 'station', id: 'engineering' }, { type: 'manualRepair' },
  ])
  ui.dispose()
})
