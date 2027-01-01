import assert from 'node:assert/strict'
import test from 'node:test'
import {initApproach, paintApproach, tickApproach} from '../approach.mjs'
import {initFlight, tickFlight} from '../flight.mjs'
import {add, dist, forward, len, mul, norm, sub, unrotate} from '../math.mjs'

const dt = 1/60
const controls = (...names) => ({actions:names.map(type => ({type}))})
const near = (v, expected, tolerance=1e-6) =>
  assert.ok(Math.abs(v-expected) < tolerance, `${v} expected ${expected} ± ${tolerance}`)

// Position, outer radius and receiving-arm yaw of each surveyed destination.
const ports = {
  orbit:[[1420,120,-4760],270,-.48], jovian:[[2400,120,-4700],266,-.86],
  earth:[[0,0,-5600],220,.28], deep:[[-1010,-120,-3960],248,.44]
}
const sites = {rocky:[360,-420,-3340], moon:[-380,-440,-3880], atmosphere:[150,-340,-3200]}

function scene(place='orbit') {
  const [p,r] = ports[place] || [sites[place],64]
  const e = {id:sites[place] ? 'site' : 'station', p:p.slice(), r, v:[0,0,0]}
  const s = {
    place, target:e.id, entities:[e], view:'chase', events:[], landed:false,
    voyage:{docked:false, landedAt:'', outside:false}, power:{drive:360, propellant:800000},
    nav:{jumping:false}, damage:{drive:1}, scoop:{active:false}
  }
  initFlight(s)
  initApproach(s)
  s.flight.p = add(e.p, [0,0,e.r+240])
  return s
}

function step(s, input={}) {
  tickApproach(s, dt, input)
  // Match the sector tick immediately after the helm.
  if (!s.paused && !s.landed && !s.nav.jumping) {
    for (const e of s.entities) if (!e.dead) e.p = add(e.p, mul(e.v,dt))
  }
}

function run(s, done, pilot=() => ({}), seconds=25) {
  for (let i=0; !done() && i<seconds*60; i++) step(s, pilot())
  assert.ok(done(), 'Timed out in ' + s.approach.phase + ' · ' + s.approach.hint)
}

function finish(s) {
  const a = s.approach, f = s.flight
  assert.ok(a.active)
  let progress = a.progress, maxSpeed = 0, maxAccel = 0
  run(s, () => !a.active, () => {
    assert.ok(a.progress >= progress && a.progress <= 1)
    assert.ok(a.blend >= 0 && a.blend <= 1)
    assert.ok(f.thrust >= 0 && f.thrust <= 1)
    near(Math.hypot(...f.q), 1)
    near(f.speed, len(f.v))
    progress = a.progress
    maxSpeed = Math.max(maxSpeed, f.speed)
    maxAccel = Math.max(maxAccel, f.thrust*98.0665)
    return {}
  })
  assert.equal(a.progress, 1)
  assert.equal(a.phase, 'complete')
  near(f.thrust, 0)
  near(len(f.omega), 0)
  near(dist(f.v, s.entities[0].v), 0)
  assert.ok(maxSpeed > 10 && maxSpeed < 110, 'Peak speed ' + maxSpeed)
  assert.ok(maxAccel < 98.0665, 'Peak acceleration ' + maxAccel)
}

test('gate by actual range, speed, activity, sector and boarding state', () => {
  for (const change of [
    s => { s.flight.p[2] += 210.001 }, s => { s.flight.speed = 45 },
    s => { s.flight.v = [0,0,45] }, s => { s.nav.jumping = true },
    s => { s.scoop.active = true }, s => { s.voyage.outside = true },
    s => { s.entities[0].dead = true }, s => { s.entities = [] },
    s => { s.place = 'moon' }, s => { s.voyage.docked = true }
  ]) {
    const s = scene()
    change(s)
    const initial = structuredClone(s.flight)
    step(s, controls('dock'))
    assert.equal(s.approach.active, false)
    assert.deepEqual(s.flight, initial)
    assert.equal(s.events.at(-1).tone, 'warn')
  }
  const s = scene()
  s.flight.p[2] += 210
  s.flight.v = [0,0,-44.999]
  s.flight.speed = 44.999
  step(s, controls('dock','assist'))
  assert.ok(s.approach.active)
  finish(s)
})

