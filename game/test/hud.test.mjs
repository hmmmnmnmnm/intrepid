import test from 'node:test'
import assert from 'node:assert/strict'
import { paintHUD } from '../hud.mjs'

const near = (a, b) => Math.abs(a - b) < 1e-6
const amber = '#ffc068', cyan = '#76e3df', coral = '#ff8277'
const viewports = [
  [1280, 720], [1920, 1080], [1024, 576], [960, 540], [854, 480], [812, 375],
  [667, 375], [640, 360], [568, 320], [390, 844], [320, 480],
]

// Record paths in CSS pixels. No canvas package, Three, DOM or game shell.
function canvas() {
  const stack = [], labels = [], paths = [], arcs = [], clips = [], fills = []
  let path = []
  function point(x, y) {
    const { ox, oy, scaleX, rotation } = c
    const a = scaleX * Math.cos(rotation), b = scaleX * Math.sin(rotation)
    const p = [ox + a * x - b * y, oy + b * x + a * y]
    assert.ok(p.every(Number.isFinite), 'non-finite canvas position')
    return p
  }
  const c = {
    ox: 0, oy: 0, scaleX: 1, rotation: 0, globalAlpha: .4, font: 'original',
    save() { stack.push({ ...this }) },
    restore() { assert.ok(stack.length); Object.assign(this, stack.pop()) },
    scale(x, y) { assert.equal(x, y); this.scaleX *= x },
    translate(x, y) { [this.ox, this.oy] = point(x, y) },
    rotate(angle) { this.rotation += angle },
    setLineDash(dash) { this.dash = dash },
    beginPath() { path = [] },
    moveTo(x, y) { path.push(point(x, y)) },
    lineTo(x, y) { path.push(point(x, y)) },
    bezierCurveTo(a, b, d, e, x, y) { path.push(point(a, b), point(d, e), point(x, y)) },
    arc(x, y, r, a, b) {
      assert.ok(r > 0 && Number.isFinite(b - a))
      arcs.push({ center: point(x, y), r, sweep: b - a })
    },
    rect(x, y, w, h) { path.push([...point(x, y), ...point(x + w, y + h)]) },
    clip(rule) { clips.push({ rule, rects: path }) },
    roundRect(x, y, w, h) { this.rect(x, y, w, h) },
    fillRect(x, y, w, h) {
      point(x + w, y + h)
      fills.push({ point: point(x, y), w, h, color: this.fillStyle })
    },
    stroke() { paths.push({ color: this.strokeStyle, points: path, dash: this.dash }) },
    fill() {},
    strokeText() {},
    measureText(s) {
      const size = Number(this.font.match(/(\d+)px/)[1])
      const width = s.length * size * (this.font.includes('Deck') ? .53 : .61)
      return { width, size }
    },
    fillText(value, x, y) {
      assert.doesNotMatch(value, /NaN|Infinity|undefined/)
      const { size, width } = this.measureText(value)
      const left = x - width * (this.textAlign === 'right' ? 1 : this.textAlign === 'center' ? .5 : 0)
      labels.push({ value, point: point(x, y), color: this.fillStyle,
        bounds: [...point(left, y - size / 2), ...point(left + width, y + size / 2)] })
    },
  }
  return { c, labels, paths, clips, arcs, fills, stack }
}

function fixture() {
  const e = {
    id: 'relay', kind: 'buoy', name: 'Relay 09', r: 8, p: [-200, 100, -1000], v: [0, 0, 0],
    dead: false, scanned: false, hostile: false,
  }
  const m = { id: e.id, x: 520, y: 300, visible: true, behind: false, angle: -2.678,
    range: 1024.7, closing: -3.9, selected: true, objective: true }
  const s = {
    mode: 'campaign', view: 'chase', landed: false, entities: [e], target: e.id,
    voyage: { docked: false, outside: false, landedAt: '' },
    trade: { credits: 265, cell: false, cargo: { filters: 0, helium: 0, seeds: 0, optics: 0, tea: 0 }, contract: null },
    approach: { active: false }, scoop: { active: false },
    flight: { p: [0, 0, 0], v: [20, 0, 0], q: [0, 0, 0, 1], speed: 20, thrust: .42, assist: true },
    nav: { jumping: false, progress: 0, destination: 'rings' },
    damage: { hull: 92, shield: 17, breach: false, bot: false, repair: 0 },
    combat: { lock: 0, heat: .24, missiles: 67, bolts: [], incoming: [] },
    power: { weapons: 200, propellant: 802900.8 }, survey: { active: [], progress: 0, probes: 5, hint: '' },
  }
  return { s, e, m, markers: [m] }
}

