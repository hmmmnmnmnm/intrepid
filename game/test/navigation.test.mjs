import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createChart } from '../chart.mjs'
import { ITINERARY, SECTORS, courseHazard, flightHold, initNavigation, jumpStatus, tickNavigation } from '../navigation.mjs'

const jump = { type: 'jump' }
const step = (s, ...actions) => tickNavigation(s, 1 / 60, { actions })

function atGate() {
  const s = {
    mode: 'campaign', place: 'orbit', view: 'cockpit', landed: false,
    flight: { p: [0, 0, -4350], v: [0, 0, 0], speed: 0 },
    entities: [{ id: 'gate', kind: 'buoy', p: [0, 0, -5000] }],
    voyage: { docked: false, landedAt: '', outside: false },
    approach: { active: false }, scoop: { active: false },
    mission: { jumpTo: 'jovian', result: 'playing' }, stats: { jumps: 0 }, events: [],
    power: { drive: 360, diamond: 10.4, propellant: 1115140 },
    damage: { drive: 1, breach: false }
  }
  initNavigation(s)
  return s
}

test('a live exit buoy authorizes a jump on the 3D boundary without a target lock', () => {
  const s = atGate()
  assert.deepEqual(s.nav, { destination: 'jovian', jumping: false, progress: 0 })
  s.flight.p = [-250, 600, -5000]
  s.flight.speed = 44.999
  s.power.drive = 100
  s.power.propellant = 0 // The jump field replaces the torches.
  s.damage.drive = 0.5
  const before = structuredClone(s)
  assert.equal(jumpStatus(s).ok, true)
  assert.deepEqual(s, before)
  step(s, jump)
  assert.equal(s.nav.jumping, true)
  assert.deepEqual(s.power, before.power)
  assert.deepEqual(s.entities, before.entities)
})

test('the plot and a rejected jump give the same actionable reason, once per tick', () => {
  for (const [change, hint] of [
    [s => { s.landed = true }, /launch/i],
    [s => { s.place = 'berth' }, /berth/i],
    [s => { s.place = 'warp' }, /transit/i],
    [s => { s.voyage.docked = true }, /undock/i],
    [s => { s.voyage.landedAt = 'rocky' }, /surface/i],
    [s => { s.voyage.outside = true }, /board/i],
    [s => { s.approach.active = true }, /approach/i],
    [s => { s.scoop.active = true }, /collection/i],
    [s => { s.mission.result = 'lost' }, /voyage/i],
    [s => { s.view = 'walk' }, /helm/i],
    [s => { s.mission.jumpTo = '' }, /orders/i],
    [s => { s.mission.jumpTo = s.place }, /course/i],
    [s => { s.mission.jumpTo = 'unknown' }, /course/i],
    [s => { s.mission.jumpTo = ['rings'] }, /course/i],
    [s => { s.entities[0].dead = true }, /signal/i],
    [s => { s.entities[0].id = 'buoy' }, /signal/i],
    [s => { s.flight.p[1] = 1 }, /650 m/],
    [s => { s.flight.speed = 45 }, /45 m\/s/],
    [s => { s.flight.v = [0, -27, -36] }, /45 m\/s/],
    [s => { s.damage.drive = 0.49 }, /repair/i],
    [s => { s.damage.breach = true }, /breach/i],
    [s => { s.power.drive = 99 }, /100 GW/],
    [s => { s.power.diamond = 0 }, /fuel/i]
  ]) {
    const s = atGate()
    change(s)
    const initialPlace = s.place
    const status = jumpStatus(s)
    assert.equal(status.ok, false)
    assert.match(status.reason, hint)
    step(s, jump, jump)
    assert.deepEqual(s.events, [{ type: 'log', tone: 'warn', text: status.reason }])
    assert.equal(s.nav.jumping, false)
    assert.equal(s.stats.jumps, 0)
    assert.equal(s.place, initialPlace)
  }
})

test('a surface party cannot take the helm, and simultaneous local manoeuvres preclude a jump', () => {
  const s = atGate()
  s.place = 'rocky'
  s.landed = s.voyage.outside = true
  s.voyage.landedAt = 'rocky'
  s.view = 'walk'
  assert.equal(flightHold(s),'outside')
  s.voyage.outside = false
  assert.equal(flightHold(s),'walk')
  s.view = 'cockpit'
  assert.equal(flightHold(s),'landed')
  s.landed = false
  s.voyage.landedAt = ''
  assert.equal(flightHold(s),'')
  for (const type of ['land','launch','dock','undock','scoop','disembark','board','travel']) {
    step(s,jump,{type})
    assert.equal(s.nav.jumping,false,type)
  }
  s.paused = true
  assert.equal(jumpStatus(s).ok,true)
  step(s,jump)
  assert.equal(s.nav.jumping,false)
})

