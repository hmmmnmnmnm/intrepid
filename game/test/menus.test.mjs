import {test as run} from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {createMenus} from '../menus.mjs'

// The simulation suite also runs in checkouts without the viewer's dev dependencies.
const require = createRequire(new URL('../../viewer/package.json', import.meta.url))
let dom
try {
  dom = require.resolve('happy-dom')
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error
}
const test = (name, fn) => run(name, {skip: !dom && 'Needs viewer dev dependency happy-dom or NODE_PATH'}, fn)

function setup(t) {
  const {Window} = require(dom)
  const win = new Window()
  const doc = win.document
  const root = doc.createElement('div')
  const trigger = doc.createElement('button')
  root.append(trigger)
  doc.body.append(root)
  trigger.focus()
  const actions = [], sounds = []
  const menus = createMenus(root, a => actions.push(a), e => sounds.push(e))
  t.after(() => { menus.dispose(); win.close() })
  const get = selector => root.querySelector(selector)
  const all = selector => [...root.querySelectorAll(selector)]
  const button = type => get(`[data-action="${type}"]`)
  const key = (key, options) => doc.activeElement.dispatchEvent(
    new win.KeyboardEvent('keydown', {key, bubbles: true, cancelable: true, ...options}))
  return {menus, win, doc, get, all, key, button, trigger, actions, sounds}
}

test('title offers only available actions and links to the ship file and viewer', t => {
  const {menus, doc, get, all, button, actions} = setup(t)
  assert.ok(get('[role="dialog"]').hidden)
  menus.show('title', null)
  assert.match(get('h1').textContent, /Intrepid\s+Dead Reckoning/)
  assert.match(get('header').textContent, /SC-07/)
  assert.match(get('.drm-hook').textContent, /Five taps.*Mara/)
  assert.equal(all('.drm-signal i').length, 5)
  assert.match(button('start').textContent, /voyage/)
  assert.match(button('sandbox').textContent, /Free play/)
  assert.doesNotMatch(get('.drm-frame').textContent, /missile|skirmish|drone/i)
  assert.equal(get('kbd'), null)
  assert.deepEqual(all('a').map(a => a.getAttribute('href')), ['https://gersham.github.io/intrepid/', '../viewer/'])
  assert.equal(button('continue'), null)
  assert.equal(doc.activeElement, button('start'))
  button('start').querySelector('span').click()
  menus.show('title', null, {saved: true})
  for (const type of ['continue', 'start', 'sandbox', 'help']) button(type).click()
  assert.deepEqual(actions, ['start', 'continue', 'start', 'sandbox', 'help'].map(type => ({type})))
  menus.hide()
  menus.show('title', null, {saved: true})
  assert.equal(doc.activeElement, button('continue'))
  assert.equal(all('style').length, 1)
})

test('keyboard selection wraps and restores focus without leaking into the scene', t => {
  const {menus, doc, win, key, get, button, trigger, actions, sounds} = setup(t)
  menus.show('title')
  assert.deepEqual(sounds, [])
  assert.equal(key('ArrowDown'), false)
  assert.equal(doc.activeElement, button('sandbox'))
  assert.equal(get('[data-current]'), doc.activeElement)
  assert.deepEqual(sounds, [{type: 'select'}])
  const sky = get('[role="dialog"]')
  assert.equal(sky.dispatchEvent(new win.PointerEvent('pointerdown', {pointerType: 'mouse', cancelable: true})), false)
  assert.equal(sky.dispatchEvent(new win.PointerEvent('pointerdown', {pointerType: 'touch', cancelable: true})), true)
  key('Home')
  key('Tab', {shiftKey: true})
  assert.equal(doc.activeElement, get('a[href="../viewer/"]'))
  key('Tab')
  assert.equal(doc.activeElement, button('start'))
  key('ArrowDown', {altKey: true})
  assert.equal(doc.activeElement, button('start'))
  const start = button('start')
  menus.hide()
  assert.ok(get('[role="dialog"]').hidden)
  assert.equal(doc.activeElement, trigger)
  start.click()
  menus.show('title')
  const stale = button('sandbox')
  menus.dispose()
  stale.click()
  assert.deepEqual(actions, [])
  assert.equal(get('style'), null)
  assert.equal(get('[role="dialog"]'), null)
  assert.equal(doc.activeElement, trigger)
})

