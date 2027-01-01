import {add, byId, clamp, dist, len, mul, norm, rotate, sub, unrotate} from './math.mjs'

// Match the fixed terminals in draw-world. Only the machinery rotates.
const portYaw = {orbit:-.48, jovian:-.86, earth:.28, deep:.44}
const surfaces = ['rocky', 'moon', 'atmosphere']
const actions = ['dock', 'undock', 'land', 'launch']
// The middle pair of lights is the hold point, clear of the cloud transition.
const HANDOFF = .5, CONTACT = .94
const TRIM_TIME = .21
const smooth = t => t*t*(3 - 2*t)
const unit = t => clamp(t, 0, 1)
const mix = (a,b,t) => a + (b-a)*t
const normalise = q => {
  const n = Math.hypot(...q)
  return q.map(x => x/n)
}

function product([x,y,z,w], [a,b,c,d]) {
  return [w*a+x*d+y*c-z*b, w*b+y*d+z*a-x*c, w*c+z*d+x*b-y*a, w*d-x*a-y*b-z*c]
}

// Establish a tangent plane at the site. Carry the pilot's heading through
// the flare, with local +Y pointing away from the ground and -Z forward.
function level(q, radial) {
  if (!len(radial)) return q.slice()
  const [x,y,z] = unrotate(q, norm(radial))
  const tilt = y < -.99999999 ? [1,0,0,0] : normalise([z,0,-x,1+y])
  return normalise(product(q, tilt))
}

// Both directors read right, up, out. On a pad the upper lamp means forward.
function local(a, v) {
  const [x,y,z] = unrotate(a.frame, v)
  return a.surface ? [x,-z,y] : [x,y,z]
}

function world(a, [x,y,z]) {
  return rotate(a.frame, a.surface ? [x,z,-y] : [x,y,z])
}

export function initApproach(s) {
  s.approach = {
    active:false, kind:'', phase:'idle', hint:'', guided:false, surface:false, outbound:false,
    progress:0, blend:0,
    clearance:0, closing:0, offset:[0,0], drift:[0,0], tolerance:0, lock:0
  }
}

function warn(s, text) {
  s.approach.hint = text
  s.events.push({type:'log', tone:'warn', text})
}

function begin(s, kind) {
  const f = s.flight, a = s.approach
  const surface = kind === 'land' || kind === 'launch'
  const outbound = kind === 'launch' || kind === 'undock'
  if (s.voyage.outside || s.view === 'walk') return warn(s, 'Return to the helm first.')
  if (s.scoop?.active || s.nav?.jumping) return warn(s, 'Finish the current manoeuvre first.')
  if (surface ? !surfaces.includes(s.place) : !Object.hasOwn(portYaw,s.place)) {
    return warn(s, 'No approach lights here.')
  }
  if (outbound) {
    if (surface ? !s.landed : !s.voyage.docked) return warn(s, 'Intrepid is already clear.')
  } else if (s.landed || s.voyage.docked) return warn(s, 'Intrepid is already secured.')
  const e = byId(s, surface ? 'site' : 'station')
  if (!e || e.dead) return warn(s, 'Approach beacon unavailable.')
  const radial = sub(f.p, e.p)
  if (!outbound) {
    if (len(radial) > e.r + 450) return warn(s, 'Close to within ' + Math.round(e.r+450) + ' m of the beacon.')
    if (Math.max(f.speed, len(f.v)) >= 45) return warn(s, 'Brake below 45 m/s to enter the approach.')
  }

  const yaw = (portYaw[s.place] ?? 0)/2
  const frame = surface ? (outbound ? f.q.slice() : level(f.q, radial)) : [0,Math.sin(yaw),0,Math.cos(yaw)]
  // Interpolate the shorter arc even if the save used the opposite quaternion sign.
  if (frame.reduce((sum,n,i) => sum+n*f.q[i], 0) < 0) frame.forEach((n,i) => { frame[i] = -n })
  Object.assign(a, {
    active:true, kind, surface, outbound, id:e.id, place:s.place, frame, startQ:f.q.slice(),
    phase:outbound ? 'depart' : 'capture', guided:outbound, progress:0, elapsed:0, lock:0,
    // 44 m of ship ahead of the origin, 1 m of seal, 29 m to the lock face
    // at the 220 m reference port. On struts the origin is 5 m above ground.
    contact:surface ? 5 : 44 + 29*e.r/220 + 1, closing:0, tolerance:4, settle:null
  })
  a.start = local(a, radial)
  a.relative = a.start.slice()
  a.velocity = local(a, sub(f.v, e.v))
  a.clearance = surface ? Math.max(0,a.start[2]-a.contact) : dist(a.start, [0,0,a.contact])
  f.assist = false
  if (outbound) {
    a.offset = a.start.slice(0,2)
    a.drift = [0,0]
    a.exit = e.r + 240
    a.duration = clamp(5.35 + dist(a.start, [0,0,a.exit])/150, 6, 9)
    if (surface) {
      s.landed = false
      s.voyage.landedAt = ''
    } else s.voyage.docked = false
    return
  }

  // A dogleg before the near lights gives the pilot room to trim the last
  // few metres. During capture the scope predicts the handoff at those lights.
  const side = surface ? (s.place === 'moon' ? 1 : -1) : Math.sign(a.start[0]) || 1
  a.offset = [side*5.8, surface ? 3.4 : -3.4]
  a.drift = a.velocity.slice(0,2).map(v => clamp(v*.1, -1.6, 1.6))
  const r = len(a.start)
  a.leg = clamp((r-a.contact)*.38, 50, surface ? 110 : 126)
  a.duration = captureTime(a,e)
}

