import { add, clamp, dot, forward, len, mul, sub, unrotate } from './math.mjs'

// Deep Survey Service • SC–07. An amber bearing identifies the selected fix.
// Keep the centre of the windshield clear on survey and freight legs.
const CYAN = '#76e3df', IVORY = '#f3eedc', AMBER = '#ffc068', CORAL = '#ff8277'
const MUTED = '#bad0d3', INK = 'rgba(3,12,23,.82)', GLASS = 'rgba(4,17,30,.73)'
const MONO = 'ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace'
const SANS = 'Deck, "Arial Narrow", Arial, sans-serif'
const TANK_KG = 1_115_140 // SC–07 rated capacity, independent of departure load
const HOLD_TEU = 8 // Four container slots per side in the APC fit
const DESTINATIONS = {
  orbit: 'Caldera', jovian: 'Pelagos', rocky: 'Vesper', moon: 'Nacre',
  deep: 'Deep space', belt: 'Asteroid belt', atmosphere: 'Upper atmosphere',
}
const course = id => (DESTINATIONS[id] || id || 'Unset').toUpperCase()
const DEG = Math.PI / 180, TURN = 2 * Math.PI
const finite = Number.isFinite
const fraction = n => clamp(n || 0, 0, 1)
const percent = n => Math.round(100 * fraction(n)) + '%'
const progressText = n => n >= 1 ? '100%' : Math.min(99, Math.round(100 * fraction(n))) + '%'
const bearing = n => String((Math.round(n) + 360) % 360).padStart(3, '0')
// Show the last tenth below either approach speed limit.
const speed = n => Math.abs(n) < 50 ? (Math.floor(Math.abs(n) * 10) / 10).toFixed(1) : Math.abs(n).toFixed()

function distance(m, limits) {
  // At the boundary display the same side of the limit as the check mark.
  if (limits && Math.abs(m - limits.radius) < 25) {
    const tenths = limits.strict ? Math.floor(m * 10) : Math.ceil(m * 10)
    return (tenths / 10).toFixed(1) + ' m'
  }
  return m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(m < 10000 ? 2 : 1) + ' km'
}

function label(c, value, x, y, size, color, align = 'left', font = MONO, limit = 0) {
  c.font = '600 ' + size + 'px ' + font
  c.textAlign = align
  const width = limit && c.measureText(value).width
  if (width > limit) {
    let n = Math.floor(value.length * limit / width)
    while (n > 1 && c.measureText(value.slice(0, n) + '…').width > limit) n--
    value = value.slice(0, n).trimEnd() + '…'
  }
  c.lineWidth = font === SANS ? 2 : 2.5
  c.strokeStyle = INK
  c.strokeText(value, x, y)
  c.fillStyle = color
  c.fillText(value, x, y)
}

function stroke(c, color, width) {
  if (width >= 1.5) {
    c.lineWidth = width + 2
    c.strokeStyle = INK
    c.stroke()
  }
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke()
}

function line(c, color, width, x, y, ...points) {
  c.beginPath()
  c.moveTo(x, y)
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
  stroke(c, color, width)
}

function arc(c, color, width, x, y, radius, start = 0, end = TURN) {
  c.beginPath()
  c.arc(x, y, radius, start, end)
  stroke(c, color, width)
}

function glass(c, x, y, w, h) {
  c.fillStyle = GLASS
  c.beginPath()
  c.roundRect(x, y, w, h, 6)
  c.fill()
}

function gauge(c, x, y, w, amount, color) {
  c.fillStyle = INK
  c.fillRect(x - .5, y - .5, w + 1, 5)
  c.fillStyle = 'rgba(126,177,185,.32)'
  c.fillRect(x, y, w, 4)
  c.fillStyle = color
  c.fillRect(x, y, w * fraction(amount), 4)
  c.fillStyle = INK
  for (let i = 1; i < 10; i++) c.fillRect(x + i * w / 10, y, 1.5, 4)
}

// Keep the shell's exclusions in CSS pixels even when the instruments scale.
// The final clip also protects against a banked ladder crossing the log.
function layout(c, width, height, s) {
  const jumping = s.nav.jumping || s.place === 'warp'
  const threat = !jumping && nextThreat(s)
  const tactical = !jumping && (!!threat || s.entities.some(e => e.hostile && !e.dead))
  const caution = s.damage.breach || s.damage.hull < 30 || (tactical && s.combat.overheated)
  const scale = clamp(Math.min(width / 1280, height / 720), .82, 1.35)
  c.scale(scale, scale)
  const w = width / scale, h = height / scale, cx = w / 2, cy = h / 2
  const top = (width >= 1700 ? 178 : 148) / scale, bottom = h - 72 / scale, gutter = 80 / scale
  const edge = clamp(width * .024, 15, 50)
  const orders = Math.max(400, Math.min(419, width * .52) + edge + 10) / scale
  const utility = Math.max(315, (caution ? width * .38 : 286) + edge) / scale
  const message = (width <= 630 ? w * .4 : Math.min(280 / scale, w * .27)) + 8
  const depth = width <= 630 ? 212 : width <= 850 || height <= 580 ? 134 : 178
  const log = [cx - gutter, cy, cx + gutter, h]
  const radio = [cx - message, Math.max(cy, h - depth / scale), cx + message, h]
  const blocks = [
    [0, 0, Math.min(w, orders), top],
    [Math.max(0, w - utility), 0, w, (caution ? 134 : Math.max(65, edge * .8 + 46)) / scale],
    log,
    // A crew transmission can be wider than the permanent centre gutter.
    radio,
  ]
  c.beginPath()
  c.rect(0, 0, w, bottom)
  c.clip()
  for (const [l, t, r, b] of blocks) {
    c.beginPath()
    c.rect(0, 0, w, h)
    c.rect(l, t, r - l, b - t)
    c.clip('evenodd')
  }
  const pad = clamp(w * .028, 14, 48)
  const lane = cx - gutter - pad - 12
  const compact = lane < 224 || bottom - top < 285
  const axis = compact ? top + 54 : clamp(cy, top + 86, bottom - 166)
  // Collision response can change velocity after the last flight tick. Read
  // the same conservative speed as the jump, approach and scoop interlocks.
  const shipSpeed = Math.max(s.flight.speed, len(s.flight.v))
  return { w, h, cx, cy, bottom, pad, gutter, lane, compact, axis, scale, blocks, log, radio,
    jumping, tactical, threat, shipSpeed, inlineWarning: threat && compact && width <= 630 }
}