test('the plot flags intervening solids with hull clearance and ignores apparent overlaps at other heights', () => {
  const s = atGate()
  const [gate] = s.entities
  const wreck = { kind: 'derelict', p: [0, 0, -4800], r: 40 }
  const rock = { kind: 'rock', p: [0, 83, -4500], r: 50 }
  s.entities.push(wreck, rock,
    { kind: 'rock', p: [0, 0, -4200], r: 25 },
    { kind: 'rock', p: [0, 0, -5300], r: 50 },
    { kind: 'cache', p: [0, 0, -4400], r: 20 })
  assert.equal(courseHazard(s,gate), rock)
  rock.p[1]++
  assert.equal(courseHazard(s,gate), wreck)
  assert.equal(courseHazard(s,wreck), undefined)
  wreck.dead = true
  assert.equal(courseHazard(s,gate), undefined)
})

test('sandbox transfers belong to core and an old destination cannot authorize a jump', () => {
  const s = atGate()
  s.mode = 'sandbox'
  s.mission.jumpTo = ''
  const before = structuredClone(s)
  step(s, { type: 'travel', place: 'moon' })
  assert.deepEqual(s, before)
  step(s, jump)
  assert.equal(s.place, 'orbit')
  assert.equal(s.nav.jumping, false)
  assert.equal(s.events[0].tone, 'warn')
  assert.match(s.events[0].text, /choose a sector/i)
})

test('a sandbox gate accepts a free return course but cannot override campaign orders', () => {
  const s = atGate()
  s.mode = 'sandbox'
  s.mission.jumpTo = ''
  for (const place of ['berth','warp','orbit','unknown','constructor']) {
    assert.equal(jumpStatus(s,place).ok,false)
    step(s,{type:'jump',place})
    assert.equal(s.nav.jumping,false)
  }
  for (const place of ['earth','orbit','jovian','moon','jovian','orbit']) {
    assert.equal(jumpStatus(s,place).ok,true)
    step(s,{type:'jump',place})
    assert.equal(s.nav.destination,place)
    for (let i=1;i<360;i++) step(s)
    assert.equal(s.place,place)
  }
  assert.equal(s.stats.jumps,6)
  s.mode = 'campaign'
  step(s,{type:'jump',place:'earth'})
  assert.equal(s.nav.jumping,false)
  s.mission.jumpTo = 'jovian'
  step(s,{type:'jump',place:'earth'})
  assert.equal(s.nav.destination,'jovian')
})

test('the five survey legs take 360 ticks each with a locked course across saves and repeated commands', () => {
  assert.deepEqual(ITINERARY.map(id => SECTORS[id]),['Caldera','Pelagos','Vesper','Nacre','Rings','Earth'])
  let s = atGate()
  for (const [leg, to] of ['jovian','rocky','moon','rings','earth'].entries()) {
    const from = s.place
    s.mission.jumpTo = to
    step(s, { type: 'travel', place: 'moon' })
    assert.equal(s.place, from)
    assert.equal(s.nav.destination, to)
    assert.equal(s.nav.jumping, false)
    step(s, jump, jump)
    assert.equal(jumpStatus(s).ok, false)
    assert.equal(s.events.filter(e => e.type === 'jump').length, 1)
    assert.equal(s.events.filter(e => e.type === 'arrival').length, 0)
    assert.deepEqual(s.events[0].p, s.flight.p)
    assert.notEqual(s.events[0].p, s.flight.p)
    s.events = []
    s.mission.jumpTo = 'belt'
    for (let tick = 2; tick < 360; tick++) {
      step(s, jump)
      assert.equal(s.place, from)
      assert.equal(s.nav.jumping, true)
      assert.ok(Math.abs(s.nav.progress - tick / 360) < 1e-9)
      if (tick === 180) s = JSON.parse(JSON.stringify(s))
    }
    assert.deepEqual(s.events, [])
    step(s, jump)
    assert.equal(s.place, to)
    assert.equal(s.stats.jumps, leg + 1)
    assert.equal(s.landed, false)
    assert.equal(s.nav.jumping, false)
    assert.equal(s.nav.progress, 0)
    assert.equal(s.events.filter(e => e.type === 'arrival').length, 1)
    s.events = []
    step(s)
    assert.deepEqual(s.events, [])
  }
})