// Arc around the rim on an oblique approach, clear of the station's habitat.
function corridor(a, e, t) {
  const u = smooth(t), [x,y,z] = a.start
  const lateral = Math.hypot(x,y)
  const angle = Math.atan2(lateral,z) * (1-u)
  const r = mix(len(a.start), a.contact+a.leg, u)
  // Soften the clearance envelope near the rim. A hard radius floor would
  // change velocity instantly as the route crossed it.
  const margin = e.r + 60 - r
  const bypass = (margin + Math.hypot(margin,40))/2
  const radius = r + 4*u*(1-u) * Math.sin(angle)**2 * bypass
  const across = radius * Math.sin(angle)
  return [
    (lateral > 1e-8 ? x/lateral : 1)*across + a.offset[0]*u,
    (lateral > 1e-8 ? y/lateral : 0)*across + a.offset[1]*u,
    radius * Math.cos(angle)
  ]
}

// Pace the transfer once at entry. A short route with a tight turn can
// need more time than a longer straight run. In normalised time the path
// acceleration scales as 1/T² and the initial drift correction as 1/T.
function captureTime(a, e) {
  const n = 32, limit = 78, speed = len(a.velocity)
  let p = a.start, last, distance = 0, duration = 3.8
  for (let i=1; i<=n; i++) {
    const next = corridor(a,e,i/n), step = sub(next,p)
    distance += len(step)
    if (last) {
      const t = (i-1)/n
      const bend = dist(step,last)*n*n
      const drift = 6*speed*(1-t)*Math.abs(1-2*t)
      duration = Math.max(duration, (drift + Math.sqrt(drift*drift + 4*limit*bend))/(2*limit))
    }
    p = next
    last = step
  }
  return Math.max(duration, 3.1 + distance/92)
}