function compass(c, l, q) {
  const { cx, blocks } = l
  const span = Math.min(168, cx - blocks[0][2] - 18, blocks[1][0] - cx - 18)
  if (span < 36) return
  const [x,,z] = forward(q)
  if (Math.hypot(x, z) < 1e-6) return // Heading is undefined at either pole.
  const yaw = Math.atan2(x, -z) / DEG
  for (let deg = Math.floor(yaw / 5) * 5 - 40; deg <= yaw + 40; deg += 5) {
    const dx = (deg - yaw) * 4.5
    if (Math.abs(dx) > span || Math.abs(dx) < 37) continue
    c.globalAlpha = .85 - .55 * (dx / span) ** 2
    const major = deg % 15 === 0
    line(c, CYAN, 1.2, cx + dx, 26, cx + dx, major ? 36 : 31)
    if (major && Math.abs(dx) > 47) label(c, bearing(deg), cx + dx, 47, 12, IVORY, 'center')
  }
  c.globalAlpha = 1
  glass(c, cx - 31, 17, 62, 28)
  label(c, bearing(yaw) + '°', cx + 2, 32, 17, IVORY, 'center')
  line(c, CYAN, 1.7, cx - 4, 51, cx, 47, cx + 4, 51)
  blocks.push([cx - span - 12, 0, cx + span + 12, 59])
}

// A small artificial horizon lives at the foot of the speed tape. Keep the
// full ladder and gunsight stowed until a threat calls for a fighting view.
function attitude(c, l, q) {
  const { cx, cy, h, compact, gutter } = l
  const up = unrotate(q, [0, 1, 0])
  const pitch = Math.asin(clamp(-up[2], -1, 1)) / DEG
  const roll = Math.atan2(up[0], up[1])
  if (!l.tactical) {
    if (compact) return
    const x = l.pad + 149, y = l.axis + 70
    c.save()
    c.translate(x, y)
    c.rotate(roll)
    c.globalAlpha = .68
    arc(c, MUTED, 1.2, 0, 0, 21, .2, Math.PI - .2)
    arc(c, MUTED, 1.2, 0, 0, 21, Math.PI + .2, TURN - .2)
    line(c, CYAN, 1.7, 0, -22, 0, -18)
    for (let a = -90; a <= 90; a += 10) {
      const dy = pitch - a
      if (Math.abs(dy) > 16) continue
      const reach = Math.min(a === 0 ? 18 : 10, Math.sqrt(324 - dy * dy))
      c.globalAlpha = Math.min(1, (18 - Math.abs(dy)) / 6)
      for (const side of [-1, 1]) {
        line(c, CYAN, a === 0 ? 1.7 : 1.2, side * 3, dy, side * reach, dy)
      }
    }
    c.restore()
    for (const side of [-1, 1]) line(c, IVORY, 1.7, x + side * 15, y, x + side * 24, y)
    const degrees = Math.round(pitch)
    label(c, (degrees > 0 ? '+' : '') + degrees + '°', x, y + 33, 12, IVORY, 'center')
    return
  }
  if (!compact && cx - l.pad > 416) {
    const inner = Math.max(96, gutter + 8), spacing = clamp(h / 98, 5, 10)
    c.save()
    c.translate(cx, cy)
    c.rotate(roll)
    for (let angle = -90; angle <= 90; angle += 5) {
      const delta = pitch - angle
      if (Math.abs(delta) >= 17) continue
      const y = delta * spacing
      const major = angle % 10 === 0, horizon = angle === 0
      const outer = inner + (horizon ? 60 : major ? 35 : 14)
      c.globalAlpha = (horizon ? .78 : major ? .58 : .35) * Math.min(1, (17 - Math.abs(delta)) / 7)
      // Broken rungs below the plane. Each end hook points towards level.
      for (const sign of [-1, 1]) {
        c.beginPath()
        c.moveTo(sign * inner, y)
        if (angle < 0) {
          c.lineTo(sign * (inner + (outer - inner) * .42), y)
          c.moveTo(sign * (inner + (outer - inner) * .58), y)
        }
        c.lineTo(sign * outer, y)
        if (major) c.lineTo(sign * outer, y + Math.sign(angle) * 6)
        stroke(c, CYAN, horizon ? 1.6 : 1.1)
        if (major) {
          c.save()
          c.translate(sign * (outer + 18), y)
          if (Math.abs(roll) > Math.PI / 2) c.rotate(Math.PI)
          label(c, (angle > 0 ? '+' : '') + angle, 0, 1, 11, CYAN, 'center')
          c.restore()
        }
      }
    }
    c.restore()
  }
  // An open sight leaves the contact visible and the lower message lane free.
  for (const side of [-1, 1]) {
    line(c, IVORY, 1.8, cx + side * 31, cy - 2, cx + side * 15, cy - 2, cx + side * 10, cy - 7)
  }
  line(c, IVORY, 2, cx, cy - 3, cx, cy - 1)
  line(c, CYAN, 1.6, cx, cy - 20, cx, cy - 15)
}

