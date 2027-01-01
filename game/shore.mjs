import {activeMail,dropAt} from './dead-letter.mjs'
import {heard,readingsAt,reception} from './low-water.mjs'
import {clamp} from './math.mjs'

const eye = 1.68, radius = .3, skin = .00001
const walk = 3.2, run = 6.4, pitchLimit = 1.48
const keys = new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight',
  'ArrowLeft','ArrowRight','ArrowUp','ArrowDown'])
const boundary = [[-116,-176,-115,101],[115,-176,116,101],
  [-116,-176,116,-175],[-116,100,116,101]]
const concourse = [[-116,-176,116,-125],[-116,-44,116,101]]
const angle = a => Math.abs(a) <= Math.PI ? a : Math.atan2(Math.sin(a), Math.cos(a))

function clear(walls, x, z) {
  if (Math.abs(x) > 115 || z < -175 || z > 100) return false
  for (const [left, front, right, back] of walls) {
    const dx = x - clamp(x, left, right), dz = z - clamp(z, front, back)
    if (dx * dx + dz * dz < radius * radius - 1e-9) return false
  }
  return true
}

// Sweep the suit against each rectangle's four faces and rounded corners.
// With r=0 this is a sightline to an instrument, which can sit in a solid
// pedestal or in the ship itself. Intervening partitions still occlude it.
function sweep(walls, x, z, dx, dz, r = radius) {
  const length2 = dx*dx + dz*dz
  if (length2 < 1e-16) return null
  const endX = x + dx, endZ = z + dz
  const minX = Math.min(x, endX) - r, maxX = Math.max(x, endX) + r
  const minZ = Math.min(z, endZ) - r, maxZ = Math.max(z, endZ) + r
  let time = 1, nx = 0, nz = 0
  for (const box of walls) {
    const x0 = box[0], z0 = box[1], x1 = box[2], z1 = box[3]
    if (minX > x1 || maxX < x0 || minZ > z1 || maxZ < z0) continue
    if (!r && endX >= x0-skin && endX <= x1+skin && endZ >= z0-skin && endZ <= z1+skin) continue
    if (dx) {
      const t = ((dx > 0 ? x0 - r : x1 + r) - x) / dx
      if (t >= -1e-9 && t <= time && z + dz*t >= z0 && z + dz*t <= z1) {
        time = Math.max(0, t)
        nx = -Math.sign(dx)
        nz = 0
      }
    }
    if (dz) {
      const t = ((dz > 0 ? z0 - r : z1 + r) - z) / dz
      if (t >= -1e-9 && t <= time && x + dx*t >= x0 && x + dx*t <= x1) {
        time = Math.max(0, t)
        nx = 0
        nz = -Math.sign(dz)
      }
    }
    if (!r) continue
    for (let i = 0; i < 4; i++) {
      const u = x - (i & 1 ? x1 : x0), v = z - (i & 2 ? z1 : z0)
      const dot = u*dx + v*dz
      if (dot >= 0) continue
      const disc = dot*dot - length2*(u*u + v*v - r*r)
      if (disc <= 0) continue
      const t = (-dot - Math.sqrt(disc)) / length2
      if (t < -1e-9 || t > time) continue
      time = Math.max(0, t)
      nx = (u + t*dx) / r
      nz = (v + t*dz) / r
    }
  }
  return nx || nz ? {time,nx,nz} : null
}

function slide(walls, p, velocity, dx, dz) {
  for (let i = 0; i < 5; i++) {
    const hit = sweep(walls, p[0], p[2], dx, dz)
    const travel = hit ? Math.max(0, hit.time - skin / Math.hypot(dx, dz)) : 1
    p[0] += dx * travel
    p[2] += dz * travel
    if (!hit) break
    const {nx,nz} = hit
    const normal = dx*nx + dz*nz
    dx = (dx - normal*nx) * (1 - travel)
    dz = (dz - normal*nz) * (1 - travel)
    const speed = Math.min(0, velocity.x*nx + velocity.z*nz)
    velocity.x -= speed*nx
    velocity.z -= speed*nz
  }
}

function nearest(walls, sites, p) {
  let near, best = Infinity
  for (const site of sites) {
    const dx = site.p[0] - p[0], dz = site.p[2] - p[2]
    const d = Math.hypot(dx, site.p[1] - eye, dz)
    if (d <= site.range && d < best && !sweep(walls, p[0], p[2], dx, dz, 0)) {
      near = site
      best = d
    }
  }
  return near
}