test('dock in a moving station frame with the nose at each collar, then back clear', () => {
  for (const place of Object.keys(ports)) {
    const s = scene(place), e = s.entities[0], f = s.flight
    const yaw = ports[place][2], axis = [Math.sin(yaw),0,Math.cos(yaw)]
    const seal = 29*e.r/220 + 1
    f.p = add(e.p,mul(norm(e.p),-(e.r+240)))
    e.v = [1.2,-.65,.85]
    f.v = [8,-6,-12]
    f.speed = len(f.v)
    step(s, controls('dock','assist'))
    finish(s)
    assert.ok(s.voyage.docked && !s.landed)
    assert.ok(s.approach.elapsed >= 10 && s.approach.elapsed <= 20)
    near(s.approach.blend, 1)
    near(dist(forward(f.q), mul(axis,-1)), 0)
    near(dist(sub(f.p,e.p), mul(axis,44+seal)), 0)
    near(dist(add(f.p,mul(forward(f.q),44)), e.p), seal)
    for (let i=0; i<180; i++) step(s)
    near(dist(sub(f.p,e.p), mul(axis,44+seal)), 0)
    step(s, controls('undock'))
    finish(s)
    assert.ok(!s.voyage.docked && !s.landed)
    assert.ok(s.approach.elapsed >= 5 && s.approach.elapsed <= 10)
    near(s.approach.blend, 0)
    near(dist(sub(f.p,e.p), mul(axis,e.r+240)), 0)
    assert.deepEqual(s.events.filter(e => e.p).map(e => e.type), ['dock','takeoff'])
  }
})

test('flare into local +Y, land on the struts and launch only after boarding', () => {
  for (const place of ['rocky','moon','atmosphere']) {
    const s = scene(place), e = s.entities[0], f = s.flight
    f.p = add(e.p, [87,66,265])
    f.q = [.5,-.5,.5,.5]
    step(s, controls('land','assist'))
    finish(s)
    assert.ok(s.landed && !s.voyage.docked)
    assert.equal(s.voyage.landedAt, place)
    assert.ok(s.approach.elapsed >= 10 && s.approach.elapsed <= 20)
    near(dist(unrotate(f.q, sub(f.p,e.p)), [0,5,0]), 0)
    s.voyage.outside = true
    step(s, controls('launch'))
    assert.ok(s.landed && !s.approach.active)
    s.voyage.outside = false
    step(s, controls('launch'))
    finish(s)
    assert.ok(!s.landed && !s.voyage.landedAt)
    assert.ok(s.approach.elapsed >= 5 && s.approach.elapsed <= 10)
    near(dist(unrotate(f.q,sub(f.p,e.p)), [0,e.r+240,0]), 0)
  }
})

test('flight assist hands off to manual lights, off-axis thrust cannot force contact', () => {
  const s = scene(), a = s.approach
  s.flight.p[2] += 1600
  tickFlight(s, dt, controls('assist'))
  for (let i=0; i<14*60; i++) tickFlight(s, dt, {})
  near(dist(s.flight.p,s.entities[0].p), s.entities[0].r+240, .1)
  step(s, controls('dock'))
  assert.ok(a.active && !a.guided && !s.flight.assist)
  for (let i=0; i<12*60; i++) step(s, {throttle:1})
  assert.ok(a.active && !s.voyage.docked && a.phase === 'align')
  assert.ok(a.clearance > 90 && a.closing === 0 && a.hint.includes('G'))
  near(a.progress, .5)
  step(s, controls('assist'))
  finish(s)
  assert.ok(s.voyage.docked)
})

