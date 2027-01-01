import {findAboard} from './shipboard.mjs'
import { clamp } from './math.mjs'
import { byId } from '../viewer/presets.js'
import { floorHeight, inside, move, place } from '../viewer/control/deck.js'
import { commandGate, refreshGates } from '../viewer/control/gates.js'
import { findSeat, seatById } from '../viewer/control/seats.js'
import { compartment } from '../viewer/interface/deck.js'

const starts = {bridge:'consoles', engineering:'workbench', lounge:'lounge', lab:'lab', bay:'hold',
  avionics:'core', med:'med', 'med bay':'med', robot:'store', 'port robot bay':'store'}
const floor = floorHeight()
const eyeHeight = 1.54
const captain = seatById.get('captain')
const movement = new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight',
  'ArrowLeft','ArrowRight','ArrowUp','ArrowDown'])

// The viewer's map discounts occupied sills. At two facing hatches that
// can select the *far* door while the near one is still sliding open.
// Put the first opening on the sightline on I, including its interlock.
function facingGate(v, p, yaw, pitch) {
  const fx = Math.sin(yaw), fz = -Math.cos(yaw)
  const slope = Math.tan(pitch)
  if (pitch < -.65 && v.gateFocus === 'podHatch') {
    const g = v.gateIndex.podHatch
    const d = (g.y - p.y) / slope
    if (Math.hypot(p.x + fx*d - g.x, p.z + fz*d - g.z) < g.width / 2 + .2) return g
  }
  let first, reach = 2.5
  for (const g of v.gates) {
    if (!g.passage) continue
    const across = g.axis === 'x'
    const direction = across ? fz : fx
    if (Math.abs(direction) < .25) continue
    const d = (g.line - (across ? p.z : p.x)) / direction
    if (d < 0 || d >= reach) continue
    const height = p.y + d * slope - g.y
    const offset = across ? p.x + fx*d - g.x : p.z + fz*d - g.z
    if (height < -.1 || height > 2.35 || Math.abs(offset) > g.width / 2 + .18) continue
    first = g
    reach = d
  }
  if (!first || reach < .32) return first
  // A sill can line up through an adjacent wall (e.g. in the workshop).
  // Sweep just the static deck to the panel, allowing for the inset jamb.
  const probe = {x:p.x, z:p.z}
  move(probe, fx * reach, fz * reach, null, v.load)
  if (Math.hypot(probe.x - p.x - fx*reach, probe.z - p.z - fz*reach) < .24) return first
}

const operable = g => g?.passage || g?.id === 'podHatch'
function gatePrompt(g, index) {
  const name = g.mark || g.title
  if (g.pending) {
    const mate = index[g.mate]
    const phase = mate.progress > 0 ? 'Sealing ' + mate.mark : 'Equalizing ' + g.equalize.toFixed(1) + ' s'
    return name + ' · ' + phase + ' · I  Cancel'
  }
  if (g.progress !== +g.open) {
    const fraction = g.open ? g.progress : 1 - g.progress
    const phase = g.open ? 'Opening ' : 'Sealing '
    return name + ' · ' + phase + Math.floor(fraction * 100) + '%' + (g.blocked ? '' : ' · I  Reverse')
  }
  // A walker stopped at the sill already blocks the *next* close request.
  if (g.blocked) return name + ' · ' + g.blocked
  const verb = g.open ? 'Seal ' : g.mate ? 'Cycle ' : 'Open '
  return 'I  ' + verb + g.title
}