// The range is measured from the visor. Find the useful standing radius
// on the ground with a little margin for a player following the hint.
const reach = site => .9 * Math.sqrt(Math.max(0, site.range**2 - (site.p[1] - eye)**2))

// Walk only to interaction range, then require a clear line of sight.
// This also routes a walker on the stern side around to the nose lift.
function direct(walls, x, z, site) {
  const dx = site.p[0] - x, dz = site.p[2] - z
  const distance = Math.hypot(dx, dz)
  const step = Math.max(0, distance - reach(site)) / (distance || 1)
  return !sweep(walls, x, z, dx*step, dz*step) &&
    !sweep(walls, x, z, dx, dz, 0)
}

// Only build a route when a bulkhead blocks the destination. Propagate
// walking distances back from the site over mutually visible corners.
// The resulting field is reusable as the player explores side rooms.
function routes(walls, site) {
  const nodes = []
  const inset = radius + .16
  // A recessed lift may only be reachable from one side. Include viable
  // standing positions around it even if no corner faces it directly.
  const stand = reach(site)
  for (let i = 0; i < 16; i++) {
    const x = site.p[0] + Math.sin(i * Math.PI/8) * stand
    const z = site.p[2] + Math.cos(i * Math.PI/8) * stand
    if (clear(walls, x, z) && direct(walls, x, z, site)) nodes.push({x,z,cost:stand,done:false})
  }
  for (const [x0,z0,x1,z1] of walls) {
    for (const x of [x0-inset,x1+inset]) for (const z of [z0-inset,z1+inset]) {
      if (!clear(walls, x, z)) continue
      const cost = direct(walls, x, z, site) ? Math.hypot(site.p[0]-x, site.p[2]-z) : Infinity
      nodes.push({x,z,cost,done:false})
    }
  }
  const ordered = []
  while (true) {
    let via
    for (const n of nodes) if (!n.done && n.cost < (via?.cost ?? Infinity)) via = n
    if (!via) return ordered
    via.done = true
    ordered.push(via)
    for (const n of nodes) {
      if (n.done) continue
      const dx = n.x - via.x, dz = n.z - via.z
      const cost = via.cost + Math.hypot(dx, dz)
      if (cost < n.cost && !sweep(walls, via.x, via.z, dx, dz)) n.cost = cost
    }
  }
}

function wayfinder(walls, sites) {
  let destination, corners
  const lift = sites.find(site => site.id === 'lift')
  const exchange = sites.find(site => site.id === 'exchange')
  return (s, near) => {
    const a = s.shore, evidence = s.evidence
    // A map mark redirects the walk without changing the story objective.
    let goal = a.mark && sites.find(site => site.id === a.mark)
    if (!goal || near === goal) {
      a.mark = ''
      if (s.voyage.docked) {
        const done = s.place === 'orbit' && s.mode === 'campaign' ? s.trade?.cell : a.visitedExchange
        const delivery = reception(s)
        goal = delivery ? sites.find(point=>point.id===(s.place==='deep'&&!s.trade.cargo.seeds?'exchange':'scope')) : done ? lift : exchange ?? lift
        const mail=dropAt(s)
        if(mail&&activeMail(s.voyage.records))goal=s.trade.cargo[mail.take]?sites.find(p=>p.id==='notice'):exchange
        goal ??= lift
      } else {
        goal = (!s.voyage.wreck ? sites.find(site => site.id === evidence?.next) : undefined) ??
          sites.find(site => site.id !== 'lift' && !heard(s,site.id)) ?? lift
      }
    }
    a.near = near?.id ?? ''
    a.next = goal?.id ?? ''
    a.distance = a.bearing = a.turn = 0
    a.hint = ''
    if (!goal) return
    const [x,,z] = a.p, dx = goal.p[0]-x, dz = goal.p[2]-z
    a.distance = Math.hypot(dx, goal.p[1] - eye, dz)
    // Relative radians, positive right. Bearing always points at the
    // instrument. Turn points along a walkable leg if it is out of sight.
    a.bearing = a.turn = dx || dz ? angle(Math.atan2(dx,-dz) - a.yaw) : 0
    if (near === goal) {
      a.hint = goal.name + ' · in reach'
      return
    }
    let leg = 0
    if (!direct(walls, x, z, goal)) {
      if (destination !== goal) {
        destination = goal
        corners = routes(walls, goal)
      }
      let best = Infinity
      for (const n of corners) {
        if (n.cost >= best) break
        const u = n.x - x, v = n.z - z, d = Math.hypot(u,v)
        if (d + n.cost >= best || d < .01 || sweep(walls, x, z, u, v)) continue
        best = d + n.cost
        leg = d
        a.turn = angle(Math.atan2(u,-v) - a.yaw)
      }
    }
    const deg = Math.round(Math.abs(a.turn) * 36 / Math.PI) * 5
    const dir = deg < 10 ? 'ahead' : deg >= 165 ? 'turn around' :
      deg + '° ' + (a.turn > 0 ? 'right' : 'left')
    a.hint = goal.name + ' · ' + (leg ? dir + ' for ' + Math.ceil(leg) + ' m' :
      Math.ceil(a.distance) + ' m · ' + dir)
  }
}