function tachometer(c, l, s) {
  const { pad: x, axis: y, compact, blocks, tactical, threat, shipSpeed: v } = l
  const { thrust, assist } = s.flight
  const mode = l.jumping ? 'INERTIAL' : assist ? 'ASSIST' : 'MANUAL'
  const color = assist ? AMBER : CYAN
  if (compact && y + 54 > l.radio[1] && l.radio[0] < x + 115) {
    // In short landscape the crew caption leaves only a narrow side rail.
    const mid = l.radio[0] / 2
    const warning = threat && (threat.missile ? 'MISSILE' : 'INCOMING')
    glass(c, 3, y - 23, mid * 2 - 6, 48)
    label(c, warning || mode, mid, y - 36, 11, warning ? CORAL : color, 'center', SANS)
    label(c, speed(v), mid, y - 7, 18, IVORY, 'center')
    label(c, 'm/s', mid, y + 12, 12, CYAN, 'center')
    if (threat) chevron(c, mid, y + 40, threat.angle, CORAL, true, threat.aft)
    else gauge(c, 4, y + 36, mid * 2 - 8, thrust, CYAN)
    blocks.push([0, y - 48, mid * 2, y + 55])
    return
  }
  if (!compact) {
    // Ten metres per second per graduation. The fixed index reads between ticks.
    for (let i = Math.max(0, Math.floor(v / 10) - 7); i <= v / 10 + 7; i++) {
      const dy = (v - 10 * i) * 1.22
      if (Math.abs(dy) > 83 || (!tactical && dy > 37)) continue
      const major = i % 5 === 0
      const extent = tactical || dy < 0 ? 83 : 37
      c.globalAlpha = .9 - .68 * (dy / extent) ** 2
      line(c, CYAN, 1.2, x + 127, y + dy, x + (major ? 140 : 133), y + dy)
      if (major) label(c, String(10 * i), x + 146, y + dy + 1, 12, IVORY)
    }
    c.globalAlpha = 1
    line(c, color, 1.8, x + 115, y - 5, x + 121, y, x + 115, y + 5)
  }
  glass(c, x, y - 22, 111, 44)
  if (l.inlineWarning) {
    label(c, threat.missile ? 'MISSILE' : 'INCOMING', x + 6, y - 36, 12, CORAL)
    chevron(c, x + 94, y - 36, threat.angle, CORAL, true, threat.aft)
  } else label(c, mode, x + 6, y - 36, 14, color, 'left', SANS)
  label(c, speed(v), x + 8, y + 1, 26, IVORY)
  label(c, 'm/s', x + 102, y + 5, 12, CYAN, 'right')
  function meter(name, at, level, tint) {
    label(c, name, x + 5, y + at, 13, MUTED, 'left', SANS)
    label(c, percent(level), x + 106, y + at, 13, tint, 'right')
    gauge(c, x + 5, y + at + 11, 101, level, tint)
  }
  meter('THRUST', 38, thrust, CYAN)
  if (!tactical && !compact && finite(s.power.propellant)) {
    const fuel = s.power.propellant / TANK_KG
    meter('FUEL', 71, fuel, fuel <= .2 ? AMBER : CYAN)
  }
  blocks.push([x - 4, y - (compact ? 47 : 86), x + (compact ? 116 : 175), y + (compact ? 58 : 112)])
}

function freight(c, l, trade) {
  if (!trade?.cargo) return
  const loose = Object.values(trade.cargo).reduce((n, qty) => n + qty, 0)
  const load = loose + (trade.contract?.qty ?? 0)
  if (!load) return
  const x = l.pad + 5, y = l.axis + 105
  label(c, 'HOLD', x, y, 13, MUTED, 'left', SANS)
  label(c, load + '/' + HOLD_TEU + ' TEU', x + 101, y, 12, IVORY, 'right')
  // Sealed freight occupies slots too. The survey cell fits in its own rack.
  for (let i = 0; i < HOLD_TEU; i++) {
    const left = x + i * 12 + (i >= HOLD_TEU / 2 ? 7 : 0)
    c.fillStyle = INK
    c.fillRect(left - 1, y + 10, 12, 8)
    c.fillStyle = i < loose ? CYAN : i < load ? AMBER : 'rgba(126,177,185,.32)'
    c.fillRect(left, y + 11, 10, 6)
  }
  l.blocks.push([x - 4, y, x + 105, y + 22])
}

