import { clamp, len, seedRandom, sub, unrotate } from './math.mjs'

// The hull conducts low frequencies. The tactical receiver puts the shorter
// transients at the contact's bearing, even in vacuum.
function bearing(e, s) {
  const origin = e.type === 'fire' || e.type === 'missile' || e.type === 'shield' || e.type === 'damage'
  const p = origin ? e.from ?? e.p ?? e.to : e.p ?? e.to ?? e.from
  const f = s.flight
  if (!p || !f?.p || !f.q) return { pan: 0, level: 1, colour: 1 }
  const v = unrotate(f.q, sub(p, f.p))
  const distance = len(v)
  const back = Math.max(0, v[2]) / Math.max(1, distance)
  const level = 1 / (1 + distance / 1800)
  return {
    pan: .88 * v[0] / Math.max(5, distance),
    level: .14 + .86 * level,
    colour: (.43 + .57 * level) * (1 - .36 * back)
  }
}

// A single procedural noise field. Sum progressively slower pressure changes
// for roughly equal energy per octave. Warm the filters with the tail so the
// loop seam sounds like any other pair of adjacent noise values.
function pressureField(ctx, random) {
  const buffer = ctx.createBuffer(1, 4 * 24000, 24000)
  const x = buffer.getChannelData(0)
  for (let i = 0; i < x.length; ++i) x[i] = random() * 2 - 1
  let a = 0, b = 0, c = 0, d = 0, e = 0
  for (let i = -4096; i < x.length; ++i) {
    const n = x[i < 0 ? x.length + i : i]
    a += (n - a) / 2
    b += (n - b) / 8
    c += (n - c) / 32
    d += (n - d) / 128
    e += (n - e) / 512
    if (i >= 0) x[i] = .12 * (.6 * n + a + 2 * b + 4 * c + 8 * d + 16 * e)
  }
  return buffer
}

const gaps = {
  fire: .06, incoming: .09, missile: .18, impact: .055, blast: .12, shield: .1,
  scan: .32, probe: .3, jump: 1, arrival: 1, repair: .6, objective: .4,
  damage: .17, takeoff: 1, dock: .9, alarm: 2.4, select: .09, win: 2, loss: 2, radio: 1.6,
  land: .9, launch: .9, undock: .9, disembark: .6, board: .6, inspect: .27
}
const priority = new Set(['alarm', 'damage', 'jump', 'arrival', 'takeoff', 'dock', 'win', 'loss'])
const pressureDoor = /bridge|lock|workshop|eng|lounge|mess|spine|plant|drive|jump|torch|cargo/i
const sites = ['mast', 'fossil', 'resonator', 'airlock', 'quarters', 'lab', 'recorder', 'notice', 'scope']
const pulseOffsets = [0, .224, .454, .813, 1.287]
const outpostCentre = [0, 0, -118]
const lunar = s => (s.voyage?.landedAt || s.place) === 'moon'
const inOutpost = s => lunar(s) && s.shore?.p?.[2] < -68

// Acoustic origins in the landing site's frame. The reader stops a few
// metres short of the skiff, the suspended pickup and the empty helmet.
const estuary = {
  skiff: [-9.7, 0, -68], hydrophone: [4, 0, -97.2], orchard: [34.43, 0, -127.38]
}
const estuarySites = Object.keys(estuary)
const westIntake = [-23, 0, -85]
// The glass pods' light pattern compressed to the field key's contact lengths.
const orchardOffsets = [0, .47, 1.03, 1.27, 1.51]
const onEstuary = s => s.place === 'atmosphere' && s.voyage?.outside &&
  !s.voyage.docked && s.voyage.landedAt === s.place && !!s.shore?.p
const sableSites = ['switchboard', 'post', 'darkroom', 'wire']
const trayStarts = [.42, 3.24, 7.57]
const onSable = s => s.place === 'rings' && !!(s.voyage?.wreck && s.voyage.outside && s.shore?.p)
const fieldSites = s => onSable(s) ? sableSites : onEstuary(s) ? estuarySites : sites

function proximity([x, , z], point, radius) {
  return Math.max(0, 1 - Math.hypot(x - point[0], z - point[2]) / radius)
}
function channel([x, , z]) {
  // Follow the broad bend in the terrain, with a soft edge for wet ground.
  const bank = Math.abs(x + 23 + 8 * Math.sin(.091 * z))
  return clamp((12 - bank) / 9, 0, 1) * clamp((-z - 49) / 14, 0, 1)
}

// Shore positions are local to the landing site. The pilot can look away
// from the ship, independently of its inertial attitude.
function shorePan(s, point) {
  const eye = s.shore?.p
  if (!eye || !point) return 0
  const yaw = s.shore.yaw ?? 0, x = point[0] - eye[0], z = point[2] - eye[2]
  return .77 * (x * Math.cos(yaw) + z * Math.sin(yaw)) / Math.max(1, Math.hypot(x, z))
}

// The same pumps and fans run throughout the ship. Compartment insulation
// and the width of the enclosure change what reaches the listener.
const exterior = { hull: 1,   pump: .16, fan: .035, ventHz: 832, echo: .024 }
const bridge =   { hull: .54, pump: .16, fan: .12,  ventHz: 832, echo: .098 }
const racks =    { hull: .42, pump: .11, fan: .18,  ventHz: 1210, echo: .071 }
const plant =    { hull: .87, pump: .42, fan: .21,  ventHz: 475, echo: .098 }
const bay =      { hull: .74, pump: .16, fan: .12,  ventHz: 246, echo: .17 }
const quarters = { hull: .29, pump: .07, fan: .057, ventHz: 316, echo: .041 }
const concourse = { hull: .78, pump: .12, fan: .19, ventHz: 386, echo: .145 }

function compartment(s) {
  if (s.voyage?.outside && s.voyage.docked) return concourse
  if (s.view === 'chase') return exterior
  if (s.view !== 'walk') return bridge
  if (/eng|workshop|plant|torch|drive|jump|service|tube|shaft/i.test(s.room)) return plant
  if (/vehicle|cargo|stairs|landing|^bay$/i.test(s.room)) return bay
  if (/lounge|cabin|office|med|capt|guest|crew|mess|ensuite|pod/i.test(s.room)) return quarters
  if (/avionics|core|lab|robot/i.test(s.room)) return racks
  return bridge
}