export function createShore({camera, canvas, dispatch}) {
  const doc = canvas.ownerDocument
  const reduced = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')
  const down = new Set(), velocity = {x:0,z:0}
  const held = code => +down.has(code)
  const focus = () => canvas.focus({preventScroll:true})
  let game, walls, sites, guide, previous, drag, stick
  let disposed = false, suspended = false, phase = 0, bob = 0
  const active = (s = game) => s && s === game && s.voyage.outside && s.view === 'walk' &&
    !s.paused && !doc.hidden && (!s.mission?.result || s.mission.result === 'playing')

  function stop() {
    down.clear()
    velocity.x = velocity.z = bob = 0
    for (const p of [stick, drag]) {
      if (p && canvas.hasPointerCapture?.(p.id)) canvas.releasePointerCapture(p.id)
    }
    drag = stick = null
  }

  function keydown(e) {
    if (!active() || !keys.has(e.code) || e.altKey || e.ctrlKey || e.metaKey ||
        e.isComposing || e.defaultPrevented || (e.repeat && !down.has(e.code))) return
    down.add(e.code)
    e.preventDefault()
  }

  function turn(dx, dy) {
    const a = game.shore
    a.yaw = angle(a.yaw + dx)
    a.pitch = clamp(a.pitch + dy, -pitchLimit, pitchLimit)
  }

  function startPointer(e) {
    if (!active() || e.button !== 0) return
    const rect = e.pointerType === 'touch' && canvas.getBoundingClientRect()
    const move = rect && e.clientX - rect.left < rect.width * .4
    if (move ? stick : drag) return
    const pointer = {id:e.pointerId, x:e.clientX, y:e.clientY}
    if (move) stick = {...pointer,right:0,forward:0,run:0}
    else drag = pointer
    focus()
    if (doc.pointerLockElement !== canvas) canvas.setPointerCapture?.(pointer.id)
  }

  function motion(e) {
    if (!active()) return
    if (doc.pointerLockElement === canvas) {
      turn(e.movementX * .0022, -e.movementY * .0022)
    } else if (stick && stick.id === e.pointerId) {
      const dx = e.clientX - stick.x, dy = e.clientY - stick.y
      const d = Math.hypot(dx, dy), gain = clamp((d - 5) / 48, 0, 1) / (d || 1)
      stick.right = dx * gain
      stick.forward = -dy * gain
      stick.run = clamp((d - 64) / 42, 0, 1)
    } else if (drag && drag.id === e.pointerId) {
      const scale = 2.65 / Math.max(320, canvas.clientHeight)
      turn((e.clientX - drag.x) * scale, (drag.y - e.clientY) * scale)
      drag.x = e.clientX
      drag.y = e.clientY
    }
  }

  function release(e) {
    if (stick?.id === e.pointerId) stick = null
    if (drag?.id === e.pointerId) drag = null
  }

  const listeners = {keydown, keyup:e => down.delete(e.code), blur:stop,
    pointerdown:startPointer, pointermove:motion, pointerup:release, pointercancel:release,
    lostpointercapture:release}

  function sync() {
    const {p, yaw, pitch} = game.shore
    guide(game, nearest(walls, sites, p))
    const fov = 72 + clamp((1.3 - camera.aspect) * 20, 0, 18)
    if (camera.near !== .04 || camera.fov !== fov) {
      camera.near = .04
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    camera.position.set(p[0], eye + bob, p[2])
    camera.rotation.set(pitch, -yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
  }

  function enter(s, layout) {
    if (disposed) return
    if (!game) {
      previous = {near:camera.near, fov:camera.fov, touch:canvas.style.touchAction,
        tab:canvas.getAttribute('tabindex')}
      canvas.style.touchAction = 'none'
      if (previous.tab === null) canvas.tabIndex = -1
      for (const [type, fn] of Object.entries(listeners)) canvas.addEventListener(type, fn)
    }
    stop()
    game = s
    walls = boundary.concat(s.voyage.docked ? concourse : [], layout.colliders)
    sites = layout.sites
    guide = wayfinder(walls, sites)
    const saved = s.shore, p = saved?.p
    const local = !saved?.place || saved.place === s.place
    const resume = local &&
      Array.isArray(p) && p.length === 3 && p.every(Number.isFinite) && clear(walls, p[0], p[2])
    s.shore = {
      place:s.place, p:resume ? [p[0],eye,p[2]] : [0,eye,-48],
      yaw:resume && Number.isFinite(saved.yaw) ? angle(saved.yaw) : 0,
      pitch:resume && Number.isFinite(saved.pitch) ? clamp(saved.pitch,-pitchLimit,pitchLimit) : 0,
      mark:local && typeof saved?.mark === 'string' ? saved.mark : '',
      torch:saved?.torch !== false,
      visitedExchange:resume && saved.visitedExchange === true
    }
    phase = 0
    sync()
    suspended = !active()
    if (!suspended) focus()
  }

  function update(s, dt) {
    if (!game || game !== s) return
    if (!s.voyage.outside || s.view !== 'walk') return leave()
    if (!active()) {
      stop()
      suspended = true
      return
    }
    if (suspended) focus()
    suspended = false
    dt = Number.isFinite(dt) ? clamp(dt,0,.15) : 0
    turn((held('ArrowRight') - held('ArrowLeft')) * 1.95 * dt,
      (held('ArrowUp') - held('ArrowDown')) * 1.45 * dt)
    const right = held('KeyD') - held('KeyA') + (stick?.right ?? 0)
    const forward = held('KeyW') - held('KeyS') + (stick?.forward ?? 0)
    const fast = held('ShiftLeft') || held('ShiftRight') || stick?.run || 0
    const speed = (walk + (run - walk)*fast) / Math.max(1, Math.hypot(right, forward))
    const {p,yaw} = s.shore, cos = Math.cos(yaw), sin = Math.sin(yaw)
    const vx = (right*cos + forward*sin) * speed, vz = (right*sin - forward*cos) * speed
    // Integrate the acceleration curve independently of the render rate.
    const rate = right || forward ? 16 : 25, gain = -Math.expm1(-dt * rate)
    const dx = vx*dt + (velocity.x - vx) * gain / rate
    const dz = vz*dt + (velocity.z - vz) * gain / rate
    velocity.x += (vx - velocity.x) * gain
    velocity.z += (vz - velocity.z) * gain
    const x = p[0], z = p[2]
    slide(walls, p, velocity, dx, dz)
    const distance = Math.hypot(p[0] - x, p[2] - z)
    phase += distance * 2 * Math.PI / 1.32
    const stride = dt ? Math.min(1, distance / (walk * dt)) : 0
    bob = reduced?.matches ? 0 : bob + (.01 * stride * Math.sin(phase) - bob) * gain
    sync()
  }

  function context(s) {
    if (!active(s)) return
    const site = nearest(walls, sites, s.shore.p)
    s.shore.near = site?.id ?? ''
    return site
  }

  function prompt(s) {
    const site = context(s)
    if (!site) return ''
    if (site.id === 'lift') return 'I  Board Intrepid'
    if (site.id === 'exchange') return 'I  Open exchange'
    return (readingsAt(s,site.id) ? 'I  Review ' : 'I  Inspect ') + site.name
  }

  function interact(s) {
    const site = context(s)
    if (!site) return
    stop()
    s.shore.mark = ''
    if (site.id === 'exchange') s.shore.visitedExchange = true
    guide(s, site)
    dispatch(site.id === 'lift' ? {type:'board'} : {type:'inspect',id:site.id})
  }

  function leave() {
    if (!game) return
    stop()
    for (const [type, fn] of Object.entries(listeners)) canvas.removeEventListener(type, fn)
    canvas.style.touchAction = previous.touch
    if (previous.tab === null) canvas.removeAttribute('tabindex')
    camera.near = previous.near
    camera.fov = previous.fov
    camera.updateProjectionMatrix()
    if (!game.voyage.outside) game.shore = null
    game = guide = sites = walls = null
  }

  function dispose() {
    leave()
    disposed = true
  }

  return {enter, leave, update, prompt, interact, dispose}
}