function systems(c, l, s) {
  const { w, pad, lane, bottom, compact, blocks } = l
  const { hull, shield } = s.damage
  const { heat, missiles } = s.combat
  // The shell owns repair announcements. Hull damage takes priority over
  // the hold until the ship has been made sound.
  if (!l.tactical) {
    if (hull < 100 && !compact) {
      label(c, 'HULL', pad + 5, l.axis + 105, 13, MUTED, 'left', SANS)
      label(c, percent(hull / 100), pad + 106, l.axis + 105, 13, hull <= 35 ? CORAL : AMBER, 'right')
    } else if (!compact) freight(c, l, s.trade)
    return
  }
  const width = Math.min(218, lane), y = Math.min(bottom - 23, l.axis + 145)
  if (width < 92 || (compact && y < l.axis + 111)) return
  const right = w - pad - width
  function row(x, y, name, level, color) {
    label(c, name, x, y, 13, MUTED, 'left', SANS)
    if (width > 138) gauge(c, x + 58, y - 3, width - 105, level, color)
    label(c, percent(level), x + width, y, 13, color, 'right')
  }
  row(pad, y - 23, 'SHIELD', shield / 100, shield <= 20 ? CORAL : CYAN)
  row(pad, y, 'HULL', hull / 100, hull <= 35 ? CORAL : IVORY)
  row(right, y - 23, 'HEAT', heat, heat >= .85 ? CORAL : AMBER)
  label(c, 'MISSILES', right, y, 13, MUTED, 'left', SANS)
  label(c, String(missiles), right + 66, y, 14, missiles > 0 ? IVORY : CORAL)
  if (width >= 170) {
    label(c, 'PROBES', right + width - 74, y, 13, MUTED, 'left', SANS)
    label(c, String(s.survey.probes), right + width, y, 14, CYAN, 'right')
  }
  if (s.power.weapons === 0) label(c, 'WEAPONS OFF', w - pad, y - 49, 12, CORAL, 'right')
  blocks.push([0, y - 58, pad + width + 6, bottom], [right - 6, y - 58, w, bottom])
}

// Flight tasks take priority over the survey module's idle key hints. The
// radius of a station or collection stream is part of the entry condition.
function approach(e, phase) {
  if (e.id === 'site') return { task: 'LAND', radius: e.r + 450, max: 45 }
  if (e.id === 'stream') return { task: 'SCOOP', radius: e.r + 600, max: 45 }
  if (e.id === 'gate') return { task: 'JUMP', radius: 650, max: 45 }
  if ((e.id === 'pod' || e.kind === 'pod') && (!phase || phase === 'pod')) {
    return { task: 'RESCUE', radius: 400, max: 25, strict: true }
  }
  if (e.id === 'station' || e.kind === 'station') return { task: 'DOCK', radius: e.r + 450, max: 45 }
}

function telemetry(s, e, m) {
  const offset = sub(e.p, s.flight.p), r = len(offset)
  const range = finite(m?.range) ? m.range : r
  const closing = finite(m?.closing) ? m.closing : -dot(offset, sub(e.v, s.flight.v)) / (r || 1)
  if (e.hostile) {
    const { lockId, lock } = s.combat
    const level = lockId && lockId !== e.id ? 0 : fraction(lock)
    const status = level === 1 ? 'LOCKED' : level ? 'LOCK' : 'NO LOCK'
    return { range, closing, status, level, color: level === 1 ? AMBER : CORAL }
  }

  // Campaign can select another fix in the tick that finished a survey.
  const survey = s.survey
  const current = !survey.target || survey.target === e.id
  const remote = !e.scanned && survey.active.find(p => p.target === e.id && p.phase !== 'return' && p.phase !== 'dock')
  const level = e.scanned ? 0 : fraction(current ? survey.progress : remote?.progress)
  const limits = approach(e, s.mission?.phase)
  let status
  if (level || remote?.phase === 'scanning') {
    status = remote?.id && !(current && survey.direct) ? remote.id + ' SCANNING' : 'SCANNING'
  } else if (remote?.phase === 'launch') status = remote.id + ' LAUNCHING'
  else if (remote) status = remote.id && remote.p
    ? remote.id + ' OUTBOUND  ' + distance(len(sub(e.p, remote.p))) : 'PROBE EN ROUTE'
  else if (limits) return { range, closing, limits }
  else if (e.scanned) status = 'SCANNED'
  else if (current && survey.hint && survey.canScan === undefined) status = survey.hint
  else if (range > 1500) status = 'SCAN WITHIN 1.50 km'
  else if (dot(offset, forward(s.flight.q)) < r * Math.cos(40 * DEG) - 1e-8) status = 'ALIGN WITHIN 40°'
  else status = 'IN SCAN CONE'
  return { range, closing, status, level, color: CYAN }
}