function trim(a, dt, input) {
  const room = unit(a.clearance/a.leg)
  a.tolerance = .65 + 3.35*room
  const speed = 1.65 + 3.65*room
  const stick = [(input.yaw || 0)+(input.strafe || 0), (input.pitch || 0)+(input.lift || 0)]
  const damping = 1 - Math.exp(-dt/(input.brake ? .11 : TRIM_TIME))
  const boundary = 2.5*a.tolerance + 2
  for (let i=0; i<2; i++) {
    // Vesper's low crosswind falls away in ground effect. There is no wind
    // on Nacre or inside the station's fixed reception arms.
    const wind = i === 0 && a.surface && a.place !== 'moon' ? .38*room*Math.sin(a.elapsed*1.1) : 0
    const aim = a.guided ? -2.25*a.offset[i] : stick[i]*speed + wind
    const limited = clamp(aim, -boundary-a.offset[i], boundary-a.offset[i])
    const demand = input.brake ? 0 : clamp(limited, -speed, speed)
    a.drift[i] = mix(a.drift[i], demand, damping)
    a.offset[i] += a.drift[i]*dt
  }
  const aligned = Math.hypot(...a.offset) <= a.tolerance
  const steady = Math.hypot(...a.drift) <= .38 + .4*a.tolerance
  a.lock = aligned && steady ? unit(a.lock + dt/.32) : 0
}

function close(a, dt, input) {
  // A speed governor keeps enough stopping distance even if the pilot
  // drops out of the shrinking light corridor with the throttle held.
  const throttle = a.guided ? 1 : clamp(input.throttle || 0, -1, 1)
  const go = !input.brake && a.lock === 1 && throttle > 0
  const back = !input.brake && throttle < 0 && a.clearance < a.leg-.01
  const brake = a.surface ? 8.5 : 10
  const margin = brake*.55
  const safe = Math.sqrt(2*brake*a.clearance + margin*margin) - margin
  const demand = go ? Math.min(safe, (a.surface ? 22 : 28)*throttle)
    : back ? -Math.min(9, 2*(a.leg-a.clearance)) : 0
  const step = (go ? 13 : 23)*dt
  a.closing += clamp(demand-a.closing, -step, step)
  a.clearance = clamp(a.clearance - a.closing*dt, 0, a.leg)
  a.progress = mix(HANDOFF, CONTACT, 1-a.clearance/a.leg)
  a.phase = go ? 'close' : back ? 'back' : a.lock < 1 ? 'align' : 'hold'
  if (go && a.clearance <= .22 && a.closing < .5) {
    a.phase = 'settle'
    a.settle = {time:0, start:[...a.offset,a.clearance], velocity:[...a.drift,-a.closing]}
  }
  return [...a.offset, a.contact+a.clearance]
}

function settle(a, dt) {
  // Compress the last few centimetres on the struts or the docking collar.
  const m = a.settle
  m.time += dt
  const t = unit(m.time/.85), u = smooth(t)
  const v = add(mul(m.start, 1-u), mul(m.velocity, .85*t*(1-t)**2))
  a.drift = v.slice(0,2).map((x,i) => (x-a.offset[i])/dt)
  a.offset = v.slice(0,2)
  a.closing = (a.clearance-v[2])/dt
  a.clearance = v[2]
  a.progress = mix(CONTACT, 1, u)
  return [v[0],v[1],a.contact+v[2]]
}

function pose(s, e, relative, q, dt) {
  const a = s.approach, f = s.flight
  const v = add(e.v, world(a, mul(sub(relative, a.relative), 1/dt)))
  const [x,y,z,w] = f.q
  const turn = product([-x,-y,-z,w], q)
  f.omega = mul(turn, 2/dt)
  f.thrust = unit(dist(v,f.v)/(dt*98.0665))
  f.v = v
  f.speed = len(v)
  f.q = q
  // Sector advances this contact once immediately after the helm tick.
  f.p = add(add(e.p, mul(e.v,dt)), world(a, relative))
  a.relative = relative
}