function select(f, id, name, kind, r) {
  f.s.target = f.m.id = f.e.id = id
  Object.assign(f.e, { kind, name, r })
}

function paint({ s, markers }, w = 1280, h = 720) {
  const out = canvas()
  paintHUD(out.c, w, h, s, markers)
  assert.equal(out.stack.length, 0)
  assert.equal(out.c.scaleX, 1)
  assert.equal(out.c.globalAlpha, .4)
  assert.equal(out.c.font, 'original')
  out.text = out.labels.map(a => a.value)
  return out
}

function allows(clips, x, y) {
  return clips.every(({ rects, rule }) => {
    const n = rects.filter(([l, t, r, b]) => x >= l && x < r && y >= t && y < b).length
    return rule === 'evenodd' ? n % 2 : n
  })
}

test('survey flight shows navigation and fuel without changing state or exposing combat instrumentation', () => {
  const f = fixture()
  f.s.survey.progress = .37
  const before = structuredClone(f)
  const { text, labels, arcs } = paint(f)
  assert.deepEqual(f, before)
  for (const value of ['ASSIST', '20.0', '42%', '92%', 'FUEL', '72%', 'PROBES', '5 ready',
    'RELAY 09', '1.02 km', 'OPENING', '3.9 m/s', 'SCANNING', '37%']) assert.ok(text.includes(value), value)
  for (const value of ['SHIELD', '17%', 'HEAT', '24%', 'MISSILES', '67', 'LOCK']) assert.ok(!text.includes(value))
  assert.ok(!labels.some(t => t.color === coral))
  assert.ok(arcs.some(a => near(a.sweep, .37 * 2 * Math.PI)))
  f.s.flight.speed = 60
  const ticks = paint(f).labels.filter(t => t.point[0] < 200)
  assert.ok(ticks.some(t => t.value === '50' && t.point[1] > 360))
  assert.ok(ticks.some(t => t.value === '100' && t.point[1] < 360))
})

test('the optional skirmish arms and stows the sight and magazine as threats change', () => {
  const f = fixture()
  f.s.mode = 'sandbox'
  f.s.power.weapons = 0
  f.s.combat.overheated = true
  f.s.combat.lock = 1
  const drone = { ...f.e, id: 'watcher', kind: 'drone', hostile: true, dead: true }
  f.s.entities.push(drone)
  function armed(expected) {
    const { text, paths } = paint(f)
    for (const value of ['SHIELD', 'HEAT', '24%', 'MISSILES', '67', 'WEAPONS OFF']) {
      assert.equal(text.includes(value), expected, value)
    }
    // The unarmed datum is on the left. No gun wings over the windshield.
    const sight = paths.some(p => p.points.some(([x, y]) => x === 640 && y === 359))
    assert.equal(sight, expected)
  }
  armed(false)
  drone.dead = false
  armed(true)
  drone.dead = true
  const bolt = { p: [400, 0, 0], v: [-80, 0, 0], enemy: true, ttl: 5, kind: 'round' }
  f.s.combat.bolts.push(bolt)
  armed(true)
  bolt.p[1] = 34 // clears the 33 m ship
  armed(false)
  bolt.p[1] = 0
  bolt.enemy = false
  armed(false)
  f.s.combat.incoming.push({ from: [200, 0, 0] })
  armed(true)
  f.s.combat.incoming.length = 0
  armed(false)
})

test('tracks relative radial speed without a projection and honours survey status', () => {
  const f = fixture()
  f.markers = []
  f.s.flight.p = [100, 0, -600]
  f.e.p = [404, 0, -600]
  f.e.v = [12, 9, 0]
  f.s.survey.hint = 'Align with target'
  const { text } = paint(f)
  for (const value of ['304 m', 'CLOSING', '8.0 m/s', f.s.survey.hint]) assert.ok(text.includes(value))
  f.s.survey.active.push({ target: f.e.id })
  assert.ok(paint(f).text.includes('PROBE EN ROUTE'))
  f.e.scanned = true
  assert.ok(paint(f).text.includes('SCANNED'))
  f.e.dead = true
  assert.ok(!paint(f).text.includes('RANGE'))
})