// The same chart marks appear over the scene and in the selected bearing.
function glyph(c, e, x, y, color) {
  c.save()
  c.translate(x, y)
  if (e.id === 'stream') {
    c.beginPath()
    for (const dy of [-5, 0, 5]) {
      c.moveTo(-8, dy + 1)
      c.bezierCurveTo(-3, dy - 5, 3, dy + 5, 8, dy - 1)
    }
    stroke(c, color, 1.6)
  } else if (e.id === 'site') {
    arc(c, color, 1.6, 0, 15, 13, Math.PI * 1.29, Math.PI * 1.71)
    line(c, color, 1.6, -2, 2, -2, -8, 5, -5, -2, -2)
  } else if (e.id === 'station' || e.kind === 'station') {
    line(c, color, 1.6, -6, -4, 0, -7, 6, -4, 6, 4, 0, 7, -6, 4, -6, -4)
    line(c, color, 1.6, -9, 0, -3, 0)
    line(c, color, 1.6, 3, 0, 9, 0)
  } else if (e.id === 'gate') {
    arc(c, color, 1.7, 0, 0, 7, .7 * Math.PI, 2.3 * Math.PI)
    line(c, color, 1.6, 0, 7, 0, -1)
  } else if (e.kind === 'pod') {
    c.beginPath()
    c.roundRect(-4.5, -8, 9, 16, 4.5)
    stroke(c, color, 1.6)
    line(c, color, 1.5, -4, -2, 4, -2)
  } else {
    line(c, color, 1.6, -6, 0, 0, -6, 6, 0, 0, 6, -6, 0)
    if (e.scanned) arc(c, CYAN, 1.6, 0, 0, 1)
  }
  c.restore()
}

function limitsRow(c, a, b, y, { task, radius, max, strict }, range, shipSpeed) {
  const narrow = b - a < 190
  label(c, task, a, y, narrow ? 13 : 14, MUTED, 'left', SANS)
  function condition(end, value, met) {
    if (!narrow) {
      const x = end - 58
      if (met) line(c, CYAN, 1.6, x - 3, y, x - 1, y + 2, x + 4, y - 3)
      else arc(c, AMBER, 1.5, x, y, 3)
    }
    label(c, value, end, y, narrow ? 11 : 12, met ? CYAN : AMBER, 'right')
  }
  condition(b - (narrow ? 62 : 76), (strict ? '<' : '≤') + radius + ' m', strict ? range < radius : range <= radius)
  condition(b, '<' + max + ' m/s', shipSpeed < max)
}

function manifest(s, e, limits) {
  if (limits?.task === 'DOCK' && finite(s.trade?.credits)) {
    const job = s.trade.contract
    if (job?.to === s.place && finite(job?.reward)) return ['ON DELIVERY', '+' + job.reward + ' cr']
    return ['BALANCE', s.trade.credits + ' cr']
  }
  if (e.id === 'stream' && finite(s.power.propellant)) {
    const space = Math.max(0, TANK_KG - s.power.propellant)
    return s.scoop?.complete ? ['COLLECTION', 'COMPLETE'] : ['TANK SPACE', (space / 1000).toFixed(1) + ' t']
  }
  if (e.id === 'gate') return ['COURSE', course(s.mission?.jumpTo)]
  if (!limits && finite(s.survey.probes)) return ['PROBES', s.survey.probes + ' ready']
}

function trackReadout(c, l, s, e, data) {
  const { w, pad, blocks, log, radio } = l
  const { range, closing, status, level, color, limits } = data
  const besideOrders = w - pad - blocks[0][2] - 5
  const width = Math.min(226, w - pad * 2 - 129, besideOrders >= 172 ? besideOrders : Infinity)
  if (width < 159) return
  const x = w - pad - width
  // On a small display the right-hand instrument can fit alongside the
  // orders. Compress only its leading, keeping the numerals at full size.
  const top = x < blocks[0][2] ? blocks[0][3] : blocks[1][3]
  const floor = x < log[2] ? l.cy : x < radio[2] ? radio[1] : l.bottom
  const k = clamp((floor - top) / 138, .8, 1)
  const y = clamp(l.axis, top + 68 * k, floor - 68 * k)
  const a = x + 14, b = x + width - 14
  glass(c, x, y - 67 * k, width, 134 * k)
  line(c, AMBER, 1.8, a, y - 67 * k, a + 28, y - 67 * k)
  label(c, (e.name || e.id).toUpperCase(), a + 26, y - 45 * k, 17, AMBER, 'left', SANS, b - a - 26)
  label(c, 'RANGE', a, y - 13 * k, 14, MUTED, 'left', SANS)
  label(c, distance(range, limits), b, y - 14 * k, 21, IVORY, 'right')
  const radial = Math.abs(closing) < .1 ? 'RANGE RATE' : closing > 0 ? 'CLOSING' : 'OPENING'
  label(c, radial, a, y + 11 * k, 14, MUTED, 'left', SANS)
  label(c, speed(closing) + ' m/s', b, y + 11 * k, 15, IVORY, 'right')
  if (limits) {
    line(c, 'rgba(167,203,208,.3)', 1, a, y + 27 * k, b, y + 27 * k)
    limitsRow(c, a, b, y + 46 * k, limits, range, l.shipSpeed)
  } else {
    const progress = e.hostile || level > 0
    label(c, status, a, y + (progress ? 38 : 43) * k, 14, color, 'left', SANS, b - a - (progress ? 40 : 0))
    if (progress) {
      label(c, progressText(level), b, y + 38 * k, 13, color, 'right')
      gauge(c, a, y + 51 * k, b - a, level, color)
    }
  }
  const extra = !l.tactical && !l.compact && y + 100 < floor && manifest(s, e, limits)
  if (extra) {
    label(c, extra[0], a, y + 88, 14, MUTED, 'left', SANS)
    label(c, extra[1], b, y + 88, 13, IVORY, 'right')
  }
  blocks.push([x - 4, y - 70 * k, w, y + (extra ? 101 : 70 * k)])
  // Paint the chart key after trying to place the bearing on the windshield.
  return [a + 8, y - 45 * k]
}