function finish(s, e) {
  const a = s.approach, f = s.flight
  a.active = false
  a.phase = 'complete'
  a.closing = 0
  a.drift = [0,0]
  f.omega = [0,0,0]
  f.v = e.v.slice()
  f.speed = len(f.v)
  f.thrust = 0
  if (a.kind === 'dock') s.voyage.docked = true
  if (a.kind === 'land') {
    s.landed = true
    s.voyage.landedAt = s.place
    // The sector freezes on the touchdown tick.
    f.p = add(e.p, world(a, a.relative))
  }
  a.hint = a.outbound ? 'Clear of the approach lights. You have the helm.'
    : a.surface ? 'Weight on all struts. Surface access ready.' : 'Hard dock. Pressure seal confirmed.'
  s.events.push({type:a.outbound ? 'takeoff' : 'dock', p:f.p.slice()},
    {type:'log', tone:'good', text:a.hint})
}

function instruction(a) {
  if (a.outbound) return a.surface ? 'Lifting clear of the pad.' : 'Backing clear of the docking arms.'
  if (a.phase === 'settle') return a.surface ? 'Settling on the struts.' : 'Drawing the collar tight.'
  if (a.guided) return 'Guidance active. G returns control to the helm.'
  if (a.phase === 'back') return 'Backing out to the outer lights.'
  if (a.lock < 1) return 'Centre the diamond with A/D and ↑/↓. X brakes. G guides.'
  if (a.phase === 'capture') return 'Drift matched. Stand by for the inner lights.'
  return a.surface ? 'Hold W to descend. X holds altitude.' : 'Hold W to close. X holds position.'
}

export function tickApproach(s, dt, input = {}) {
  if (s.paused || !(dt > 0)) return
  const a = s.approach
  if (!a.active) {
    const command = input.actions?.find(item => actions.includes(item?.type))
    if (command) begin(s, command.type)
    if (!a.active) {
      // A moored ship must follow the collar while the crew are trading.
      if (s.voyage.docked && a.kind === 'dock' && a.place === s.place) {
        const e = byId(s,a.id)
        if (e && !e.dead) pose(s, e, a.relative, a.frame.slice(), dt)
      }
      return
    }
  }
  const e = byId(s, a.id)
  if (a.place !== s.place || !e || e.dead || s.nav?.jumping || s.scoop?.active) {
    Object.assign(a, {active:false, guided:false, phase:'idle', progress:0, blend:0})
    s.flight.thrust = 0
    return warn(s, 'Approach signal lost. Manual flight restored.')
  }
  if (s.voyage.outside || s.view === 'walk') return

  a.elapsed += dt
  const t = unit(a.elapsed/a.duration)
  let relative, q = a.frame.slice()
  if (a.outbound) {
    a.progress = unit(t*t*t*(10 + t*(6*t-15)))
    relative = a.start.map((v,i) => mix(v, i === 2 ? a.exit : 0, a.progress))
    const clearance = dist(relative, [0,0,a.contact])
    a.closing = (a.clearance-clearance)/dt
    a.clearance = clearance
    a.offset = relative.slice(0,2)
  } else if (a.phase === 'settle') {
    relative = settle(a, dt)
  } else {
    if (input.actions?.some(item => item?.type === 'assist')) a.guided = !a.guided
    if (input.brake || input.throttle < 0) a.guided = false
    trim(a, dt, input)
    if (a.phase === 'capture') {
      // This tangent preserves the incoming velocity and dies away at handoff.
      relative = add(corridor(a,e,t), mul(a.velocity, a.duration*t*(1-t)**3))
      const clearance = a.surface ? Math.max(0,relative[2]-a.contact)
        : dist(relative, [a.offset[0]*smooth(t), a.offset[1]*smooth(t), a.contact])
      a.closing = (a.clearance-clearance)/dt
      a.clearance = clearance
      a.progress = HANDOFF*smooth(t)
      if (t === 1) {
        a.phase = a.lock === 1 ? 'hold' : 'align'
        a.closing = 0
      }
    } else relative = close(a, dt, input)
  }
  if (t < 1) q = normalise(q.map((value,i) => mix(a.startQ[i], value, smooth(t))))
  pose(s, e, relative, q, dt)
  a.blend = smooth(unit(((a.outbound ? 1-a.progress : a.progress) - .05)/.9))
  a.hint = instruction(a)
  if (a.progress >= 1) finish(s, e)
}