test('gate and pod limits use ship speed independently of range rate', () => {
  const f = fixture()
  select(f, 'gate', 'Jump beacon', 'beacon', 96)
  f.s.survey.hint = 'F scan within 1.5 km · B probe'
  f.s.mission = { jumpTo: 'jovian' }
  Object.assign(f.m, { range: 620, closing: 2 })
  f.s.flight.speed = 45
  const gate = paint(f)
  assert.ok(gate.text.includes('PELAGOS'))
  assert.ok(gate.labels.some(t => t.value === '≤650 m' && t.color === cyan))
  assert.ok(gate.labels.some(t => t.value === '<45 m/s' && t.color === amber))
  f.s.mission.jumpTo = ''
  assert.ok(paint(f).text.includes('UNSET'))
  select(f, 'pod', 'Escape pod', 'pod', 11)
  f.m.range = 400
  f.s.flight.speed = 24.9
  const pod = paint(f)
  assert.ok(pod.labels.some(t => t.value === '<400 m' && t.color === amber))
  assert.ok(pod.labels.some(t => t.value === '<25 m/s' && t.color === cyan))
  f.m.range = 399.99
  assert.ok(paint(f).text.includes('399.9 m'))
  f.s.mission.phase = 'wreck'
  assert.ok(!paint(f).text.includes('RESCUE'))
  f.s.mission.phase = 'pod'
  assert.ok(paint(f).text.includes('RESCUE'))
  f.s.survey.progress = .999
  assert.ok(paint(f).text.includes('99%'))
})

test('a collision between flight ticks updates the speed tape and all approach limits together', () => {
  const f = fixture()
  f.s.flight.speed = 20
  f.s.flight.v = [0, -27, 36]
  Object.assign(f.m, { range: 385, closing: 0 })
  for (const id of ['station', 'site', 'stream', 'gate']) {
    select(f, id, id, 'buoy', 150)
    const { text, labels } = paint(f)
    assert.ok(text.includes('45.0') && !text.includes('20.0'))
    assert.ok(labels.some(t => t.value === '<45 m/s' && t.color === amber))
  }
})

test('dock, landing and collection limits include body radii with strict speed gates', () => {
  for (const [id, name, kind, radius, limit, task] of [
    ['station', 'Caldera Exchange', 'station', 270, 720, 'DOCK'],
    ['station', 'Pelagos Anchorage', 'station', 266, 716, 'DOCK'],
    ['station', 'Meridian Station', 'station', 220, 670, 'DOCK'],
    ['site', 'Nacre lunar station', 'buoy', 64, 514, 'LAND'],
    ['site', 'Vesper field site', 'buoy', 64, 514, 'LAND'],
    ['stream', 'Pelagos stream', 'buoy', 190, 790, 'SCOOP'],
    ['stream', 'Wide stream', 'buoy', 430, 1030, 'SCOOP'],
  ]) {
    const f = fixture()
    select(f, id, name, kind, radius)
    Object.assign(f.s.survey, { target: id, hint: 'Hold F to scan · B probe', canScan: true })
    f.s.flight.speed = 44.99
    Object.assign(f.m, { range: limit, closing: -51 })
    const exact = paint(f)
    assert.ok(exact.text.includes(task) && exact.text.includes(name.toUpperCase()))
    assert.ok(exact.text.includes('44.9') && !exact.text.some(t => /SCAN|probe/.test(t)))
    assert.ok(exact.labels.some(t => t.value === '≤' + limit + ' m' && t.color === cyan))
    assert.ok(exact.labels.some(t => t.value === '<45 m/s' && t.color === cyan))
    f.m.range += .01
    f.s.flight.speed = 45
    f.e.scanned = true
    f.s.survey.progress = 1
    const outside = paint(f)
    assert.ok(outside.labels.some(t => t.value === '≤' + limit + ' m' && t.color === amber))
    assert.ok(outside.labels.some(t => t.value === '<45 m/s' && t.color === amber))
    assert.ok(!outside.text.includes('SCANNED'))
    assert.ok(outside.text.includes((limit + .1).toFixed(1) + ' m'))
  }
})