function createMixer(ctx) {
  const random = seedRandom(0x5c0709)
  const noise = pressureField(ctx, random)
  const voices = new Set(), loops = [], due = new Map(), targets = new WeakMap()
  const fieldVoices = new Set()
  const panelVoices = new Set(), world = ctx.createGain()
  const master = ctx.createGain(), sum = ctx.createWaveShaper()
  let quietUntil = 0
  // Smooth saturation on simultaneous hits, unity slope for quiet machinery.
  sum.curve = Float32Array.from({ length: 513 }, (_, i) => {
    const x = i / 256 - 1
    return x - x * x * x / 3
  })
  master.gain.value = 0
  world.gain.value = 0
  world.connect(sum)
  sum.connect(master)
  master.connect(ctx.destination)

  function steer(source, pan, output = world) {
    if (!ctx.createStereoPanner) {
      source.connect(output)
      return null
    }
    const node = ctx.createStereoPanner()
    node.pan.value = pan
    source.connect(node)
    node.connect(output)
    return node
  }

  // Two early reflections off the pressure shell. Only short effects feed
  // this path, with a higher return in the open hold than in padded cabins.
  const walls = ctx.createGain(), lining = ctx.createBiquadFilter()
  walls.gain.value = 0
  lining.type = 'lowpass'
  lining.frequency.value = 2200
  walls.connect(lining)
  for (const side of [-1, 1]) {
    const echo = ctx.createDelay(.04)
    echo.delayTime.value = .019 + side * .007
    lining.connect(echo)
    steer(echo, side * .72)
  }

  function slew(param, value, seconds = .11) {
    const last = targets.get(param)
    if (last === value || (value && Math.abs(last - value) < Math.max(.0005, Math.abs(value) * .003))) return
    targets.set(param, value)
    param.setTargetAtTime(value, ctx.currentTime, seconds)
  }

  // Offset, speed and filter each layer independently so no common beat
  // develops. Flight changes the existing filters without restarting a loop.
  function bed(rate, q, side) {
    const source = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain()
    source.buffer = noise
    source.loop = true
    source.playbackRate.value = rate
    band.type = 'bandpass'
    band.Q.value = q
    gain.gain.value = 0
    source.connect(band)
    band.connect(gain)
    const panner = steer(gain, side)
    source.start(ctx.currentTime, random() * noise.duration)
    loops.push(source)
    return (hz, level, pan = side) => {
      slew(band.frequency, hz)
      slew(gain.gain, level)
      if (panner) slew(panner.pan, pan, .16)
    }
  }
  const keel = bed(.813, .9, 0), pump = bed(1.077, 2.1, -.31), duct = bed(.957, .98, .38)
  const torch = bed(1.137, .68, -.26), wash = bed(.883, .74, .33), leak = bed(1.023, 1.23, -.52)

  // Frequencies in Hz, duration and offsets in seconds. A thud is a short
  // falling pressure pulse. All other voices are swept bands of turbulence.
  function burst(from, to, duration, peak, {
    pan = 0, endPan = pan, delay = 0, attack = .004, q = 1, thud = false, route = 'world'
  } = {}) {
    if (voices.size >= 32) return
    const t = ctx.currentTime + delay, end = t + duration
    const source = thud ? ctx.createOscillator() : ctx.createBufferSource()
    const body = thud ? source : ctx.createBiquadFilter()
    const envelope = ctx.createGain(), gain = envelope.gain
    const variation = .94 + random() * .12
    if (!thud) {
      source.buffer = noise
      body.type = 'bandpass'
      body.Q.value = q
      source.connect(body)
    }
    body.frequency.setValueAtTime(from * variation, t)
    body.frequency.exponentialRampToValueAtTime(to * variation, t + duration * (thud ? .32 : .84))
    gain.setValueAtTime(0, t)
    gain.linearRampToValueAtTime(peak, t + attack)
    gain.exponentialRampToValueAtTime(peak * .36, t + attack + (duration - attack) * .34)
    gain.exponentialRampToValueAtTime(peak * .006, end - .004)
    gain.linearRampToValueAtTime(0, end)
    body.connect(envelope)
    if (route === 'panel') panelVoices.add(source)
    if (route === 'world') envelope.connect(walls)
    const panner = steer(envelope, pan, route === 'world' ? world : sum)
    if (panner && endPan !== pan) {
      panner.pan.setValueAtTime(pan, t)
      panner.pan.linearRampToValueAtTime(endPan, t + .7 * duration)
    }
    voices.add(source)
    source.onended = () => {
      voices.delete(source)
      fieldVoices.delete(source)
      if (route === 'panel') panelVoices.delete(source)
      source.disconnect()
      if (!thud) body.disconnect()
      envelope.disconnect()
      panner?.disconnect()
    }
    if (thud) source.start(t)
    else source.start(t, random() * (noise.duration - duration))
    source.stop(end)
    return source
  }

  // Use the same reflected path and voice limit as every other room.
  // Delayed responses stay behind when the player crosses the airlock.
  function fieldBurst(...args) {
    const source = burst(...args)
    if (source) fieldVoices.add(source)
  }

  function stopField() {
    for (const source of fieldVoices) source.stop(ctx.currentTime + .012)
    fieldVoices.clear()
  }

  function knock(level, pan, delay = 0, mass = 1) {
    burst(173 / mass, 49 / mass, .19 * mass, .135 * level, { pan, delay, thud: true })
    burst(640 / mass, 185 / mass, .15 * mass, .92 * level, { pan, delay, q: .68 })
  }

  function latch(level, pan, delay = 0) {
    burst(3100, 1370, .058, .69 * level, { pan, delay, q: 1.5, attack: .001 })
    burst(950, 570, .11, .88 * level, { pan, delay: delay + .042, q: 3.6 })
  }

  function seal(level, pan, delay = 0) {
    burst(2400, 530, .53, .48 * level, { pan, endPan: pan * .3, delay, attack: .053 })
    latch(level, pan, delay + .28)
  }

  function groan(pan, level = 1) {
    burst(152, 58, 2.54, .54 * level, { pan, endPan: -pan * .56, attack: .51, q: 2.2 })
    burst(438, 170, 1.53, .34 * level, { pan, endPan: 0, delay: .37, attack: .31, q: 3.5 })
  }

  function ready(key, gap) {
    if (ctx.currentTime < due.get(key)) return false
    due.set(key, ctx.currentTime + gap)
    return true
  }

  function tap(route, long, metal, pan, delay, strength) {
    return burst(metal ? 1490 : 975, metal ? 392 : 224, long ? .318 : .102, strength,
      { route, pan, delay, attack: .0015, q: metal ? 2.1 : 1.3 })
  }

  // The field console and exchange pause flight. Keys use the same contact
  // lengths as Kit's signal. A transaction stamps two copies of the manifest.
  function panelCue(key, long) {
    if (!ready(key, key === 'market' ? .48 : key === 'trade' ? .12 : .045)) return
    slew(master.gain, .84, .005)
    if (key === 'seam') {
      // Local recorder, then the missing third hit through the rock.
      for (const delay of [0, .28, .56]) tap('panel', false, true, -.32, delay, .52)
      for (const delay of [1.31, 1.59]) tap('panel', false, true, .45, delay, .46)
      burst(154, 68, .53, .44, { route: 'panel', delay: 1.85, attack: .081, q: 1.46 })
    } else if (key === 'dice') {
      for (const [delay, pan] of [[0,-.34],[.08,.29],[.12,-.17],[.19,.18],[.26,.18]]) {
        burst(1520, 530, .048, .38 - delay, { route:'panel', attack:.002, delay, pan })
      }
    } else if (key === 'tap') {
      tap('panel', long, false, -.1, 0, .56)
    } else if (key === 'breaker') {
      // The emergency router's spring trips just before the contact seats.
      burst(1970, 871, .044, .31, { route: 'panel', pan: -.09, attack: .001 })
      burst(715, 227, .095, .34, { route: 'panel', pan: -.09, delay: .029, q: 1.7 })
    } else if (key === 'market') {
      burst(490, 1660, .26, .35, { route: 'panel', pan: -.26, endPan: .15, attack: .038 })
      burst(1280, 620, .082, .48, { route: 'panel', pan: .14, delay: .137 })
    } else {
      burst(1800, 660, .067, .54, { route: 'panel', pan: -.17, attack: .001 })
      burst(638, 186, .137, .62, { route: 'panel', pan: .17, delay: .081 })
      burst(2560, 1010, .098, .27, { route: 'panel', pan: .17, delay: .113 })
    }
  }

  // The same contact pattern turns up on entirely different materials.
  // Keep each tap a single, unpitched impact. Leave a real gap on either
  // side so the listener can count them, even at a low rendering frame rate.
  const taps = []
  function signal(pan, material) {
    if (!ready('signal', 10)) return false
    quietUntil = ctx.currentTime + 3.46
    // Fade the entire room, including tails and reflections. The contact
    // microphone feeds the headset directly, downstream of that fade.
    slew(world.gain, 0, .044)
    nextDetail = quietUntil + 7 + random() * 4
    // The orchard reflects the field cell's three short and two long marks.
    // The last contact comes from the spare helmet on the listener's belt.
    const reflected = material === 'orchard'
    const offsets = reflected ? orchardOffsets : pulseOffsets
    const strength = reflected ? [.54, .48, .59, .51, .73] : [.86, .71, .82, .69, .63]
    for (let i = 0; i < offsets.length; ++i) {
      const belt = reflected && i === 4
      const side = belt ? .21 : pan * (1 - .12 * i)
      taps.push(tap('signal', reflected ? i < 2 : i >= 3, material !== 'glass' && !belt,
        side, .58 + offsets[i], strength[i]))
    }
    return true
  }

  function clearSignal() {
    if (!quietUntil) return
    slew(world.gain, 1, ctx.currentTime < quietUntil ? .018 : .24)
    for (const source of taps) if (voices.has(source)) source.stop(ctx.currentTime + .012)
    taps.length = 0
    quietUntil = 0
  }

  // Dead Letter. Only the regulator and vibration through the suit can be
  // heard in Sable. Each visit gets a fresh set of mechanical timings.
  let sable
  function mailroom(s) {
    if (sable?.pose !== s.shore) {
      if (sable) stopField()
      sable = { pose: s.shore, heard: 0, start: -Infinity, tray: -1, still: 0, copy: 0, listen: 0 }
    }
    return sable
  }

  // A pair of catches and the much heavier keeper. The wire carries the
  // same three contacts from the other Intrepid, with the channels reversed.
  function transfer(play, side, delay = 0, level = 1) {
    play(2320, 894, .064, .39 * level, { pan: side, delay, attack: .002 })
    play(1630, 560, .076, .31 * level, { pan: -side, delay: delay + .087 })
    play(471, 119, .222, .46 * level, { pan: side * .24, delay: delay + .219, q: 1.3 })
  }

  function deadLetter(s, site, pan, point) {
    const room = mailroom(s), now = ctx.currentTime
    room.copy = 0
    room.listen = now + 1.24
    switch (site) {
      case 'switchboard':
        // Breaker, two reluctant lamp circuits, then the first index.
        fieldBurst(2440, 732, .077, .47, { pan, attack: .001 })
        fieldBurst(539, 117, .209, .43, { pan, delay: .037 })
        fieldBurst(1720, 479, .096, .24, { pan: -.43, delay: .238 })
        fieldBurst(1420, 386, .108, .21, { pan: .54, delay: .417 })
        room.start = s.time ?? now
        room.tray = -1
        break
      case 'post':
        // Rubber feed wheel and the two edges of a single folded sheet.
        if (point) room.post = point.slice()
        fieldBurst(556, 167, .32, .36, { pan, attack: .019 })
        fieldBurst(904, 2930, .35, .24, { pan, endPan: 0, delay: .116, attack: .065 })
        fieldBurst(2120, 740, .21, .22, { pan: .09, delay: .361, attack: .016 })
        fieldBurst(1030, 303, .12, .25, { pan, delay: .67 })
        break
      case 'darkroom':
        // A double shutter, then the grain of the plate spreading outward.
        fieldBurst(2920, 1360, .057, .32, { pan, attack: .001 })
        fieldBurst(1380, 466, .078, .31, { pan, delay: .084, attack: .002 })
        fieldBurst(438, 1620, 1.18, .21, { pan, endPan: -pan, delay: .17, attack: .42, q: .75 })
        break
      case 'wire':
        // The reel takes up slack and brakes. Leave the end of the wire
        // completely blank, including the regulator, until the pickup closes.
        stopField()
        fieldBurst(1070, 378, .092, .31, { pan })
        fieldBurst(297, 1980, .89, .25, { pan, attack: .13, q: 2.5 })
        transfer(fieldBurst, .43, .422, .64)
        if (s.voyage.records?.seal) {
          // A snip and the last of the tension bleeding off the spindle.
          fieldBurst(2630, 718, .054, .38, { pan, delay: .975, attack: .001 })
          fieldBurst(946, 254, .48, .18, { pan: -.34, delay: 1.016, attack: .093 })
        } else {
          fieldBurst(1580, 255, .235, .29, { pan, delay: .975, attack: .015 })
        }
        room.still = room.listen = now + 2.54
        break
    }
  }

  function inspect(e, s) {
    const site = e.id || s.shore?.near
    const ids = fieldSites(s), index = ids.indexOf(site)
    if (index < 0 && estuarySites.includes(site)) return
    if (ids === sableSites) {
      // An inspection can precede the corresponding recorder flag.
      mailroom(s).heard |= 1 << index
    } else if (ids === estuarySites && index >= 0) {
      // A direct notification and a late pose update can describe the
      // same filing even after the ordinary event cooldown has elapsed.
      const previous = readings.get(s.shore)
      if (previous?.place === s.place && s.voyage.records?.[site]) previous.mask |= 1 << index
    }
    const aimed = site === s.shore?.next && Number.isFinite(s.shore?.bearing)
    const point = e.p || (ids === estuarySites && index >= 0 && estuary[site])
    const pan = point ? shorePan(s, point) : aimed ? .68 * Math.sin(s.shore.bearing)
      : ids === sableSites ? 0 : lunar(s) ? .42 : -.39
    if (ids === sableSites) return deadLetter(s, site, pan, e.p)
    switch (site) {
      case 'skiff':
        // A dry iris snaps open. A streak of grit runs up the windscreen.
        fieldBurst(1630, 583, .087, .4, { pan, attack: .002 })
        fieldBurst(491, 177, .27, .36, { pan, delay: .04, q: 2.2 })
        fieldBurst(382, 2620, .92, .27, { pan, endPan: .22 * pan, delay: .12, attack: .32 })
        break
      case 'hydrophone':
        // The tackle strains. Under the wash, a little hull nudges the
        // same wooden pile twice, heard through three kilometres of line.
        fieldBurst(249, 731, 1.56, .22, { pan, q: 3.2, attack: .31 })
        fieldBurst(634, 98, 2.31, .33, { pan, endPan: -.36 * pan, attack: .64 })
        fieldBurst(432, 112, .29, .58, { pan, delay: .26, q: 1.6 })
        fieldBurst(379, 109, .37, .41, { pan, delay: 1.24, q: 1.6 })
        break
      case 'orchard':
        signal(pan, 'orchard')
        break
      case 'resonator':
      case 'recorder':
        if (!signal(pan, site === 'recorder' ? 'metal' : 'glass')) latch(.34, pan)
        break
      case 'airlock':
        burst(534, 140, .68, .47, { pan, attack: .092 })
        latch(.47, pan, .39)
        break
      case 'quarters':
        // A stuck microphone on an empty bunk. First one breath, then
        // a longer, weaker return from the other side of the room.
        burst(539, 827, .78, .26, { pan, attack: .17 })
        burst(427, 679, 1.41, .20, { pan: -pan, attack: .39, delay: .73 })
        break
      case 'fossil':
        // Two pressure fronts pass each other in the mineral seam.
        burst(520, 173, .59, .43, { pan: -.61, endPan: .52, attack: .07 })
        burst(358, 112, .78, .41, { pan: .53, endPan: -.47, delay: .21, attack: .11 })
        break
      case 'mast':
        for (const delay of [0, .13, .26]) burst(2090, 630, .094, .42, { pan, delay, attack: .003 })
        break
      case 'notice':
        latch(.33, -.18)
        burst(900, 370, .17, .24, { pan: .19, delay: .13, q: 3.4 })
        break
      case 'scope':
        // The observatory log describes five returns. The last one runs
        // against the drift, foreshadowing the ground microphone's timing.
        for (const [i, delay] of pulseOffsets.entries()) {
          const reverse = i === 4
          burst(reverse ? 1470 : 480, reverse ? 376 : 1450, i < 3 ? .16 : .33, reverse ? .41 : .26,
            { pan: reverse ? -.34 : .42, endPan: reverse ? .3 : -.46, delay, attack: .047, q: 2.3 })
        }
        break
      default: // Field reader, including the laboratory terminal.
        burst(355, 1770, .41, .48, { pan, endPan: -pan, attack: .065, q: 2.3 })
        latch(.36, -.19, .21)
    }
  }

  let barrel = 1, duckUntil = 0
  function event(e, s) {
    let key = e.type
    const aboardWreck = onSable(s)
    if (key === 'inspect' && sableSites.includes(e.id || s.shore?.near) !== aboardWreck) return
    // Crew traffic, combat telemetry and objective chimes stay on Intrepid.
    if (aboardWreck && key !== 'inspect' && key !== 'disembark' && key !== 'board') return
    if (key === 'fire' && e.enemy) key = 'incoming'
    if (key === 'log' && e.speaker) key = 'radio'
    // A torch button also dispatches 'select'. The switch itself clicks in fieldwork.
    if (key === 'select' && s.voyage?.outside && lamp !== undefined && lamp !== s.shore?.torch) return
    // The approach director reports both kinds of touchdown as 'dock'.
    if (key === 'dock' && s.landed && !s.voyage?.docked) key = 'land'
    if (!Object.hasOwn(gaps, key) || (voices.size >= 23 && !priority.has(key)) || !ready(key, gaps[key])) return
    if (ctx.currentTime < quietUntil) {
      if (['radio', 'objective', 'select', 'inspect', 'scan'].includes(key)) return
      clearSignal()
    }
    if (key === 'inspect') return inspect(e, s)
    const { pan, level, colour } = bearing(e, s)
    const force = .68 + clamp(e.amount ?? 12, 0, 40) * .018
    switch (key) {
      case 'fire': {
        barrel = -barrel
        const side = pan || barrel * .27
        knock(.82, side, 0, .73)
        burst(3900, 740, .157, 1.15, { pan: side, endPan: 0, attack: .001 })
        burst(1450, 1180, .062, .36, { pan: side, delay: .079, q: 3 })
        break
      }
      case 'incoming':
        burst(2550 * colour, 420, .28, 1.55 * level, { pan, endPan: pan * .38, q: 2.3 })
        burst(530 * colour, 104, .2, 1.1 * level, { pan })
        break
      case 'missile':
      case 'probe': {
        if (e.enemy) {
          burst(1480 * colour, 275, .83, 1.58 * level, { pan, endPan: pan * .18, attack: .18 })
          break
        }
        const power = key === 'probe' ? .56 : 1
        latch(power, pan)
        knock(power, pan, .075)
        burst(440, 2200, .79, 1.15 * power, { pan, endPan: pan * .2, attack: .11, delay: .074, q: .65 })
        break
      }
      case 'impact':
        burst(3600 * colour, 380, .17, 1.52 * level, { pan, attack: .001 })
        knock(.74 * level, pan, .012, .65)
        break
      case 'blast':
        knock(1.85 * level, pan, 0, 1.31)
        burst(2100 * colour, 110, 1.25, 2.45 * level, { pan, endPan: pan * .5, q: .62 })
        burst(215, 48, 1.63, 2.1 * level, { pan, delay: .07, attack: .086 })
        break
      case 'shield':
        burst(580 * colour, 4080, .216, 2.15 * force, { pan, endPan: -pan * .45, q: 4 })
        burst(810, 105, .47, 1.52 * force, { pan, endPan: -pan, q: 2.3, delay: .035 })
        break
      case 'damage':
        knock(1.64 * force, pan, 0, 1.1)
        burst(890, 170, .64, 1.56 * force, { pan, q: .65 })
        latch(.78, -pan, .146)
        break
      case 'alarm':
        duckUntil = ctx.currentTime + .63
        for (const delay of [0, .255]) {
          burst(970, 685, .23, 1.42, { delay, attack: .028, q: 6 })
          burst(381, 245, .19, .72, { delay, attack: .018, q: 2 })
        }
        break
      case 'scan':
        if (s.place === 'rings' && e.target === 'relay' && s.evidence?.nacre && signal(pan || .41, 'metal')) break
        burst(770, 3840, .43, .9, { pan: -.55, endPan: .55, q: 3.5, attack: .081 })
        latch(.54, pan, .29)
        break
      case 'repair':
        burst(610, 1370, .45, .66, { pan: -.32, q: 4, attack: .047 })
        seal(.92, .28, .17)
        break
      case 'select':
        burst(1840, 945, .07, .61, { pan: pan * .37, q: 1.9, attack: .001 })
        break
      case 'objective':
        latch(.68, -.23)
        burst(540, 1090, .21, .5, { pan: .18, attack: .033, delay: .09 })
        break
      case 'radio':
        // Receiver opens on a crew transmission. Ordinary log lines stay quiet.
        burst(2590, 1250, .156, .32, { pan: /orr/i.test(e.speaker) ? .21 : -.21, attack: .011, q: .73 })
        burst(940, 560, .06, .29, { pan: -.12, delay: .127 })
        break
      case 'takeoff':
        // Guided departures released the struts or collar at the start.
        // On clearing the lights only the helm relay changes over.
        if (s.approach?.phase === 'complete' && s.approach.outbound && s.approach.place === s.place) {
          latch(.32, -.19)
          break
        }
        latch(1, -.55)
        latch(.83, .55, .094)
        knock(1.46, 0, .17, 1.35)
        burst(96, 510, 1.97, 1.64, { attack: .33, delay: .12, q: .58 })
        break
      case 'jump':
        burst(146, 2800, 1.36, 1.48, { pan: -.78, endPan: .76, attack: .41 })
        burst(262, 49, 1.68, 1.81, { pan: .5, endPan: -.54, attack: .51, q: .7 })
        knock(1.74, 0, .5, 1.38)
        break
      case 'arrival':
        knock(1.86, 0, 0, 1.45)
        burst(3280, 86, 1.44, 1.55, { pan: .67, endPan: -.55, q: .68 })
        seal(.59, -.4, .48)
        break
      case 'dock':
        // Meridian cuts straight to the debrief on the very same tick.
        // Let the two final clamps seat while the rest of the ship fades.
        if (s.mission?.result === 'won') {
          burst(163, 47, .214, .095, { route: 'panel', thud: true })
          burst(647, 205, .16, .71, { route: 'panel', pan: -.26 })
          burst(875, 312, .19, .58, { route: 'panel', pan: .26, delay: .115 })
          break
        }
        knock(1, -.24, 0, 1.16)
        knock(.72, .24, .12, .93)
        seal(1, 0, .23)
        break
      case 'undock':
        latch(.65, .38)
        burst(1760, 284, .66, .6, { pan: .33, endPan: -.35, attack: .045 })
        knock(.76, -.25, .29, 1.12)
        break
      case 'land':
        // Separate loading of the two struts, followed by oleo compression.
        knock(.88, -.35, 0, 1.22)
        knock(.73, .35, .108, .98)
        burst(347, 84, .88, .62, { attack: .11, delay: .097 })
        if (!lunar(s)) burst(953, 192, .97, .54, { pan: .4, endPan: -.3, attack: .18 })
        break
      case 'launch':
        burst(85, 490, 1.16, 1.05, { attack: .19, q: .7 })
        knock(.78, 0, .106, 1.27)
        latch(.53, -.35, .41)
        latch(.41, .35, .57)
        break
      case 'disembark':
        if (aboardWreck) {
          transfer(fieldBurst, -.43)
          break
        }
        latch(.57, -.3)
        burst(2100, 325, .83, .52, { pan: .26, endPan: 0, delay: .07, attack: .061 })
        burst(475, 185, .31, .35, { delay: .47 })
        break
      case 'board':
        if ((location === 'sable' && s.place === 'rings') || aboardWreck) {
          stopField()
          transfer(burst, .43)
          burst(1720, 327, .39, .24, { pan: -.14, delay: .32, attack: .071 })
          break
        }
        knock(.52, .21, 0, .84)
        seal(.76, -.28, .11)
        burst(342, 830, .63, .22, { pan: .4, delay: .38, attack: .1 })
        if (echoAt) {
          // Orr still hears the player's soles on the ground mic after the
          // lift seals. They get softer as they walk away from the ship.
          const side = lunar(s) ? .55 : -.55
          for (let i = 0; i < 4; ++i) {
            burst(403 - 46 * i, 174 - 19 * i, .198, .34 - i * .063,
              { pan: side * (.38 + .19 * i), delay: 1.16 + .46 * i, attack: .012 })
          }
        }
        break
      case 'win':
        seal(.95, -.36)
        burst(1600, 180, 1.57, .76, { pan: .31, attack: .31, delay: .22 })
        break
      case 'loss':
        knock(1.47, 0, 0, 1.36)
        burst(1680, 52, 2.2, 1.56, { pan: -.42, endPan: .64, q: .71 })
        latch(.75, .4, .38)
        break
    }
  }

  function magBoot(s, pace, side) {
    const room = mailroom(s), now = ctx.currentTime
    const load = .67 + .33 * pace
    // A magnetic catch lands first. The thin deck flexes under the heel.
    fieldBurst(2310, 890, .048, .27 * load, { pan: side, attack: .001 })
    fieldBurst(157, 61, .132, .022 * load, { pan: side, delay: .009, thud: true })
    fieldBurst(839, 269, .219, .38 * load, { pan: side, delay: .012, q: 2.5 })

    // A pipe takes up a few consecutive steps at exactly the walker's
    // cadence. The last one can arrive after the player stops.
    if (!s.voyage.records?.switchboard || s.voyage.records.seal || now < room.listen) return
    if (!room.copy) {
      room.copy = random() < .52 ? 2 : 3
      room.lag = .49 + .076 * random()
    }
    const pan = -side * 3.6
    fieldBurst(1390, 517, .062, .158 * load, { pan, delay: room.lag, q: 2.7 })
    fieldBurst(637, 203, .26, .211 * load, { pan, delay: room.lag + .012, q: 3.1 })
    room.copy--
    if (!room.copy) room.listen = now + 6 + random() * 6
  }

  function boot(s, space, pace, side) {
    if (onSable(s)) return magBoot(s, pace, side)
    if (s.voyage?.outside && space !== concourse) {
      // A soft contact conducted through the suit, then the sole settles.
      // Only the metal floor of the outpost carries a long return.
      const metal = inOutpost(s), weight = .63 + .37 * pace
      if (onEstuary(s)) {
        const wet = channel(s.shore.p), roots = proximity(s.shore.p, estuary.orchard, 18)
        fieldBurst(126, 48, .143, .031 * weight, { pan: side, thud: true, attack: .008 })
        fieldBurst(547, 145, .142, .29 * weight, { pan: side, delay: .009 })
        // Wet silt holds the toe on release, even on the bare bank.
        fieldBurst(336, 1240 + 770 * wet, .112 + .11 * wet, (.16 + .21 * wet) * weight,
          { pan: side, delay: .059, attack: .033 })
        // The branches turn towards the walker. Leave a few steps unanswered.
        if (roots > .1 && ready('roots', .74 + .63 * random())) {
          const pan = shorePan(s, estuary.orchard)
          const level = roots * (s.voyage.records?.orchard ? .31 : .21)
          fieldBurst(1920, 614, .23, level, { pan, delay: .17 + random() * .083, q: 2.4 })
          fieldBurst(687, 2350, .31, .66 * level, { pan, endPan: -.5 * pan, delay: .25, attack: .08 })
        }
        return
      }
      burst(123, 44, .158, .036 * weight, { pan: side, thud: true, attack: .01 })
      burst(metal ? 675 : 403, 174, metal ? .225 : .153, weight * (metal ? .42 : .31),
        { pan: side, delay: .012, q: metal ? 1.7 : .87 })
      if (!metal) burst(790, 259, .179, .17 * weight, { pan: side, delay: .039, attack: .028 })
      return
    }
    const weight = (.47 + pace * .28) * (space === quarters ? .63 : space === concourse ? .77 : 1)
    knock(weight, side, 0, space === bay ? .98 : .76)
    burst(2150, 772, .125, weight * .53, { pan: side, delay: .044, attack: .012 })
  }

  let view, room, lastX, lastZ, stride = 0, foot = 1
  function walk(s, dt, space) {
    const ashore = s.voyage?.outside
    const mode = ashore ? 'shore' : s.view
    const eye = ashore ? s.shore?.p : mode === 'walk' && s.walkEye
    const changed = view !== mode
    if (view && changed && !ashore && view !== 'shore' && (mode === 'walk' || view === 'walk') && ready('harness', .48)) {
      latch(.84, mode === 'walk' ? -.33 : .33)
      burst(1150, 294, .32, .37, { attack: .055, delay: .024 })
    }
    view = mode
    if (!eye) {
      lastX = undefined
      return
    }
    const [x, , z] = eye
    const distance = lastX === undefined ? 0 : Math.hypot(x - lastX, z - lastZ)
    // Match the bob wavelengths in walk and shore, striking near the low
    // point. Distance still drives the cadence with reduced motion enabled.
    const step = ashore ? 1.32 : .94
    if (changed || lastX === undefined || distance > 1.6 || dt > .4 || ctx.currentTime < quietUntil) {
      stride = step * .25
    } else {
      if (ashore && lunar(s) && (z < -68) !== (lastZ < -68) && ready('threshold', 2.5)) {
        burst(616, 127, .5, .36, { pan: clamp(x / 8, -.53, .53), attack: .054 })
      } else if (!ashore && room !== s.room && (pressureDoor.test(room) || pressureDoor.test(s.room)) && ready('door', .91)) {
        seal(.66, clamp(x / 6, -.65, .65))
      }
      const pace = clamp(distance / Math.max(.008, dt) / (ashore ? 6.4 : 4.8), 0, 1)
      stride += distance
      if (stride >= step && distance > .0001 && ready('boot', .155)) {
        stride %= step
        foot = -foot
        boot(s, space, pace, .17 * foot)
      }
    }
    // Walk may update this array in place.
    lastX = x
    lastZ = z
    room = s.room
  }

  let nextMix = 0, nextDetail = 0, burning = false, breached
  let place, location, lamp, collecting, gearDown, echoAt, heardAboard = false
  let readings = new WeakMap()

  // Recording a clue can run in a paused field console. Follow this walk's
  // pose through that pause. A restored game gets a fresh pose and cannot
  // accidentally replay its entire evidence log.
  function fieldwork(s) {
    const previous = readings.get(s.shore)
    // Low Water and Dead Letter use bare IDs in voyage.records. Other survey
    // results use the evidence log or a port-specific key.
    const ids = fieldSites(s)
    const heard = ids === sableSites && sable?.pose === s.shore ? sable.heard : 0
    let mask = 0, latest
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i], bit = 1 << i
      const filed = ids !== sites ? s.voyage.records?.[id]
        : s.evidence?.found?.[id] || s.voyage.records?.[s.place + '-' + id]
      if (filed) {
        mask |= bit
        if (previous && !((previous.mask | heard) & bit)) latest = id
      }
    }
    if (previous?.place !== s.place || previous?.mask !== mask) {
      readings.set(s.shore, { place: s.place, mask })
      if (latest && previous.place === s.place) event({ type: 'inspect', id: latest }, s)
    }
    if (lamp !== undefined && lamp !== s.shore.torch && ready('lamp', .12)) {
      burst(1290, 536, .078, .29, { pan: .29, attack: .001 })
    }
    lamp = s.shore.torch
  }

  // A load or a jump establishes a new baseline. Cue state changes even
  // when the simulation reports them with log entries only. Event cooldowns
  // also coalesce an explicit cue and a matching transition in the same tick.
  function voyage(s) {
    const v = s.voyage
    const here = onSable(s) ? 'sable' : v?.outside ? 'shore' : v?.docked ? 'station' : s.landed ? 'ground' : 'flight'
    if (fieldVoices.size && (fieldSites(s) === sites || (place && place !== s.place))) stopField()
    if (here !== 'sable') sable = undefined
    if (s.place !== place) {
      if (place) clearSignal()
      place = s.place
      if (place === 'berth') heardAboard = false
      location = lamp = collecting = gearDown = echoAt = undefined
      nextDetail = nextMix = 0
      burning = false
    }
    if (location !== here) {
      if (v && location) {
        if (v.outside) event({ type: 'disembark' }, s)
        else if (location === 'shore' || location === 'sable') event({ type: 'board' }, s)
        else if (here === 'station') event({ type: 'dock' }, s)
        else if (location === 'station') event({ type: 'undock' }, s)
        else event({ type: s.landed ? 'land' : 'launch' }, s)
      }
      location = here
      lamp = undefined
      nextMix = nextDetail = 0
    }
    // Evidence clears the final reading on the boarding tick.
    echoAt = v?.outside && s.evidence?.echoAt
    if (v?.outside && s.shore && ctx.currentTime >= nextMix) fieldwork(s)
    // Match the undercarriage crossing in the landscape's ground track.
    const kind = s.approach?.active && s.approach.kind
    if (kind === 'launch' || kind === 'land') {
      const height = kind === 'launch' ? s.approach.progress : 1 - s.approach.progress
      const down = height < .72 * .53
      if (gearDown !== undefined && down !== gearDown && ready('gear', 1.1)) {
        burst(down ? 824 : 308, down ? 301 : 843, .56, .39, { attack: .072, q: 1.9 })
        latch(.41, -.34, .34)
        latch(.34, .34, .412)
      }
      gearDown = down
    } else gearDown = undefined
    const scoop = here === 'flight' && !s.approach?.active && !!s.scoop?.active
    if (collecting !== undefined && collecting !== scoop) {
      if (scoop) {
        latch(.43, -.47)
        burst(265, 880, .69, .42, { pan: -.43, endPan: .48, attack: .1 })
      } else {
        burst(1560, 315, .72, .5, { pan: .44, endPan: 0, attack: .049 })
        // Campaign saves keep 'complete' when a repeat pass is abandoned.
        if (s.scoop?.complete && (s.scoop.progress ?? 1) >= 1) latch(.61, -.34, .29)
      }
      nextMix = 0
    }
    collecting = scoop
  }

  // A low surge comes from the west intake. Its foam breaks later, well
  // out on the dry grass. Wind in the seed cases carries on into the glass.
  function floodplain(s, now, gust) {
    const p = s.shore.p, records = s.voyage.records
    const west = shorePan(s, westIntake), canopy = shorePan(s, estuary.orchard)
    const wet = channel(p), grove = proximity(p, estuary.orchard, 21)
    const well = proximity(p, estuary.hydrophone, 22)
    const phase = now * .68 - p[0] * .085 + .54 * Math.sin(now * .237 + p[2] * .049)
    const swell = (.5 + .5 * Math.sin(phase)) ** 2
    const spray = (.5 + .5 * Math.sin(phase - .93)) ** 3
    keel(73 + 32 * swell, .036 + .078 * swell + well * (records?.hydrophone ? .069 : .024), .4 * west)
    torch(241 + 234 * spray + 73 * gust, .041 + .112 * swell + .078 * wet, west)
    wash(1040 + 831 * gust + 720 * grove,
      .024 + .083 * spray + .034 * wet + grove * (records?.orchard ? .087 : .046),
      west + (canopy - west) * spray)
    slew(walls.gain, .008 + .067 * grove)
  }

  function wreck(s, now) {
    const room = mailroom(s), a = s.shore
    const live = s.voyage.records?.switchboard && !s.voyage.records.seal
    const listening = now < room.still
    // Learn the sorter location from the field guide or the player reaching
    // the mail slot. It stays fixed as the listener turns or walks away.
    if (!room.post) {
      if (a.next === 'post' && a.distance > 0 && Number.isFinite(a.bearing)) {
        const angle = a.bearing + (a.yaw ?? 0)
        room.post = [a.p[0] + a.distance * Math.sin(angle), 0, a.p[2] - a.distance * Math.cos(angle)]
      } else if (a.near === 'post') room.post = a.p.slice()
    }
    const pan = room.post ? shorePan(s, room.post) : 0
    const level = a.near === 'wire' ? .18 : room.post ? .24 + .76 * proximity(a.p, room.post, 21) : .51
    // The case file gives the sorter nine seconds to move its one letter.
    // Follow simulation time through panel pauses. Never catch up old trays.
    const elapsed = (s.time ?? now) - room.start
    let load = 0
    if (live && !listening && elapsed >= trayStarts[0] && elapsed < 9) {
      const tray = elapsed >= trayStarts[2] ? 2 : elapsed >= trayStarts[1] ? 1 : 0
      const age = elapsed - trayStarts[tray]
      if (age < 1.43) load = Math.sin(age * Math.PI / 1.43)
      if (tray !== room.tray && age < .16 && voices.size < 6) {
        fieldBurst(1110, 410, .084, .29 * level, { pan })
        fieldBurst(350, 807, .68, .25 * level, { pan, delay: .18, attack: .11 })
        fieldBurst(683, 178, .169, .33 * level, { pan, delay: .84 })
      }
      room.tray = tray
    }

    // Both valves close between breaths. With the trays parked, all six
    // layers fall to zero. No wind or continuous machinery in the vacuum.
    const breath = listening ? 0 : Math.sin(1.34 * now + .23 * Math.sin(.53 * now))
    const draw = Math.max(0, (breath - .37) / .63) ** 2
    const release = Math.max(0, (-breath - .24) / .76) ** 2
    keel(77 + 25 * load, .089 * load * level, pan * .43)
    torch(190 + 186 * load, .084 * load * level, pan)
    wash(660, 0)
    pump(176 + 18 * draw, .025 * (draw + release), .09)
    duct(478 + 168 * draw, .087 * draw, .19)
    leak(1310 - 451 * release, .057 * release, .13)
    slew(walls.gain, .014)
  }

  function suit(s, now) {
    const moon = lunar(s), inside = inOutpost(s)
    const near = s.shore?.near
    const cycle = Math.sin(now * 1.49 + .35 * Math.sin(now * .57))
    const draw = Math.max(0, cycle) ** 2, release = Math.max(0, -cycle) ** 2
    const gust = .5 + .31 * Math.sin(now * .81) + .18 * Math.sin(now * 1.87)
    // No exterior wind in vacuum. The regulator is just behind the right
    // ear. Inside Nacre, vibration reaches the helmet through the deck.
    pump(159 + 14 * draw, .042 + .018 * release, .11)
    duct(485 + 127 * draw, .037 + .07 * draw, .19)
    leak(1060 - 225 * release, .012 + .046 * release, .12)
    if (onEstuary(s)) return floodplain(s, now, gust)
    keel(58, inside ? .083 + .027 * gust : moon ? 0 : .049)
    if (inside) {
      const wall = near === 'quarters' ? .026 : near === 'lab' ? .088 : .072
      torch((near === 'lab' ? 331 : 181) + 21 * gust, wall, shorePan(s, outpostCentre))
    } else if (!moon && near === 'mast') {
      torch(726 + 203 * gust, .082 * gust, -.38)
    } else {
      torch(181, 0)
    }
    wash(497 + 335 * gust, moon ? 0 : .067 + .116 * gust, Math.sin(now * .36 - (s.shore?.yaw ?? 0)) * .49)
    slew(walls.gain, inside ? .119 : .003)
  }

  // Reuse the three propulsion bands for manoeuvres that own the flight
  // controls. A stale flight speed or throttle must not drive these sounds.
  function approach(s, drive) {
    const { kind, progress } = s.approach
    const t = clamp(progress ?? 0, 0, 1)
    if (kind === 'dock' || kind === 'undock') {
      const line = kind === 'dock' ? t : 1 - t
      keel(61 + 16 * line, drive * (.23 + .12 * line))
      torch(211 + 273 * line, drive * (.06 + .23 * line), -.43 + .81 * line)
      wash(1370 - 609 * line, drive * (.04 + .17 * Math.sin(t * Math.PI)))
    } else {
      const height = kind === 'launch' ? t : 1 - t
      const flare = Math.sin(Math.PI * Math.sqrt(height))
      keel(57 + 18 * flare, drive * (.27 + .43 * flare + .16 * height))
      torch(245 + 296 * flare, drive * (.13 + .26 * flare), -.32)
      wash(805 + 576 * height, lunar(s) ? 0 : drive * (.1 + .22 * height))
    }
  }

  function skim(s, drive, now) {
    const q = s.scoop, t = clamp(q.progress ?? 0, 0, 1)
    const density = Math.sin(t * Math.PI)
    const ripple = Math.sin(3.1 * now + .8 * Math.sin(now * 1.44))
    const swirl = Math.sin(7 * t + .57 * Math.sin(now * .79))
    // A clean hold loads the separators. Listen for the stream on the
    // side of the correction, and the sharper bypass when pressure rises.
    const open = clamp(q.open ?? 1, 0, 1)
    const flow = q.flow == null ? density : clamp(q.flow / 11440, 0, 1) // 8800 kg/s + 30% steady hold
    const bypass = clamp(((q.pressure ?? 32) - (q.high ?? 39)) / 9, 0, 1)
    const side = clamp(((q.targetX ?? 0) - (q.x ?? 0)) / 44, -1, 1)
    keel(56 + 25 * density + 4 * ripple, drive * (.22 + .16 * open + .3 * density * open + .22 * flow))
    torch(231 + 362 * t + 48 * ripple, drive * (.12 + .12 * open + .24 * flow), -.48 * swirl)
    wash(763 + 806 * density + 145 * ripple + 850 * bypass,
      drive * (.12 + (.06 + .27 * density + .049 * ripple) * open + .14 * bypass), .24 * swirl + .57 * side)
  }

  function marshLife(s) {
    const p = s.shore.p
    if (proximity(p, estuary.orchard, 17)) {
      // A single bubble breaks loose from the open earpiece.
      const pan = shorePan(s, estuary.orchard)
      fieldBurst(418, 1790, .136, .27, { pan, attack: .041, q: 3.6 })
      fieldBurst(1430, 360, .11, .16, { pan, delay: .082, attack: .002 })
    } else if (proximity(p, estuary.skiff, 16)) {
      const pan = shorePan(s, estuary.skiff)
      fieldBurst(272, 105, 1.17, .19, { pan, attack: .26, q: 2.1 })
      if (s.voyage.records?.skiff) fieldBurst(1960, 512, .11, .19, { pan, delay: .47 })
    } else {
      // A ripple through the sedge on one bank gets an answer on the other.
      const west = shorePan(s, westIntake), east = shorePan(s, estuary.orchard)
      const drift = .87 + .26 * random()
      fieldBurst(2420 * drift, 826, .52, .17, { pan: west, attack: .116 })
      fieldBurst(830, 2050 * drift, .69, .15, { pan: east, delay: .46 * drift, attack: .21 })
    }
  }

  // Only one distant activity at a time. Schedule the next one relative to
  // the actual audio clock so a stalled frame cannot cause a pile-up.
  function detail(s, space, now) {
    if (now < nextDetail || now < quietUntil || voices.size >= 8) return
    const first = !nextDetail
    if (onEstuary(s)) {
      nextDetail = now + 4.7 + random() * 5.6
      if (!first) marshLife(s)
      return
    }
    const damage = s.damage ?? {}
    const servicing = damage.bot || (damage.repair > 0 && damage.repair < 1)
    nextDetail = now + (servicing ? 3.8 : 8) + random() * 8
    if (first) return
    const side = (random() < .5 ? -1 : 1) * (.37 + .38 * random())
    if (s.voyage?.outside && space !== concourse) {
      if (inOutpost(s)) groan(shorePan(s, outpostCentre) || side, .77)
      else if (!lunar(s)) burst(730, 224, 1.87, .18, { pan: side, endPan: -side, attack: .57 })
      else burst(810, 397, .24, .13, { pan: .18, attack: .034 })
    } else if (servicing) {
      burst(870, 405, .48, .39, { pan: side, attack: .05, q: 3.7 })
      latch(.33, side, .32)
    } else if (s.voyage?.docked && (space === concourse || s.view !== 'walk' || random() < .4)) {
      burst(264, 111, 2.12, .27, { pan: side, endPan: -side, attack: .61 })
      latch(.22, -side, 1.36)
    } else if (space === quarters) {
      if (!heardAboard && s.evidence?.vesper && !s.stats?.rescued) {
        heardAboard = signal(side, 'metal')
      } else {
        // Two muffled heels in the passage behind the cabin wall.
        burst(294, 103, .19, .21, { pan: side })
        burst(272, 93, .22, .16, { pan: side * .52, delay: .437 })
      }
    } else if (space === bay) {
      groan(side, .58)
      latch(.19, side, 1.51)
    } else if (space === plant || s.landed) {
      burst(870, 254, 1.23, .17, { pan: side, attack: .23 })
      if (space === plant) burst(352, 119, .396, .27, { pan: side, delay: .72 })
    } else if (space === racks) {
      burst(1610, 814, .62, .14, { pan: side, attack: .18, q: 2.2 })
      latch(.21, side, .36)
    } else if (s.place === 'rings' || s.place === 'belt') {
      burst(2850, 640, .089, .26, { pan: side })
      burst(1760, 470, .067, .16, { pan: side * .7, delay: random() * .14 })
    } else if (random() < .38) groan(side, .35)
    else latch(.18, side)
  }

  function update(s, dt) {
    const space = compartment(s)
    voyage(s)
    walk(s, dt, space)
    const now = ctx.currentTime
    if (now < nextMix) return
    nextMix = now + .045
    if (quietUntil && now >= quietUntil) clearSignal()
    if (onSable(s)) return wreck(s, now)
    if (s.voyage?.outside && space !== concourse) {
      suit(s, now)
      detail(s, space, now)
      return
    }
    const f = s.flight ?? {}, damage = s.damage ?? {}
    const { hull } = space
    const docked = !!s.voyage?.docked, landed = s.landed || s.place === 'berth'
    const guided = s.approach?.active || collecting
    const jump = s.nav?.jumping || s.place === 'warp'
    const progress = s.nav?.jumping ? clamp(s.nav.progress ?? 0, 0, 1) : jump ? .45 + .27 * Math.sin(now * .55) : 0
    const field = jump ? .54 + .46 * Math.sin(progress * Math.PI) : 0
    const dust = s.place === 'rings' || s.place === 'belt'
    const traffic = s.place === 'orbit' || s.place === 'earth'
    const intake = !landed && !docked && /^(atmosphere|jovian|rocky)$/.test(s.place)
    const dynamic = intake ? clamp((f.speed ?? 0) / 470, 0, 1) : 0
    const flying = !docked && !landed && !guided && !jump
    const turn = f.omega && flying ? clamp(len(f.omega) * 1.7, 0, 1) : 0
    const thrust = flying ? Math.sqrt(clamp(f.thrust ?? 0, 0, 1)) : 0
    const stress = 1 - clamp(damage.drive ?? 1, 0, 1)
    const airflow = landed && !lunar(s) ? .092 : intake ? .14 + dynamic * (s.place === 'jovian' ? .43 : .29) : 0
    const finished = s.mission?.result === 'won' || s.mission?.result === 'lost'
    // Fade to the silence just before translation. The arrival shock is dry
    // and immediate while the machinery spins back up underneath it.
    const clearance = now < duckUntil ? .53 : 1
    const bedLevel = finished ? .09 : clearance * (1 - .98 * clamp((progress - .87) / .1, 0, 1))
    const drive = bedLevel * hull
    const flutter = Math.sin(now * 2.13) * .045 + Math.sin(now * 5.93) * (.025 + .15 * stress)
    const drift = Math.sin(now * .71)
    const airPan = turn ? clamp((f.omega[1] - f.omega[2]) * 1.5, -.74, .74) : .33
    const survey = s.survey?.progress ?? 0
    const scanning = survey > 0 && survey < 1
    const receiver = dust ? .043 + .016 * drift : traffic ? .022 : 0
    pump((space === plant ? 151 : 185) + 44 * thrust + 8 * drift,
      bedLevel * (space.pump + .21 * stress + .13 * thrust))
    duct(space.ventHz + 23 * drift, bedLevel * space.fan)
    if (s.approach?.active) approach(s, drive)
    else if (collecting) skim(s, drive, now)
    else if (docked) {
      // Shore power through the umbilical. No atmosphere at the anchorage.
      keel(67 + 3 * drift, drive * .21)
      torch(219 + 26 * drift, drive * (.169 + .03 * drift), .43)
      wash(680, 0)
    } else {
      keel(52 + 31 * thrust + 19 * field, drive * (.19 + 1.25 * thrust + field + .18 * dynamic) * (1 + flutter))
      torch(jump ? 260 + progress * 1630 : 287 + 355 * thrust,
        drive * (.64 * thrust + .23 * turn + .62 * field), jump ? .82 * Math.sin(8 * progress) : -.26)
      wash(jump ? 1870 - 1320 * progress : 1020 + 780 * dynamic + turn * 730,
        drive * (airflow + .23 * thrust + .24 * turn + .31 * field), jump ? -.78 * Math.sin(8 * progress) : airPan)
    }
    leak(damage.breach ? 2570 + 180 * drift : scanning ? 1180 + 1960 * survey : 1460,
      bedLevel * (damage.breach ? .234 + .04 * drift : scanning ? .139 : receiver + .089 * (s.combat?.heat ?? 0)))
    slew(walls.gain, space.echo)
    if (finished) return

    // Ignition hysteresis avoids chatter when flight assist trims velocity.
    if (!burning && thrust > .49) {
      burning = true
      if (ready('ignite', 1.35)) {
        knock(.63 * hull, 0, 0, 1.17)
        burst(145, 624, .66, .83 * hull, { attack: .087, q: .71 })
      }
    } else if (burning && thrust < .15) {
      burning = false
      if (flying && ready('vent', 1.6)) burst(1540, 326, .47, .48 * hull, { attack: .031 })
    }
    if (breached === false && damage.breach) {
      burst(3500, 970, 1.28, .85, { pan: -.45, attack: .022, q: .7 })
    } else if (breached && !damage.breach && ready('repair', .6)) {
      seal(.91, -.45)
    }
    breached = !!damage.breach
    if ((breached || damage.hull < 25) && ready('danger', damage.hull < 25 ? 4.2 : 8.7)) {
      event({ type: 'alarm' }, s)
    }

    if (!jump && !guided) detail(s, space, now)
  }

  function silence(keepPanel) {
    const tail = keepPanel && panelVoices.size > 0
    slew(world.gain, 0, .006)
    if (!tail) slew(master.gain, 0, .006)
    const stop = ctx.currentTime + (ctx.state === 'running' ? .04 : 0)
    for (const source of voices) if (!tail || !panelVoices.has(source)) source.stop(stop)
    fieldVoices.clear()
    if (sable) sable.copy = sable.still = 0
    due.clear()
    taps.length = 0
    if (!keepPanel) readings = new WeakMap()
    view = lastX = breached = place = location = lamp = collecting = gearDown = echoAt = undefined
    nextDetail = nextMix = duckUntil = quietUntil = 0
    return tail
  }
  function fadeIn() {
    slew(master.gain, .84, .022)
    slew(world.gain, 1, .012)
  }
  function dispose() {
    for (const source of [...loops, ...voices]) source.stop()
    voices.clear()
    fieldVoices.clear()
    panelVoices.clear()
    master.disconnect()
  }
  return { update, event, panelCue, silence, dispose, fadeIn }
}