// Two instruments flank the actual ship and its destination. The left scope
// is a view down the approach axis. The right ladder is the run of lights
// from the handoff to contact, with the pilot's current position on the rails.
const CYAN = '#76e3df', AMBER = '#ffc068', IVORY = '#f3eedc'
const DIM = '#9bb7bf', RULE = '#355462', GLASS = 'rgba(4,16,29,.87)'
const MONO = 'ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace'
const TAU = Math.PI*2

function label(c, text, x, y, size, colour, align='center') {
  c.fillStyle = colour
  c.font = '600 ' + size + 'px ' + MONO
  c.textAlign = align
  c.fillText(text, x, y)
}

function stroke(c, colour, width, x, y, ...points) {
  c.beginPath()
  c.moveTo(x,y)
  for (let i=0; i<points.length; i+=2) c.lineTo(points[i],points[i+1])
  c.strokeStyle = colour
  c.lineWidth = width
  c.stroke()
}

function ring(c, x, y, r, colour, width=1, fraction=1) {
  c.beginPath()
  c.arc(x,y,r,-TAU/4,TAU*(fraction-.25))
  c.strokeStyle = colour
  c.lineWidth = width
  c.stroke()
}

function lamp(c, x, y, colour, r) {
  c.fillStyle = colour
  c.globalAlpha = .14
  c.beginPath()
  c.arc(x,y,r*2.6,0,TAU)
  c.fill()
  c.globalAlpha = 1
  c.beginPath()
  c.arc(x,y,r,0,TAU)
  c.fill()
}

function bezel(c, w, h, title, value, colour) {
  c.fillStyle = GLASS
  c.fillRect(0,0,w,h)
  stroke(c,RULE,1, 0,0, w,0, w,h, 0,h, 0,0)
  stroke(c,colour,2, 0,11, 0,0, 34,0)
  stroke(c,DIM,1, w-13,h, w,h, w,h-13)
  label(c,title,13,16,12,IVORY,'left')
  label(c,value,w-13,16,12,colour,'right')
  stroke(c,RULE,1, 12,29, w-12,29)
}

function steeringKeys(a) {
  if (a.guided || a.lock === 1 || a.phase === 'back') return []
  const [x,y] = a.offset.map((n,i) => n+TRIM_TIME*a.drift[i])
  // Cue the centre of the gate, not its outer edge. A well-timed release
  // here can carry through the inner lights without another correction.
  const aim = Math.min(.95, a.tolerance)
  if (Math.hypot(x,y) <= aim) return []
  const keys = []
  if (Math.abs(x) > aim*.55) keys.push(x > 0 ? 'A' : 'D')
  if (Math.abs(y) > aim*.55) keys.push(y > 0 ? '↓' : '↑')
  return keys
}

function advice(a, keys) {
  if (a.outbound) return a.surface ? 'LIFTING CLEAR' : 'BACKING CLEAR'
  if (a.phase === 'settle') return a.surface ? 'GEAR CONTACT' : 'SOFT CAPTURE'
  if (a.phase === 'back') return 'BACKING OUT'
  if (a.guided) return a.phase === 'capture' ? 'MATCHING DRIFT' : 'ON GUIDANCE'
  if (a.lock < 1) return keys.length ? 'STEER  ' + keys.join(' + ') : 'LET DRIFT SETTLE'
  if (a.phase === 'capture') return 'LIGHTS ALIGNED'
  return a.surface ? 'HOLD W TO DESCEND' : 'HOLD W TO CLOSE'
}