// The game shell owns the viewer model clock, flight keys, C, I and menus.
// Use the same swept deck and live gate objects without installing the
// viewer's global orbit, flight or shortcut handlers on the game page.
export function createWalk({camera, canvas, model, viewerState: v, dispatch}) {
  const doc = canvas.ownerDocument
  const reduced = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')
  const keys = new Set()
  const p = {x:0, y:0, z:0}
  let game, previous, drag, stick, room, disposed = false, suspended = false
  let yaw, pitch, vx = 0, vz = 0, stride = 0, bob = 0
  const active = (s = game) => s && s.view === 'walk' && !s.paused && !doc.hidden &&
    (!s.mission?.result || s.mission.result === 'playing')
  const focus = () => canvas.focus({preventScroll:true})
  const held = code => +keys.has(code)

  function release(pointer) {
    if (pointer && canvas.hasPointerCapture?.(pointer.id)) canvas.releasePointerCapture(pointer.id)
  }

  function stop() {
    keys.clear()
    vx = vz = 0
    release(drag)
    release(stick)
    drag = stick = null
  }

  function keydown(e) {
    if (!active() || !movement.has(e.code) || e.altKey || e.ctrlKey || e.metaKey ||
        e.isComposing || e.defaultPrevented || (e.repeat && !keys.has(e.code))) return
    keys.add(e.code)
    e.preventDefault()
  }

  function turn(x, y) {
    yaw = (yaw + x) % (2 * Math.PI)
    pitch = clamp(pitch + y, -1.5, 1.5)
  }

  function down(e) {
    if (!active() || e.button !== 0) return
    const pointer = {id:e.pointerId, x:e.clientX, y:e.clientY, moved:false}
    const rect = e.pointerType === 'touch' && canvas.getBoundingClientRect()
    if (rect && e.clientX - rect.left < rect.width * .4) {
      if (stick) return
      stick = {...pointer, right:0, forward:0}
    } else {
      if (drag) return
      drag = pointer
    }
    focus()
    if (doc.pointerLockElement !== canvas) canvas.setPointerCapture?.(e.pointerId)
  }

  function motion(e) {
    if (!active()) return
    // The shell may already own pointer lock. Never request it on a
    // station cut or take the cursor away from the ship's panel buttons.
    if (doc.pointerLockElement === canvas) {
      turn(e.movementX * .0022, -e.movementY * .0022)
      return
    }
    const pointer = stick?.id === e.pointerId ? stick : drag
    if (pointer?.id !== e.pointerId) return
    const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y
    if (!pointer.moved && Math.hypot(dx,dy) < 5) return
    pointer.moved = true
    if (pointer === stick) {
      stick.right = dx / 56
      stick.forward = -dy / 56
    } else {
      const scale = 2.65 / Math.max(320, canvas.clientHeight)
      turn(dx * scale, -dy * scale)
      drag.x = e.clientX
      drag.y = e.clientY
    }
  }

  function up(e) {
    const pointer = stick?.id === e.pointerId ? stick : drag
    if (pointer?.id !== e.pointerId) return
    if (pointer === stick) stick = null
    else drag = null
    if (pointer.moved || e.type !== 'pointerup' || !active() ||
        Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) >= 5) return
    // Raycast only on a deliberate click. A closed partition obscures
    // controls beyond it, even where two locks share the same sightline.
    const hit = model?.rayHit?.(e, camera, canvas)
    if (!hit || hit.distance > 3) return
    const gate = v.gateIndex[model.pickGate?.(e, camera, canvas, hit)]
    if (operable(gate)) return toggle(gate)
    const seat = findSeat(v, p, yaw, hit.point)
    if (seat?.station) use(seatAction(seat))
  }

  const listeners = {
    keydown, keyup:e => keys.delete(e.code), blur:stop,
    pointerdown:down, pointermove:motion, pointerup:up, pointercancel:up, lostpointercapture:up
  }

  function sync() {
    p.y = floor(p.x,p.z) + eyeHeight + bob
    camera.position.set(p.x,p.y,p.z)
    camera.rotation.set(pitch,-yaw,0,'YXZ')
    camera.updateMatrixWorld()
    const fov = 72 + clamp((1.3 - camera.aspect) * 20, 0, 18)
    if (camera.near !== .024 || camera.fov !== fov) {
      camera.near = .024
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    v.yaw = yaw
    v.position = game.walkEye = [p.x,p.y,p.z]
    room = compartment(p.x,p.y,p.z)
    game.room = room === 'Vehicle bay' ? 'bay' : room.toLowerCase()
    refreshGates(v)
  }

  function enter(s, station) {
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
    stride = bob = 0
    const saved = s.walkEye
    const resume = !station && Array.isArray(saved) && saved.length === 3 &&
      saved.every(Number.isFinite) && inside(saved[0],saved[2],v.load)
    if (resume) station = s.room === 'workshop' ? 'engineering' : s.room
    const id = station === 'bay' && v.load === 'freight' ? 'crossstairs' :
      Object.hasOwn(starts, station) ? starts[station] : starts.bridge
    const {eye, target} = byId.get(id)
    const [x,,z] = resume ? saved : eye
    p.x = x
    p.z = z
    place(p, undefined, v.load)
    const dx = target[0] - eye[0], dz = target[2] - eye[2]
    yaw = Math.atan2(dx, -dz)
    pitch = Math.atan2(target[1] - eye[1], Math.hypot(dx,dz))
    Object.assign(v, {mode:'walk', id, zone:'deck', ghost:false, seat:null, chase:null})
    sync()
    suspended = !active()
    if (!suspended) focus()
  }

  function update(s, dt) {
    if (!game) return
    if (s.view !== 'walk') return leave()
    game = s
    if (!active()) {
      stop()
      suspended = true
      return
    }
    if (suspended) focus()
    suspended = false
    dt = Number.isFinite(dt) ? clamp(dt,0,.1) : 0
    turn((held('ArrowRight') - held('ArrowLeft')) * dt * 1.95,
      (held('ArrowUp') - held('ArrowDown')) * dt * 1.45)
    const right = held('KeyD') - held('KeyA') + (stick?.right ?? 0)
    const forward = held('KeyW') - held('KeyS') + (stick?.forward ?? 0)
    const speed = (held('ShiftLeft') || held('ShiftRight') ? 4.8 : 2.25) /
      Math.max(1, Math.hypot(right,forward))
    const sin = Math.sin(yaw), cos = Math.cos(yaw)
    const wx = speed * (right * cos + forward * sin)
    const wz = speed * (right * sin - forward * cos)
    // Integrate the velocity curve, so a stride covers the same ground
    // at 30 and 120 Hz. Only ground actually gained drives the footfalls.
    const rate = right || forward ? 16 : 24
    const blend = -Math.expm1(-rate * dt)
    const x = p.x, z = p.z
    move(p, wx * dt + (vx - wx) * blend / rate, wz * dt + (vz - wz) * blend / rate,
      v.gates, v.load)
    vx += (wx - vx) * blend
    vz += (wz - vz) * blend
    const distance = Math.hypot(p.x - x, p.z - z)
    stride += distance * 2 * Math.PI / .94
    const gain = dt && !reduced?.matches ? Math.min(1,distance / (2.25 * dt)) : 0
    const lift = .018 * Math.sin(stride) * gain
    bob += (lift - bob) * -Math.expm1(-20 * dt)
    sync()
  }

  function toggle(gate) {
    commandGate(v, gate.id)
    refreshGates(v)
  }

  function seatAction(seat) {
    return seat === captain ? {type:'view', view:'cockpit'} : {type:'panel', id:'nav'}
  }

  function use(action) {
    stop()
    dispatch(action)
  }

  function context(s = game) {
    if (!active() || !active(s)) return null
    const gate = facingGate(v,p,yaw,pitch)
    if (gate) return {text:gatePrompt(gate,v.gateIndex), gate}
    if (room === 'Bridge') {
      const seat = findSeat(v,p,yaw)
      if (seat === captain || Math.hypot(p.x - captain.eye[0], p.z - captain.eye[2]) < 1.45) {
        return {text:'I  Take the captain’s chair', action:seatAction(captain)}
      }
    }
    const clue=findAboard(s)
    if(clue)return {text:'I  '+clue.label, action:{type:'inspect',id:clue.id}}
    if (room === 'Workshop') {
      const {repair, manual, bot, hull, breach} = s.damage ?? {}
      const percent = repair > 0 && repair < 1 ? ' · ' + Math.min(99, Math.round(repair * 100)) + '%' : ''
      if (manual) return {text:'Repair cycle' + percent}
      const label = bot ? 'Take over from Patch' : hull === 100 && !breach ? 'Check hull' : 'Manual repair'
      return {text:'I  ' + label + percent, action:{type:'manualRepair'}}
    }
    if (room === 'Bridge' || room === 'Lab' || room === 'Avionics') {
      return {text:'I  Navigation chart', action:{type:'panel', id:'nav'}}
    }
    if(!s.damage?.breach){
      if(room==='Vehicle bay')return {text:'I  Cargo manifest',action:{type:'panel',id:'logbook',file:2}}
      if(room==='Lounge')return {text:'I  Read case file',action:{type:'panel',id:'logbook',file:1}}
    }
    const label = room.endsWith('robot bay') ? 'Repair robots' :
      room.endsWith('torch access') ? 'Drive telemetry' : s.damage?.breach ? 'Damage control' : 'Engineering'
    return {text:'I  ' + label, action:{type:'panel', id:'engineering'}}
  }

  function prompt(s) {
    const target = context(s)
    return target ? target.text + '  ·  C  Cockpit' : ''
  }

  function interact(s) {
    const target = context(s)
    if (target?.gate) toggle(target.gate)
    else if (target?.action) use(target.action)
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
    game.room = ''
    game.walkEye = null
    game = null
    v.gateFocus = ''
  }

  function dispose() {
    leave()
    disposed = true
  }

  return {enter, leave, update, dispose, prompt, interact}
}