// The standalone simulation suite has no DOM dependency. Also exercise the
// actual chart and dispatch contract wherever the test DOM is available.
const require = createRequire(new URL('../../viewer/package.json',import.meta.url))
let dom
try { dom = require.resolve('happy-dom') } catch (e) {
  if (e.code !== 'MODULE_NOT_FOUND') throw e
}
const chartTest = (name,fn) => test(name, { skip: !dom && 'Needs happy-dom on NODE_PATH' }, fn)

function contact(id,kind,p,r = 50,name = id) {
  return { id, kind, name, p, r, v:[0,0,0], dead:false }
}

function openChart(t, mode = 'campaign') {
  const { Window } = require(dom)
  const win = new Window({ settings:{ disableErrorCapturing:true } })
  const root = win.document.createElement('div')
  win.document.body.append(root)
  const actions = []
  const chart = createChart(root, action => actions.push(action))
  t.after(() => { chart.dispose(); win.close() })
  const s = atGate()
  Object.assign(s,{ mode, time:12, paused:true, target:'gate' })
  Object.assign(s.flight,{ q:[0,0,0,1], assist:false })
  s.entities = [
    contact('gate','beacon',[0,0,-5000],96,'Exit buoy'),
    contact('station','station',[0,160,-7000],140,'Caldera Exchange')
  ]
  s.mission.targetId = 'gate'
  if (mode === 'sandbox') s.mission.jumpTo = ''
  const get = query => root.querySelector(query)
  const ui = key => get(`[data-ui="${key}"]`)
  const cmd = key => get(`[data-cmd="${key}"]`)
  const body = key => get(`[data-world="${key}"]`)
  const row = key => get(`button[data-contact="${key}"]`)
  const refresh = () => chart.update(s)
  const before = structuredClone(s)
  refresh()
  assert.deepEqual(s,before)
  return { s, win, root, chart, ui, cmd, body, row, refresh, sent:() => actions.splice(0) }
}

chartTest('six stops track the current and next sectors without granting clearance to a preview', t => {
  const { s, ui, cmd, body, refresh, sent } = openChart(t)
  s.place = 'berth'
  s.landed = true
  s.entities = []
  s.mission.jumpTo = ''
  refresh()
  assert.equal(body('orbit').dataset.state,'here')
  assert.equal(body('jovian').dataset.state,'next')
  assert.equal(ui('stops').children.length,6)
  assert.equal(ui('atlas').hidden,false)
  assert.equal(ui('travel').hidden,true)
  body('moon').click()
  assert.match(ui('description').textContent,/outpost/i)
  assert.equal(s.mission.jumpTo,'')
  assert.deepEqual(sent(),[])
  cmd('depart').click()
  assert.deepEqual(sent(),[{type:'takeoff'},{type:'close'}])
  s.landed = false
  s.entities = [contact('gate','beacon',[0,0,-5000],96)]
  for (const [i,place] of ITINERARY.entries()) {
    s.place = place
    s.mission.jumpTo = ITINERARY[i+1] || ''
    refresh()
    assert.equal(body(place).getAttribute('aria-current'),'location')
    assert.equal(ui('stops').querySelectorAll('[data-state="done"]').length,i)
    assert.equal(ui('orbits').querySelectorAll('[data-leg="done"]').length,i)
    assert.equal(ui('orbits').querySelectorAll('[data-leg="next"]').length,i < 5 ? 1 : 0)
    assert.equal(cmd('depart').disabled,i === 5)
    if (i < 5) {
      assert.equal(body(ITINERARY[i+1]).dataset.state,'next')
      body('earth').click()
      cmd('depart').click()
      assert.deepEqual(sent(),[{type:'jump'},{type:'close'}])
    }
  }
})