function director(c, a, w, h, small, keys) {
  const auto = a.guided || a.phase === 'settle'
  const colour = a.lock === 1 || a.outbound ? CYAN : AMBER
  bezel(c,w,h,'01 / DRIFT',auto ? 'GUIDED' : 'MANUAL',auto ? CYAN : AMBER)
  const x = w/2, y = small ? 82 : 127, r = small ? 32 : 72
  const gate = r*.35, drift = Math.hypot(...a.drift)
  ring(c,x,y,r,RULE)
  for (let i=0; i<24; i++) {
    const p = i*TAU/24, dx = Math.cos(p), dy = Math.sin(p)
    const tick = i%3 === 0 ? 6 : 2
    stroke(c,i%3 === 0 ? DIM : RULE,1, x+dx*r,y+dy*r,x+dx*(r-tick),y+dy*(r-tick))
  }
  function keycap(key, x, y) {
    const lit = keys.includes(key)
    if (lit) ring(c,x,y,8.5,AMBER,1.5)
    label(c,key,x,y,14,lit ? AMBER : DIM)
  }
  for (const s of [-1,1]) {
    stroke(c,RULE,1, x+s*gate,y, x+s*(r-10),y)
    stroke(c,RULE,1, x,y+s*gate, x,y+s*(r-10))
    keycap(s < 0 ? 'A' : 'D',x+s*(r+17),y)
    keycap(s < 0 ? '↑' : '↓',x,y+s*(r+11))
  }
  ring(c,x,y,gate,CYAN,1)
  if (a.lock) ring(c,x,y,gate+3,CYAN,2.5,a.lock)
  for (const dx of [-1,1]) for (const dy of [-1,1]) {
    lamp(c,x+dx*gate*.707,y+dy*gate*.707,colour,small ? 1.4 : 2.1)
  }
  // The hollow dot coasts to the release point of the lateral jets. A short
  // tap can be released when the dot enters the ring, before the ship does.
  function project(t) {
    const dx = a.offset[0]+t*a.drift[0], dy = -a.offset[1]-t*a.drift[1]
    const scale = Math.min(gate/a.tolerance, (r-7)/Math.max(.001,Math.hypot(dx,dy)))
    return [x+dx*scale,y+dy*scale]
  }
  const [u,v] = project(0), [px,py] = project(TRIM_TIME)
  if (drift > .12) {
    stroke(c,IVORY,1.4, u,v,px,py)
    ring(c,px,py,3,IVORY,1.5)
  }
  const d = small ? 4 : 6
  stroke(c,AMBER,2, u,v-d, u+d,v, u,v+d, u-d,v, u,v-d)
  stroke(c,AMBER,2, u-d*2.1,v, u-d,v)
  stroke(c,AMBER,2, u+d,v, u+d*2.1,v)
  if (!small) {
    const metres = n => (Math.abs(n) < .05 ? '0.0' : n.toFixed(1))+' m'
    label(c,'SIDE  ' + metres(a.offset[0]),14,232,12,IVORY,'left')
    label(c,(a.surface ? 'FORE  ' : 'UP  ') + metres(a.offset[1]),w-14,232,12,IVORY,'right')
    stroke(c,RULE,1, 13,246, w-13,246)
    label(c,a.surface ? 'A/D SIDE   ↑/↓ FORE/AFT' : 'A/D SIDE   ↑/↓ UP/DOWN',x,289,13,DIM)
  }
  label(c,drift.toFixed(1)+' m/s',13,h-(small ? 14 : 42),13,colour,'left')
  label(c,'±'+a.tolerance.toFixed(1)+' m',w-13,h-(small ? 14 : 42),13,CYAN,'right')
}