test('station, stream and surface have distinct chart marks and contextual stores', () => {
  const f = fixture()
  select(f, 'station', 'Pelagos Anchorage', 'station', 190)
  f.s.trade.cell = true
  const station = paint(f)
  assert.ok(station.text.includes('BALANCE') && station.text.includes('265 cr'))
  assert.equal(station.paths.filter(p => p.color === amber && p.points.length === 7).length, 2)
  select(f, 'stream', 'Collection stream', 'buoy', 120)
  const stream = paint(f)
  assert.ok(stream.text.includes('TANK SPACE') && stream.text.includes('312.2 t'))
  assert.equal(stream.paths.filter(p => p.color === amber && p.points.length === 12).length, 2)
  f.s.scoop.complete = true
  assert.ok(paint(f).text.includes('COMPLETE'))
  select(f, 'site', 'Vesper', 'station', 105)
  const site = paint(f)
  assert.equal(site.arcs.filter(a => a.r === 13).length, 2)
  assert.ok(!site.text.includes('BALANCE') && !site.text.includes('TANK SPACE'))
})

test('cargo and sealed freight share eight slots, with the reward only at the delivery port', () => {
  const f = fixture()
  f.s.damage.hull = 100
  f.s.place = 'jovian'
  select(f, 'station', 'Pelagos Anchorage', 'station', 266)
  const { trade } = f.s
  trade.cell = true
  trade.credits = 0
  const empty = paint(f)
  assert.ok(!empty.text.includes('HOLD') && empty.text.includes('0 cr'))
  Object.assign(trade.cargo, { filters: 1, tea: 3 })
  trade.contract = { from: 'orbit', to: 'jovian', name: 'Skimmer pump heads', qty: 2, reward: 180 }
  const loaded = paint(f)
  for (const value of ['HOLD', '6/8 TEU', 'ON DELIVERY', '+180 cr']) assert.ok(loaded.text.includes(value))
  const slots = loaded.fills.filter(r => r.w === 10 && r.h === 6)
  assert.equal(slots.length, 8)
  assert.equal(slots.filter(r => r.color === cyan).length, 4)
  assert.equal(slots.filter(r => r.color === amber).length, 2)
  assert.ok(slots[4].point[0] - slots[3].point[0] > slots[1].point[0] - slots[0].point[0])
  f.s.place = 'deep'
  const otherPort = paint(f)
  assert.ok(!otherPort.text.includes('ON DELIVERY') && otherPort.text.includes('BALANCE'))
  f.s.damage.hull = 63
  const damage = paint(f).text
  assert.ok(damage.includes('63%') && !damage.includes('HOLD'))
  f.s.damage.hull = 100
  f.s.entities.push({ ...f.e, id: 'drone', hostile: true })
  assert.ok(!paint(f).text.includes('HOLD'))
})

test('voyage arrival projections retain the actual landmark symbols around the readout and log', () => {
  // Rounded CSS projections of the initial 1280x720 chase view.
  const f = fixture()
  f.s.flight.assist = false
  select(f, 'station', 'Pelagos Anchorage', 'station', 266)
  Object.assign(f.m, { x: 1027, y: 287, angle: -.187, range: 5278.7 })
  const station = paint(f)
  assert.ok(station.paths.some(p => p.color === amber && p.points.length === 7 &&
    p.points.every(([x, y]) => Math.abs(x - 1027) < 10 && y < 287)))
  select(f, 'stream', 'Pelagos stream', 'buoy', 190)
  Object.assign(f.m, { x: 690, y: 336, range: 3490 })
  const stream = paint(f)
  assert.ok(stream.paths.some(p => p.color === amber && p.points.length === 12 &&
    p.points.every(([x, y]) => Math.abs(x - 690) < 10 && y < 336)))
  for (const [name, x, y, range] of [['Vesper field site', 720, 402, 3385], ['Nacre lunar station', 567, 392, 3923]]) {
    select(f, 'site', name, 'buoy', 64)
    Object.assign(f.m, { x, y, range, angle: Math.atan2(y - 360, x - 640) })
    const site = paint(f)
    const flag = site.arcs.find(a => a.r === 13 && Math.abs(a.center[0] - x) < 40)
    assert.ok(flag && near(flag.center[1], y + 15), name)
    assert.ok(allows(site.clips, flag.center[0], y))
  }
})