test('digital steering and timed W alone can fly both procedures', () => {
  for (const place of ['orbit','rocky','moon']) {
    const s = scene(place), a = s.approach
    step(s, controls(place === 'orbit' ? 'dock' : 'land'))
    run(s, () => !a.active, () => {
      const steer = i => {
        const p = a.offset[i] + a.drift[i]*.2
        return Math.abs(p) > .2 ? -Math.sign(p) : 0
      }
      return {yaw:steer(0), pitch:steer(1), throttle:a.lock === 1 ? 1 : 0}
    })
    assert.ok(a.progress === 1 && !a.guided)
    assert.ok(s.landed || s.voyage.docked)
  }
})

test('recover drift, hold on X, retreat on S and resume guidance without restarting', () => {
  const s = scene('moon'), a = s.approach
  step(s, controls('land','assist'))
  run(s, () => a.progress > .6)
  step(s, controls('assist'))
  for (let i=0; i<120; i++) step(s, {throttle:1, yaw:1})
  assert.ok(a.clearance > 0 && a.lock === 0 && a.active)
  for (let i=0; i<60; i++) step(s, {brake:true})
  near(a.closing, 0)
  near(Math.hypot(...a.drift), 0, .001)
  const before = a.clearance
  for (let i=0; i<60; i++) step(s, {throttle:-1})
  assert.ok(a.clearance > before && a.progress > .5)
  step(s, controls('assist'))
  const resumed = JSON.parse(JSON.stringify(s))
  run(s, () => !a.active)
  run(resumed, () => !resumed.approach.active)
  assert.ok(s.landed)
  assert.deepEqual(resumed.flight, s.flight)
  assert.equal(JSON.stringify(resumed), JSON.stringify(s))
})

test('pause is inert, a lost beacon gives back the helm without a false dock', () => {
  const s = scene()
  step(s, controls('dock','assist'))
  s.paused = true
  const before = structuredClone(s)
  step(s, controls('assist'))
  assert.deepEqual(s, before)
  s.paused = false
  s.entities[0].dead = true
  step(s)
  assert.ok(!s.approach.active && !s.voyage.docked)
  assert.equal(s.events.at(-1).tone, 'warn')
})

test('capture from behind goes around the station wheel', () => {
  const s = scene('earth'), e = s.entities[0]
  const normal = [Math.sin(.28),0,Math.cos(.28)]
  s.flight.p = add(e.p,mul(normal,-460))
  s.flight.q = [0,1,0,0]
  step(s, controls('dock','assist'))
  run(s, () => !s.approach.active, () => {
    const [x,y,z] = s.approach.relative
    if (Math.abs(z+33) < 65) assert.ok(Math.hypot(x,y) > e.r + 44)
    assert.ok(s.flight.thrust < 1, `at ${s.approach.elapsed} / ${s.approach.duration}, radius ${len(s.approach.relative)}`)
    return {}
  }, 32)
  assert.ok(s.voyage.docked)
})

// Record the instrument bounds and lettering without a renderer or a DOM.
function readout(s, width, height) {
  const stack = [], labels = [], plates = [], lights = []
  let panel
  const c = {
    x:0, y:0, k:1, globalAlpha:.7,
    save() { stack.push({...this}) },
    restore() { assert.ok(stack.length); Object.assign(this, stack.pop()) },
    translate(x,y) { this.x += x; this.y += y },
    scale(x,y) { assert.equal(x,y); this.k *= x },
    fillRect(x,y,w,h) {
      panel = {w,h}
      plates.push([this.x+x*this.k, this.y+y*this.k, this.x+(x+w)*this.k, this.y+(y+h)*this.k])
    },
    fillText(value,x,y) {
      assert.doesNotMatch(value,/NaN|Infinity|undefined/)
      const size = Number(this.font.match(/(\d+)px/)[1])
      const w = value.length*size*.62
      const l = x - w*(this.textAlign === 'left' ? 0 : this.textAlign === 'right' ? 1 : .5)
      point(l,y-size/2)
      point(l+w,y+size/2)
      labels.push(value)
    },
    arc(x,y,r) { point(x-r,y-r); point(x+r,y+r) },
    beginPath() {}, moveTo:point, lineTo:point, stroke() {},
    fill() { lights.push(this.fillStyle) }
  }
  function point(x,y) {
    assert.ok(x>=0 && x<=panel.w && y>=0 && y<=panel.h, `outside instrument: ${x},${y}`)
  }
  const before = structuredClone(s)
  paintApproach(c,width,height,s)
  assert.deepEqual(s,before)
  assert.equal(stack.length,0)
  near(c.globalAlpha,.7)
  for (const [x,y,r,b] of plates) {
    assert.ok(x>=0 && y>=148 && r<=width && b<=height-72)
    assert.ok(b<=height/2 || r<=width/2-80 || x>=width/2+80)
  }
  return {labels,lights,plates}
}

