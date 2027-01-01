// From the viewer with its existing dependencies on NODE_PATH:
// node --test interface/test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { initializeGates, refreshGates } from '../control/gates.js'
import { fitPack, orbits, portProbes, starboardProbes, services } from '../control/mission.js'
import { presets, keys } from '../presets.js'
import { environments } from '../environments.js'
import { cabinPresets } from '../control/cabins.js'
import { compartment, deckBounds } from './deck.js'

const require = createRequire(import.meta.url)
const { Window } = require('happy-dom')
const plan = JSON.parse(readFileSync(new URL('../../model/plan.json', import.meta.url)))
const ship = JSON.parse(readFileSync(new URL('../../ship.json', import.meta.url)))
const { outputFiles, warnings } = require('esbuild').buildSync({
  entryPoints: [fileURLToPath(new URL('./index.js', import.meta.url))],
  bundle: true, write: false, format: 'esm', loader: {'.webp':'dataurl','.ttf':'dataurl'}, outfile: 'viewer.js'
})
const js = outputFiles.find(file => file.path.endsWith('.js'))
const css = outputFiles.find(file => file.path.endsWith('.css'))
const { createUI } = await import('data:text/javascript;base64,' + Buffer.from(js.contents).toString('base64'))

function fixture(t, overrides = {}, views = presets, viewport, deck = plan, query = '') {
  const window = new Window({ url: 'https://example.invalid/intrepid/viewer/index.html' + query })
  if (viewport) window.happyDOM.setViewport(viewport)
  const { document } = window
  document.head.innerHTML = `<style>${css.text}</style>`
  document.body.innerHTML = '<canvas id="scene" tabindex="0"></canvas><div id="ui"></div>'
  const root = document.querySelector('#ui')
  const canvas = document.querySelector('canvas')
  canvas.requestPointerLock = () => {}
  const state = {
    id: 'orbit', mode: 'orbit', quality: 'balanced', loading: false, progress: 0, error: '',
    doors: false, section: 1.75, spin: false, locked: false, ghost: false, fps: 60,
    landed: false, zone: 'deck', lift: false, ramp: false, cargo: false,
    fitting: '', bunks: false, bridgeSeats: false, shopSeats: false,
    position: [0, 1.5, 31], yaw: 0, fullscreen: false, ...overrides
  }
  const events = []
  function action(key, value) {
    events.push([key, value])
    if (key === 'id') {
      const preset = views.find(p => p.id === value)
      Object.assign(state, { id: value, mode: preset.mode, position: [...preset.eye] })
    } else if (key === 'gate') {
      const gate = state.gates.find(item => item.id === value)
      gate.open = !gate.open
    } else if (key in state) state[key] = value
    ui.update(state)
  }
  const ui = createUI({ root, canvas, state, presets: views, plan: deck, action })
  t.after(() => { ui.dispose(); window.close() })
  const find = selector => root.querySelector(selector)
  const all = selector => [...root.querySelectorAll(selector)]
  const click = selector => find(selector).click()
  const update = props => ui.update(Object.assign(state, props))
  const key = (name, target = document) => target.dispatchEvent(
    new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
  return { ui, state, events, find, all, click, update, window, document, canvas, root, key }
}

test('self-contained bundle, unobstructed scene and initial chrome', t => {
  assert.equal(warnings.length, 0)
  assert.equal(outputFiles.length, 2)
  const atlas = readFileSync(new URL('../payload/locations.webp', import.meta.url))
  const embedded = css.text.match(/url\(["']?data:image\/webp;base64,([a-zA-Z0-9+/=]+)["']?\)/)
  assert.ok(embedded, 'The location strip is embedded in both editions')
  assert.ok(Buffer.from(embedded[1], 'base64').equals(atlas))
  const fontFiles = ['barlow-Barlow-Bold.ttf', 'barlowcondensed-BarlowCondensed-SemiBold.ttf']
  const fonts = [...css.text.matchAll(/url\(["']?data:font\/ttf;base64,([a-zA-Z0-9+/=]+)["']?\)/g)]
  assert.equal(fonts.length, fontFiles.length)
  let remaining = css.text.replace(embedded[0], '')
  for (const file of fontFiles) {
    const src = readFileSync(new URL('../../model/assets/'+file, import.meta.url))
    const font = fonts.find(([,data]) => Buffer.from(data, 'base64').equals(src))
    assert.ok(font, file+' embedded in both editions')
    remaining = remaining.replace(font[0], '')
  }
  assert.doesNotMatch(remaining, /@import|url\s*\(/)
  assert.doesNotMatch(js.text, /\bfetch\s*\(|console\./)
  const { find, all, window, canvas, root, events } = fixture(t)
  assert.equal(window.getComputedStyle(root).pointerEvents, 'none')
  assert.equal(window.getComputedStyle(find('.iv-views')).pointerEvents, 'auto')
  assert.notEqual(window.getComputedStyle(canvas).pointerEvents, 'none')
  assert.equal(find('.iv-status').hidden, true)
  assert.equal(find('.iv-locator').hidden, true)
  assert.equal(find('.iv-section').hidden, true)
  assert.equal(find('#iv-guide').hidden, true)
  assert.equal(find('#iv-picker').hidden, true)
  assert.equal(find('[data-mode="orbit"]').getAttribute('aria-pressed'), 'true')
  assert.equal(all('.iv-option').length, presets.length)
  assert.equal(all('[aria-current]').length, 1)
  assert.equal(events.length, 0)
  assert.equal(all('button').every(b => b.getAttribute('aria-label') || b.textContent.trim()), true)
  for (const node of all('svg path')) assert.doesNotMatch(node.getAttribute('d'), /NaN|undefined|Infinity/)
})

test('loader, in-place changes, error precedence and recovery', t => {
  const { update, find } = fixture(t, { loading: true })
  assert.equal(find('.iv-status').hidden, false)
  assert.equal(find('.iv-surface').hidden, true)
  update({ progress: .724 })
  assert.equal(find('[role=progressbar]').getAttribute('aria-valuenow'), '72')
  assert.equal(find('.iv-percent').textContent, '72%')
  update({ progress: 1.1, error: 'Invalid <b>geometry</b>' })
  assert.equal(find('.iv-percent').textContent, '100%')
  assert.equal(find('.iv-loading').hidden, true)
  assert.equal(find('[role=alert]').hidden, false)
  assert.equal(find('[role=alert] p').textContent, 'Invalid <b>geometry</b>')
  assert.equal(find('[role=alert] b'), null)
  update({ error: '', loading: false })
  assert.equal(find('.iv-status').hidden, true)
  assert.equal(find('.iv-surface').hidden, false)
})

test('both banks agree on P1/S1, suits, stores, the shafts and the torch penetrations', () => {
  for (const side of [-1, 1]) {
    const name = side < 0 ? 'Port' : 'Starboard'
    assert.equal(compartment(5.68*side,1.5,ship.crossroads.rescue),name+' robot bay')
    assert.equal(compartment(6.32*side,1.5,ship.bridge.exitStation),name+' airlock')
    for(const [j,z] of ship.tubes.ladders.entries())
      assert.equal(compartment(ship.tubes.x*side,1.5,z),'Ladder '+name[0]+(j+1))
    ship.storeEdges.forEach((edge, index) => {
      const z = (ship.storeStations[index] + ship.storeStations[index + 1]) / 2
      assert.equal(compartment(5.29 * side, 1.5, z), name + ' passage')
      assert.equal(compartment(5.814 * side, 1.5, z), name + [' EVA',' stores',' stores',' torch access'][index])
      if(index===3){
        assert.equal(compartment(9.41*side,1.5,z),name+' torch access')
        assert.equal(compartment(10.79*side,1.5,z),'Off deck')
        for(const y of [54.6,58.3])assert.equal(compartment(8.4*side,1.5,y),'Off deck')
      }else assert.equal(compartment((edge + .01) * side, 1.5, z), 'Off deck')
    })
  }
})

test('all supplied cameras, labels, positions, active rows and shortcuts', t => {
  const { click, events, find, all, document, canvas } = fixture(t)
  for (const preset of presets) {
    click('.iv-choose')
    click(`[data-id="${preset.id}"]`)
    assert.deepEqual(events.at(-1), ['id', preset.id])
    assert.equal(document.activeElement, canvas)
    assert.equal(find('#iv-picker').hidden, true)
    assert.equal(find('.iv-title').textContent, preset.title)
    assert.equal(find('.iv-category b').textContent, preset.group)
    assert.equal(find('.iv-intro p').textContent, preset.note)
    assert.equal(find('[aria-current=true]').dataset.id, preset.id)
    assert.equal(find('[data-mode][aria-pressed=true]').dataset.mode, preset.mode)
    assert.equal(find('.iv-locator').hidden, preset.mode !== 'walk')
    assert.equal(find('[data-covers]').hidden, preset.mode === 'walk' || !!preset.tanks)
    if (preset.mode === 'walk') assert.notEqual(find('figcaption').textContent, 'Off deck', preset.id)
    for (const el of all('[data-in]')) {
      assert.equal(el.hidden, !el.dataset.in.split(' ').includes(preset.mode))
    }
  }
  for (const [i, id] of keys.entries()) {
    assert.equal(find(`[data-id="${id}"] kbd`).textContent, String(i + 1))
  }
  click('.iv-next')
  assert.deepEqual(events.at(-1), ['id', presets[0].id])
  click('.iv-prev')
  assert.deepEqual(events.at(-1), ['id', presets.at(-1).id])
})

test('mode memory, explicit action values, section slider and relative files', t => {
  const { click, events, find, all, window } = fixture(t)
  click('[data-tool=spin]')
  click('[data-tool=doors]')
  click('[data-tool=doors]')
  click('.iv-full')
  click('.iv-full')
  assert.deepEqual(events, [['spin', true], ['doors', true], ['doors', false], ['fullscreen', true], ['fullscreen', false]])
  click('[data-mode=walk]')
  assert.deepEqual(events.at(-1), ['id', 'bridge'])
  click('[data-tool=lock]')
  click('[data-tool=ghost]')
  assert.deepEqual(events.slice(-2), [['lock', true], ['ghost', true]])
  click('.iv-choose')
  click('[data-id=crew]')
  click('[data-mode=cutaway]')
  assert.deepEqual(events.at(-1), ['id', 'deckplan'])
  const range = find('#iv-cut')
  assert.deepEqual([range.min, range.max, range.step], ['-3', '6', '0.05'])
  for (const value of ['-3', '-1.25', '0', '1.5', '6']) {
    range.value = value
    range.dispatchEvent(new window.Event('input'))
    assert.deepEqual(events.at(-1), ['section', Number(value)])
    assert.equal(parseFloat(find('.iv-section output').textContent), Number(value))
  }
  click('[data-mode=walk]')
  assert.deepEqual(events.at(-1), ['id', 'crew'])
  click('.iv-help')
  click('[data-quality=high]')
  assert.deepEqual(events.at(-1), ['quality', 'high'])
  assert.equal(find('[data-quality=high]').getAttribute('aria-pressed'), 'true')
  assert.deepEqual(all('.iv-links a').map(a => a.getAttribute('href')),
    ['../plans.html#quarters', '../#gallery', '../#briefing', 'payload/Intrepid.glb'])
  click('#iv-guide .iv-close')
  click('[data-tool=reset]')
  click('.iv-brand')
  assert.deepEqual(events.slice(-2), [['reset', undefined], ['home', undefined]])
})

test('keyboard navigation, exclusive panels and driver-owned shortcuts', t => {
  const { key, events, find, all, window, document, canvas, update } = fixture(t)
  for (const k of '1234567rhfbglctui') assert.equal(key(k), true)
  assert.equal(events.length, 0)
  assert.equal(key('v'), false)
  const rows = all('.iv-option')
  assert.equal(document.activeElement, rows[0])
  for (const [cmd, expected] of [['ArrowUp', rows.at(-1)], ['ArrowDown', rows[0]], ['End', rows.at(-1)], ['Home', rows[0]]]) {
    assert.equal(key(cmd, document.activeElement), false)
    assert.equal(document.activeElement, expected)
  }
  key('Escape', document.activeElement)
  assert.equal(find('#iv-picker').hidden, true)
  assert.equal(document.activeElement, find('.iv-choose'))
  key('?')
  assert.equal(find('#iv-guide').hidden, false)
  key('v')
  assert.equal(find('#iv-guide').hidden, true)
  assert.equal(find('#iv-picker').hidden, false)
  canvas.dispatchEvent(new window.Event('pointerdown', { bubbles: true }))
  assert.equal(find('#iv-picker').hidden, true)
  assert.equal(key('v', find('#iv-cut')), true)
  update({ id: 'bridge', mode: 'walk', locked: true })
  assert.equal(key('?'), true)
  assert.equal(find('#iv-guide').hidden, true)
  assert.equal(window.getComputedStyle(find('.iv-bottom')).display, 'none')
  assert.equal(window.getComputedStyle(find('.iv-locked')).display, 'flex')
  assert.equal(key('Escape'), true)
})

test('arbitrary preset IDs and untrusted titles, notes and groups', t => {
  const strange = { ...presets[0], id: 'new"[]# /', title: '<i>Custom</i>', group: '<b>Group</b>', note: '<em>Test</em>' }
  const { find, all, click, events } = fixture(t, { id: strange.id }, [strange])
  assert.equal(all('.iv-option').length, 1)
  assert.equal(find('.iv-title').textContent, strange.title)
  assert.equal(find('.iv-intro p').textContent, strange.note)
  assert.equal(find('#iv-picker h3').textContent, strange.group)
  assert.equal(find('#iv-picker i, #iv-picker b, #iv-guide em'), null)
  assert.equal(find('[data-mode=walk]').hidden, true)
  click('.iv-option')
  assert.deepEqual(events.at(-1), ['id', strange.id])
})

test('bow-up map projection, room boundaries and in-place camera updates', t => {
  const { find, click, update, state } = fixture(t)
  click('[data-mode=walk]')
  const position = [-1.3, 1.5, 7.5]
  update({ position, yaw: Math.PI / 2 })
  assert.equal(find('.iv-chart').getAttribute('transform'), 'scale(1) translate(1.3 -7.5)')
  assert.equal(find('.iv-bearing').getAttribute('transform'), 'rotate(90)')
  assert.equal(find('figcaption').textContent, 'Med bay')
  position[0] = 1.3
  update({ yaw: -Math.PI / 2 })
  assert.equal(find('.iv-bearing').getAttribute('transform'), 'rotate(-90)')
  assert.equal(find('figcaption').textContent, 'Lab')
  click('[data-tool=map]')
  assert.equal(find('.iv-locator').hidden, true)
  update({ position: [0, 1.5, 31] })
  assert.equal(find('figcaption').textContent, 'Lab')
  click('[data-tool=map]')
  assert.equal(find('figcaption').textContent, 'Bridge')
  state.position[1] = 4
  update({})
  assert.equal(find('figcaption').textContent, 'Off deck')
  assert.equal(compartment(plan.stairs.top - 1.5, .7, plan.stairs.station), 'Starboard stairs')
  assert.equal(compartment(-ship.bayWidth / 2 - .5, -1, plan.stairs.aft + .5), 'Port cargo')
  assert.equal(compartment(0, -1, 63), 'Vehicle bay')
  for(const z of [42.4,48.4,54.4])assert.equal(compartment(0, 1.55, z), 'Service')
  update({ position: [50, 8, -80] })
  assert.match(find('.iv-chart').getAttribute('transform'), /^scale\(0\./)
})

function stickFixture(t) {
  const f = fixture(t, { id: 'bridge', mode: 'walk' })
  const stick = f.find('.iv-stick')
  const held = new Set()
  stick.setPointerCapture = id => held.add(id)
  stick.hasPointerCapture = id => held.has(id)
  stick.releasePointerCapture = id => held.delete(id)
  stick.getBoundingClientRect = () => ({ left: 25, top: 25, width: 100, height: 100 })
  const pointer = (type, x, y, id = 2) => {
    const e = new f.window.MouseEvent('pointer' + type, { clientX: x, clientY: y, bubbles: true, cancelable: true })
    Object.assign(e, { pointerId: id, pointerType: 'touch', isPrimary: false })
    stick.dispatchEvent(e)
  }
  return { ...f, held, pointer, stick }
}

test('independent touch pointer, radial clamp, dead zone and release', t => {
  const { pointer, events, held, stick } = stickFixture(t)
  pointer('down', 76, 75)
  assert(held.has(2))
  assert.equal(events.length, 0)
  pointer('down', 0, 0, 1)
  pointer('move', 0, 0, 1)
  pointer('up', 0, 0, 1)
  assert(held.has(2))
  assert.equal(events.length, 0)
  pointer('move', 75, 25)
  assert.deepEqual(events.at(-1), ['joystick', [0, -1]])
  pointer('move', 35, 35)
  const [x, z] = events.at(-1)[1]
  assert(Math.abs(Math.hypot(x, z) - 1) < 1e-12 && x < 0 && z < 0)
  pointer('move', 75, 95)
  assert(events.at(-1)[1][1] > 0 && events.at(-1)[1][1] < 1)
  pointer('up', 75, 95)
  assert.deepEqual(events.at(-1), ['joystick', [0, 0]])
  assert.equal(stick.firstElementChild.style.transform, '')
  assert.equal(held.size, 0)
})

test('movement stops on interrupted input, focus loss, overlays, preset changes and disposal', t => {
  const { pointer, events, held, stick, window, document, ui, update, click } = stickFixture(t)
  const event = name => new window.Event(name)
  for (const interrupt of [
    () => pointer('cancel', 75, 25),
    () => stick.dispatchEvent(Object.assign(event('lostpointercapture'), { pointerId: 2 })),
    () => window.dispatchEvent(event('blur')),
    () => window.dispatchEvent(event('resize')),
    () => document.dispatchEvent(event('visibilitychange')),
    () => { ui.hide(true); ui.hide(false) },
    () => { click('.iv-help'); click('#iv-guide .iv-close') },
    () => update({ id: 'lounge' }),
    () => { update({ locked: true }); update({ locked: false }) },
    () => { update({ id: 'orbit', mode: 'orbit' }); update({ id: 'bridge', mode: 'walk' }) },
    () => ui.dispose()
  ]) {
    pointer('down', 75, 25)
    assert.deepEqual(events.at(-1), ['joystick', [0, -1]])
    interrupt()
    assert.deepEqual(events.at(-1), ['joystick', [0, 0]])
    assert.equal(held.size, 0)
  }
})

test('stationary updates do no DOM writes, movement only changes the chart and bearing', t => {
  const { ui, root, state, window, update } = fixture(t)
  const observer = new window.MutationObserver(() => {})
  observer.observe(root, { attributes: true, subtree: true, childList: true, characterData: true })
  for (let i = 0; i < 1000; i++) ui.update({ ...state, position: [i, i, i] })
  assert.equal(observer.takeRecords().length, 0)
  update({ id: 'bridge', mode: 'walk' })
  observer.takeRecords()
  for (let i = 0; i < 1000; i++) ui.update(state)
  assert.equal(observer.takeRecords().length, 0)
  update({ position: [1, 1.5, 31], yaw: Math.PI / 4 })
  assert.deepEqual(observer.takeRecords().map(item => item.attributeName), ['transform', 'transform'])
  ui.hide(true)
  observer.takeRecords()
  update({ position: [0, 1.5, 12], yaw: Math.PI })
  assert.equal(observer.takeRecords().length, 0)
  observer.disconnect()
})

test('hide restores canvas focus, teardown is idempotent and removes all listeners', t => {
  const { ui, state, root, key, find, canvas, document, events } = fixture(t)
  key('v')
  ui.hide(true)
  assert.equal(document.activeElement, canvas)
  assert.equal(find('.iv').hidden, true)
  assert.equal(key('v'), true)
  ui.hide(false)
  assert.equal(find('#iv-picker').hidden, true)
  const old = find('.iv-next')
  ui.dispose()
  old.click()
  ui.dispose()
  ui.update(state)
  ui.hide(false)
  assert.equal(root.childElementCount, 0)
  assert.equal(canvas.hasAttribute('aria-label'), false)
  assert.equal(events.length, 0)
  assert.equal(key('?'), true)
})

test('phone, landscape, tablet and desktop media rules keep the core controls visible', t => {
  for (const [width, height] of [[320, 480], [390, 844], [667, 375], [844, 390], [932, 430], [768, 1024], [1024, 768], [1440, 900]]) {
    const { window, find } = fixture(t, { id: 'deckplan', mode: 'cutaway' }, presets, { width, height })
    const style = selector => window.getComputedStyle(find(selector))
    for (const selector of ['.iv-modes', '.iv-choose', '.iv-section', '.iv-location', '.iv-doors', '.iv-help', '[data-tool="reset"]']) {
      assert.notEqual(style(selector).display, 'none', width + ' ' + selector)
    }
    assert.equal(style('.iv-prev').display === 'none', width <= 560)
    assert.equal(style('.iv-section').position === 'absolute', width <= 560)
    assert.equal(style('.iv-modes').position === 'absolute', width <= 720 && height > 520)
    assert.equal(style('[data-tool="doors"] .iv-short').display === 'inline', width <= 960)
  }
})

test('panel keys stay out of the camera handler and Escape leaves the slider', t => {
  const { key, document, window, canvas, find, click } = fixture(t)
  const received = []
  window.addEventListener('keydown', e => received.push(e.code))
  key('?')
  received.length = 0
  for (const code of ['KeyW', 'ArrowDown', 'Equal', 'KeyR']) {
    document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, code }))
  }
  assert.deepEqual(received, ['KeyR'])
  key('Escape')
  click('[data-mode="cutaway"]')
  const input = find('#iv-cut')
  input.focus()
  key('Escape', input)
  assert.equal(document.activeElement, canvas)
})

function enterQuery(f, text) {
  const input = f.find('.iv-search input')
  input.value = text
  input.dispatchEvent(new f.window.Event('input', { bubbles: true }))
  return input
}

test('search by title, group, mode or ID previews without moving and Enter visits the best match', t => {
  const f = fixture(t)
  const { key, document, find, events, all, state } = f
  assert.equal(key('/'), false)
  const input = find('.iv-search input')
  assert.equal(document.activeElement, input)
  for (const [text, id] of [
    ['caPtain\'s', 'captain'], ['walk   MED', 'med'], ['HOLD', 'hold'],
    ['Deck vehicle', 'hold'], ['bay and cargo plan', 'bayplan'], ['cabin plan', 'quarters'],
    ['bridge plan', 'commandplan'], ['workshop plan', 'shopplan'], ['crew', 'crew'], ['freight hatches', 'hatches'],
    ['cargo doors', 'hatches'], ['jump seats', 'jumpseats'], ['crash seats', 'auxseat'],
    ['lower stairs', 'crossstairs'], ['skids', 'gear'], ['undercarriage', 'gear'], ['flight wing', 'wing'],
    ['outer wing','wingline'], ['front elevation','winghead'], ['tail fins','stabilizers'], ['tail profile','transom'], ['gas intake','intake'],
    ['graphite','tankage'], ['flooded bed','tankage'], ['tail tanks','tailtanks'], ['attic tanks','attictanks'],
    ['lower hull tanks','keeltanks'], ['wing tanks','wingtanks'], ['crew water','water']
  ]) {
    enterQuery(f, text)
    const preset = presets.find(p => p.id === id)
    assert.equal(find('.iv-preview strong').textContent, preset.title, text)
    assert.equal(find('.iv-candidate').dataset.id, id)
    assert.equal(find('.iv-empty').hidden, true)
    assert.equal(state.id, 'orbit')
  }
  enterQuery(f, 'flight wing')
  assert.equal(events.length, 0)
  assert.equal(key('Enter', input), false)
  assert.deepEqual(events, [['id', 'wing']])
  assert.equal(find('#iv-picker').hidden, true)
  key('v')
  assert.equal(input.value, '')
  assert.equal(all('.iv-option').every(row => !row.hidden), true)
  assert.equal(document.activeElement.dataset.id, 'wing')
})

test('no-result and filtered navigation states, two-stage Escape and group jumps', t => {
  const f = fixture(t)
  const { key, click, document, find, all, events } = f
  key('/')
  const input = enterQuery(f, '<img src=x>')
  assert.equal(find('.iv-empty').hidden, false)
  assert.equal(find('.iv-preview').hidden, true)
  assert.equal(find('#iv-picker img'), null)
  key('Enter', input)
  assert.equal(events.length, 0)
  click('.iv-empty button')
  assert.equal(document.activeElement, input)
  assert.equal(find('.iv-empty').hidden, true)
  enterQuery(f, 'systems')
  const rows = all('.iv-option').filter(row => !row.hidden)
  assert.equal(rows.length, presets.filter(p => p.group === 'Systems').length)
  assert.deepEqual(all('#iv-picker h3').filter(h => !h.hidden).map(h => h.textContent), ['Systems'])
  key('ArrowUp', input)
  assert.equal(document.activeElement, rows.at(-1))
  key('ArrowDown', document.activeElement)
  assert.equal(document.activeElement, rows[0])
  key('Escape', document.activeElement)
  assert.equal(document.activeElement, input)
  assert.equal(input.value, '')
  assert.equal(find('#iv-picker').hidden, false)
  key('Escape', input)
  assert.equal(find('#iv-picker').hidden, true)
  key('v')
  key('PageDown', document.activeElement)
  assert.equal(document.activeElement.dataset.id, 'surface')
  key('PageDown', document.activeElement)
  assert.equal(document.activeElement.dataset.id, 'deckplan')
  key('PageUp', document.activeElement)
  assert.equal(document.activeElement.dataset.id, 'surface')
  key('PageUp', document.activeElement)
  assert.equal(document.activeElement.dataset.id, 'orbit')
  key('PageUp', document.activeElement)
  assert.equal(document.activeElement.dataset.id, 'stairs')
  assert.equal(events.length, 0)
})

test('schematic tracks all preset eyes or focus points, and browsing never mutates the walking map', t => {
  const f = fixture(t, { id: 'bridge', mode: 'walk' })
  const { key, find, window, events } = f
  const map = find('.iv-locator .iv-chart')
  const walkTransform = map.getAttribute('transform')
  key('v')
  const pin = find('.iv-pin')
  assert.equal(find('.iv-preview .iv-chart').hasAttribute('transform'), false)
  for (const p of presets) {
    const row = find(`[data-id="${p.id}"]`)
    row.dispatchEvent(new window.Event('pointermove', { bubbles: true }))
    const [x, , z] = p.mode === 'walk' ? p.eye : p.target
    assert(pin.getAttribute('transform').startsWith(`translate(${x} ${z}) rotate(`), p.id)
    assert.equal(pin.querySelector('path').getAttribute('visibility'), p.mode === 'walk' ? 'visible' : 'hidden')
    assert.equal(find('.iv-preview strong').textContent, p.title)
  }
  find('#iv-list').dispatchEvent(new window.Event('pointerleave'))
  assert.equal(find('.iv-candidate').dataset.id, 'bridge')
  assert.equal(map.getAttribute('transform'), walkTransform)
  assert.equal(events.length, 0)
})

test('section landmarks preserve the camera and manual positions stay independent', t => {
  const f = fixture(t, { id: 'section', mode: 'cutaway' })
  const { find, events, window, state } = f
  const level = find('.iv-level select')
  const slider = find('#iv-cut')
  assert.equal(level.value, '1.75')
  for (const [height, name] of [[ship.bayElevation + 1.75, 'Vehicle bay'], [1.75, 'Crew deck'], [plan.magazine.roof - .25, 'Magazine']]) {
    level.value = String(height)
    level.dispatchEvent(new window.Event('change'))
    assert.deepEqual(events.at(-1), ['section', height])
    assert.equal(slider.valueAsNumber, height)
    assert.equal(state.id, 'section')
    assert(slider.getAttribute('aria-valuetext').includes(name))
  }
  slider.value = '1.55'
  slider.dispatchEvent(new window.Event('input'))
  assert.equal(level.value, '')
  assert.equal(state.section, 1.55)
  assert.equal(slider.getAttribute('aria-valuetext'), '+1.55 m')
})

test('both maps show closed fore and aft bridge walls with a door on each side', t => {
  const { find, all, update } = fixture(t, { id: 'bridge', mode: 'walk' })
  const bridge = find('.iv-locator .iv-bridge').getAttribute('d')
  assert.equal(bridge, 'M-3.8 33.37V30.55H3.8V33.37M-3.8 34.79V38.4H3.8V34.79')
  assert.equal(find('.iv-preview .iv-bridge').getAttribute('d'), bridge)
  for (const wall of all('.iv-wall')) {
    assert.doesNotMatch(wall.getAttribute('d'), /M\.78 31H|M3\.8 31V|M-3\.8 38h/)
  }
  assert.equal(plan.bridge.exitStation, 34.08)
  assert.equal(plan.bridge.clearOpening, 1.42)
  assert.deepEqual(plan.stations.map(p => p.slice(0, 2)), [[-1.64, 33.1], [1.64, 33.1], [0, 37.05]])
  for (const chart of all('.iv-chart')) {
    assert.match(chart.querySelector('.iv-screen').getAttribute('d'), /^M-3\.36 32\.98A.* 0 0 1 3\.36 32\.98$/)
    assert.equal(chart.querySelector('.iv-wells').getAttribute('d'),
      'M-0.86 31.72h-1.56v1.78h1.56ZM0.86 31.72h1.56v1.78h-1.56Z')
    assert.equal(chart.querySelector('.iv-dais').getAttribute('d'), 'M-0.855 35.47h1.71v2.62h-1.71Z')
    assert.equal(chart.querySelector('.iv-seats').getAttribute('d').match(/Z/g).length, ship.crew.complement)
    const jumpSeats = [...chart.querySelectorAll('.iv-jump-seats')]
    assert.equal(jumpSeats.map(seat => seat.getAttribute('d')).join('').match(/Z/g).length, ship.crew.jumpSeats)
  }
  assert.match(find('.iv-map-note').textContent, /port and starboard/)
  assert.equal(compartment(1.64, -.18, 33.1), 'Bridge')
  assert.equal(compartment(0, -.18, 33.1), 'Off deck')
  assert.equal(compartment(0, 0, 37.05), 'Off deck')
  assert.equal(compartment(0, .2, 37.05), 'Bridge')
  for (const [station, label] of [[29, 'Junction'], [30.549, 'Junction'], [30.55, 'Bridge'],
    [38.399, 'Bridge'], [38.4, 'Avionics']]) {
    update({ position: [0, 1.5, station] })
    assert.equal(find('figcaption').textContent, label, String(station))
  }
  for (const side of [-1, 1]) {
    const passage = side < 0 ? 'Port passage' : 'Starboard passage'
    assert.equal(compartment(4.55*side,1.5,59.599),side<0?'Port bay lock':'Starboard bay lock')
    for (const z of [30.55, 34.08, 57.79]) assert.equal(compartment(4.55 * side, 1.5, z), passage)
    update({ position: [3.799 * side, 1.5, 34.08] })
    assert.equal(find('figcaption').textContent, 'Bridge')
    update({ position: [3.801 * side, 1.5, 34.08] })
    assert.equal(find('figcaption').textContent, passage)
  }
  update({ id: 'junction', position: [4.55, 1.5, 29.78] })
  assert.equal(find('figcaption').textContent, 'Junction')
  assert.match(find('.iv-map-note').textContent, /roof access/)
  update({ id: 'lounge' })
  assert.doesNotMatch(find('.iv-map-note').textContent, /bridge/)
})

test('updated vehicle bay, stair landings, outboard hold extensions and lift match the design', t => {
  const { find, all } = fixture(t, { id: 'hold', mode: 'walk' })
  const bounds = deckBounds(plan)
  const { stairs } = bounds
  assert.deepEqual([bounds.fore, bounds.aft, bounds.cargoAft, bounds.half * 2, stairs.entry, stairs.station],
    [61, 75, 80.05, 11.1, 4.55, 60.3])
  const bay = plan.areas.find(area => area.id === 'bay')
  assert.equal(bounds.fore + (bounds.aft - bounds.fore) / 2, bay.y)
  assert.equal((bounds.aft - bounds.fore) * 2 * bounds.half, bay.area)
  const sides = all('.iv-locator .iv-wall').filter(path => path.getAttribute('d').includes('M3.8 54'))
  assert.deepEqual(sides.map(path => path.getAttribute('transform')), [null, 'scale(-1 1)'])
  for (const path of sides) {
    assert.match(path.getAttribute('d'), /M3\.8 54\.8V56\.15M3\.8 57\.29V59\.6/)
    assert.match(path.getAttribute('d'), /M3\.8 59\.6H3\.925M5\.175 59\.6H5\.3/)
    assert(path.getAttribute('d').includes('M' + stairs.bottom + ' 61H5.3M5.55 61V72.2M5.55 74.2V80.05'))
  }
  assert.equal(stairs.axis, 'x')
  assert.equal(all('.iv-stairs').length, 4)
  for (const path of all('.iv-stairs')) {
    assert.equal(path.getAttribute('d').match(/M/g).length, stairs.risers)
    assert(path.getAttribute('d').startsWith('M3.8 59.71v1.18'))
    assert(path.getAttribute('d').endsWith('M' + stairs.bottom + ' 59.71v1.18'))
  }
  assert.equal(compartment(0, -.95, stairs.station, bounds), 'Bay landing')
  assert.equal(compartment(0, -.95, stairs.aft, bounds), 'Vehicle bay')
  const extended = (bounds.aft + bounds.cargoAft) / 2
  assert.equal(compartment(0, -1, extended, bounds), 'Off deck')
  for (const side of [-1, 1]) {
    const name = side < 0 ? 'Port' : 'Starboard'
    assert.equal(compartment(side * stairs.entry, 1.5, stairs.station), name + ' landing')
    assert.equal(compartment(side * 2.4, .35, stairs.station), name + ' stairs')
    assert.equal(compartment(side * stairs.bottom, -.95, stairs.station), 'Bay landing')
    assert.equal(compartment(side * 5.85, -.95, stairs.station), 'Off deck')
    assert.equal(compartment(side * 5.85, -.95, stairs.aft), name + ' cargo')
    const outboard = side * (bounds.half + bounds.edge) / 2
    assert.equal(compartment(outboard, -1, extended, bounds), (side < 0 ? 'Port' : 'Starboard') + ' cargo')
    assert.equal(compartment(outboard, -1, bounds.cargoAft + .1, bounds), 'Off deck')
  }
  assert(find('.iv-floor').getAttribute('d').includes(String(ship.cargoEnd)))
  assert(find('.iv-lift').getAttribute('d').includes(String(ship.lift.radius)))
  assert(find('.iv-vehicle').getAttribute('d').includes(String(ship.apcStation - ship.apc[1] / 2)))
  assert.equal(find('.iv-side-stacks').getAttribute('d').match(/M/g).length, 4)
  assert.equal(find('.iv-load-grid').getAttribute('d').match(/M/g).length, 12)
})

test('the two twelve-rise flights share the 2.76 m landing on both charts', t => {
  const { stairs } = deckBounds()
  assert.deepEqual([stairs.risers, stairs.going, stairs.bottom, stairs.landing], [12, .22, 1.38, 2.76])
  const { all } = fixture(t, {}, presets, undefined, { ...plan, stairs })
  const run = Array.from({ length: 12 }, (_, i) => 'M' + +(3.8 - i * .22).toFixed(2) + ' 59.71v1.18').join('')
  assert.deepEqual(all('.iv-stairs').map(path => path.getAttribute('d')), Array(4).fill(run))
  assert.deepEqual(all('.iv-landing').map(path => path.getAttribute('d')), Array(2).fill('M-1.38 59.6h2.76v1.4h-2.76Z'))
  for (const side of [-1, 1]) {
    assert.equal(compartment(side * 1.38, -.95, stairs.station), 'Bay landing')
    assert.equal(compartment(side * 1.381, -.95, stairs.station), (side < 0 ? 'Port' : 'Starboard') + ' stairs')
  }
})

test('view swipes advance once, ignore look touches, and never reopen the picker', t => {
  const { find, events, window, ui, canvas, state } = fixture(t)
  const chooser = find('.iv-choose')
  const picker = find('#iv-picker')
  const pointer = (type, x, y = 65, id = 3, target = chooser) => {
    const event = new window.PointerEvent('pointer' + type, {
      pointerType: 'touch', pointerId: id, clientX: x, clientY: y, button: 0, bubbles: true
    })
    target.dispatchEvent(event)
  }
  const click = () => chooser.dispatchEvent(new window.MouseEvent('click', { detail: 1, bubbles: true }))
  pointer('down', 150)
  pointer('move', 78)
  assert.equal(chooser.dataset.swipe, 'next')
  pointer('up', 80, 65, 9, canvas)
  assert.equal(events.length, 0)
  pointer('up', 74)
  click()
  assert.deepEqual(events, [['id', presets[1].id]])
  assert.equal(chooser.dataset.swipe, undefined)
  assert.equal(picker.hidden, true)
  pointer('down', 58)
  pointer('up', 122)
  click()
  assert.equal(state.id, presets[0].id)
  assert.equal(picker.hidden, true)
  pointer('down', 122)
  pointer('up', 55, 162)
  click()
  assert.equal(picker.hidden, true)
  pointer('down', 55)
  pointer('move', 130)
  pointer('cancel', 130)
  assert.equal(chooser.dataset.swipe, undefined)
  pointer('down', 130)
  pointer('move', 55)
  ui.hide(true)
  ui.hide(false)
  pointer('up', 45)
  assert.equal(events.length, 2)
  pointer('down', 64)
  pointer('up', 65)
  click()
  assert.equal(picker.hidden, false)
})

test('adjacent view hints wrap and track external camera switches', t => {
  const { find, update } = fixture(t)
  assert.equal(find('.iv-prev').dataset.hint, presets.at(-1).title)
  assert.equal(find('.iv-next').dataset.hint, presets[1].title)
  update({ id: presets.at(-1).id, mode: presets.at(-1).mode })
  assert.equal(find('.iv-next').dataset.hint, presets[0].title)
  assert.equal(find('.iv-prev').dataset.hint, presets.at(-2).title)
})

test('both charts follow the asymmetric crew deck, five doorways and three private bathrooms', t => {
  const { all, find, update } = fixture(t, { id: 'crew', mode: 'walk' }, cabinPresets)
  const labels = { capt: 'Captain’s cabin', guest: 'Office / guest', crew: 'Crew 01', crew2: 'Crew 02', wc: 'Shared head' }
  for (const chart of all('.iv-chart')) {
    const walls = [...chart.querySelectorAll('.iv-cabin')].map(node => node.getAttribute('d'))
    assert.equal(walls.length, 5)
    assert.equal(chart.querySelectorAll('.iv-ensuite').length, 3)
    assert.match(chart.querySelector('.iv-floor').getAttribute('d'), /L5\.232 16L6\.937 29L8\.263 36/)
    for (const { side, fore, aft, door, clear } of Object.values(ship.accommodation)) {
      const x = side * ship.passage / 2
      const a = +(door - clear / 2).toFixed(3), b = +(door + clear / 2).toFixed(3)
      const opening = `M${x} ${fore}V${a}M${x} ${b}V${aft}`
      assert(walls.some(wall => wall.startsWith(opening)), opening)
    }
  }
  for (const [id, room] of Object.entries(ship.accommodation)) {
    const { side, door, ensuite } = room
    assert.equal(compartment(side * .799, 1.5, door), 'Spine')
    update({ position: [side * .801, 1.5, door] })
    assert.equal(find('figcaption').textContent, labels[id])
    if (!ensuite) continue
    const name = id === 'capt' ? 'Captain’s' : id === 'guest' ? 'Guest' : labels[id]
    assert.equal(compartment(side * 1.77, 1.5, ensuite[3] - .001), name + ' ensuite')
    assert.equal(compartment(side * 1.77, 1.5, ensuite[3]), labels[id])
    assert.equal(compartment(side * 2.691, 1.5, room.fore + .2), labels[id])
  }
  assert.equal(compartment(-3, 1.5, 21.7), 'Captain’s cabin')
  assert.equal(compartment(3, 1.5, 21.7), 'Crew 02')
  assert.equal(compartment(-3, 1.5, 22.35), 'Office / guest')
  assert.equal(compartment(3, 1.5, 26.85), 'Shared head')
  assert.equal(compartment(3.401, 1.5, 27.9), 'Off deck')
  assert.equal(compartment(5.95, 1.5, 20), 'Off deck')
  assert.equal(compartment(-6, 1.5, 27.9), 'Office / guest')
  assert.equal(compartment(-6, 1.5, 29), 'Port robot bay')
  assert.equal(compartment(6, 1.5, 34), 'Starboard airlock')
})

test('the exterior inspection views are searchable by fitting', t => {
  const f = fixture(t)
  for (const [text, id] of [['coolant pipes','wingroot'], ['Bay A covers','baya'], ['exhaust vanes','exhaust']]) {
    f.key('/')
    const input = enterQuery(f, text)
    assert.equal(f.find('.iv-candidate')?.dataset.id, id, text)
    f.key('Enter', input)
    assert.deepEqual(f.events.at(-1), ['id', id])
  }
})

test('the six cabin cameras are searchable by room, familiar names and retained IDs', t => {
  const f = fixture(t, { id: 'crew', mode: 'walk' }, cabinPresets)
  const { find, key, state, events } = f
  assert.deepEqual(cabinPresets.map(p => p.id).sort(), ['captain', 'crew', 'crew2', 'guest', 'shower', 'wash'])
  for (const [text, id] of [
    ['crew', 'crew'], ['Crew 01', 'crew'], ['crew-02', 'crew2'], ['crew2', 'crew2'],
    ['office/guest', 'guest'], ['folding bunks', 'guest'], ['shared WC', 'wash'],
    ['en-suite', 'shower'], ['captain cabin', 'captain']
  ]) {
    key('/')
    const input = enterQuery(f, text)
    assert.equal(find('.iv-candidate')?.dataset.id, id, text)
    key('Enter', input)
    assert.deepEqual(events.at(-1), ['id', id])
    const preset = cabinPresets.find(p => p.id === id)
    assert.deepEqual(state.position, preset.eye)
    assert.equal(find('.iv-title').textContent, preset.title)
    assert.equal(find('.iv-intro p').textContent, preset.note)
    assert.notEqual(find('figcaption').textContent, 'Off deck')
  }
})

test('landed cargo controls issue a reversible command and both maps follow the actual offset hinges', t => {
  const pose = { cargo: 0 }
  const { find, all, click, update, events, state, key } = fixture(t, { pose })
  const button = find('[data-tool=cargo]')
  const h = ship.cargoHatches
  function assertDoors(fraction) {
    const angle = h.swing * fraction
    const [x, z] = h.pivot
    assert.equal(all('.iv-chart').length, 2)
    for (const chart of all('.iv-chart')) {
      const panels = [...chart.querySelectorAll('.iv-hatch')]
      assert.equal(panels.length, 2)
      for (const [index, side] of [-1, 1].entries()) {
        assert.equal(panels[index].getAttribute('d'), `M${side * h.outer} ${h.face}H${side * h.inner}`)
        assert.equal(panels[index].getAttribute('transform'), `rotate(${-side * angle} ${side * x} ${z})`)
      }
    }
  }
  assert.equal(button.parentElement.hidden, true)
  click('[data-tool=cargo]')
  assert.equal(events.length, 0)
  assertDoors(0)
  update({ landed: true, id: 'surface' })
  assert.equal(button.parentElement.hidden, false)
  assert.equal(button.getAttribute('aria-keyshortcuts'), 'C')
  assert.equal(button.getAttribute('aria-label'), 'Open cargo hatches')
  assert.equal(key('c'), true)
  assert.equal(events.length, 0)
  assert(all('[data-landed]').every(el => !el.hidden))
  assert.match(find('#iv-guide').textContent, /Cargo hatches C/)
  click('[data-tool=cargo]')
  assert.deepEqual(events, [['cargo', true]])
  assert.equal(button.getAttribute('aria-pressed'), 'true')
  assert.equal(button.getAttribute('aria-label'), 'Close cargo hatches')
  assert.equal(button.getAttribute('aria-busy'), 'true')
  assertDoors(0)
  pose.cargo = .4
  update({})
  assertDoors(.4)
  assert.equal(button.style.getPropertyValue('--opening'), '0.4')
  click('[data-tool=cargo]')
  assert.deepEqual(events.at(-1), ['cargo', false])
  assertDoors(.4)
  pose.cargo = .15
  update({})
  assertDoors(.15)
  pose.cargo = 0
  update({})
  assert.equal(button.getAttribute('aria-busy'), 'false')
  assert.equal(state.doors, false)
  assert.equal(state.ramp, false)
  pose.cargo = 1
  update({ cargo: true })
  assertDoors(1)
  assert.equal(button.getAttribute('aria-busy'), 'false')
  update({ landed: false })
  assertDoors(0)
  assert.equal(button.parentElement.hidden, true)
  assert(all('[data-landed]').every(el => el.hidden))
})

test('Walk keeps cargo clear of both hatch sweeps, the ramp and the pressure car', t => {
  const { find, update, click, events, document, canvas } = fixture(t, { mode: 'walk', id: 'hold', landed: true })
  const cargo = find('[data-tool=cargo]')
  const check = (props, enabled) => {
    update({ ghost: false, zone: 'deck', ...props })
    assert.equal(cargo.parentElement.hidden, !enabled, JSON.stringify(props))
    if (!enabled) {
      click('[data-tool=cargo]')
      assert.equal(events.length, 0)
    }
  }
  check({ position: [3, -.95, 65] }, false)
  check({ position: [0, -1.6, 77], zone: 'ramp' }, false)
  check({ position: [0, 1.55, 2], zone: 'car' }, false)
  check({ position: [5.9, -.95, 72], ghost: true }, false)
  for (const sign of [-1, 1]) {
    check({ position: [sign * 7.055, -3.4, 81.6], zone: 'apron' }, false)
    check({ position: [sign * 6, -.95, ship.cargoAccess] }, true)
  }
  check({ position: [0, -3.4, 85], zone: 'apron' }, true)
  assert.equal(find('figcaption').textContent, 'Landing apron')
  cargo.focus()
  click('[data-tool=cargo]')
  assert.deepEqual(events, [['cargo', true]])
  assert.equal(document.activeElement, canvas)
  update({ zone: 'ramp', ramp: true, rampProgress: .87 })
  assert.equal(find('figcaption').textContent, 'Ramp')
  assert.equal(find('.iv').classList.contains('iv-ramp-ready'), false)
  update({ rampProgress: 1 })
  assert.equal(find('.iv').classList.contains('iv-ramp-ready'), true)
  update({ ramp: false })
  assert.equal(find('.iv').classList.contains('iv-ramp-ready'), false)
  update({ zone: 'car', position: [0, -.5, 2] })
  assert.equal(find('figcaption').textContent, 'Boarding lift')
})

test('one U button follows the room, keeps commands independent and returns focus to Walk', t => {
  const { find, all, update, state, events, key, document, canvas } = fixture(t)
  const button = find('[data-tool=fitting]')
  const hint = find('.iv-fitting-hint')
  assert.equal(all('[data-tool=fitting]').length, 1)
  assert.equal(button.getAttribute('aria-keyshortcuts'), 'U')
  update({ fitting: 'bridgeSeats' })
  assert.equal(button.parentElement.hidden, true)
  button.click()
  assert.equal(events.length, 0)
  for (const [id, fitting, label, short] of [
    ['bridge', 'bridgeSeats', 'bridge jump seats', 'Seats'],
    ['guest', 'bunks', 'guest bunks', 'Bunks'],
    ['auxseat', 'shopSeats', 'workshop crash seats', 'Seats']
  ]) {
    update({ id, mode: 'walk', position: presets.find(p => p.id === id).eye, fitting })
    assert.equal(button.parentElement.hidden, false)
    assert.equal(hint.hidden, false)
    assert.equal(button.title, 'Lower ' + label + ' (U)')
    assert.equal(button.getAttribute('aria-label'), 'Lower ' + label)
    assert.equal(button.querySelector('.iv-short').textContent, short)
    assert.equal(button.getAttribute('aria-pressed'), 'false')
    assert.equal(key('u'), true)
    assert.equal(state[fitting], false)
    button.focus()
    button.click()
    assert.deepEqual(events.at(-1), [fitting, true])
    assert.equal(button.getAttribute('aria-pressed'), 'true')
    assert.equal(button.getAttribute('aria-label'), 'Stow ' + label)
    assert.equal(button.getAttribute('aria-busy'), 'false')
    assert.equal(hint.firstElementChild.textContent, 'Stow ' + label)
    assert.equal(document.activeElement, canvas)
  }
  assert.deepEqual(events, [['bridgeSeats', true], ['bunks', true], ['shopSeats', true]])
  update({ fitting: 'bunks' })
  button.click()
  assert.deepEqual(events.at(-1), ['bunks', false])
  assert.deepEqual([state.bridgeSeats, state.shopSeats, state.bunks], [true, true, false])
  for (const fitting of ['', 'doors', '__proto__']) {
    update({ fitting })
    assert.equal(button.parentElement.hidden, true)
    assert.equal(hint.hidden, true)
    button.click()
    assert.equal(events.length, 4)
  }
})

test('fixture footprints animate on both maps, keep moving out of reach and have zero idle DOM writes', t => {
  const pose = { bridgeSeats: 0, shopSeats: 0, bunks: 0, cargo: 0 }
  const { window, root, find, all, update, state, ui } = fixture(t,
    { id: 'bridge', mode: 'walk', fitting: 'bridgeSeats', landed: true, pose })
  const button = find('[data-tool=fitting]')
  const paths = name => all(name).map(node => node.getAttribute('d'))
  const stowed = paths('.iv-jump-seats')
  assert.equal(stowed.length, 4)
  assert(stowed.every(d => d === 'M1.28 38.14h0.68v-0.292h-0.68ZM2.42 38.14h0.68v-0.292h-0.68Z'))
  button.click()
  assert.equal(button.getAttribute('aria-busy'), 'true')
  assert.deepEqual(paths('.iv-jump-seats'), stowed)
  pose.bridgeSeats = .5
  update({})
  assert.equal(button.style.getPropertyValue('--opening'), '0.5')
  assert(paths('.iv-jump-seats').every(d => d.includes('v-0.466')))
  update({ fitting: 'bunks', id: 'guest' })
  button.click()
  pose.bridgeSeats = 1
  pose.bunks = .3
  update({})
  assert.equal(button.style.getPropertyValue('--opening'), '0.3')
  assert(paths('.iv-jump-seats').every(d => d.includes('v-0.64')))
  assert(paths('.iv-bunks').every(d => d.includes('h0.483')))
  button.click()
  assert.equal(button.getAttribute('aria-pressed'), 'false')
  assert.equal(button.getAttribute('aria-busy'), 'true')
  pose.bunks = 0
  update({})
  assert.equal(button.getAttribute('aria-busy'), 'false')
  pose.shopSeats = 1
  update({ fitting: 'shopSeats', id: 'auxseat', shopSeats: true })
  const seats = paths('.iv-shop-seats')
  assert.equal(seats.length, 2)
  assert(seats.every(d => d.match(/v-0\.64/g).length === ship.engineering.crashSeats))
  const observer = new window.MutationObserver(() => {})
  observer.observe(root, { attributes: true, subtree: true, childList: true, characterData: true })
  for (let i = 0; i < 1000; i++) ui.update({ ...state, pose: { ...pose } })
  assert.equal(observer.takeRecords().length, 0)
  observer.disconnect()
})

test('local plans operate the correct fittings and Walk enters the space below', t => {
  const { update, click, events, find } = fixture(t)
  const button = find('[data-tool=fitting]')
  for (const [id, walk, fitting] of [
    ['quarters', 'guest', 'bunks'], ['commandplan', 'command', 'bridgeSeats'],
    ['shopplan', 'auxseat', 'shopSeats'], ['bayplan', 'crossstairs', '']
  ]) {
    const preset = presets.find(p => p.id === id)
    assert.equal(preset.walkTo, walk)
    assert.equal(preset.fitting || '', fitting)
    update({ id, mode: 'cutaway', landed: false, fitting })
    assert.equal(button.parentElement.hidden, !fitting)
    if (fitting) {
      button.click()
      assert.deepEqual(events.at(-1), [fitting, true])
    }
    click('[data-mode=walk]')
    assert.deepEqual(events.at(-1), ['id', walk])
  }
})

test('tank inspections link to the tank plan and Walk reaches the adjacent compartment', t => {
  const { click, all, find, events } = fixture(t)
  for (const [id, walk] of [
    ['tankage','grating'], ['tailtanks','ramp'], ['attictanks','overhead'],
    ['keeltanks','bilge'], ['wingtanks','torchS'], ['water','mess']
  ]) {
    click('.iv-mission')
    click(`[data-shot="${id}"]`)
    assert.equal(find('.iv-category b').textContent, 'Tankage')
    assert.equal(find('.iv-section').hidden, false)
    for (const link of all('[data-plan]')) assert.equal(link.getAttribute('href'), '../plans.html#tankage')
    click('[data-mode=walk]')
    assert.deepEqual(events.at(-1), ['id', walk])
    click('[data-mode=cutaway]')
    assert.deepEqual(events.at(-1), ['id', id])
  }
})

test('vessel selector follows the bank and links the 3D outline to the plan', t => {
  const { window, click, find, all, events, update } = fixture(t, { tank:'' })
  const picker = find('#iv-tank')
  assert.ok(picker.parentElement.hidden)
  for (const [id, count] of Object.entries({tankage:143,tailtanks:24,attictanks:46,wingtanks:34,keeltanks:33,water:6})) {
    update({id, mode:'cutaway', tank:''})
    assert.ok(!picker.parentElement.hidden)
    assert.equal(picker.options.length,count+1)
    assert.ok(find('[data-tool="doors"]').parentElement.hidden)
    const selected=picker.options[1].value
    picker.value=selected
    picker.dispatchEvent(new window.Event('change'))
    assert.deepEqual(events.at(-1),['tank',selected])
    assert.equal(find('.iv-category b').textContent,selected)
    assert.match(find('.iv-title').textContent,selected.startsWith('W')?/crew water/:/kg C/)
    for(const link of all('[data-plan]'))assert.equal(link.getAttribute('href'),'../plans.html#tankage?tank='+selected)
    picker.value=''
    picker.dispatchEvent(new window.Event('change'))
    assert.equal(find('.iv-category b').textContent,'Tankage')
  }
  update({id:'attictanks',mode:'cutaway',tank:'A23C'})
  assert.equal(find('.iv-category span').textContent,'5.98 m³')
  assert.equal(find('.iv-title').textContent,'3,052 kg C · 2,932 L')
  click('.iv-help')
  assert.match(find('.iv-intro p').textContent,/3,052 kg graphite and 2,932 L of torch water/)
  update({id:'orbit',mode:'orbit',tank:''})
  assert.ok(picker.parentElement.hidden)
  assert.ok(!find('[data-tool="doors"]').parentElement.hidden)
})

test('loading plan offers independent cargo and ramp controls with a route to the rollers', t => {
  const { update, click, events, find } = fixture(t)
  const preset = presets.find(p => p.id === 'loadingplan')
  assert.equal(preset.group, 'Landed')
  assert.equal(preset.mode, 'cutaway')
  update({ id: preset.id, mode: preset.mode, section: preset.section, landed: true, ramp: true, cargo: true })
  assert.equal(find('[data-tool=ramp]').parentElement.hidden, false)
  assert.equal(find('[data-tool=cargo]').parentElement.hidden, false)
  assert.equal(find('[data-plan]').getAttribute('href'),'../plans.html#loading')
  click('[data-tool=cargo]')
  assert.deepEqual(events.at(-1), ['cargo', false])
  assert.equal(find('[data-plan]').getAttribute('href'),'../plans.html#loading?hatches=0')
  click('[data-tool=ramp]')
  assert.equal(find('[data-plan]').getAttribute('href'),'../plans.html#loading-closed')
  assert.deepEqual(events.at(-1), ['ramp', false])
  click('[data-mode=walk]')
  assert.deepEqual(events.at(-1), ['id', 'receiving'])
})

test('landed Walk enters by the nearest freight door, ramp or boarding lift', t => {
  const { update, click, events } = fixture(t)
  for (const [id, next] of [['hatches', 'receiving'], ['apron', 'walkout'], ['rampfoot', 'walkout'], ['surface', 'ride'], ['boarding', 'ride']]) {
    update({ id, mode: 'orbit', landed: true })
    click('[data-mode=walk]')
    assert.deepEqual(events.at(-1), ['id', next])
  }
})

test('short and long labels keep all six landed commands available across phone and desktop widths', t => {
  const sizes = [[320, 360], [320, 480], [390, 844], [512, 790], [667, 375], [960, 820],
    [961, 740], [1024, 768], [1149, 768], [1150, 800], [1440, 900]]
  for (const [width, height] of sizes) {
    const { window, find, update } = fixture(t, { id: 'hatches', landed: true }, presets, { width, height })
    const style = node => window.getComputedStyle(node)
    for (const name of ['spin', 'lift', 'ramp', 'cargo', 'doors', 'reset']) {
      const button = find('[data-tool=' + name + ']')
      assert.notEqual(style(button.parentElement).display, 'none', width + ' ' + name)
      assert.notEqual(style(button).display, 'none', width + ' ' + name)
      assert(button.getAttribute('aria-label'))
    }
    const cargo = find('[data-tool=cargo]')
    assert.equal(style(cargo.querySelector('.iv-long')).display === 'none', width <= 1149, String(width))
    const compact = width <= 1149 && (height >= 420 || width > 400)
    assert.equal(style(cargo.querySelector('.iv-short')).display === 'inline', compact, String(width))
    update({ id: 'guest', mode: 'walk', landed: false, fitting: 'bunks' })
    assert.equal(cargo.parentElement.hidden, true)
    assert.equal(find('[data-tool=fitting]').parentElement.hidden, false)
  }
})

function mockGates(count = 52) {
  const kinds = ['pressure', 'interior', 'external', 'lift', 'cargo', 'cover', 'ramp']
  const groups = ['Forward', 'Crew deck', 'Systems', 'Vehicle deck']
  return Array.from({ length: count }, (_, i) => ({
    id: 'door-' + i, title: (i % 2 ? 'Starboard' : 'Port') + ' hatch ' + (i + 1),
    group: groups[i % groups.length], kind: kinds[i % kinds.length],
    open: false, progress: 0, blocked: '', x: 1, y: 0, z: i + 5, width: 1, axis: i % 2 ? 'z' : 'x'
  }))
}

test('Location follows the driver, offers all ten settings and changes only the environment', t => {
  const ids = ['earth', 'berth', 'atmosphere', 'jovian', 'moon', 'rings', 'belt', 'deep', 'warp', 'rocky']
  assert.deepEqual(environments.map(e => e.id), ids)
  assert.equal(environments[0].title, 'Low Earth orbit')
  const { click, find, all, key, document, events, update, canvas } = fixture(t, { environment: 'earth' })
  const panel = find('#iv-locations')
  const trigger = find('.iv-location')
  const options = all('[data-environment]')
  assert.deepEqual(options.map(button => button.dataset.environment), ids)
  click('.iv-location')
  assert.equal(document.activeElement, options[0])
  for (const [name, i] of [['ArrowUp', ids.length - 1], ['Home', 0], ['End', ids.length - 1], ['ArrowDown', 0]]) {
    assert.equal(key(name, document.activeElement), false)
    assert.equal(document.activeElement, options[i])
  }
  key('Escape', document.activeElement)
  assert.equal(document.activeElement, trigger)
  assert.equal(panel.hidden, true)
  assert.deepEqual(events, [])
  for (const [i, option] of options.entries()) {
    trigger.click()
    assert.equal(trigger.getAttribute('aria-expanded'), 'true')
    option.click()
    assert.equal(panel.hidden, true)
    assert.equal(document.activeElement, canvas)
    assert.equal(find('.iv-location b').textContent, environments[i].title)
    assert.equal(find('.iv-location-stills').getAttribute('href'), '../#photo/world-orbit-' + ids[i])
    assert.equal(parseFloat(option.style.getPropertyValue('--view-position')), 100 * i / (ids.length - 1))
    assert.deepEqual(all('[data-environment][aria-pressed=true]'), [option])
  }
  assert.deepEqual(events, ids.map(id => ['environment', id]))
  for (const [id, mode, environment] of [['surface', 'orbit', 'berth'], ['deckplan', 'cutaway', 'belt'], ['bridge', 'walk', 'moon']]) {
    update({ id, mode, environment })
    trigger.click()
    assert.equal(document.activeElement.dataset.environment, environment)
    assert.equal(trigger.getAttribute('aria-label'), 'Location, ' + document.activeElement.textContent)
    click('#iv-locations .iv-close')
    assert.equal(document.activeElement, trigger)
  }
  assert.equal(events.length, ids.length)
})

test('Doors groups all 52 controls and dispatches every individual ID, independent of bulk and launch controls', t => {
  const gates = mockGates()
  const { find, all, click, events, update, document } = fixture(t, { gates })
  const groups = [...new Set(gates.map(gate => gate.group))]
  const ordered = groups.flatMap(name => gates.filter(gate => gate.group === name))
  const covers = find('[data-tool=doors]')
  assert.equal(covers.getAttribute('aria-keyshortcuts'), 'B')
  assert.equal(covers.getAttribute('aria-label'), 'Launch covers')
  assert.equal(find('.iv-doors').getAttribute('aria-keyshortcuts'), 'O')
  click('.iv-doors')
  assert.equal(find('#iv-doors').hidden, false)
  assert.deepEqual(all('#iv-doors h3').map(h => h.textContent), groups)
  assert.deepEqual(all('#iv-doors option').map(o => o.value), ['', ...groups])
  assert.deepEqual(all('[data-gate]').map(button => button.dataset.gate), ordered.map(g => g.id))
  for (const button of all('[data-gate]')) {
    button.focus()
    button.querySelector('strong').click()
    assert.equal(document.activeElement, button)
    assert.equal(button.getAttribute('aria-pressed'), 'true')
    assert.equal(button.querySelector('.iv-state').textContent, 'Opening')
  }
  assert.deepEqual(events, ordered.map(gate => ['gate', gate.id]))
  assert.equal(find('.iv-open-count').textContent, '0 / 52 open')
  for (const gate of gates) gate.progress = 1
  update({})
  assert.equal(find('.iv-open-count').textContent, '52 / 52 open')
  click('[data-isolate=true]')
  click('[data-isolate=false]')
  assert.deepEqual(events.slice(-2), [['isolate', true], ['isolate', false]])
  assert.equal(find('#iv-doors').hidden, false)
  click('#iv-doors .iv-close')
  assert.equal(document.activeElement, find('.iv-doors'))
  covers.click()
  assert.deepEqual(events.at(-1), ['doors', true])
  assert.equal(covers.title, 'Close launch covers (B)')
})

test('Door search and group filters share keyboard navigation and clear safely without operating a door', t => {
  const gates = mockGates()
  Object.assign(gates[2], { id: 'aft/p', title: 'Captáin’s hatch' })
  const { key, find, all, events, document, window, click } = fixture(t, { gates })
  assert.equal(key('O'), false)
  const search = find('#iv-doors input')
  const select = find('#iv-doors select')
  const query = text => {
    search.value = text
    search.dispatchEvent(new window.Event('input', { bubbles: true }))
  }
  const shown = () => all('[data-gate]').filter(button => !button.hidden)
  const press = name => key(name, document.activeElement)
  assert.equal(document.activeElement.dataset.gate, 'door-0')
  press('PageDown')
  assert.equal(document.activeElement.dataset.gate, 'door-1')
  press('PageUp')
  assert.equal(document.activeElement.dataset.gate, 'door-0')
  press('ArrowUp')
  assert.equal(document.activeElement, shown().at(-1))
  press('Home')
  assert.equal(document.activeElement, shown()[0])
  press('End')
  assert.equal(document.activeElement, shown().at(-1))
  select.focus()
  select.value = 'Systems'
  select.dispatchEvent(new window.Event('change'))
  assert.equal(shown().length, 13)
  assert.deepEqual(all('#iv-doors h3').filter(h => !h.hidden).map(h => h.textContent), ['Systems'])
  search.focus()
  assert.equal(press('o'), true)
  assert.equal(press('i'), true)
  query('captains   AFT  external')
  assert.deepEqual(shown().map(row => row.dataset.gate), ['aft/p'])
  press('Enter')
  assert.equal(document.activeElement, shown()[0])
  press('Escape')
  assert.equal(document.activeElement, search)
  assert.equal(search.value, '')
  assert.equal(shown().length, 13)
  query('nothing here')
  assert.equal(find('#iv-doors .iv-empty').hidden, false)
  press('Enter')
  click('#iv-doors .iv-empty button')
  assert.equal(shown().length, gates.length)
  assert.equal(select.value, '')
  assert.equal(document.activeElement, search)
  query('port')
  press('ArrowUp')
  assert.equal(document.activeElement, shown().at(-1))
  assert.equal(all('#iv-gate-list [tabindex="0"]').length, 1)
  press('Escape')
  press('Escape')
  assert.equal(find('#iv-doors').hidden, true)
  assert.equal(document.activeElement, find('.iv-doors'))
  assert.deepEqual(events, [])
})

test('Walk shows one local action, follows changing focus and reports blocked reasons as text', t => {
  const gates = mockGates(3)
  Object.assign(gates[1], { id: 'pair"#[]', title: '<b>Inner lock</b>', group: '<i>Airlocks</i>', blocked: 'Close <outer> first' })
  const { click, events, key, find, all, update, document, canvas, window } = fixture(t,
    { id: 'bridge', mode: 'walk', gates, gateFocus: '' })
  const near = find('.iv-near')
  assert.equal(near.hidden, true)
  assert.equal(near.getAttribute('aria-keyshortcuts'), 'I')
  assert.match(find('#iv-guide').textContent, /Nearest door I/)
  assert.match(find('#iv-guide').textContent, /Doors panel O/)
  assert.match(find('#iv-guide').textContent, /Click or tap a door or its control/)
  update({ gateFocus: gates[0].id })
  assert.equal(near.hidden, false)
  assert.equal(near.querySelector('strong').textContent, 'Open Port hatch 1')
  assert.equal(key('i'), true)
  near.focus()
  near.click()
  assert.deepEqual(events, [['gate', gates[0].id]])
  assert.equal(document.activeElement, canvas)
  assert.equal(near.querySelector('strong').textContent, 'Close Port hatch 1')
  update({ gateFocus: gates[1].id })
  assert.equal(near.getAttribute('aria-disabled'), 'true')
  assert.equal(near.querySelector('.iv-reason').textContent, gates[1].blocked)
  assert.equal(near.querySelector('strong').textContent, gates[1].title)
  near.click()
  key('o')
  const selected = document.activeElement
  assert.equal(selected.dataset.gate, gates[1].id)
  assert.equal(selected.getAttribute('aria-disabled'), 'true')
  assert.equal(selected.querySelector('.iv-reason').textContent, gates[1].blocked)
  assert.equal(all('#iv-doors b, #iv-doors i, #iv-doors outer, .iv-near b, .iv-near outer').length, 0)
  selected.click()
  assert.equal(events.length, 1)
  gates[1].blocked = ''
  update({})
  assert.equal(document.activeElement, selected)
  assert.equal(selected.getAttribute('aria-disabled'), 'false')
  assert.equal(selected.querySelector('.iv-reason').hidden, true)
  selected.click()
  assert.deepEqual(events.at(-1), ['gate', gates[1].id])
  gates[1].blocked = 'Stand clear'
  update({})
  assert.equal(document.activeElement, selected)
  assert.equal(selected.querySelector('.iv-reason').textContent, 'Stand clear')
  click('#iv-doors .iv-close')
  update({ gateFocus: 'unknown' })
  assert.equal(near.hidden, true)
  near.click()
  update({ gateFocus: gates[2].id, locked: true })
  assert.equal(key('o'), true)
  assert.equal(near.tabIndex, -1)
  assert.equal(window.getComputedStyle(near).pointerEvents, 'none')
  near.click()
  assert.equal(events.length, 2)
  update({ locked: false })
  assert.equal(near.tabIndex, 0)
  near.focus()
  update({ gateFocus: '' })
  assert.equal(document.activeElement, canvas)
  update({ id: 'orbit', mode: 'orbit', gateFocus: gates[2].id })
  assert.equal(near.hidden, true)
})

test('a touch on the local button cannot operate a different door after walking past it', t => {
  const gates = mockGates(2)
  const { window, find, events, state, update } = fixture(t,
    { id: 'bridge', mode: 'walk', gates, gateFocus: gates[0].id })
  const near = find('.iv-near')
  const touch = type => near.dispatchEvent(new window.PointerEvent(type,
    { bubbles: true, pointerType: 'touch', pointerId: 2, detail: type === 'click' ? 1 : 0 }))
  touch('pointerdown')
  update({ gateFocus: gates[1].id })
  touch('pointerup')
  touch('click')
  assert.deepEqual(events, [])
  // The controls can also move before the next interface paint.
  state.gateFocus = gates[0].id
  near.click()
  assert.deepEqual(events, [])
  update({})
  touch('pointerdown')
  touch('pointerup')
  touch('click')
  assert.deepEqual(events, [['gate', gates[0].id]])
})

test('Door motion reverses in place, preserves scroll and focus and does no idle DOM writes', t => {
  const gates = mockGates()
  const gate = gates[32]
  const { key, find, state, events, update, window, root, ui, document } = fixture(t,
    { id: 'bridge', mode: 'walk', gates, gateFocus: gate.id })
  const near = find('.iv-near')
  key('o')
  const row = document.activeElement
  const list = find('#iv-gate-list')
  assert.equal(row.dataset.gate, gate.id)
  list.scrollTop = 140
  row.click()
  gate.progress = .45
  update({})
  for (const button of [row, near]) {
    assert.equal(button.getAttribute('aria-pressed'), 'true')
    assert.equal(button.getAttribute('aria-busy'), 'true')
    assert.equal(button.style.getPropertyValue('--opening'), '0.45')
  }
  assert.equal(row.querySelector('.iv-state').textContent, 'Opening')
  row.click()
  assert.equal(row.querySelector('.iv-state').textContent, 'Closing')
  assert.equal(row.getAttribute('aria-pressed'), 'false')
  assert.equal(near.getAttribute('aria-pressed'), 'false')
  assert.equal(row.style.getPropertyValue('--opening'), '0.45')
  gate.progress = 0
  update({})
  assert.equal(row.querySelector('.iv-state').textContent, 'Closed')
  assert.equal(row.getAttribute('aria-busy'), 'false')
  assert.deepEqual(events, [['gate', gate.id], ['gate', gate.id]])
  const observer = new window.MutationObserver(() => {})
  observer.observe(root, { attributes: true, subtree: true, childList: true, characterData: true })
  for (let i = 0; i < 500; i++) ui.update(state)
  assert.equal(observer.takeRecords().length, 0)
  assert.equal(list.scrollTop, 140)
  assert.equal(document.activeElement, row)
  key('o', row)
  observer.takeRecords()
  gates[0].open = true
  gates[0].progress = 1
  update({})
  assert.equal(observer.takeRecords().length, 0)
  key('o')
  assert.equal(find('.iv-open-count').textContent, '1 / 52 open')
  observer.disconnect()
})

test('Doors and Location handle absent and late data, panel changes, interruption and disposal', t => {
  const { key, find, events, ui, click, update, document, canvas, window } = fixture(t)
  assert.equal(find('.iv-location b').textContent, 'Low Earth orbit')
  update({ landed: true })
  assert.equal(find('.iv-location b').textContent, 'Landed on Caldera 09')
  key('o')
  assert.equal(document.activeElement, find('#iv-doors .iv-close'))
  assert.equal(find('#iv-doors .iv-empty').hidden, false)
  assert.equal(find('#iv-doors input').disabled, true)
  click('[data-isolate=false]')
  update({ gates: mockGates(2) })
  assert.equal(find('#iv-doors .iv-empty').hidden, true)
  assert.equal(find('#iv-doors input').disabled, false)
  const row = find('[data-gate]')
  row.focus()
  const seen = []
  window.addEventListener('keydown', event => seen.push(event.code))
  for (const code of ['KeyW', 'ArrowRight', 'KeyI']) {
    row.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, code }))
  }
  assert.deepEqual(seen, ['KeyI'])
  key('v', row)
  assert.equal(find('#iv-doors').hidden, true)
  assert.equal(find('#iv-picker').hidden, false)
  click('.iv-location')
  assert.equal(find('#iv-picker').hidden, true)
  assert.equal(find('#iv-locations').hidden, false)
  key('o', document.activeElement)
  assert.equal(find('#iv-locations').hidden, true)
  assert.equal(find('#iv-doors').hidden, false)
  update({ id: 'bridge', mode: 'walk' })
  assert.equal(find('#iv-doors').hidden, true)
  assert.equal(document.activeElement, canvas)
  key('o')
  canvas.dispatchEvent(new window.Event('pointerdown', { bubbles: true }))
  assert.equal(find('#iv-doors').hidden, true)
  key('o')
  ui.hide(true)
  assert.equal(key('o'), true)
  ui.hide(false)
  assert.equal(find('#iv-doors').hidden, true)
  key('o')
  update({ loading: true })
  assert.equal(find('#iv-doors').hidden, true)
  assert.equal(key('o'), true)
  update({ loading: false })
  const location = find('[data-environment="belt"]')
  const isolate = find('[data-isolate=true]')
  ui.dispose()
  row.click()
  location.click()
  isolate.click()
  assert.equal(key('o'), true)
  assert.deepEqual(events, [])
})

test('Location, Doors and the Walk button stay available at phone, tablet and desktop sizes', t => {
  for (const [width, height] of [[320, 320], [320, 360], [320, 480], [390, 844], [568, 320], [667, 375],
    [768, 1024], [844, 390], [960, 820], [1024, 768], [1200, 800], [1440, 900]]) {
    const { window, find, click } = fixture(t,
      { id: 'bridge', mode: 'walk', gates: mockGates(), gateFocus: 'door-0' }, presets, { width, height })
    const style = selector => window.getComputedStyle(find(selector))
    assert.equal(style('.iv-utilities').pointerEvents, 'auto')
    assert.equal(style('.iv-near').pointerEvents, 'auto')
    for (const button of ['.iv-location', '.iv-doors', '.iv-near']) {
      assert.notEqual(style(button).display, 'none', width + ' ' + button)
      assert.notEqual(style(button).pointerEvents, 'none', width + ' ' + button)
    }
    assert.equal(style('.iv-location b').display === 'block', width >= 1200)
    assert.equal(style('.iv-near').position, 'absolute')
    for (const [trigger, panel] of [['.iv-location', '#iv-locations'], ['.iv-doors', '#iv-doors']]) {
      click(trigger)
      assert.equal(style(panel).display, 'flex')
      assert.equal(style(panel).pointerEvents, 'auto')
      assert.equal(style(panel + ' .iv-scroll').overflowY, 'auto')
      assert.equal(parseFloat(style(panel + ' .iv-scroll').minHeight), 0)
      click(panel + ' .iv-close')
    }
  }
})

test('door list counts down only at a full stop and explains the occupied hold', t => {
  const gates = mockGates(3)
  const { click, find, update } = fixture(t, { gates })
  click('.iv-doors')
  const status = i => find('[data-gate="door-' + i + '"] .iv-state').textContent
  Object.assign(gates[0], { autoClose: 20, held: 0, open: true, progress: .9 })
  Object.assign(gates[2], { open: true, progress: 1 })
  update({})
  assert.equal(status(0), 'Opening')
  assert.equal(status(2), 'Open')
  gates[0].progress = 1
  for (const [held, display] of [[0,'20s'], [1.1,'19s'], [19.99,'1s'], [20,'Held']]) {
    gates[0].held = held
    if (held === 20) gates[0].blocked = 'Clear the threshold'
    update({})
    assert.equal(status(0), display)
  }
  assert.equal(find('[data-gate="door-0"] .iv-reason').textContent, 'Clear the threshold')
  Object.assign(gates[0], { open: false, progress: .89, held: 0, blocked: '' })
  update({})
  assert.equal(status(0), 'Closing')
})


test('the ladder prompt stays one compact row outside the full-height toolbar', t => {
  for (const [width,height] of [[320,568],[667,375],[768,1024],[1440,900]]) {
    const shaft={gate:'shaftP1',name:'P1'}
    const {find,window,update}=fixture(t,{id:'ladderp',mode:'walk',ladder:shaft},presets,{width,height})
    for(const locked of [true,false]){
      update({locked})
      const bar=window.getComputedStyle(find('.iv-ladder'))
      assert.equal(bar.height,'auto',width+' x '+height+' captured='+locked)
      assert.equal(bar.flexWrap||'nowrap','nowrap')
      const button=window.getComputedStyle(find('[data-climb=up]'))
      assert.ok(parseInt(button.minHeight,10)>=38)
    }
  }
})

test('ladder controls follow the current landing, accept touch and remain idle at rest', t => {
  const shaft={gate:'shaftP1',name:'P1'}
  const g={id:shaft.gate,title:'Port ladder 01',kind:'pressure',group:'Jeffries tubes',open:false,progress:0,blocked:''}
  const { find, click, events, update, window }=fixture(t,{
    id:'ladderp', mode:'walk', ladder:shaft, gates:[g], gateIndex:{[g.id]:g}
  })
  const bar=find('.iv-ladder'), up=find('[data-climb=up]'), down=find('[data-climb=down]'), door=find('[data-ladder-gate]')
  assert(!bar.hidden&&!up.hidden&&!down.hidden&&!door.hidden)
  assert.match(bar.textContent,/Ladder P1/)
  click('[data-ladder-gate]')
  assert.deepEqual(events.at(-1),['gate','shaftP1'])
  assert.match(door.textContent,/Close/)
  click('[data-climb=up]')
  assert.deepEqual(events.at(-1),['climb','upper'])
  update({climb:{shaft},ladder:null})
  assert(up.hidden&&down.hidden&&door.hidden)
  update({climb:null,ladder:shaft,tubeLevel:'upper',zone:'tube',id:'overhead'})
  assert(up.hidden&&!down.hidden&&door.hidden)
  assert.match(down.textContent,/Crew deck/)
  click('[data-climb=down]')
  assert.deepEqual(events.at(-1),['climb','deck'])
  update({climb:null,tubeLevel:'lower',id:'bilge'})
  assert(!up.hidden&&down.hidden&&door.hidden)
  const observer=new window.MutationObserver(()=>{})
  observer.observe(bar,{childList:true,attributes:true,subtree:true,characterData:true})
  for(let j=0;j<20;j++)update({})
  assert.deepEqual(observer.takeRecords().map(r=>r.attributeName),[])
  observer.disconnect()
  update({ladder:null})
  assert(bar.hidden)
})


test('Mission works by keyboard and touch and keeps shared door controls in sync', t => {
  for(const width of [320,768,1366]){
    const f=fixture(t,{},presets,{width,height:720})
    initializeGates(f.state)
    refreshGates(f.state)
    f.key('m')
    const panel=f.find('#iv-mission')
    assert.equal(panel.hidden,false)
    const status=()=>f.find('[data-capacity]').textContent
    assert.equal(status(),'72 cells · 1 survey')
    for(const bay of ['A','C']){
      const control='[data-pack="'+bay+' survey"]'
      f.click(control)
      assert.deepEqual(f.events.at(-1),['pack',[bay,'survey']])
      fitPack(f.state,bay,'survey')
      refreshGates(f.state)
      f.update({})
      assert.equal(f.find(control).getAttribute('aria-pressed'),'true')
      assert.equal(status(),bay==='A'?'36 cells · 2 survey':'0 cells · 3 survey')
      assert.equal(f.find('[data-shot="magazine"]').disabled,bay==='C')
    }
    const cycle=ids=>'[data-run="'+ids.join(' ')+'"]'
    for(const ids of [orbits,portProbes,starboardProbes,services,['quad'],['separate'],['podHatch']]){
      f.click(cycle(ids))
      assert.deepEqual(f.events.at(-1),['equipment',ids])
    }
    const guard=f.find(cycle(['guard']))
    assert(guard.disabled)
    f.state.landed=true
    refreshGates(f.state)
    f.update({})
    assert(!guard.disabled)
    assert(f.find(cycle(['separate'])).disabled)
    guard.click()
    assert.deepEqual(f.events.at(-1),['equipment',['guard']])
    f.click('[data-shot="guardlow"]')
    assert.equal(f.state.id,'guardlow')
    assert(panel.hidden)
    f.click('.iv-mission')
    assert(!panel.hidden)
    f.key('Escape')
    assert(panel.hidden)
  }
})

test('Chart links carry only the release key across changes of station', t => {
  for (const query of ['?v=947b3866ff94', '?unrelated=1', '?v=a&extra=b']) {
    const {find, update} = fixture(t, {id: 'quarters'}, presets, undefined, plan, query)
    const url = '../plans.html' + (query === '?v=947b3866ff94' ? query : '')
    assert.equal(find('[data-plan]').getAttribute('href'), url + '#quarters')
    update({id: 'stowage'})
    assert.equal(find('[data-plan]').getAttribute('href'), url + '#vehicle-bay-closed')
    update({id: 'loadingplan', cargo: false, ramp: true})
    assert.equal(find('[data-plan]').getAttribute('href'), url + '#loading?hatches=0')
  }
})