test('remote progress wins over an idle hint and cannot leak into the next objective', () => {
  const f = fixture()
  Object.assign(f.s.survey, { progress: .48, target: 'relay', active: [
    { id: 'D4', target: 'relay', phase: 'scanning', progress: .48, p: [-198, 140, -1100] },
  ] })
  const scanning = paint(f)
  assert.ok(scanning.text.includes('D4 SCANNING') && scanning.text.includes('48%'))
  f.s.survey.progress = 0
  f.s.survey.active[0].phase = 'launch'
  assert.ok(paint(f).text.includes('D4 LAUNCHING'))
  f.s.survey.active[0].phase = 'outbound'
  assert.ok(paint(f).text.includes('D4 OUTBOUND  108 m'))
  f.s.survey.progress = .48
  select(f, 'station', 'Meridian Station', 'station', 215)
  const next = paint(f)
  assert.ok(next.text.includes('DOCK') && !next.text.includes('48%'))
  f.s.survey.active.push({ id: 'D6', target: 'station', phase: 'return' })
  assert.ok(paint(f).text.includes('DOCK'))
})

test('compass, pitch rungs and right bank follow the ship-to-world quaternion', () => {
  const f = fixture()
  const q = t => Math.sin(t * Math.PI / 360)
  assert.ok(paint(f).text.includes('000°'))
  f.s.flight.q = [0, -q(90), 0, q(90)]
  assert.ok(paint(f).text.includes('090°'))
  f.s.flight.q = [q(10), 0, 0, q(170)]
  assert.ok(paint(f).labels.some(t => t.value === '+10°' && t.point[0] < 210))
  Object.assign(f.e, { kind: 'drone', hostile: true })
  assert.ok(paint(f).labels.some(t => t.value === '+10' && near(t.point[1], 361)))
  f.s.flight.q = [0, 0, -q(45), q(135)]
  const level = paint(f).labels.find(t => t.value === '0' && t.point[0] > 640)
  assert.ok(level.point[1] < 360)
  f.s.flight.q = [q(90), 0, 0, q(90)]
  assert.ok(paint(f).text.includes('+90'))
  assert.ok(!paint(f).text.some(t => t.endsWith('°')))
})

test('lead subtracts own motion, honours projected intercepts and distinguishes lock from scan', () => {
  const f = fixture()
  Object.assign(f.e, { kind: 'drone', hostile: true, v: [120, 30, 0] })
  Object.assign(f.s.combat, { lock: .6, heat: .95, missiles: 0 })
  const { arcs, text, paths, labels } = paint(f)
  assert.ok(text.includes('LOCK') && text.includes('60%') && text.includes('1 s'))
  assert.ok(!text.includes('SCANNING'))
  assert.ok(labels.some(t => t.value === '0' && t.color === coral))
  assert.ok(paths.some(p => p.dash.length && p.color === cyan))
  assert.deepEqual(arcs.find(a => a.r === 6).center, [580, 282])
  f.e.v = [...f.s.flight.v]
  assert.ok(!paint(f).text.includes('1 s'))
  f.s.combat.lock = 1
  f.m.lead = { x: 490, y: 270 }
  const exact = paint(f)
  assert.deepEqual(exact.arcs.find(a => a.r === 6).center, [490, 270])
  assert.ok(exact.text.includes('LOCKED') && !exact.text.includes('1 s'))
  f.m.lead.behind = true
  assert.ok(!paint(f).arcs.some(a => a.r === 6))
})

test('warns for inbound shots in the moving ship frame, excludes misses and expired rounds', () => {
  const f = fixture()
  const bolt = { enemy: true, kind: 'round', p: [300, 0, 0], v: [-180, 0, 0], ttl: 2 }
  f.s.combat.bolts = [bolt]
  assert.ok(paint(f).text.includes('INCOMING'))
  for (const change of [{ enemy: false }, { ttl: 0 }, { ttl: 1 }, { v: [100, 0, 0] },
    { v: [20, 0, 0] }, { p: [300, 80, 0] }]) {
    f.s.combat.bolts = [{ ...bolt, ...change }]
    assert.ok(!paint(f).text.includes('INCOMING'))
  }
  f.s.combat.bolts = [{ ...bolt, kind: 'missile', p: [0, 0, 600], v: [20, 0, -400] }]
  assert.ok(paint(f).text.includes('MISSILE  AFT'))
  f.s.combat.bolts = []
  f.s.combat.incoming = [{ from: [0, 0, -1000], to: [0, 0, 0], damage: 1 }]
  assert.ok(paint(f).text.includes('INCOMING'))
})