chartTest('local contacts stay selectable across scales and preserve assist toggle semantics', t => {
  const { s, win, ui, cmd, row, refresh, sent } = openChart(t)
  s.entities.push(contact('rock','rock',[1200,0,-1600]))
  s.entities.push({ ...contact('gone','buoy',[0,0,0]), dead:true })
  refresh()
  assert.equal(ui('feed').children.length,3)
  assert.equal(row('gone'),null)
  row('station').click()
  assert.equal(ui('local').hidden,false)
  assert.equal(ui('height').textContent,'+160 m')
  assert.equal(ui('name').textContent,'Caldera Exchange')
  assert.deepEqual(sent(),[])
  const initial = ui('scope').innerHTML
  cmd('in').click()
  assert.notEqual(ui('scope').innerHTML,initial)
  cmd('all').click()
  assert.equal(ui('scope').innerHTML,initial)
  cmd('assist').click()
  assert.deepEqual(sent(),[{type:'select',id:'station'},{type:'assist'},{type:'close'}])
  s.flight.assist = true
  refresh()
  ui('scope').querySelector('[data-contact="rock"]').dispatchEvent(new win.MouseEvent('click',{bubbles:true}))
  assert.equal(cmd('select').textContent,'Redirect assist')
  cmd('select').click()
  assert.deepEqual(sent(),[{type:'select',id:'rock'},{type:'close'}])
  refresh()
  cmd('assist').click()
  assert.deepEqual(sent(),[{type:'assist'},{type:'close'}])
  cmd('voyage').click()
  cmd('order').click()
  assert.equal(ui('name').textContent,'Exit buoy')
  assert.equal(cmd('course').getAttribute('aria-pressed'),'true')
})

chartTest('approach, scoop, surface walk and transit cannot issue helm or transfer orders', t => {
  const { s, cmd, body, refresh, sent } = openChart(t,'sandbox')
  body('rocky').click()
  s.scoop.active = true
  cmd('travel').click() // A hold arrived after the last chart update.
  assert.deepEqual(sent(),[])
  for (const kind of ['dock','undock','land','launch','scoop','outside','transit']) {
    s.approach = { kind, active:['dock','undock','land','launch'].includes(kind), progress:.4 }
    s.scoop.active = kind === 'scoop'
    s.voyage.outside = s.landed = kind === 'outside'
    s.view = s.voyage.outside ? 'walk' : 'cockpit'
    s.nav.jumping = kind === 'transit'
    refresh()
    body('moon').click()
    for (const key of ['travel','select','assist','depart','secondary']) {
      assert.equal(cmd(key).disabled,true,`${kind} must block ${key}`)
      cmd(key).click()
    }
    assert.deepEqual(sent(),[])
  }
})

chartTest('docked and landed ships offer different exits and never bypass the surface lift', t => {
  const { s, ui, cmd, refresh, sent } = openChart(t)
  s.voyage.docked = true
  refresh()
  assert.match(ui('leg').textContent,/Caldera Exchange/)
  assert.equal(cmd('assist').disabled,true)
  assert.ok(cmd('secondary').classList.contains('dc-priority'))
  cmd('secondary').click()
  assert.deepEqual(sent(),[{type:'panel',id:'market'}])
  s.trade = { cell:true }
  refresh()
  assert.ok(cmd('depart').classList.contains('dc-priority'))
  cmd('depart').click()
  assert.deepEqual(sent(),[{type:'undock'},{type:'close'}])
  s.voyage.docked = false
  s.landed = true
  s.place = s.voyage.landedAt = 'rocky'
  refresh()
  assert.equal(ui('place').textContent,'Vesper')
  assert.ok(cmd('secondary').classList.contains('dc-priority'))
  cmd('secondary').click()
  assert.deepEqual(sent(),[{type:'disembark'},{type:'close'}])
  s.view = 'walk'
  s.voyage.outside = true
  cmd('depart').click()
  assert.deepEqual(sent(),[])
  assert.match(ui('leg').textContent,/On foot/)
  s.voyage.outside = false
  refresh()
  cmd('depart').click()
  assert.deepEqual(sent(),[{type:'view',view:'cockpit'},{type:'close'}])
  s.view = 'cockpit'
  s.evidence = { vesper:true }
  refresh()
  assert.ok(cmd('depart').classList.contains('dc-priority'))
  cmd('depart').click()
  assert.deepEqual(sent(),[{type:'launch'},{type:'close'}])
})

chartTest('station, site and stream actions respect true range and ship speed at the limit', t => {
  const { s, cmd, refresh, sent } = openChart(t)
  for (const [sector,id,order,clearance] of [
    ['orbit','station','dock',450], ['rocky','site','land',450], ['moon','site','land',450], ['jovian','stream','scoop',600]
  ]) {
    s.place = sector
    s.target = s.mission.targetId = id
    s.mission.jumpTo = ''
    s.entities = [contact(id,'beacon',[0,0,0],180)]
    s.flight.p = [0,1,180+clearance]
    s.flight.speed = 44.999
    refresh()
    assert.equal(cmd('select').disabled,true)
    s.flight.p[1] = 0
    s.flight.speed = 45
    refresh()
    assert.equal(cmd('select').disabled,true)
    s.flight.speed = 44.999
    refresh()
    assert.equal(cmd('select').disabled,false)
    cmd('select').click()
    assert.deepEqual(sent(),[{type:order},{type:'close'}])
  }
})