function transit(c, l, nav) {
  const { w, axis, pad } = l
  if (w < 360) return
  const x = w - pad - 186
  glass(c, x, axis - 36, 186, 72)
  label(c, 'TRANSIT', x + 13, axis - 17, 13, CYAN, 'left', SANS)
  label(c, progressText(nav.progress), x + 173, axis - 17, 12, CYAN, 'right')
  label(c, course(nav.destination), x + 13, axis + 3, 16, IVORY)
  gauge(c, x + 13, axis + 18, 160, nav.progress, CYAN)
}

function chevron(c, x, y, angle, color, double, aft) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  line(c, color, 2.2, -4, -8, 6, 0, -4, 8)
  if (double) line(c, color, 1.6, -10, -7, -1, 0, -10, 7)
  if (aft) line(c, color, 1.6, -15, -4, -15, 4)
  c.restore()
}

// The shot queue can already be drained by the time we paint. Also test
// hostile trajectories in the ship's moving frame, limited by remaining TTL.
function nextThreat(s) {
  const { p, v, q } = s.flight
  let threat, missile = false, soonest = Infinity
  for (const bolt of s.combat.bolts) {
    if (!bolt.enemy || bolt.ttl <= 0) continue
    const d = sub(bolt.p, p), dv = sub(bolt.v, v)
    const t = -dot(d, dv) / dot(dv, dv)
    if (!(t > 0) || t >= soonest) continue
    const guided = bolt.kind === 'missile'
    if (!guided && len(add(d, mul(dv, Math.min(t, bolt.ttl)))) > 33) continue
    threat = d
    missile = guided
    soonest = t
  }
  const shot = s.combat.incoming?.[0]
  if (!threat && shot?.from) threat = sub(shot.from, p)
  if (!threat) return
  const [x, y, z] = unrotate(q, threat)
  const angle = Math.hypot(x, y) < Math.abs(z) * .05 ? (z > 0 ? Math.PI / 2 : -Math.PI / 2) : Math.atan2(-y, x)
  return { angle, missile, aft: z > 0 }
}

function incoming(c, l, { angle, missile, aft }) {
  const title = (missile ? 'MISSILE' : 'INCOMING') + (aft ? '  AFT' : '')
  const slots = [
    [l.cx, l.cy - Math.min(154, l.cy * .46)],
    [l.blocks[0][2] + 91, l.blocks[1][3] + 35],
    [l.cx, l.axis + 92], [l.cx, l.cy - 44], [l.w - l.pad - 82, l.axis + 92],
  ]
  const slot = slots.find(([a, b]) => clear(l, a, b, 81, 17))
  if (!slot) {
    // Narrow portrait screens may only have room for a stacked warning.
    const a = (l.cx - l.gutter) / 2, b = l.bottom - 96
    chevron(c, a, b, angle, CORAL, true, aft)
    label(c, missile ? 'MISSILE' : 'INCOMING', a, b + 20, 11, CORAL, 'center')
    l.blocks.push([0, b - 16, l.cx - l.gutter, b + 28])
    return
  }
  const [a, b] = slot
  glass(c, a - 79, b - 15, 158, 30)
  chevron(c, a - 57, b, angle, CORAL, true, false)
  label(c, title, a + 12, b + 1, 13, CORAL, 'center')
  l.blocks.push([a - 81, b - 17, a + 81, b + 17])
}

function overlaps([left, top, right, bottom], x, y, rx, ry) {
  return x + rx > left && x - rx < right && y + ry > top && y - ry < bottom
}

function clear(l, x, y, rx, ry = rx, sight = false) {
  if (!(x >= rx && x <= l.w - rx && y >= ry && y <= l.bottom - ry)) return false
  for (const block of l.blocks) {
    // At the sight the upper half of the brackets is intentionally open below.
    if ((block === l.log || block === l.radio) && sight && y <= l.cy + ry * .35) continue
    if (overlaps(block, x, y, rx, ry)) return false
  }
  return true
}