test('pointer feedback and shell preferences update without rebuilding focused buttons', t => {
  const {menus, doc, win, get, button, sounds, actions} = setup(t)
  menus.show('pause', {}, {quality: 'balanced'})
  const hover = node => node.dispatchEvent(new win.PointerEvent('pointerover', {bubbles: true, pointerType: 'mouse'}))
  hover(button('help').querySelector('span'))
  assert.equal(get('[data-current]'), button('help'))
  assert.deepEqual(sounds, [{type: 'select'}])
  const mute = button('mute')
  assert.equal(mute.getAttribute('aria-pressed'), 'true')
  mute.focus()
  mute.click()
  menus.show('pause', {}, {muted: true, quality: 'high'})
  assert.equal(doc.activeElement, mute)
  assert.equal(mute.getAttribute('aria-pressed'), 'false')
  assert.match(button('quality').textContent, /High/)
  button('quality').click()
  assert.deepEqual(actions, [{type: 'mute'}, {type: 'quality'}])
  assert.equal(button('quality').title,'Switch to fast quality')
  menus.show('pause', {}, {quality:'fast'})
  assert.equal(button('quality').dataset.quality,'fast')
  assert.match(button('quality').textContent,/Fast/)
  assert.equal(button('quality').title,'Switch to balanced quality')
  const silent = setup(t)
  silent.menus.show('title', null, {muted: true})
  hover(silent.button('help'))
  silent.key('ArrowDown')
  assert.deepEqual(silent.sounds, [])
})

test('the optional briefing follows the outbound survey without giving away Kit’s fate', t => {
  const {menus, doc, key, get, all, actions} = setup(t)
  menus.show('title')
  menus.show('help', null, {returnTo: 'title'})
  const [brief, controls] = all('[role="tab"]')
  const active = () => get('[role="tabpanel"]:not([hidden])')
  assert.equal(doc.activeElement, brief)
  assert.equal(active().id, brief.getAttribute('aria-controls'))
  assert.match(active().textContent, /Kit.*Mara.*Orr/s)
  assert.match(active().textContent, /Caldera Exchange.*survey cell.*Pelagos.*Vesper.*Nacre/s)
  assert.doesNotMatch(active().textContent, /Meridian|escape pod|skirmish|drone/i)
  key('ArrowRight')
  assert.equal(active().id, controls.getAttribute('aria-controls'))
  assert.equal(brief.tabIndex, -1)
  assert.equal(doc.activeElement, controls)
  key('Tab')
  assert.equal(doc.activeElement, active())
  key('Tab')
  assert.equal(doc.activeElement.textContent, 'Back')
  key('Tab')
  assert.equal(doc.activeElement, controls)
  key('Home')
  assert.equal(doc.activeElement, brief)
  controls.click()
  assert.equal(active().id, controls.getAttribute('aria-controls'))
  menus.show('help', null, {returnTo: 'title', muted: true})
  assert.equal(doc.activeElement, controls)
  key('Escape')
  assert.deepEqual(actions, [{type: 'title'}])
})

test('Help opens on flight controls from Pause and returns without resuming flight', t => {
  const {menus, doc, key, get, all, button, actions} = setup(t)
  const objective = 'Recover <strong>the pod</strong> & return'
  const s = {time: 90061.7, mission: {title: 'Vesper <img src=x>', objective}}
  menus.show('pause', s)
  assert.match(get('.drm-kicker').textContent, /25:01:01/)
  assert.equal(get('.drm-leg').textContent, s.mission.title)
  assert.equal(get('img'), null)
  assert.equal(get('.drm-objective').textContent, objective)
  assert.equal(get('.drm-objective strong'), null)
  button('help').click()
  menus.show('help', s, {returnTo: 'pause'})
  assert.equal(doc.activeElement.textContent, 'Controls')
  assert.equal(get('.drm-brief').hidden, true)
  const bindings = Object.fromEntries(all('.drm-keys dl div').map(row => [
    row.querySelector('dd').textContent, [...row.querySelectorAll('kbd')].map(k => k.textContent).join(' ')
  ]))
  assert.deepEqual(bindings, {
    'Thrust / reverse': 'W S', Yaw: 'A D', 'Pitch / yaw': '↑ ↓ ← →',
    Roll: 'Q E', Slide: 'U O', Boost: 'Shift', 'Full brake': 'X',
    'Target objective': 'T', 'Cycle contacts': 'Tab', Guidance: 'G', 'Nav chart': 'N',
    Jump: 'J', 'Hold to scan · 1.5 km': 'F', 'Probe · 6 km': 'B',
    'Chase / cockpit': 'V', 'Orbit in chase': 'Right-drag', 'Walk / take seat': 'C',
    'Move on foot': 'W A S D', 'Look around': 'Mouse', 'Inspect / board': 'I Enter',
    'Context action': 'Enter', 'Ship’s log': 'L', Power: 'P', 'Repair robot': 'H', Mute: 'M', 'Survey camera': 'F2', Pause: 'Esc'
  })
  assert.match(get('.drm-notes').textContent, /Dock to trade.*Exchange.*I or Enter.*inspect/s)
  assert.match(get('.drm-notes').textContent, /G.*flight.*approaches.*skimming/s)
  assert.match(get('.drm-optional').textContent, /Free play only.*K.*skirmish.*Space.*R/)
  assert.equal(key('ArrowDown'), true)
  key('Escape')
  menus.show('pause', s)
  assert.equal(doc.activeElement, button('help'))
  key('Escape', {repeat: true})
  key('Escape')
  assert.deepEqual(actions, [{type: 'help'}, {type: 'help'}, {type: 'resume'}])
})