test('offscreen and rear chevrons use screen bearings and avoid the target readout and log', () => {
  const f = fixture()
  f.s.flight.assist = false
  Object.assign(f.m, { visible: false, behind: true, x: Infinity, y: NaN })
  const missed = []
  for (const [w, h] of viewports) {
    for (let degrees = 0; degrees < 360; degrees += 15) {
      const angle = f.m.angle = degrees * Math.PI / 180
      const { paths, clips } = paint(f, w, h)
      const arrows = paths.filter(p => p.color === amber && p.points.length === 3)
      if (arrows.length !== 2) {
        missed.push([w, degrees])
        continue
      }
      const [[a, b], [x, y], [u, v]] = arrows[0].points
      const dx = x - (a + u) / 2, dy = y - (b + v) / 2, len = Math.hypot(dx, dy)
      assert.ok(near(dx / len, Math.cos(angle)) && near(dy / len, Math.sin(angle)))
      assert.ok(arrows.every(p => p.points.every(([x, y]) => allows(clips, x, y))))
      if (w === 1280 && angle === 0) assert.ok(x > 640 && x < 1018)
    }
  }
  assert.deepEqual(missed, [])
})

test('a contact just under the sight brackets the message area at its actual elevation', () => {
  const f = fixture()
  f.s.flight.assist = false
  Object.assign(f.m, { x: 640, y: 372, angle: Math.PI / 2 })
  const { paths } = paint(f)
  const tips = paths.filter(p => p.color === amber && p.points.length === 3).map(p => p.points[1])
  assert.ok(tips.some(([x, y]) => x < 560 && near(y, 372)))
  assert.ok(tips.some(([x, y]) => x > 720 && near(y, 372)))
  f.m.y = 360
  f.s.survey.progress = 1
  assert.ok(paint(f).arcs.some(a => near(a.sweep, Math.PI)))
})

test('an obscured fix straight ahead gives an alignment cue in the narrow readout', () => {
  const f = fixture()
  f.s.flight.assist = false
  Object.assign(f.m, { x: 284, y: 160, angle: 0 })
  const { labels, paths } = paint(f, 568, 320)
  const [x, y] = labels.find(t => t.value === 'RELAY 09').point
  const marks = paths.filter(p => p.color === amber && p.points.length === 3)
  assert.equal(marks.length, 2)
  const [left, right] = marks.map(p => p.points)
  assert.ok(left[0][0] < left[1][0] && right[0][0] > right[1][0])
  assert.ok(left[1][0] < right[1][0] && right[0][0] < x)
  assert.ok(near(left[1][1], y) && near(right[1][1], y))
})

test('a selected fix wins crowded projections, with no false bearing for an overlapping drone', () => {
  const f = fixture()
  const drone = { ...f.e, id: 'drone', kind: 'drone', hostile: true }
  const other = { ...f.m, id: drone.id, selected: false, objective: false }
  f.s.entities.unshift(drone)
  f.markers.unshift(other)
  const { paths: crowded, arcs } = paint(f)
  assert.equal(arcs.filter(a => a.center[0] === f.m.x && a.center[1] === f.m.y).length, 2)
  assert.ok(!crowded.some(p => p.color === coral))
  other.x = 820
  assert.ok(paint(f).paths.some(p => p.color === coral))
  other.visible = false
  other.angle = Math.PI
  assert.ok(paint(f).paths.some(p => p.color === coral && p.points[1][0] < 640))
  drone.dead = true
  assert.ok(!paint(f).paths.some(p => p.color === coral))
})

test('leaves repair announcements to the shell and bounds long target text', () => {
  const f = fixture()
  Object.assign(f.s.damage, { breach: true, bot: true, repair: .32 })
  f.s.power.weapons = 0
  f.e.name = 'Outer Caldera long-range communications and survey array'
  f.s.survey.hint = 'Align the ship with the selected contact before initiating a scan'
  const { text } = paint(f)
  assert.ok(text.includes('HULL') && !text.includes('REPAIR  32%') && !text.includes('WEAPONS OFF'))
  const truncated = text.filter(t => t.endsWith('…'))
  assert.equal(truncated.length, 2)
  assert.ok(truncated.every(t => t.length * 7 <= 198))
})