function ladder(c, a, w, h, small, keys) {
  const title = {land:'DESCENT',dock:'DOCK',launch:'LIFTOFF',undock:'RELEASE'}[a.kind]
  const ready = a.guided || a.lock === 1 || a.phase === 'settle'
  const colour = ready ? CYAN : AMBER
  const percent = Math.min(99, Math.floor(a.progress*100))
  bezel(c,w,h,'02 / '+title, percent+'%', colour)
  const value = a.clearance.toFixed(a.clearance < 10 ? 1 : 0)+' m'
  const rate = Math.abs(a.closing).toFixed(1)+' m/s'
  if (!small) {
    label(c,a.surface ? 'HEIGHT' : 'CLEARANCE',14,48,11,DIM,'left')
    label(c,a.outbound || a.closing < -.01 ? 'OPENING' : 'CLOSING',w-14,48,11,DIM,'right')
  }
  label(c,value,13,small ? 44 : 70,small ? 14 : 21,IVORY,'left')
  label(c,rate,w-13,small ? 44 : 70,small ? 13 : 17,colour,'right')

  const x = w/2, top = small ? 62 : 95, depth = small ? 33 : 104
  const width = w*.32, pos = a.outbound ? 1-a.progress : a.progress
  const span = u => width*(1-.64*u)
  const row = u => top + depth*(1-u)
  for (const d of [-1,1]) {
    stroke(c,RULE,1.5, x+d*span(0),row(0), x+d*span(1),row(1))
    stroke(c,colour,2, x+d*span(a.outbound ? 1 : 0),row(a.outbound ? 1 : 0), x+d*span(pos),row(pos))
  }
  const next = a.outbound ? Math.ceil(pos*4)-1 : Math.floor(pos*4)+1
  for (let i=0; i<=4; i++) {
    const u = i/4, y = row(u), r = span(u)
    const passed = a.outbound ? pos <= u : pos >= u
    const lit = i === next
    const ink = passed ? CYAN : lit ? colour : RULE
    if (!small) label(c,'0'+(i+1),x,y,11,lit ? IVORY : ink)
    for (const d of [-1,1]) {
      stroke(c,ink,lit ? 2 : 1, x+d*r,y, x+d*(small ? 4 : 14),y)
      lamp(c,x+d*r,y,ink,small ? 1.4 : lit ? 3.2+.55*Math.sin(a.elapsed*5) : 2.4)
    }
  }
  for (const d of [-1,1]) {
    const tip = x+d*(span(pos)+5), y = row(pos)
    stroke(c,IVORY,2.4, tip+d*7,y-4, tip,y, tip+d*7,y+4)
  }
  label(c,advice(a,keys),x,small ? 115 : 228,small ? 13 : 16,colour)
  const mode = a.outbound ? 'HELM IN '+Math.ceil(a.duration-a.elapsed)+' s'
    : a.phase === 'settle' ? 'HOLD STEADY' : a.guided ? 'G  MANUAL CONTROL' : 'G  GUIDED FINISH'
  if (!small) {
    stroke(c,RULE,1, 13,246, w-13,246)
    const help = a.phase === 'capture' ? 'X  DAMP DRIFT' : 'S  BACK   /   X  BRAKE'
    label(c,a.outbound || a.phase === 'settle' ? 'AUTOMATIC' : help,x,289,13,DIM)
  }
  label(c,mode,x,h-(small ? 14 : 42),13,IVORY)
}

export function paintApproach(c, w, h, s) {
  const a = s.approach
  if (!a?.active || w <= 0 || h <= 0) return
  const small = w < 710 || h < 565
  const above = w < 575 && h > 480
  const width = small ? 184 : 244, height = small ? 154 : 306
  const pad = w >= 1000 ? 26 : 10
  // Clear the orders and action strip. In portrait both scopes move above
  // the central radio lane rather than shrinking the lettering to fit it.
  const bottom = above ? h/2-6 : h-(h >= 625 ? 164 : 78)
  const available = w/2-pad-(above ? 5 : 86)
  const scale = Math.min(1.25, available/width, (bottom-154)/height, Math.max(1,w/1400))
  if (scale <= 0) return
  const y = clamp((h-height*scale)/2,154,bottom-height*scale)
  const keys = steeringKeys(a)
  for (const draw of [director,ladder]) {
    c.save()
    c.translate(draw === director ? pad : w-pad-width*scale, y)
    c.scale(scale,scale)
    c.globalAlpha = 1
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.textBaseline = 'middle'
    draw(c,a,width,height,small,keys)
    c.restore()
  }
}