chartTest('sandbox discovery, free returns, gate selection and chart disposal', t => {
  const { s, win, root, chart, ui, cmd, body, refresh, sent } = openChart(t,'sandbox')
  assert.equal(ui('stops').children.length,9)
  for (const to of ['deep','belt','atmosphere','jovian','orbit','jovian']) {
    assert.equal(ui('sector').querySelector(`[value="${s.place}"]`).disabled,true)
    assert.equal(cmd('travel').disabled,true)
    body(to).click()
    assert.equal(ui('sector').value,to)
    cmd('travel').click()
    assert.deepEqual(sent(),[{type:'travel',place:to},{type:'close'}])
    s.place = to
    refresh()
    assert.equal(body(to).dataset.state,'here')
    assert.equal(ui('sector').value,'')
    assert.equal(ui('stops').querySelectorAll('[data-state=done]').length,0)
  }
  ui('sector').value = 'orbit'
  ui('sector').dispatchEvent(new win.Event('change'))
  assert.equal(body('orbit').dataset.state,'next')
  assert.equal(cmd('depart').disabled,false)
  cmd('depart').click()
  assert.deepEqual(sent(),[{type:'jump',place:'orbit'},{type:'close'}])
  const close = cmd('close')
  chart.dispose()
  assert.equal(root.childElementCount,0)
  close.click()
  assert.deepEqual(sent(),[])
})

chartTest('at a fixed simulation time the map responds to fresh evidence, new orders and resizes', t => {
  const {s,ui,cmd,body,refresh} = openChart(t)
  body('rocky').click()
  assert.doesNotMatch(ui('description').textContent,/logged/)
  s.evidence = {vesper:true}
  refresh()
  assert.match(ui('description').textContent,/logged/)
  s.nav.jumping = true
  s.nav.progress = .5
  refresh()
  assert.equal(cmd('depart').disabled,true)
  assert.match(ui('reason').textContent,/3\.0 s/)
  assert.match(ui('next').textContent,/Inbound · Pelagos/)
  s.nav.jumping = false
  for (const mode of ['campaign','sandbox']) {
    s.mode = mode
    for (const [width,height] of [[866,469],[500,340],[352,220],[310,175]]) {
      const sky = ui('sky'), orbits = ui('orbits'), stops = ui('stops')
      Object.defineProperty(sky,'clientWidth',{ configurable:true, value:width })
      Object.defineProperty(sky,'clientHeight',{ configurable:true, value:height })
      refresh()
      assert.equal(orbits.getAttribute('viewBox'),`0 0 ${width} ${height}`)
      assert.doesNotMatch(orbits.innerHTML,/NaN|undefined|Infinity/)
      assert.equal(stops.children.length,mode === 'campaign' ? 6 : 9)
      for (const button of stops.children) {
        const x = parseFloat(button.style.left)
        const top = parseFloat(button.style.top)
        const diameter = parseFloat(button.style.minWidth)
        const label = top + parseFloat(button.style.paddingTop)
        assert.ok(x-diameter/2 >= 0 && x+diameter/2 <= width)
        assert.ok(top >= 0 && label+15 <= height)
      }
    }
  }
})

chartTest('panning over a marker never steers the ship and a contact preview cannot mask a new helm target', t => {
  const {s,ui,cmd,win,refresh,sent} = openChart(t)
  const scope = ui('scope')
  const pointer = (element,type,x,y) => element.dispatchEvent(new win.PointerEvent(type,
    { bubbles:true, pointerId:1, button:0, clientX:x, clientY:y }))
  cmd('local').click()
  const first = scope.innerHTML
  pointer(scope.querySelector('[data-contact="station"]'),'pointerdown',200,200)
  pointer(scope,'pointermove',245,210)
  pointer(scope,'pointerup',245,210)
  assert.notEqual(scope.innerHTML,first)
  assert.equal(ui('name').textContent,'Exit buoy')
  cmd('all').click()
  assert.equal(scope.innerHTML,first)
  pointer(scope.querySelector('[data-contact="station"]'),'pointerdown',200,200)
  pointer(scope,'pointerup',200,200)
  assert.equal(ui('name').textContent,'Caldera Exchange')
  assert.deepEqual(sent(),[])
  s.entities.push(contact('buoy','buoy',[500,450,-4000],30,'Survey marker'))
  s.target = 'buoy'
  refresh()
  assert.equal(ui('name').textContent,'Survey marker')
})