test('debrief credits discoveries, the Exchange balance and the rescue without exposing save content', t => {
  const {menus, get, all, button, actions} = setup(t)
  const s = {time: 625.9, stats: {rescued: 1, scans: 4, jumps: 5},
    evidence: {found: {mast: true, fossil: true, quarters: false, lab: true}},
    trade: {cell: true, credits: 14502},
    damage: {hull: 78.8}, power: {propellant: 876540}, survey: {probes: 3}}
  menus.show('won', s)
  assert.match(get('.drm-kicker').textContent, /05 jumps$/)
  assert.match(get('.drm-objective').textContent, /Meridian Station.*Mara.*Kit/)
  assert.deepEqual(all('.drm-log dd').map(node => node.textContent),
    ['01', '03', '79%', '00:10:25', '14,502 cr', '876.5 t', '04 / 03'])
  button('title').click()
  menus.show('lost', {...s, damage: {hull: -3}, trade: {credits: '<img src=x>'}})
  assert.match(get('.drm-objective').textContent, /Five taps/)
  assert.equal(get('img'), null)
  assert.equal(all('.drm-log dd')[2].textContent, '0%')
  button('retry').click()
  menus.show('lost', {mode: 'sandbox'})
  assert.doesNotMatch(get('.drm-frame').textContent, /undefined|NaN/)
  button('sandbox').click()
  assert.deepEqual(actions, [{type: 'title'}, {type: 'retry'}, {type: 'sandbox'}])
})

test('Escape and menu shortcuts stay within the shell action vocabulary', t => {
  const {menus, key, actions, button} = setup(t)
  menus.show('title')
  key('Escape')
  key('m', {repeat: true})
  key('m')
  key('F1')
  menus.show('help', null, {returnTo: '"><img src=x>'})
  button('title').click()
  menus.show('won')
  key('Escape')
  menus.show('lost')
  key('Escape')
  assert.deepEqual(actions.map(a => a.type), ['mute', 'help', 'title', 'title', 'title'])
})

test('media rules keep the hull clear, the manual scrollable and the short debrief side by side', t => {
  const {menus, win, get} = setup(t)
  const css = selector => win.getComputedStyle(get(selector))
  for (const [width, height] of [[1280, 720], [1920, 1080], [768, 1024], [390, 844], [320, 568], [640, 360]]) {
    win.happyDOM.setViewport({width, height})
    menus.show('title', null, {saved: true})
    assert.equal(css('.drm-center').justifyContent === 'space-between', width / height <= 1.16)
    assert.match(css('.drm-choices button').minHeight, /^clamp\((36|45)px,/)
    menus.show('help', null, {returnTo: 'pause'})
    assert.equal(css('.drm').overflow, 'hidden auto')
    assert.equal(css('.drm-guide-top').position, 'sticky')
    assert.equal(css('.drm-keys').gridTemplateColumns === '1fr', width <= 510)
    assert.equal(css('.drm-brief').display, 'none')
    menus.show('won')
    assert.equal(css('.drm-center').display, height <= 560 && width >= 590 ? 'grid' : 'flex')
  }
})