// Work inwards from the edge on the supplied bearing. A target occluded by
// shell text gets the same cue, without projecting a false contact over it.
function edge(c, l, m, e, x, y, selected) {
  const color = selected ? AMBER : e.hostile ? CORAL : CYAN
  const visible = m.visible && !m.behind && finite(x) && finite(y)
  if (visible && y >= l.cy && y < l.bottom - 18 && Math.abs(x - l.cx) < l.gutter + 21) {
    // Bracket the log at the actual elevation of a hidden contact. A pair
    // straddling the centreline means the pilot is already aligned in yaw.
    const sides = selected && Math.abs(x - l.cx) < 12 ? [-1, 1] : [x < l.cx ? -1 : 1]
    let placed = false
    for (const side of sides) {
      const a = l.cx + side * (l.gutter + 21)
      if (!clear(l, a, y, 18)) continue
      if (sides.length === 1 && !e.hostile) {
        // A landing site under the log stays on the correct side of the bow.
        // An inward turn arrow here would suggest steering away from it.
        glyph(c, e, a, y, color)
        line(c, color, 1.6, a - side * 12, y, a - side * 18, y)
      } else chevron(c, a, y, side < 0 ? 0 : Math.PI, color, selected && l.tactical, false)
      l.blocks.push([a - 14, y - 14, a + 14, y + 14])
      placed = true
    }
    if (placed) return
  }
  const angle = finite(m.angle) ? m.angle : Math.atan2(y - l.cy, x - l.cx)
  const dx = Math.cos(angle), dy = Math.sin(angle)
  const reach = Math.min((l.cx - 23) / Math.abs(dx),
    (dy < 0 ? l.cy - 23 : l.bottom - l.cy - 23) / Math.abs(dy),
    visible ? Math.hypot(x - l.cx, y - l.cy) : Infinity)
  const margin = m.behind ? 18 : selected ? 15 : 12
  for (let d = reach; d >= margin; d -= 8) {
    let a = l.cx + dx * d
    const b = l.cy + dy * d
    const besideLog = b > l.cy - margin && Math.abs(a - l.cx) < l.gutter + 21
    if (besideLog) a = l.cx + (dx < 0 ? -1 : 1) * (l.gutter + 21)
    if (!clear(l, a, b, margin)) continue
    chevron(c, a, b, angle, color, selected, m.behind)
    l.blocks.push([a - 14, b - 14, a + 14, b + 14])
    return
  }
  // In a shallow viewport, the orders and radio can meet at the horizon.
  // Fall back to a direction indicator in the target readout itself.
  return angle
}

// Let the arch contract smoothly as a nearby station approaches a label.
// In the last sliver of sky, keep just the landmark's chart symbol.
function markRadius(l, x, y, e, range, arch) {
  const cap = e.hostile ? 4 : 11
  let r = Math.min(10 + l.h * e.r / Math.max(1, range), x - 3, l.w - x - 3, y - cap)
  if (!arch) r = Math.min(r, l.bottom - y - cap)
  for (const block of l.blocks) {
    if (block === l.log || block === l.radio) continue
    const [left, top, right, bottom] = block
    if (arch && y <= top) continue
    const horizontal = Math.max(left - x, x - right) - 3
    const vertical = Math.max(top - y, y - bottom) - cap
    r = Math.min(r, Math.max(horizontal, vertical))
  }
  return clamp(r, 18, 52)
}

function selectedMark(c, l, x, y, r, e, data) {
  if (e.hostile) {
    c.beginPath()
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        c.moveTo(x + sx * (r - 11), y + sy * r)
        c.lineTo(x + sx * (r - 4), y + sy * r)
        c.lineTo(x + sx * r, y + sy * (r - 4))
        c.lineTo(x + sx * r, y + sy * (r - 11))
      }
    }
    stroke(c, AMBER, 1.9)
    line(c, CORAL, 1.8, x - 5, y - r - 3, x, y - r + 1, x + 5, y - r - 3)
  } else {
    // An open arch crowns the landmark. Nothing covers its centre or base.
    const gap = Math.asin(12 / r)
    arc(c, AMBER, 1.7, x, y, r, Math.PI + .22, 1.5 * Math.PI - gap)
    arc(c, AMBER, 1.7, x, y, r, 1.5 * Math.PI + gap, TURN - .22)
    glyph(c, e, x, y - r, AMBER)
  }
  if (data.level > 0) {
    const overLog = y + r > l.cy && Math.abs(x - l.cx) < l.gutter + r
    const start = overLog ? Math.PI : -Math.PI / 2
    arc(c, data.color, 1.9, x, y, r - 4, start, start + (overLog ? Math.PI : TURN) * data.level)
  }
}

function symbol(c, x, y, e, objective) {
  if (e.hostile) {
    line(c, CORAL, 1.9, x - 8, y - 2, x, y - 8, x + 8, y - 2)
    line(c, CORAL, 1.9, x - 3, y + 6, x + 3, y + 6)
  } else {
    c.globalAlpha = objective ? 1 : .67
    glyph(c, e, x, y, CYAN)
    if (objective) line(c, CYAN, 1.6, x - 6, y - 14, x + 6, y - 14)
    c.globalAlpha = 1
  }
}