test('two illuminated instruments stay clear of orders, radio and controls', () => {
  const s = scene('rocky')
  assert.deepEqual(readout(s,1280,720).plates,[])
  step(s, controls('land'))
  for (const [w,h] of [[1920,1080],[1280,720],[800,600],[640,360],[390,844],[320,568]]) {
    const {labels,lights,plates} = readout(s,w,h)
    assert.equal(plates.length,2)
    assert.ok(labels.includes('MANUAL') && labels.includes('G  GUIDED FINISH'))
    assert.ok(labels.some(v => v.startsWith('STEER')))
    assert.ok(lights.includes('#ffc068') && lights.includes('#76e3df'))
  }
  step(s, controls('assist'))
  run(s, () => s.approach.phase === 'close')
  assert.ok(readout(s,1280,720).labels.includes('GUIDED'))
  step(s, controls('assist'))
  assert.ok(readout(s,1280,720).labels.includes('HOLD W TO DESCEND'))
  step(s, controls('assist'))
  run(s, () => s.approach.phase === 'settle')
  assert.ok(readout(s,1280,720).labels.includes('GEAR CONTACT'))
  run(s, () => !s.approach.active)
  step(s, controls('launch'))
  assert.ok(readout(s,1280,720).labels.includes('LIFTING CLEAR'))
})

test('a pilot reading only the lamps can finish with 200 ms keyboard taps', () => {
  for (const place of ['orbit','rocky']) {
    const s = scene(place)
    step(s, controls(place === 'orbit' ? 'dock' : 'land'))
    for (let i=0; s.approach.active && i<150; i++) {
      const {labels} = readout(s,1280,720)
      const steer = labels.find(text => text.startsWith('STEER'))?.slice(5) || ''
      const input = {
        yaw:Number(steer.includes('D'))-Number(steer.includes('A')),
        pitch:Number(steer.includes('↑'))-Number(steer.includes('↓')),
        throttle:Number(labels.some(text => text.startsWith('HOLD W')))
      }
      for (let j=0; j<12 && s.approach.active; j++) step(s,input)
    }
    assert.ok(s.landed || s.voyage.docked, 'Last cue: ' + s.approach.hint)
    assert.equal(s.approach.guided, false)
    assert.ok(s.approach.elapsed >= 10 && s.approach.elapsed <= 20)
  }
})

test('tight turns and late captures respect the 10 g limit on actual velocity', () => {
  for (const [place,offset,velocity] of [
    ['orbit',[0,0,720],[0,0,44]], ['orbit',[290,0,0],[0,38,-20]],
    ['orbit',[270,0,0],[0,0,-44]], ['earth',[0,0,-245],[35,0,-27]],
    ['orbit',[200,0,-200],[40,0,-19]], ['orbit',[90,0,120],[0,0,0]],
    ['moon',[0,0,514],[0,0,44]], ['moon',[0,0,90],[0,0,44]]
  ]) {
    const s = scene(place), f = s.flight, e = s.entities[0]
    f.p = add(e.p,offset)
    f.v = velocity
    f.speed = len(f.v)
    for (let i=0; i<25*60; i++) {
      const before = f.v
      step(s, i ? {} : controls(ports[place] ? 'dock' : 'land','assist'))
      assert.ok(dist(f.v,before)/dt <= 98.0665)
      assert.ok(f.speed < 280 && len(f.omega) < 1.85)
      if (!s.approach.active) break
    }
    assert.ok(s.landed || s.voyage.docked)
  }
})