// Only the shell handles gestures, visibility and the sound preference.
// Pause and mute are independent. No node, timer or context before unlock.
export function createAudio() {
  let ctx, mixer, timer, review, muted = false, paused = false, active = false, panel = false, disposed = false

  async function suspend() {
    try { await ctx.suspend() } catch { return }
    // The device can still report 'running' during an in-flight suspend.
    // Honour a resume or unmute that arrived in that window.
    if ((active || panel) && ctx?.state === 'suspended') ctx.resume().catch(() => {})
  }

  function rest(afterPanel, tail = 420) {
    clearTimeout(timer)
    panel = afterPanel
    timer = setTimeout(() => {
      panel = false
      suspend()
    }, afterPanel ? tail : 75)
  }

  function wake() {
    if (!ctx || muted || paused) return
    clearTimeout(timer)
    panel = false
    try {
      if (ctx.state !== 'running') ctx.resume().catch(() => {})
      if (active) return
      mixer ??= createMixer(ctx)
      mixer.fadeIn()
      active = true
    } catch {
      // Sound must never prevent flight on an unsupported audio device.
      dispose()
    }
  }

  function hush() {
    // Muting an already paused reader must also forget unplayed clues.
    const awake = active || panel
    active = false
    review = undefined
    const tail = mixer?.silence(!muted)
    if (awake) rest(!!tail)
  }

  async function panelCue(key, long) {
    if (!ctx || muted) return
    const duringPause = !active
    // The simulation remains paused throughout a transaction. Resume only
    // long enough to play the UI response, without reopening the world mix.
    if (ctx.state !== 'running') {
      if (duringPause) {
        clearTimeout(timer)
        panel = true
      }
      try { await ctx.resume() } catch {
        if (panel && ctx?.state !== 'running') rest(false)
        return
      }
      if (ctx?.state !== 'running') return
      // A device may acknowledge a wake after the user has already muted.
      if (!active && !panel) return rest(false)
      if (muted || (duringPause ? !panel : !active)) return
    }
    // Start the sleep timer on the audible side of device wake-up.
    if (duringPause) rest(true, key === 'seam' ? 2500 : 420)
    try {
      mixer ??= createMixer(ctx)
      mixer.panelCue(key, long)
    } catch { dispose() }
  }

  function unlock() {
    if (disposed) return
    if (!ctx) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Context) return
      try { ctx = new Context({ latencyHint: 'interactive' }) } catch { return }
      if (muted || paused) suspend()
    }
    wake()
  }

  function update(s, dt = 0) {
    if (paused !== !!s.paused) {
      paused = !!s.paused
      if (paused) hush()
      else wake()
    }
    if (active && ctx.state === 'running') {
      mixer.update(s, dt)
      if (review && review.pose === s.shore && review.place === s.place) mixer.event(review, s)
      review = undefined
    }
  }

  function event(e, s = {}) {
    // Successful exchange receipts can also arrive via the normal log bus.
    const key = e.type === 'log' && e.speaker === 'Exchange' ? 'trade' : e.type
    if (onSable(s) && (key === 'trade' || key === 'market')) return
    if (key === 'market' || key === 'trade' || key === 'tap' || key === 'dice' || key === 'seam') {
      if (e.ok === false || e.success === false || e.tone === 'warn') return
      if (s.paused && !paused) {
        paused = true
        hush()
      }
      const breaker = key === 'tap' && onSable(s) && s.shore.near === 'switchboard'
      return panelCue(breaker ? 'breaker' : key, e.long)
    }
    // The reader commits on one simulation tick while the audio clock is
    // still paused. Replaying a filed reading won't change voyage.records.
    if (key === 'inspect' && paused && !s.paused && !muted && ctx) {
      const ids = fieldSites(s)
      if (ids !== sites && ids.includes(e.id)) review = { type: key, id: e.id, pose: s.shore, place: s.place }
      return
    }
    if (active && !s.paused && ctx.state === 'running') mixer.event(e, s)
  }

  function mute(value) {
    if (muted === !!value) return
    muted = !!value
    if (muted) hush()
    else wake()
  }

  function dispose() {
    if (disposed) return
    disposed = true
    active = panel = false
    clearTimeout(timer)
    mixer?.dispose()
    ctx?.close().catch(() => {})
    ctx = mixer = review = undefined
  }

  return { unlock, update, event, mute, dispose }
}