test('shell reservations stay in CSS pixels across display scales, including overlapping corners', () => {
  const f = fixture()
  f.s.combat.incoming.push({ from: [0, 0, -100] })
  for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 576], [667, 375], [390, 844], [320, 480]]) {
    const { clips, labels } = paint(f, w, h)
    assert.ok(!allows(clips, Math.min(399, w - 1), 147) && !allows(clips, w - 1, 64))
    assert.ok(!allows(clips, w / 2 + 79, h / 2 + 1) && !allows(clips, 2, h - 71))
    assert.ok(!allows(clips, w / 2 + Math.min(w * .21, 270), h - 129))
    assert.ok(allows(clips, w / 2 - 81, h / 2 + 1) && allows(clips, 2, h - 73))
    for (const name of ['RANGE', 'THRUST', 'INCOMING', 'RELAY 09']) {
      const { point } = labels.find(t => t.value === name)
      assert.ok(allows(clips, ...point), name + ' clipped at ' + w + '×' + h)
    }
  }
})

test('quiet navigation labels stay clear of orders, crew transmissions and one another', () => {
  const f = fixture()
  select(f, 'station', 'Pelagos Anchorage', 'station', 220)
  f.s.damage.hull = 100
  f.s.place = 'jovian'
  f.s.trade.contract = { to: 'jovian', qty: 2, reward: 180 }
  f.s.flight.speed = 44.9
  f.m.closing = 0
  const issues = []
  for (const [w, h] of viewports) {
    const { labels, clips } = paint(f, w, h)
    for (const [i, { value, bounds: [x, y, r, b] }] of labels.entries()) {
      if (!allows(clips, x, y) || !allows(clips, r, b)) issues.push([w, value, 'clipped'])
      for (const other of labels.slice(0, i)) {
        const [ox, oy, or, ob] = other.bounds
        if (x < or && r > ox && y < ob && b > oy) issues.push([w, value, other.value])
      }
    }
  }
  assert.deepEqual(issues, [])
})

test('close stations keep a visible bearing as the projection moves across the lower edge of orders', () => {
  const f = fixture()
  select(f, 'station', 'Caldera Exchange', 'station', 220)
  f.s.flight.assist = false
  const missed = []
  for (const [w, h] of viewports) {
    for (let dy = -36; dy <= 30; dy += 2) {
      Object.assign(f.m, { x: w / 2, y: h / 2 + dy, angle: Math.sign(dy) * Math.PI / 2, range: 460 })
      const { paths, clips } = paint(f, w, h)
      // A second hexagon marks the station on the windshield. In the
      // smallest gap a chevron can take the place of the readout key.
      const cues = paths.filter(p => p.color === amber && p.points.every(([x, y]) => allows(clips, x, y)))
      if (!cues.some(p => p.points.length === 3) && cues.filter(p => p.points.length === 7).length < 2) {
        missed.push([w, dy])
      }
    }
  }
  assert.deepEqual(missed, [])
})

test('berth, jump, walk and sector changes never retain a previous combat picture', () => {
  const f = fixture()
  f.e.hostile = true
  f.s.combat.lock = 1
  assert.ok(paint(f).text.includes('LOCKED'))
  f.s.landed = true
  const berthed = paint(f)
  assert.deepEqual(berthed.text, [])
  f.s.landed = false
  Object.assign(f.s.nav, { jumping: true, progress: .48 })
  const transit = paint(f)
  assert.ok(transit.text.includes('RINGS') && transit.text.includes('48%') && transit.text.includes('INERTIAL'))
  assert.ok(!transit.text.includes('RANGE') && !transit.text.includes('ASSIST'))
  f.s.nav.jumping = false
  for (const [part, flag] of [['voyage', 'docked'], ['voyage', 'outside'], ['approach', 'active'], ['scoop', 'active']]) {
    f.s[part][flag] = true
    assert.deepEqual(paint(f).paths, [])
    f.s[part][flag] = false
  }
  f.s.entities = []
  assert.ok(!paint(f).text.includes('RELAY 09'))
  f.s.view = 'walk'
  assert.deepEqual(paint(f).paths, [])
})