function lead(c, l, f, e, m, x, y, r) {
  // A shell-projected intercept, when available, uses its exact camera and
  // ballistics. Otherwise show a labelled one-second relative motion vector.
  // Never imply a muzzle velocity that the combat module hasn't supplied.
  let a, b
  if (m.lead !== undefined) {
    if (!m.lead || m.lead.behind || m.lead.visible === false) return
    a = m.lead.x / l.scale
    b = m.lead.y / l.scale
  } else {
    const p = unrotate(f.q, sub(e.p, f.p)), v = unrotate(f.q, sub(e.v, f.v))
    const next = add(p, v)
    if (p[2] >= -1 || next[2] >= -1) return
    const u = -p[0] / p[2], t = p[1] / p[2]
    // Calibrate the angular scale against the projected contact where possible.
    const focal = ((x - l.cx) * u + (y - l.cy) * t) / (u * u + t * t)
    const k = focal > .3 * l.h && focal < 2 * l.h ? focal : l.cy / Math.tan(30 * DEG)
    a = x + k * (-next[0] / next[2] - u)
    b = y + k * (next[1] / next[2] - t)
  }
  const d = Math.hypot(a - x, b - y)
  if (d < 7 || !clear(l, a, b, 11, 11, true)) return
  if (!m.lead && !clear(l, a, b - 16, 11, 6)) return
  if (d > r + 14) {
    const dx = (a - x) / d, dy = (b - y) / d
    c.save()
    c.setLineDash([2, 5])
    line(c, CYAN, 1.1, x + dx * r, y + dy * r, a - dx * 9, b - dy * 9)
    c.restore()
  }
  arc(c, CYAN, 1.7, a, b, 6)
  line(c, CYAN, 1.6, a - 10, b, a - 6, b)
  line(c, CYAN, 1.6, a + 6, b, a + 10, b)
  if (!m.lead) label(c, '1 s', a, b - 16, 10, CYAN, 'center')
  l.blocks.push([a - 11, b - 22, a + 11, b + 11])
}

function contacts(c, l, s, markers) {
  const entities = new Map()
  for (const e of s.entities) if (!e.dead) entities.set(e.id, e)
  const target = markers.find(m => m.selected) || markers.find(m => m.id === s.target)
  const selected = entities.get(target?.id ?? s.target)
  let data, key, fallbackBearing
  if (selected) {
    data = telemetry(s, selected, target)
    key = trackReadout(c, l, s, selected, data)
  }
  if (l.threat && !l.inlineWarning) incoming(c, l, l.threat)
  const firstSymbol = l.blocks.length
  const tracks = []
  for (const m of markers) {
    const e = entities.get(m.id)
    if (!e) continue
    const priority = m === target ? 3 : m.objective ? 2 : e.hostile ? 1 : 0
    if (!priority && (!m.visible || m.behind || e.kind === 'rock')) continue
    tracks.push({ m, e, priority })
  }
  tracks.sort((a, b) => b.priority - a.priority || a.m.range - b.m.range)
  for (const { m, e, priority } of tracks) {
    const chosen = m === target
    const inView = m.visible && !m.behind
    const x = m.x / l.scale, projectedY = m.y / l.scale
    const y = chosen || e.hostile ? projectedY : projectedY - 12
    const arch = chosen && !e.hostile && !data.level
    const r = chosen && inView ? markRadius(l, x, y, e, data.range, arch) : m.objective ? 14 : 10
    const height = chosen && !e.hostile ? r + 11 : r + 3
    // A navigation arch occupies only the sky above the fix. A progress
    // ring or hostile bracket needs the same clearance below it as above.
    const rise = arch ? height / 2 : 0
    if (!inView || !clear(l, x, y - rise, r + 3, height - rise, y <= l.cy + height * .35)) {
      if (!priority) continue
      // A contact behind another symbol is still on screen. Suppress the
      // lower-priority glyph instead of inventing another turning cue.
      if (inView && l.blocks.some((b, i) => i >= firstSymbol && overlaps(b, x, y, r + 3, r + 3))) continue
      if (chosen && inView && !e.hostile && clear(l, x, y, 11)) {
        glyph(c, e, x, y, AMBER)
        l.blocks.push([x - 11, y - 11, x + 11, y + 11])
        continue
      }
      const angle = edge(c, l, m, e, x, projectedY, chosen)
      if (chosen) fallbackBearing = angle
      continue
    }
    if (chosen) {
      if (e.hostile) lead(c, l, s.flight, e, m, x, y, r)
      selectedMark(c, l, x, y, r, e, data)
    } else symbol(c, x, y, e, m.objective)
    l.blocks.push([x - r, y - height, x + r, y + r])
  }
  if (key) {
    if (!finite(fallbackBearing)) glyph(c, selected, ...key, selected.hostile ? CORAL : AMBER)
    else if (target.visible && !target.behind &&
      Math.hypot(target.x / l.scale - l.cx, target.y / l.scale - l.cy) < 10) {
      // An obscured fix dead ahead has no meaningful turn direction.
      chevron(c, key[0] - 8, key[1], 0, AMBER)
      chevron(c, key[0] + 8, key[1], Math.PI, AMBER)
    } else chevron(c, ...key, fallbackBearing, AMBER, true, target.behind)
  }
}

export function paintHUD(c, w, h, s, markers = []) {
  if (!(w > 0 && h > 220) || s.view === 'walk' || s.landed || s.voyage?.docked ||
    s.voyage?.outside || s.approach?.active || s.scoop?.active) return
  c.save()
  try {
    c.lineJoin = c.lineCap = 'round'
    c.textBaseline = 'middle'
    c.globalAlpha = 1
    c.setLineDash([])
    const l = layout(c, w, h, s)
    tachometer(c, l, s)
    systems(c, l, s)
    if (l.jumping) {
      transit(c, l, s.nav)
    } else {
      compass(c, l, s.flight.q)
      attitude(c, l, s.flight.q)
      contacts(c, l, s, markers)
    }
  } finally {
    c.restore()
  }
}
