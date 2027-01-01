import { clamp, dist, dot, forward, norm, sub } from './math.mjs'
import {
  GATE_RANGE, GATE_SPEED, ITINERARY, SECTORS, TRANSIT_SECONDS,
  courseHazard, flightHold, jumpStatus, shipSpeed
} from './navigation.mjs'

const shapes = {
  ship: 'M0 -11 8 8 0 5 -8 8Z M0 5V10',
  gate: 'M-3 -8H-8V8H-3 M3 -8H8V8H3 M-5 0H5 M1 -4 5 0 1 4',
  station: 'M-7 -7H7V7H-7Z M-3 0H3 M0 -3V3',
  site: 'M-9 6H9 M-5 -7V3 M5 -7V3 M-5 -2H5',
  stream: 'M-9 -5q4 -4 9 0t9 0M-9 0q4 -4 9 0t9 0M-9 5q4 -4 9 0t9 0',
  beacon: 'M0 -8 7 0 0 8 -7 0Z M0 -2V2',
  buoy: 'M-7 0A7 7 0 1 0 7 0A7 7 0 1 0 -7 0 M0 -10V-4 M0 4V10 M-3 0H3',
  derelict: 'M-8 -1 -2 -7H6L2 -1H-8 M8 1 2 7H-6L-2 1H8',
  pod: 'M-6 -5 -3 -8H3L6 -5V5L3 8H-3L-6 5Z M-3 0H3 M0 -3V3',
  drone: 'M0 -7 9 6 0 3 -9 6Z M0 5V9',
  cache: 'M0 -8 7 -4V4L0 8 -7 4V-4Z M-7 -4 0 0 7 -4 M0 0V8',
  rock: 'M-6 -2 -3 -6 4 -5 6 1 3 6 -5 4Z'
}
const fixes = {
  gate: { label:'Exit buoy', radius:() => GATE_RANGE },
  station: { label:'Station', radius:e => e.r + 450, action:'dock', button:'Dock' },
  site: { label:'Landing site', radius:e => e.r + 450, action:'land', button:'Land' },
  stream: { label:'Gas stream', radius:e => e.r + 600, action:'scoop', button:'Scoop' }
}
const fixFor = e => e && Object.hasOwn(fixes,e.id) ? fixes[e.id] : undefined
const symbol = e => shapes[fixFor(e) ? e.id : e.kind] || shapes.beacon
const ink = e => e.hostile ? 'var(--danger)' : e.kind === 'rock' ? 'var(--muted)' : 'var(--aqua)'
const name = e => e.name || e.id
const range = n => n >= 1000 ? `${(n / 1000).toFixed(n < 10000 ? 2 : 1)} km` : `${Math.round(n)} m`
const signed = n => n > 0 ? `+${n}` : String(n).replace('-', '−')
const degrees = (x,z) => Math.hypot(x,z) < 1e-6 ? '—' :
  String((360 + Math.round(Math.atan2(x,-z) * 180 / Math.PI)) % 360).padStart(3,'0') + '°'
const escape = str => String(str).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const round = n => Math.round(n * 10) / 10

// X is right, -Z is up. Keep the scale isotropic. A course frame includes
// both endpoints even when the helm is steering away from the contact.
function fit(ship, contacts, w, h) {
  let [left,,top] = ship
  let right = left, bottom = top
  for (const { p: [x,,z] } of contacts) {
    left = Math.min(left,x)
    right = Math.max(right,x)
    top = Math.min(top,z)
    bottom = Math.max(bottom,z)
  }
  const scale = Math.min((w - Math.min(180, w * .34)) / Math.max(1000, right - left),
    (h - Math.min(116, h * .30)) / Math.max(1000, bottom - top))
  return { x: (left + right) / 2, z: (top + bottom) / 2, scale }
}

function gridStep(metres) {
  const unit = 10 ** Math.floor(Math.log10(metres))
  return [1,2,5,10].find(m => m * unit >= metres) * unit
}

function graticule(w, h, sx, sy, scale) {
  const metres = gridStep(clamp(h / 6, 36, 78) / scale)
  const step = metres * scale
  let grid = '', ticks = '', rings = ''
  for (let x = (sx % step + step) % step; x < w; x += step) {
    grid += `M${round(x)} 0V${h}`
    ticks += `M${round(x)} 0v6M${round(x)} ${h}v-6`
  }
  for (let y = (sy % step + step) % step; y < h; y += step) {
    grid += `M0 ${round(y)}H${w}`
    ticks += `M0 ${round(y)}h6M${w} ${round(y)}h-6`
  }
  // Only draw rings that can intersect the glass, even when panned far away.
  const near = Math.hypot(sx - clamp(sx,0,w), sy - clamp(sy,0,h))
  const far = Math.hypot(Math.max(sx,w-sx), Math.max(sy,h-sy))
  for (let i = Math.max(1,Math.ceil(near / step)); i * step < far; i++) {
    rings += `<circle r="${round(i * step)}" opacity="${i === 1 ? .36 : .16}"/>`
  }
  let rose = ''
  for (let a = 0; a < 360; a += 5) {
    const r = a * Math.PI / 180
    const l = a % 30 ? 3 : 8
    rose += `M${round(step*Math.sin(r))} ${round(-step*Math.cos(r))}l${round(-l*Math.sin(r))} ${round(l*Math.cos(r))}`
  }
  return `<g stroke="var(--aqua)" fill="none">
    <path d="${grid}" opacity=".095"/><path d="${ticks}" opacity=".45"/>
    <g transform="translate(${sx} ${sy})">${rings}<path d="${rose}" opacity=".55"/></g>
    <path d="M${sx} 0V${h}M0 ${sy}H${w}" stroke-dasharray="2 5" opacity=".28"/>
  </g>
  <g transform="translate(19 ${h-17})" fill="var(--muted)">
    <path d="M0 -5V0H${round(step)}V-5M${round(step/2)} 0v-3" stroke="currentColor" fill="none"/>
    <text y="-10">${range(metres)}</text>
  </g>`
}

function plot(s, contacts, selected, frame, w, h) {
  const { scale } = frame
  const project = p => [round(w/2 + (p[0] - frame.x)*scale), round(h/2 + (p[2] - frame.z)*scale)]
  const { p, v, q } = s.flight
  const hazard = courseHazard(s,selected)
  const [sx,sy] = project(p)
  const [fx,,fz] = forward(q)
  const heading = Math.atan2(fx,-fz) * 180 / Math.PI
  const visible = (x,y,r) => x > -r && y > -r && x < w+r && y < h+r
  const marks = contacts.map(e => {
    const [x,y] = project(e.p)
    return { e, x, y, r: round((e.r || 0) * scale) }
  })
  const occupied = [[sx-17,sy-17,sx+17,sy+17], [0,h-50,180,h]]
  let vectors = '', outlines = '', course = '', icons = '', labels = ''
  function vector(x,y,velocity,color) {
    const dx = round(velocity[0]*scale*10), dy = round(velocity[2]*scale*10)
    if (Math.hypot(dx,dy) < 12) return
    vectors += `<g stroke="${color}" opacity=".78"><path d="M${x} ${y}l${dx} ${dy}"/>
      <circle cx="${round(x+dx)}" cy="${round(y+dy)}" r="2" fill="${color}"/></g>`
  }
  vector(sx,sy,v,'var(--ivory)')
  if (selected) {
    const [tx,ty] = project(selected.p)
    const dx = tx-sx, dy = ty-sy
    const d = Math.hypot(dx,dy)
    if (d > 30) {
      course = `<g transform="translate(${sx} ${sy}) rotate(${Math.atan2(dy,dx)*180/Math.PI})"
        fill="none" stroke="var(--amber)" stroke-width="1.5">
        <path d="M14 0H${round(d-15)}" stroke-dasharray="8 5" opacity=".82"/>
        <path d="M${round(d/2-4)} -4l5 4 -5 4" /></g>`
    }
    // The drawn approach envelope is the cut through a sphere at ship height.
    const limit = fixFor(selected)?.radius(selected) ?? (selected.kind === 'pod' ? 400 :
      !selected.hostile && !selected.scanned && selected.kind !== 'rock' ? 1500 : 0)
    const radius = Math.sqrt(Math.max(0, limit**2 - (selected.p[1] - p[1])**2)) * scale
    if (radius > 12) course += `<circle cx="${tx}" cy="${ty}" r="${round(radius)}" stroke="var(--amber)"
      fill="var(--amber)" fill-opacity=".035" stroke-dasharray="3 4" stroke-opacity=".7"/>`
  }
  for (const {e,x,y,r} of marks) {
    const color = e === hazard ? 'var(--danger)' : ink(e)
    if (r > 6 && visible(x,y,r)) outlines += `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"
      fill-opacity=".08" stroke="${color}" stroke-opacity=".32"/>`
    if (!visible(x,y,18)) continue
    occupied.push([x-14,y-14,x+14,y+14])
    vector(x,y,e.v,ink(e))
    const active = e === selected
    const order = e.id === s.mission.targetId
    const icon = `<g data-contact="${escape(e.id)}" transform="translate(${x} ${y})" fill="var(--sea)" stroke-width="1.6">
      <title>${escape(name(e))} · ${range(dist(p,e.p))}</title>
      <circle r="18" fill="transparent"/>
      ${active ? '<path d="M-13 -6v-7h7M6 -13h7v7M13 6v7h-7M-6 13h-7v-7" stroke="var(--amber)" fill="none"/>' : ''}
      ${order ? '<path d="M-4 -20h8l-4 5Z" fill="var(--amber)"/>' : ''}
      ${e === hazard ? '<circle r="12" stroke="var(--danger)" fill="none"/>' : ''}
      <path d="${symbol(e)}" stroke="${active && !e.hostile ? 'var(--amber)' : color}"/>
    </g>`
    icons = active ? icons + icon : icon + icons
  }

  // First claim readable label space for the proposed course, then for orders
  // and threats. Contacts without room for a tag remain in the index.
  const important = marks.filter(({e}) => e === selected || e === hazard || e.kind !== 'rock')
  important.sort((a,b) => Number(b.e === selected) - Number(a.e === selected))
  for (const {e,x,y} of important) {
    if (!visible(x,y,0)) continue
    const active = selected === e
    const label = name(e).length > 22 ? name(e).slice(0,21) + '…' : name(e)
    const width = Math.max(active ? 76 : 0, label.length * 7.1) + 6
    const height = active ? 34 : 18
    for (const [lx,ly] of [[x+21,y-height/2],[x-21-width,y-height/2],[x+21,y+16],[x-21-width,y-16-height],
      [x+21,y-16-height],[x-21-width,y+16]]) {
      if (lx < 4 || ly < 4 || lx+width > w-4 || ly+height > h-4) continue
      if (occupied.some(([l,t,r,b]) => lx < r && lx+width > l && ly < b && ly+height > t)) continue
      occupied.push([lx,ly,lx+width,ly+height])
      labels += `<g data-contact="${escape(e.id)}" transform="translate(${round(lx+3)} ${round(ly+13)})"
        fill="${active ? 'var(--amber)' : e === hazard ? 'var(--danger)' : ink(e)}">
        <text>${escape(label)}${active ? `<tspan x="0" dy="15">${range(dist(p,e.p))}</tspan>` : ''}</text></g>`
      break
    }
  }
  const ship = `<g transform="translate(${sx} ${sy}) rotate(${heading})" stroke="var(--ivory)" pointer-events="none">
    <path d="M0 -13V-${Math.max(w,h)}" stroke-dasharray="2 6" opacity=".5"/>
    <path d="${shapes.ship}" stroke-width="1.6" fill="var(--ivory)"/></g>`
  return graticule(w,h,sx,sy,scale) + outlines + course + vectors + icons + ship + labels
}

// The system view uses schematic distances to keep the whole survey in view.
// Each stop has a separate silhouette, so the route remains usable in dim light.
const worlds = {
  orbit: {
    note: 'Caldera Exchange · Survey cells and cargo trade',
    size: .88, color: '#ac5843',
    face: `<path fill="#eb9662" d="M-23-12L-6-19 5-14 4-9 11-6 6-3 0-5-7 1-15-4-22-2Z
      M-15 4L-7 2 1 7 5 15-3 21-13 14Z M12-2L22-6 19 11 9 12 6 5Z"/>
      <g fill="none" stroke="#733949" stroke-width="1.7"><circle cx="-6" cy="-6" r="5"/><circle cx="-6" cy="-6" r="3"/></g>
      <path fill="none" stroke="#ffcc78" d="M-19 7L-7 4-3 8 6 3 10 6 18 4M8-15L3-10 10-5 6 3"/>`
  },
  jovian: {
    note: 'Pelagos Anchorage · Gas collection and trade',
    size: 1.19, color: '#de9867',
    face: `<g transform="rotate(14)" fill="none">
      <path d="M-20-17Q0-10 20-17M-22-8Q0-1 22-8M-22 5Q0 11 22 5M-18 16Q0 20 18 16" stroke="#f1d29e" stroke-width="5"/>
      <path d="M-22-11Q-3-5 23-11M-22-1Q-1 5 22-1M-22 10Q-5 15 22 10" stroke="#a3493f" stroke-width="2.4"/>
      <path d="M-20-5C-9-4-3 1 20-5M-22 3Q2 7 21 2M-19 13Q-3 18 20 12" stroke="#ffe2bc"/>
      <ellipse cx="6" cy="5" rx="6" ry="3" fill="#a74737" stroke="#fac88f"/><ellipse cx="5" cy="5" rx="3" ry="1.3" fill="#ef955e"/>
    </g>`
  },
  rocky: {
    note: 'Surface landing · Field survey',
    size: .84, color: '#c98a52',
    face: `<path fill="#90534a" d="M-20-14L-9-10-6-4 4-6 9-1 5 5 7 18-5 20-9 9-20 8Z M8-23L8-13 15-5 22-9Z"/>
      <path fill="#efc686" d="M-14-17L-5-19 9-14 2-11-4-8ZM-4 5L-1-1 6 1 13-5 20-3 21 8 13 5 10 10 1 9Z"/>
      <path stroke="#6f4242" stroke-width="1.7" fill="none" d="M-20 10L-9 5-4 9 3 4 6-1 10-3 12-10 18-12"/>
      <path stroke="#ffdaa1" fill="none" d="M-20 9L-8 3-4 7 2 2 6-3 9-4 12-12 18-13"/>`
  },
  moon: {
    note: 'Lunar landing · Abandoned outpost',
    size: .71, color: '#c2c9cd',
    face: `<path fill="#94a2b2" d="M-20-10L-10-14-9-7 2-6 4-1-5 5-3 18-16 14ZM8-16L15-18 20-6 16-3 9-6Z"/>
      <g fill="#748796" stroke="#e5e5d8" stroke-width="1.3">
        <circle cx="-6" cy="-5" r="6"/><circle cx="10" cy="7" r="4"/><circle cx="-1" cy="12" r="3"/>
        <circle cx="6" cy="-11" r="2"/><circle cx="-14" cy="3" r="2.5"/>
      </g><path d="M-8 17L-4 4 1 2 8-15" fill="none" stroke="#f2f1e0"/>`
  },
  rings: {
    note: 'Ice shoals · Survey relay',
    size: .92, color: '#5aa7b8',
    face: `<g transform="rotate(-21)" fill="none">
      <path d="M-21-13Q0-7 21-13M-21 2Q0 7 21 2M-21 14Q0 17 21 14" stroke="#99dcda" stroke-width="5"/>
      <path d="M-21-5Q0-1 21-5M-21 10Q0 14 21 10" stroke="#39778f" stroke-width="3"/>
    </g>`
  },
  earth: {
    note: 'Home orbit · Meridian Station',
    size: .95, color: '#2779b1',
    face: `<path fill="#85ad87" d="M-21-10L-15-16-6-18-1-12-9-7-8-2-4 1-13 2-20-5Z
      M-7 2L-1 3 0 9-7 17-8 8-12 4ZM6-14L20-15 22-1 15 3 10-2 6 0 10 9 5 15 1 6 0-2 4-6Z"/>
      <path d="M-19-10Q-12-3-1-8T21-8M-24 4Q-12-1-1 5T20 4M-15 15Q-4 10 7 16" fill="none" stroke="#e1f3ee" stroke-width="2" opacity=".75"/>
      <path fill="#e1f3ee" d="M-18-20H20L6-16-3-13-10-17ZM-20 18L4 16 16 20H-20Z"/>`
  },
  belt: {
    note: 'Prospector cache · Basalt shoals',
    size: .82, color: '#9c8b7a',
    face: `<path d="M-20-8L-8-19 8-11 4-3-4 0-13 1ZM-10 10L-1 5 16 8 5 20-9 17Z" fill="#6a5852"/>`
  },
  deep: {
    note: 'Lantern Depot · Cargo trade',
    size: .72, color: '#365472',
    face: `<g stroke="#a1dce3" fill="none" stroke-width="2">
      <path d="M0-18V18M-18 0H18M-7-7H7V7H-7Z"/><circle r="13"/>
    </g><circle r="3" fill="white"/>`
  },
  atmosphere: {
    note: 'Estuary tide station · Surface access',
    size: .92, color: '#838dc2',
    face: `<path d="M-22-10Q-5 0 24-13M-22 1Q-10 8 24-1M-22 12Q0 17 21 9" stroke="#d0bdde" stroke-width="6" fill="none"/>`
  }
}

function surveyNote(s, key) {
  if (key === 'orbit' && s.trade?.cell) return 'Caldera Exchange · Survey cell aboard'
  if (key === 'jovian' && s.scoop?.complete) return 'Pelagos Anchorage · Collection pass complete'
  if (key === 'rocky' && s.evidence?.vesper) return 'Surface landing · Field evidence logged'
  if (key === 'moon' && s.evidence?.nacre) return 'Lunar outpost · Investigation complete'
  if (key === 'rings' && s.stats?.rescued) return 'Ice shoals · Survivor aboard'
  return worlds[key].note
}

function skyDefs(id) {
  return `<defs>
    <clipPath id="${id}-disc"><circle r="20"/></clipPath>
    <radialGradient id="${id}-phase" cx=".2" cy=".5" r=".79">
      <stop stop-color="#fffbd4" stop-opacity=".35"/><stop offset=".34" stop-color="#fff" stop-opacity="0"/>
      <stop offset=".79" stop-color="#021021" stop-opacity=".66"/><stop offset="1" stop-color="#030e1b" stop-opacity=".94"/>
    </radialGradient>
    <radialGradient id="${id}-corona">
      <stop stop-color="#ffe5a8"/><stop offset=".16" stop-color="#ffae51" stop-opacity=".6"/>
      <stop offset=".44" stop-color="#ff863c" stop-opacity=".13"/><stop offset="1" stop-color="#ec7430" stop-opacity="0"/>
    </radialGradient>
  </defs>`
}

function worldArt(key, id, angle) {
  const {color,face} = worlds[key]
  const ring = side => `<g transform="rotate(-21)" fill="none">
    <path d="M-35 0A35 9 0 0 ${side} 35 0" stroke="#8eaea9" stroke-width="5"/>
    <path d="M-35 0A35 9 0 0 ${side} 35 0M-40 0A40 11 0 0 ${side} 40 0" stroke="#eae6c4" stroke-width="1.3"/>
  </g>`
  const rings = key === 'rings'
  let satellites = ''
  if (key === 'jovian') satellites = '<circle cx="-24" cy="-9" r="2" fill="#f1d5ae"/><circle cx="25" cy="5" r="1.4" fill="#eeae84"/>'
  if (key === 'belt') satellites = '<path fill="#cbad95" d="M-30 6l4-5 4 6-3 5ZM20-13l4-5 6 4-3 5ZM22 10l3-2 1 5-4 1Z"/>'
  return `${rings ? ring(1) : ''}<g clip-path="url(#${id}-disc)">
    <circle r="20" fill="${color}"/>${face}
    <circle r="20" transform="rotate(${angle})" fill="url(#${id}-phase)"/>
    </g><circle r="20" fill="none" stroke="${color}" stroke-opacity=".76" stroke-width=".85"/>
    ${rings ? ring(0) : satellites}`
}

// Percentages leave space below each body for real, keyboard-focusable labels.
// On narrow screens the outward track folds back along the lower edge.
const courseLayout = [[.118,.49],[.232,.175],[.488,.122],[.736,.185],[.864,.47],[.552,.741]]
const freeLayout = [[.113,.44],[.208,.145],[.467,.178],[.739,.14],[.882,.436],[.532,.74],
  [.195,.736],[.37,.466],[.807,.728]]
const foldedCourse = [[.17,.19],[.50,.16],[.83,.19],[.83,.635],[.5,.68],[.17,.635]]
const foldedFree = [[.17,.43],[.17,.125],[.5,.125],[.83,.125],[.83,.43],[.5,.735],
  [.17,.735],[.5,.43],[.83,.735]]
const twoDigits = n => String(n).padStart(2,'0')

function stars(w,h) {
  // A fixed sidereal background keeps the same landmarks when changing scale.
  let faint = '', bright = ''
  for (let i = 1; i <= 210; i++) {
    const x = round((i * .61803399 % 1) * w)
    const y = round((Math.sin(i * 17) * 371.8 % 1 + 1) % 1 * h)
    if (i % 19) faint += `M${x} ${y}h.35`
    else bright += `M${x} ${y}m-2 0h4m-2 -2v4`
  }
  return `<g stroke="#b5e4ec" stroke-linecap="round">
    <path d="${faint}" stroke-width="1.2" opacity=".43"/><path d="${bright}" opacity=".6"/>
    <path d="M10 22V10H22 M${w-22} 10h12v12 M10 ${h-22}v12h12 M${w-22} ${h-10}h12v-12" opacity=".48"/>
  </g>`
}

function primary(id, x, y, radius) {
  return `<g transform="translate(${x} ${y}) scale(${radius/20})">
    <circle r="116" fill="url(#${id}-corona)"/>
    <path d="M-83 0H83M0-63V63M-27-27L27 27M-27 27L27-27" stroke="#ffcb78" stroke-opacity=".54"/>
    <circle r="24" fill="none" stroke="#ffcc8a" stroke-opacity=".5" stroke-dasharray="1 3"/>
    <circle r="19" fill="#ffd485"/><circle r="16" fill="#fff4c0"/>
    <circle cx="-1" cy="-1" r="12" fill="#ffffe8"/>
  </g>`
}

function track(a,b,state,progress) {
  const dx = b.x-a.x, dy = b.y-a.y
  const length = Math.hypot(dx,dy)
  const bend = Math.min(.27, 72 / length)
  const cx = (a.x+b.x)/2 + dy*bend, cy = (a.y+b.y)/2 - dx*bend
  const t = progress ?? .5, u = 1-t
  const x = round(u*u*a.x + 2*t*u*cx + t*t*b.x)
  const y = round(u*u*a.y + 2*t*u*cy + t*t*b.y)
  const angle = Math.atan2(u*(cy-a.y)+t*(b.y-cy), u*(cx-a.x)+t*(b.x-cx)) * 180 / Math.PI
  const d = `M${a.x} ${a.y}Q${round(cx)} ${round(cy)} ${b.x} ${b.y}`
  const color = state === 'done' ? 'var(--aqua)' : state === 'next' ? 'var(--amber)' : '#91b6c6'
  const dash = state === 'done' ? 'none' : state === 'next' ? '9 5' : '2 6'
  const line = `<g data-leg="${state}" fill="none" stroke="${color}" opacity="${state === 'later' ? .68 : 1}">
    ${state === 'next' ? `<path d="${d}" opacity=".12" stroke-width="7"/>` : ''}
    <path d="${d}" stroke-width="${state === 'next' ? 2.4 : 1.6}" stroke-dasharray="${dash}"/>
  </g>`
  const pointer = `<g transform="translate(${x} ${y}) rotate(${round(angle)})">
    ${progress == null ? `<path d="M-5-5L2 0-5 5" fill="var(--sea)" stroke="${color}" stroke-width="2"/>` :
      `<path d="${shapes.ship}" transform="rotate(90)" fill="var(--ivory)" stroke="var(--sea)" stroke-width="2"/>`}
  </g>`
  return { line, pointer }
}

function mapSystem(ui, s, id, focus) {
  const w = ui.sky.clientWidth || 840, h = ui.sky.clientHeight || 460
  const free = s.mode === 'sandbox'
  const compact = w < 620 || h < (free ? 390 : 308)
  const tight = free && h < 274
  const layout = free ? (compact ? foldedFree : freeLayout) : (compact ? foldedCourse : courseLayout)
  const radius = clamp(Math.min(w * .036, h * .064), 11, 44)
  const sx = round(w * (free ? compact ? .664 : .55 : .483)), sy = round(h * .45)
  const crossing = s.nav.jumping || s.place === 'warp'
  const here = s.place === 'berth' ? 'orbit' : s.place === 'warp' && !free ?
    ITINERARY[ITINERARY.indexOf(s.nav.destination)-1] : s.place
  const leg = ITINERARY.indexOf(here)
  const next = crossing ? s.nav.destination : free ? ui.sector.value : ITINERARY[leg+1]
  const active = focus || (crossing ? next : here)
  const keys = free ? Object.keys(SECTORS) : ITINERARY
  const nodes = new Map()
  let orbits = '', bodies = '', tracks = '', pointers = ''
  ui.sky.toggleAttribute('data-compact',compact)
  ui.sky.toggleAttribute('data-tight',tight)
  for (const [i,key] of keys.entries()) {
    const [xFrac,yFrac] = layout[i]
    const r = round(Math.min(radius * worlds[key].size, tight ? Math.max(7,h/6-17) : Infinity))
    const x = round(xFrac*w)
    const y = tight ? round((Math.floor(3*yFrac)+.5)*h/3-10) :
      round(clamp(yFrac*h, r+10, h-r-(compact ? 41 : 51)))
    const done = !free && (i < leg || s.mission.result === 'won')
    const state = done ? 'done' : key === here ? 'here' : key === next ? 'next' : 'later'
    const color = state === 'here' || state === 'next' ? 'var(--amber)' :
      state === 'done' ? 'var(--aqua)' : '#7d9faf'
    nodes.set(key,{x,y,state})
    const angle = Math.atan2(y-sy,x-sx) * 180 / Math.PI
    // A different inclination at each stop keeps neighbouring orbits distinct.
    // Solve for the semi-major axis so each ellipse passes through its marker.
    const tilt = -11 + (i % 4)*6, rad = tilt * Math.PI / 180
    const k = clamp(h / w * (.83 + i%3 * .14),.3,.82)
    const rx = Math.hypot((x-sx)*Math.cos(rad)+(y-sy)*Math.sin(rad),
      ((y-sy)*Math.cos(rad)-(x-sx)*Math.sin(rad))/k)
    orbits += `<ellipse cx="${sx}" cy="${sy}" rx="${round(rx)}" ry="${round(rx*k)}"
      transform="rotate(${tilt} ${sx} ${sy})" fill="none" stroke="${color}" stroke-opacity="${key === active ? .38 : .17}"/>`
    const halo = r + (compact ? 4 : 8)
    bodies += `<g transform="translate(${x} ${y})">
      <circle r="${halo}" fill="#071622" stroke="${color}" stroke-width="${state === 'here' ? 2 : 1}"
        stroke-dasharray="${state === 'next' ? '4 3' : 'none'}"/>
      ${key === active ? `<path d="M-${halo} 0h-6M${halo} 0h6M0-${halo}v-6" stroke="var(--ivory)" stroke-width="2"/>` : ''}
      <g transform="scale(${r/20})">${worldArt(key,id,round(angle))}</g>
    </g>`
    let button = ui.stops.children[i]
    if (!button) {
      button = ui.stops.ownerDocument.createElement('button')
      button.type = 'button'
      button.innerHTML = '<b></b><small></small>'
      ui.stops.append(button)
    }
    const marker = { here:'Here', next:free ? 'Selected' : 'Next', done:'✓ Done', later:'' }[state]
    button.dataset.world = key
    button.dataset.state = state
    button.title = surveyNote(s,key)
    button.style.left = x + 'px'
    button.style.top = y - halo + 'px'
    button.style.minWidth = Math.max(36, key === 'rings' ? 4*r : 2*halo) + 'px'
    button.style.paddingTop = 2 * halo + 3 + 'px'
    button.setAttribute('aria-pressed',String(key === active))
    button.setAttribute('aria-label',[SECTORS[key],free ? '' : `Stop ${i+1}`,marker].filter(Boolean).join(' · '))
    if (key === here) button.setAttribute('aria-current','location')
    else button.removeAttribute('aria-current')
    const short = key === 'atmosphere' ? 'Estuary' : key === 'belt' ? 'Belt' : SECTORS[key]
    write(button.firstElementChild,compact ? short : SECTORS[key])
    write(button.lastElementChild, [free ? '' : twoDigits(i+1),marker].filter(Boolean).join(' · '))
  }
  while (ui.stops.children.length > keys.length) ui.stops.lastElementChild.remove()
  const path = free ? [here,next] : keys
  for (let i=1; i < path.length; i++) {
    const a = nodes.get(path[i-1]), b = nodes.get(path[i])
    if (!a || !b || a === b) continue
    const state = b.state === 'here' ? 'done' : b.state
    const progress = crossing && state === 'next' ? s.nav.progress : null
    const {line,pointer} = track(a,b,state,progress)
    tracks += line
    pointers += pointer
  }
  ui.orbits.setAttribute('viewBox',`0 0 ${w} ${h}`)
  ui.orbits.innerHTML = skyDefs(id) + stars(w,h) + orbits + primary(id,sx,sy,radius*.72) + tracks + bodies + pointers
  const record = nodes.has(active) ? active : keys[0]
  const index = ITINERARY.indexOf(record)
  write(ui.position, free ? 'Free survey' : `Stop ${twoDigits(index+1)} / ${twoDigits(ITINERARY.length)}`)
  write(ui.world, SECTORS[record])
  write(ui.description,surveyNote(s,record))
  write(ui.next, next && SECTORS[next] ? `${crossing ? 'Inbound' : free ? 'Transfer' : 'Next'} · ${SECTORS[next]}` :
    free ? 'Select a sector' : s.mission.result === 'won' ? 'Survey complete' : 'Final approach')
}

const css = `
.dr-chart {
  --sea:#071724; --ivory:#f3edda; --aqua:#76e3df; --amber:#ffc068; --danger:#ff8e79;
  --muted:#9db7be; --rule:#74c8ce38; --mono:var(--game-mono,monospace);
  position:absolute; inset:0; display:flex; overflow:auto; padding:clamp(8px,2.5vmin,36px);
  background:linear-gradient(155deg,#020c17dc,#020914a8); color:var(--ivory);
  font:14px/1.3 var(--game-sans,Arial,sans-serif); font-variant-numeric:tabular-nums;
  pointer-events:auto; color-scheme:dark; user-select:none; isolation:isolate;
}
.dr-chart, .dr-chart * { box-sizing:border-box }
.dr-chart [hidden] { display:none!important }
.dr-chart .dc-table {
  margin:auto; width:100%; max-width:1700px; min-width:0; height:100%; min-height:504px; max-height:1050px;
  display:grid; grid-template-rows:auto minmax(0,1fr) auto; grid-template-columns:minmax(0,1fr);
  background:#081724f7; box-shadow:0 24px 90px #0009; border:1px solid #76e3df55; border-top:2px solid var(--aqua);
}
.dr-chart button, .dr-chart select {
  font:600 14px/1.2 var(--game-sans,Arial,sans-serif); letter-spacing:.01em;
  color:var(--ivory); padding:7px 13px; margin:0; cursor:pointer; background:transparent;
  border:1px solid var(--rule); border-radius:0; min-height:36px; min-width:36px; touch-action:manipulation;
}
.dr-chart button:hover:enabled, .dr-chart select:hover:enabled { color:var(--ivory); background:#76e3df1a; border-color:var(--aqua) }
.dr-chart :is(button,select):focus-visible { outline:2px solid var(--amber); outline-offset:-3px }
.dr-chart :is(button,select):disabled { cursor:default; color:#7e949e; background:transparent; border-color:#7897ab30 }
.dr-chart .dc-primary:enabled { background:var(--aqua); color:var(--sea); border-color:var(--aqua) }
.dr-chart .dc-primary:hover:enabled { background:var(--ivory); color:var(--sea) }
.dr-chart .dc-kicker, .dr-chart small {
  font:500 11px/1.3 var(--mono); text-transform:uppercase; letter-spacing:.10em; color:var(--muted);
}
.dr-chart small { display:block; font-size:10px; margin-bottom:4px }
.dr-chart .dc-header, .dr-chart .dc-foot, .dr-chart .dc-bar, .dr-chart .dc-top, .dr-chart .dc-key,
.dr-chart .dc-line, .dr-chart .dc-values, .dr-chart .dc-buttons, .dr-chart .dc-travel {
  display:flex; align-items:center; gap:12px
}
.dr-chart .dc-header, .dr-chart .dc-foot { padding:13px 20px; gap:18px; background:linear-gradient(105deg,#10304477,transparent) }
.dr-chart .dc-header { border-bottom:1px solid var(--rule) }
.dr-chart .dc-header svg { width:46px; height:46px; color:var(--aqua) }
.dr-chart .dc-header h2 { margin:2px 0 0; font:500 clamp(21px,2vw,28px)/1.1 var(--game-sans,Arial,sans-serif); letter-spacing:-.025em }
.dr-chart .dc-switch { display:flex; margin-left:clamp(12px,4vw,70px); gap:1px }
.dr-chart .dc-switch button { display:flex; align-items:center; gap:9px; padding-inline:16px; color:var(--muted); border:0; border-bottom:2px solid transparent }
.dr-chart .dc-switch button[aria-pressed=true] { color:var(--aqua); border-color:var(--aqua); background:#76e3df0e }
.dr-chart .dc-switch svg { width:21px; height:21px; color:inherit; fill:none; stroke:currentColor; stroke-width:1.5 }
.dr-chart .dc-sector { margin-left:auto; text-align:right; font-size:17px }
.dr-chart .dc-close { display:flex; align-items:center; gap:16px; font-weight:400 }
.dr-chart .dc-close b { font:21px/1 var(--mono); color:var(--aqua) }
.dr-chart .dc-body { display:grid; min-height:0; grid-template-columns:minmax(0,1fr) clamp(340px,29vw,420px) }
.dr-chart .dc-atlas {
  display:grid; grid-template-rows:minmax(0,1fr) auto; grid-template-columns:minmax(0,1fr); min-height:0; min-width:0;
  background:radial-gradient(ellipse at 47% 51%,#22435457,transparent 62%),linear-gradient(158deg,#071520,#102b3b 59%,#061523);
}
.dr-chart .dc-sky { position:relative; min-height:0; isolation:isolate; overflow:hidden }
.dr-chart .dc-sky>svg, .dr-chart .dc-stops { position:absolute; inset:0; width:100%; height:100% }
.dr-chart .dc-stops button, .dr-chart .dc-stops button:hover:enabled {
  display:block; position:absolute; transform:translateX(-50%); margin:0; padding:0 5px 3px;
  background:transparent; border:0; color:var(--ivory); white-space:nowrap;
  font:500 clamp(15px,1.25vw,21px)/1.18 var(--game-sans,Arial,sans-serif);
  text-shadow:0 0 4px #02101b, 0 1px 3px #02101b, 0 0 10px #02101b;
}
.dr-chart .dc-stops button b { font-weight:600 }
.dr-chart .dc-stops button:hover:enabled b, .dr-chart .dc-stops button[aria-pressed=true] b { color:#fff; text-decoration:underline; text-underline-offset:3px }
.dr-chart .dc-stops small { color:var(--muted); font-size:11px; letter-spacing:.07em; margin:3px 0 0 }
.dr-chart .dc-stops button[data-state=here] :is(b,small), .dr-chart .dc-stops button[data-state=next] small { color:var(--amber) }
.dr-chart .dc-stops button[data-state=done] small { color:var(--aqua) }
.dr-chart .dc-sky[data-compact] button, .dr-chart .dc-sky[data-compact] button:hover:enabled { font-size:13px; padding-inline:2px }
.dr-chart .dc-sky[data-compact] small { font-size:10px; margin:1px 0 0 }
.dr-chart .dc-sky[data-tight] small { display:none }
.dr-chart .dc-record { display:flex; gap:18px; align-items:center; padding:9px 16px; border-top:1px solid var(--rule); background:#04152299 }
.dr-chart .dc-record strong { font-size:16px; color:var(--ivory); font-weight:500 }
.dr-chart .dc-record span { font-size:13px; line-height:1.3; color:#c3d5d7 }
.dr-chart .dc-record .dc-kicker { margin-left:auto; color:var(--amber); text-align:right }
.dr-chart .dc-record>div { flex:none }
.dr-chart .dc-brief { min-height:0; padding:clamp(18px,4vmin,40px); border-left:1px solid var(--rule); align-content:center; overflow:auto }
.dr-chart .dc-brief .dc-kicker { color:var(--amber) }
.dr-chart .dc-brief ol { list-style:none; padding:0; margin:25px 0 0 6px }
.dr-chart .dc-brief li { position:relative; padding:0 0 clamp(20px,4vmin,42px) 20px; border-left:1px dashed var(--rule); color:#b6cdd2; line-height:1.4 }
.dr-chart .dc-brief li:last-child { padding-bottom:0; border-color:transparent }
.dr-chart .dc-brief li::before { content:''; position:absolute; left:-6px; top:6px; width:9px; height:9px; transform:rotate(45deg); background:var(--sea); border:1px solid var(--aqua) }
.dr-chart .dc-brief li:first-child::before { background:var(--amber); border-color:var(--amber) }
.dr-chart .dc-brief b { display:block; margin-bottom:5px; color:var(--ivory); font-size:17px; font-weight:500 }
.dr-chart .dc-feed:empty::before { content:'No local signals'; display:block; padding:16px; color:var(--muted) }
.dr-chart .dc-field, .dr-chart .dc-index { grid-template-columns:minmax(0,1fr) }
.dr-chart .dc-field {
  min-height:0; min-width:0; display:grid; grid-template-rows:auto minmax(0,1fr) auto;
  background:radial-gradient(ellipse at 50% 45%,#103442 0,#0b2332 54%,#071824 100%);
}
.dr-chart .dc-bar, .dr-chart .dc-top, .dr-chart .dc-key { justify-content:space-between; padding:6px 14px; background:#06152244 }
.dr-chart .dc-bar { border-bottom:1px solid var(--rule) }
.dr-chart .dc-bar strong { color:var(--ivory); font-weight:500 }
.dr-chart .dc-buttons { gap:5px }
.dr-chart .dc-bar button, .dr-chart .dc-top button { font:500 12px/1 var(--mono); padding:6px 10px; color:var(--aqua) }
.dr-chart .dc-bar button[aria-pressed=true] { border-color:var(--aqua); background:#76e3df12 }
.dr-chart .dc-bar button[data-cmd=out], .dr-chart .dc-bar button[data-cmd=in] { font-size:19px; padding:6px }
.dr-chart .dc-scope { display:block; width:100%; height:100%; min-height:0; overflow:hidden; color:var(--muted); cursor:grab; touch-action:none }
.dr-chart .dc-scope:active { cursor:grabbing }
.dr-chart .dc-scope text { font:11px var(--mono); paint-order:stroke; stroke:var(--sea); stroke-width:3px; stroke-linejoin:round }
.dr-chart .dc-scope [data-contact] { cursor:pointer }
.dr-chart .dc-scope [data-contact]:hover { color:var(--ivory); filter:brightness(1.4) }
.dr-chart .dc-key { border-top:1px solid var(--rule); color:var(--muted); padding-block:9px; font:12px var(--mono) }
.dr-chart .dc-key b { color:var(--ivory); font-weight:400 }
.dr-chart .dc-index { min-height:0; min-width:0; display:grid; grid-template-rows:auto minmax(0,1fr) auto; border-left:1px solid var(--rule) }
.dr-chart .dc-top { border-bottom:1px solid var(--rule) }
.dr-chart .dc-feed { min-width:0; min-height:0; overflow:auto; scrollbar-width:thin; scrollbar-color:#71b6bc66 transparent; overscroll-behavior:contain }
.dr-chart .dc-row {
  display:flex; gap:10px; align-items:center; width:100%; border:0; border-left:3px solid transparent;
  text-align:left; padding:9px 14px 9px 11px; font-weight:400; min-height:41px;
}
.dr-chart .dc-row svg { flex:none; width:22px; height:22px }
.dr-chart .dc-row[data-order] span::before { content:'▸ '; color:var(--amber) }
.dr-chart .dc-row span, .dr-chart .dc-line strong, .dr-chart .dc-state { overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.dr-chart .dc-row b { flex:none; margin-left:auto; color:var(--muted); font:12px var(--mono) }
.dr-chart .dc-row[aria-pressed=true] { background:linear-gradient(90deg,#ffc06820,#ffc0680a); border-color:var(--amber) }
.dr-chart .dc-row[aria-pressed=true], .dr-chart .dc-row[aria-pressed=true] b { color:var(--amber) }
.dr-chart .dc-fix { padding:16px; border-top:1px solid var(--rule); background:#0d2331; min-width:0 }
.dr-chart .dc-state { color:var(--amber) }
.dr-chart .dc-line { justify-content:space-between; margin:5px 0 13px }
.dr-chart .dc-line strong { font-size:20px; font-weight:500; letter-spacing:-.01em }
.dr-chart .dc-line b { flex:none; color:var(--amber); font:16px var(--mono) }
.dr-chart .dc-values { justify-content:space-between; font:14px var(--mono) }
.dr-chart .dc-fix p { margin:12px 0; min-height:2.6em; color:#c6dbdc; font-size:13px; line-height:1.3 }
.dr-chart .dc-fix p[data-warning] { color:var(--danger); overflow-wrap:anywhere }
.dr-chart .dc-fix .dc-buttons button { flex:1 1 0; padding-inline:6px }
.dr-chart .dc-foot { border-top:1px solid var(--rule); min-height:74px }
.dr-chart .dc-foot svg { color:var(--aqua); width:30px; height:30px; flex-shrink:0 }
.dr-chart .dc-status { flex:1; min-width:0 }
.dr-chart .dc-status strong { font-weight:500; font-size:17px; color:var(--aqua) }
.dr-chart .dc-status div { margin-top:3px; color:#c6dbdc; font-size:13px }
.dr-chart .dc-terms { display:flex; gap:clamp(14px,3vw,56px); font:15px var(--mono) }
.dr-chart .dc-terms b { font-weight:400; color:var(--aqua) }
.dr-chart .dc-terms b[data-out] { color:var(--amber) }
.dr-chart .dc-foot button { min-width:118px; min-height:40px }
.dr-chart .dc-foot button.dc-priority:enabled { background:var(--amber); border-color:var(--amber); color:var(--sea) }
.dr-chart .dc-foot button.dc-priority:enabled:hover { background:var(--ivory) }
.dr-chart .dc-travel select { min-width:0; background:var(--sea); height:40px }
.dr-chart .dc-travel option { background:var(--sea) }
@media (max-height:660px), (max-width:960px) {
  .dr-chart { padding:8px }
  .dr-chart .dc-header, .dr-chart .dc-foot { padding:8px 12px; gap:12px }
  .dr-chart .dc-header svg { width:36px; height:36px }
  .dr-chart .dc-switch { margin-left:0 }
  .dr-chart .dc-switch button { padding-inline:9px }
  .dr-chart .dc-switch svg { display:none }
  .dr-chart .dc-record { gap:12px; padding:8px 10px }
  .dr-chart .dc-record .dc-kicker { display:none }
  .dr-chart .dc-body { grid-template-columns:minmax(0,1fr) 305px }
  .dr-chart .dc-fix { padding:11px 13px }
  .dr-chart .dc-line { margin:3px 0 8px }
  .dr-chart .dc-fix p { margin:8px 0 }
  .dr-chart .dc-foot { min-height:60px }
  .dr-chart .dc-foot button { min-width:90px; padding-inline:8px }
  .dr-chart .dc-bar, .dr-chart .dc-key { padding:6px 8px }
  .dr-chart .dc-key { font-size:11px }
  .dr-chart .dc-detail, .dr-chart .dc-foot svg { display:none }
}
@media (max-width:720px) {
  .dr-chart { padding:4px }
  .dr-chart .dc-table { min-height:680px }
  .dr-chart .dc-header { padding:6px 8px 0; gap:6px; flex-wrap:wrap }
  .dr-chart .dc-switch { order:1; flex:1 1 100% }
  .dr-chart .dc-switch button { flex:1; justify-content:center }
  .dr-chart .dc-record { gap:12px; padding:6px 10px }
  .dr-chart .dc-record strong { font-size:14px }
  .dr-chart .dc-record small { font-size:9px; margin-bottom:0 }
  .dr-chart .dc-record span { font-size:12px }
  .dr-chart .dc-brief { padding:12px 18px; border-left:0; border-top:1px solid var(--rule) }
  .dr-chart .dc-brief ol { margin-top:10px }
  .dr-chart .dc-brief li { padding:0 0 10px 15px; font-size:12px }
  .dr-chart .dc-brief b { font-size:13px; margin-bottom:1px }
  .dr-chart .dc-header h2 { font-size:18px }
  .dr-chart .dc-header svg, .dr-chart .dc-close span, .dr-chart .dc-top { display:none }
  .dr-chart .dc-sector { font-size:14px }
  .dr-chart .dc-kicker { font-size:10px; letter-spacing:.06em }
  .dr-chart .dc-close { padding:5px; justify-content:center }
  .dr-chart .dc-body { grid-template-columns:minmax(0,1fr); grid-template-rows:minmax(0,1fr) auto }
  .dr-chart .dc-bar button { padding-inline:6px }
  .dr-chart .dc-index { border:0; border-top:1px solid var(--rule); grid-template-rows:48px auto; grid-template-columns:minmax(0,1fr) }
  .dr-chart .dc-feed { display:flex }
  .dr-chart .dc-row { flex:none; width:auto; gap:6px; padding:6px 10px }
  .dr-chart .dc-row span { max-width:52vw }
  .dr-chart .dc-fix { padding:9px 12px }
  .dr-chart .dc-fix p { min-height:0 }
  .dr-chart .dc-foot { flex-wrap:wrap; padding:8px; gap:8px }
  .dr-chart .dc-terms { gap:10px; margin-right:auto; font-size:12px }
  .dr-chart .dc-terms small { font-size:9px; letter-spacing:0 }
  .dr-chart .dc-status { flex-basis:100% }
  .dr-chart .dc-status strong { font-size:15px }
  .dr-chart .dc-foot button { min-width:65px; font-size:13px }
  .dr-chart .dc-travel { flex:1; min-width:0; gap:6px }
  .dr-chart .dc-travel select { flex:1 }
}
@media (max-width:400px) {
  .dr-chart .dc-header .dc-kicker, .dr-chart .dc-header small { display:none }
  .dr-chart .dc-sector { font-size:12px }
  .dr-chart .dc-values { gap:4px; font-size:13px }
}
`

const consoleMarkup = `
<style>${css}</style>
<div class="dc-table">
  <div class="dc-header">
    <svg viewBox="-24 -24 48 48" fill="none" stroke="currentColor" aria-hidden="true">
      <circle r="19"/><circle r="14" stroke-dasharray="1 4.5"/>
      <path d="M0 -24V-14M0 24V14M-24 0H-14M24 0H14"/>
      <path d="M0 -11 7 9 0 5 -7 9Z" fill="currentColor" transform="rotate(28)"/>
    </svg>
    <div><div class="dc-kicker">Deep Survey Service &nbsp;/&nbsp; SC–07</div><h2>Navigation plot</h2></div>
    <div class="dc-switch" role="group" aria-label="Chart scale">
      <button type="button" data-cmd="voyage" aria-pressed="true">
        <svg viewBox="-12 -12 24 24" aria-hidden="true"><ellipse rx="11" ry="6" transform="rotate(-27)"/><circle r="3"/><circle cx="8" cy="-7" r="2" fill="currentColor"/></svg>
        Voyage
      </button>
      <button type="button" data-cmd="local" aria-pressed="false">
        <svg viewBox="-12 -12 24 24" aria-hidden="true"><circle r="8"/><path d="M0-12V-5M0 5V12M5 0H12M-12 0H-5M0 0L6-6"/></svg>
        Local plot
      </button>
    </div>
    <div class="dc-sector"><small>Sector</small><span data-ui="place"></span></div>
    <button type="button" data-cmd="close" class="dc-close" aria-label="Close navigation plot"><span>Close</span><b>×</b></button>
  </div>
  <div class="dc-body">
    <div class="dc-atlas" data-ui="atlas">
      <div class="dc-sky" data-ui="sky">
        <svg data-ui="orbits" preserveAspectRatio="none" aria-hidden="true"></svg>
        <div class="dc-stops" data-ui="stops" role="group" aria-label="Survey itinerary"></div>
      </div>
      <div class="dc-record" aria-live="polite">
        <div><small data-ui="position"></small><strong data-ui="world"></strong></div>
        <span data-ui="description"></span>
        <div class="dc-kicker" data-ui="next"></div>
      </div>
    </div>
    <div class="dc-field" data-ui="local" hidden>
      <div class="dc-bar">
        <div class="dc-kicker">Hdg <strong data-ui="heading"></strong><span class="dc-detail"> &nbsp; / &nbsp; −Z up &nbsp; +X right</span></div>
        <div class="dc-buttons">
          <button type="button" data-cmd="all" title="Frame all contacts">Fit all</button>
          <button type="button" data-cmd="course" title="Frame ship and plotted contact">Course</button>
          <button type="button" data-cmd="out" aria-label="Zoom out">−</button>
          <button type="button" data-cmd="in" aria-label="Zoom in">+</button>
        </div>
      </div>
      <svg class="dc-scope" data-ui="scope" aria-hidden="true" preserveAspectRatio="none"></svg>
      <div class="dc-key"><span><b>↑</b> −Z &nbsp; <b>→</b> 10 s drift</span>
        <span class="dc-detail">Drag to pan · Wheel to zoom</span><span>Pick a contact</span></div>
    </div>
    <div class="dc-brief" data-ui="brief" hidden>
      <div class="dc-kicker">Caldera · Departure sequence</div>
      <ol>
        <li><b>Caldera 09</b>Launch into orbit. Select a contact here or in the local plot.</li>
        <li><b>Caldera Exchange</b>Use G at the helm to approach. Dock and pick up the survey cell.</li>
        <li><b>Exit buoy</b>Undock and fly to the buoy. Jump to Pelagos within ${GATE_RANGE} m at under ${GATE_SPEED} m/s.</li>
      </ol>
    </div>
    <div class="dc-index" data-ui="index">
      <div class="dc-top">
        <div class="dc-kicker">Local contacts &nbsp; <span data-ui="count"></span></div>
        <button type="button" data-cmd="order">Plot objective</button>
      </div>
      <div class="dc-feed" role="group" aria-label="Local contacts" data-ui="feed"></div>
      <div class="dc-fix">
        <div class="dc-kicker dc-state" data-ui="state"></div>
        <div class="dc-line"><strong data-ui="name"></strong><b data-ui="range"></b></div>
        <div class="dc-values">
          <div><small>Bearing</small><span data-ui="bearing"></span></div>
          <div><small>Height Δ</small><span data-ui="height"></span></div>
          <div><small>Closing</small><span data-ui="closing"></span></div>
        </div>
        <p data-ui="hint"></p>
        <div class="dc-buttons">
          <button type="button" data-cmd="select">Set target</button>
          <button type="button" data-cmd="assist" class="dc-primary">Fly assist</button>
        </div>
      </div>
    </div>
  </div>
  <div class="dc-foot">
    <svg viewBox="-12 -12 24 24" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true">
      <path d="${shapes.gate}"/>
    </svg>
    <div class="dc-status" role="status"><strong data-ui="leg"></strong><div data-ui="reason"></div></div>
    <div class="dc-terms" data-ui="terms">
      <div><small>Exit ≤ ${GATE_RANGE} m</small><b data-ui="gateRange"></b></div>
      <div><small>Speed &lt; ${GATE_SPEED} m/s</small><b data-ui="speed"></b></div>
    </div>
    <button type="button" data-cmd="secondary" hidden></button>
    <button type="button" data-cmd="gate">Plot exit</button>
    <button type="button" data-cmd="depart">Jump</button>
    <div class="dc-travel" data-ui="travel" hidden>
      <select aria-label="Sandbox destination" data-ui="sector">
        <option value="">Choose sector</option>
        ${Object.entries(SECTORS).map(([id,label]) => `<option value="${id}">${label}</option>`).join('')}
      </select>
      <button type="button" data-cmd="travel" class="dc-primary">Travel</button>
    </div>
  </div>
</div>`

const stationary = {
  ended: 'Voyage complete.',
  transit: 'Flight controls resume at field release.',
  approach: 'Approach control has the ship.',
  scoop: 'Follow the stream instruments to complete collection.',
  outside: 'Board via the lift to regain flight control.',
  docked: 'Undock to resume local flight.',
  landed: 'Launch from the surface to resume flight.',
  berth: 'Launch to establish a local flight solution.',
  walk: 'Take the helm to fly this course.'
}

function guidance(s, e, d) {
  const hold = flightHold(s)
  if (hold) return stationary[hold]
  if (!e) return 'No live contact to plot.'
  if (e.id === 'gate') {
    if (s.mode === 'campaign' && !s.mission.jumpTo) return 'No outbound clearance. Follow local orders first.'
    return `Approach within ${GATE_RANGE} m. Brake below ${GATE_SPEED} m/s for field entry.`
  }
  const fix = fixFor(e)
  if (fix?.action) {
    const limit = fix.radius(e)
    if (d > limit) return `${fix.button} within ${range(limit)} at under 45 m/s. G at the helm flies the approach.`
    if (shipSpeed(s) >= 45) return `Brake below 45 m/s to ${fix.action}.`
    return e.id === s.target ? `${fix.label} in reach. ${fix.button} here or press Enter at the helm.` :
      `In range. Set target to ${fix.action}.`
  }
  if (e.hostile) return d > 3200 ? 'Hostile contact beyond gun range.' : 'Hostile in range. Align the nose for a firing solution.'
  if (e.kind === 'pod') {
    if (d >= 400) return 'Close to under 400 m for recovery.'
    if (shipSpeed(s) >= 25) return 'Brake below 25 m/s for recovery.'
    return e.id === s.target ? 'Recovery window open. Press I at the helm.' : 'In recovery range. Set target, then press I.'
  }
  if (e.kind === 'rock') return `Collision hazard. ${range(Math.max(0,d-e.r))} to the surface.`
  if (e.scanned) return 'Survey complete. Contact logged.'
  if (d > 1500) return 'Close to 1.5 km for a scan, or launch a probe within 6 km.'
  const aligned = dot(norm(sub(e.p,s.flight.p)), forward(s.flight.q)) >= Math.cos(40*Math.PI/180)
  return aligned ? 'In scan cone. Target this contact and hold F at the helm.' : 'In scan range. Turn toward the contact and hold F.'
}

function write(node, value) {
  if (node.textContent !== value) node.textContent = value
}

function localOrder(s,e) {
  const fix = fixFor(e)
  if (!fix?.action || e.id !== s.target || flightHold(s)) return
  if (dist(e.p,s.flight.p) <= fix.radius(e) && shipSpeed(s) < 45) return fix
}

function solution(ui, cmd, s, e) {
  const delta = e && sub(e.p,s.flight.p)
  const d = e && dist(e.p,s.flight.p)
  const closing = e && dot(sub(s.flight.v,e.v), norm(delta))
  const locked = e && e.id === s.target
  const available = !flightHold(s)
  const type = fixFor(e)?.label || e?.kind
  const status = e?.hostile ? 'Hostile' : e?.id === s.mission.targetId ? 'Objective' : e?.scanned ? 'Scanned' : ''
  write(ui.state, e ? [type, status, locked ? 'Helm target' : 'Preview'].filter(Boolean).join('  /  ') : 'Standby')
  write(ui.name, e ? name(e) : 'No contact')
  write(ui.range, e ? range(d) : '—')
  write(ui.bearing, e ? degrees(delta[0],delta[2]) : '—')
  write(ui.height, e ? `${signed(Math.round(delta[1]))} m` : '—')
  write(ui.closing, e ? `${signed(round(closing))} m/s` : '—')
  const hazard = available && courseHazard(s,e)
  ui.hint.toggleAttribute('data-warning', Boolean(hazard))
  write(ui.hint, hazard ? `${name(hazard)} blocks the direct course. Steer clear of the marked hazard.` : guidance(s,e,d))
  const order = localOrder(s,e)
  const offerAction = Boolean(order || (s.flight.assist && e && !locked))
  cmd.select.classList.toggle('dc-primary',offerAction)
  cmd.assist.classList.toggle('dc-primary',!offerAction)
  cmd.course.disabled = !e
  cmd.select.disabled = !available || !e || (locked && !order)
  cmd.select.dataset.operation = order?.action || 'select'
  write(cmd.select, order ? order.button : locked ? 'Target set' : s.flight.assist ? 'Redirect assist' : 'Set target')
  cmd.assist.disabled = !available || (!e && !s.flight.assist)
  write(cmd.assist, s.flight.assist ? 'Cancel assist' : 'Fly assist')
}

const surfaceActions = { dock:'Docking', undock:'Undocking', land:'Landing', launch:'Launching' }
const percent = n => `${Math.round((n || 0) * 100)}%`

function departure(ui, cmd, s, gate) {
  const { nav, mission } = s
  const hold = flightHold(s)
  const free = s.mode === 'sandbox' && !hold
  const choice = ui.sector.value
  const validChoice = free && choice !== s.place && Object.hasOwn(SECTORS,choice)
  const status = jumpStatus(s, free ? choice : undefined)
  const outbound = !hold && !free && Object.hasOwn(SECTORS,mission.jumpTo) && mission.jumpTo !== s.place
  // Make the local job prominent on arrival. Once it is done, the same
  // controls invite the player to undock or launch without forcing either.
  const needsCell = s.mode === 'campaign' && hold === 'docked' && s.place === 'orbit' && !s.trade?.cell
  const needsSurvey = s.mode === 'campaign' && hold === 'landed' &&
    ((s.place === 'rocky' && !s.evidence?.vesper) || (s.place === 'moon' && !s.evidence?.nacre))
  cmd.secondary.classList.toggle('dc-priority', needsCell || needsSurvey)
  cmd.depart.classList.toggle('dc-priority', !needsCell && !needsSurvey)
  ui.travel.hidden = !free
  ui.sector.disabled = !free
  cmd.travel.disabled = !validChoice
  ui.terms.hidden = cmd.gate.hidden = cmd.gate.disabled = !outbound || !gate
  if (!ui.terms.hidden) {
    const d = dist(gate.p,s.flight.p)
    const speed = shipSpeed(s)
    // Preserve the side of each strict/inclusive cut even at display precision.
    write(ui.gateRange, range(Math.ceil(d)))
    ui.gateRange.toggleAttribute('data-out', d > GATE_RANGE)
    write(ui.speed, `${Math.floor(speed * 10) / 10} m/s`)
    ui.speed.toggleAttribute('data-out', speed >= GATE_SPEED)
  }

  function button(el, label, action) {
    el.hidden = !label
    el.disabled = !action
    el.dataset.operation = action || ''
    el.dataset.hold = hold
    write(el,label || '')
  }
  button(cmd.secondary)
  button(cmd.depart)
  let leg, reason = status.reason
  switch (hold) {
    case 'ended': leg = 'Survey closed'; break
    case 'transit':
      leg = `In transit to ${SECTORS[nav.destination]}`
      reason = `Field release in ${((1 - nav.progress)*TRANSIT_SECONDS).toFixed(1)} s`
      break
    case 'approach':
      leg = `${surfaceActions[s.approach.kind] || 'Approach'} · ${percent(s.approach.progress)}`
      reason = s.approach.hint || stationary.approach
      break
    case 'scoop':
      leg = `Collection pass · ${percent(s.scoop.progress)}`
      reason = s.scoop.hint || stationary.scoop
      break
    case 'outside':
      leg = `On foot · ${SECTORS[s.place]}`
      reason = s.shore?.hint || stationary.outside
      break
    case 'walk':
      leg = 'Helm unattended'
      reason = 'Return to the command seat for flight controls.'
      button(cmd.depart,'Take helm','view')
      break
    case 'docked':
      leg = `Docked · ${s.entities.find(e => e.id === 'station' && !e.dead)?.name || SECTORS[s.place]}`
      reason = needsCell ? 'Collect the survey cell at the exchange before departure.' :
        'Station services available. Undock when ready.'
      button(cmd.secondary,'Exchange','market')
      button(cmd.depart,'Undock','undock')
      break
    case 'berth':
      leg = 'Secured at Caldera 09'
      reason = 'Launch into orbit for Caldera Exchange.'
      button(cmd.depart,'Launch','takeoff')
      break
    case 'landed':
      leg = `On the surface · ${SECTORS[s.place]}`
      reason = mission.objective || 'Go outside to explore or launch back into orbit.'
      button(cmd.secondary,'Go outside','disembark')
      button(cmd.depart,'Launch','launch')
      break
    default:
      if (free) {
        leg = validChoice ? `${SECTORS[s.place]} → ${SECTORS[choice]}` : 'Sandbox passage'
        reason = validChoice ? status.reason : 'Choose a sector for instant travel or a jump at the exit buoy.'
        button(cmd.depart,'Gate jump',validChoice && status.ok && 'jump')
      } else if (outbound) {
        leg = `Jump to ${SECTORS[mission.jumpTo]}`
        button(cmd.depart,'Jump', status.ok && 'jump')
      } else {
        leg = mission.objective || 'Local operations'
        reason = mission.hint || 'Complete local orders for departure clearance.'
      }
  }
  write(ui.leg, leg)
  write(ui.reason, reason)
}

let chartSerial = 0

export function createChart(root, dispatch) {
  const panel = root.ownerDocument.createElement('section')
  panel.className = 'dr-chart'
  panel.setAttribute('aria-label','Navigation plot')
  panel.innerHTML = consoleMarkup
  root.append(panel)
  const ui = Object.fromEntries([...panel.querySelectorAll('[data-ui]')].map(el => [el.dataset.ui,el]))
  const cmd = Object.fromEntries([...panel.querySelectorAll('[data-cmd]')].map(el => [el.dataset.cmd,el]))
  const id = 'dr-chart-' + (++chartSerial)
  let s, place, mode, frame, drag, lastTarget
  let system = true, world = ''
  let preview = '', selectedId = '', framing = 'all', disposed = false
  const live = id => s.entities.find(e => e.id === id && !e.dead)
  const priority = e => e.id === s.mission.targetId ? 0 : e.hostile ? 1 : e.kind === 'rock' ? 3 : 2
  const scan = () => s.entities.filter(e => !e.dead).sort((a,b) => priority(a) - priority(b))

  function draw(contacts) {
    ui.atlas.hidden = !system
    ui.local.hidden = system
    cmd.voyage.setAttribute('aria-pressed',String(system))
    cmd.local.setAttribute('aria-pressed',String(!system))
    if (system) return mapSystem(ui,s,id,world)
    contacts ||= scan()
    const selected = live(selectedId)
    const w = ui.scope.clientWidth || 800, h = ui.scope.clientHeight || 440
    frame = typeof framing === 'object' ? framing :
      fit(s.flight.p, framing === 'course' && selected ? [selected] : contacts, w,h)
    cmd.all.setAttribute('aria-pressed', String(framing === 'all'))
    cmd.course.setAttribute('aria-pressed', String(framing === 'course'))
    ui.scope.setAttribute('viewBox', `0 0 ${w} ${h}`)
    ui.scope.innerHTML = plot(s,contacts,selected,frame,w,h)
  }

  function refresh() {
    const contacts = scan()
    const order = live(s.mission.targetId)
    const selected = live(preview) || live(s.target) || order || contacts[0]
    const changed = selectedId !== selected?.id
    selectedId = selected?.id || ''
    const [dx,,dz] = forward(s.flight.q)
    write(ui.place, s.place === 'berth' ? 'Caldera 09' : s.place === 'warp' ? 'In transit' : SECTORS[s.place] || s.place)
    write(ui.heading, degrees(dx,dz))
    write(ui.count, String(contacts.length).padStart(2,'0'))
    ui.index.hidden = s.mode === 'campaign' && s.place === 'berth' && !contacts.length
    ui.brief.hidden = !ui.index.hidden
    cmd.order.disabled = !order
    // Preserve keyboard focus and scroll position while live ranges change.
    let focus
    for (const [i,e] of contacts.entries()) {
      let row = ui.feed.children[i]
      if (!row) {
        row = panel.ownerDocument.createElement('button')
        row.type = 'button'
        row.className = 'dc-row'
        row.innerHTML = '<svg viewBox="-12 -12 24 24" stroke-width="1.6" fill="none" aria-hidden="true"><path/></svg><span></span><b></b>'
        ui.feed.append(row)
      }
      row.dataset.contact = e.id
      row.toggleAttribute('data-order', e === order)
      row.title = name(e)
      row.setAttribute('aria-pressed', String(e === selected))
      row.firstElementChild.setAttribute('stroke', e === selected && !e.hostile ? 'var(--amber)' : ink(e))
      row.firstElementChild.firstElementChild.setAttribute('d', symbol(e))
      write(row.children[1], name(e))
      write(row.children[2], range(dist(e.p,s.flight.p)))
      if (e === selected) focus = row
    }
    while (ui.feed.children.length > contacts.length) ui.feed.lastElementChild.remove()
    if (changed) focus?.scrollIntoView({ block:'nearest', inline:'nearest' })
    solution(ui,cmd,s,selected)
    departure(ui,cmd,s,live('gate'))
    draw(contacts)
  }

  function update(state) {
    if (disposed) return
    // Opening the chart and each committed action can both occur at the same
    // paused timestamp. Never use that clock to deduplicate helm permissions.
    const reset = place !== state.place || mode !== state.mode || s !== state
    s = state
    if (lastTarget !== s.target || !live(preview)) preview = ''
    lastTarget = s.target
    if (reset) {
      place = s.place
      mode = s.mode
      preview = selectedId = ''
      system = true
      world = ''
      framing = 'all'
      frame = drag = null
      ui.sector.value = ''
      for (const option of ui.sector.options) option.disabled = option.value === place
    }
    refresh()
  }

  function choose(id, center = false) {
    const e = live(id)
    if (!e) return
    preview = id
    if (center || (!system && (Math.abs(e.p[0]-frame.x)*frame.scale > ui.scope.clientWidth/2 - 16 ||
        Math.abs(e.p[2]-frame.z)*frame.scale > ui.scope.clientHeight/2 - 16))) framing = 'course'
    else if (system) framing = 'all'
    system = false
    refresh()
  }

  function inspect(key) {
    system = true
    world = key
    if (mode === 'sandbox') ui.sector.value = key === place ? '' : key
    departure(ui,cmd,s,live('gate'))
    draw()
  }

  function zoom(factor, x = 0, y = 0) {
    const scale = clamp(frame.scale * factor, .0001, 2)
    const shift = 1/frame.scale - 1/scale
    framing = { x: frame.x + x*shift, z: frame.z + y*shift, scale }
    draw()
  }

  function finish(...actions) {
    preview = ''
    for (const action of actions) dispatch(action)
    dispatch({ type:'close' })
  }

  function click(event) {
    const el = event.target.closest('[data-contact],[data-cmd],[data-world]')
    if (!s || !el || el.disabled || el.hidden) return
    if (el.dataset.contact) return choose(el.dataset.contact)
    if (el.dataset.world) return inspect(el.dataset.world)
    const target = live(selectedId)
    const hold = flightHold(s)
    switch (el.dataset.cmd) {
      case 'close': return finish()
      case 'voyage': case 'local':
        system = el.dataset.cmd === 'voyage'
        return draw()
      case 'all': case 'course': framing = el.dataset.cmd; return draw()
      case 'in': return zoom(1.6)
      case 'out': return zoom(1/1.6)
      case 'order': return choose(s.mission.targetId,true)
      case 'gate': return choose('gate',true)
      case 'select': {
        if (hold || !target) return refresh()
        if (el.dataset.operation === 'select') return finish({ type:'select', id:target.id })
        const order = localOrder(s,target)
        if (order && order.action === el.dataset.operation) return finish({ type:order.action })
        return refresh()
      }
      case 'assist': {
        // Assist toggles. An active pilot can be redirected via Select alone.
        if (hold) return refresh()
        const toggle = { type:'assist' }
        if (s.flight.assist || target?.id === s.target) return finish(toggle)
        if (target) finish({ type:'select', id:target.id }, toggle)
        return
      }
      case 'depart': case 'secondary': {
        // Recheck the hold so a stale launch/helm button cannot bypass an
        // approach or surface walk that began between update and click.
        if (hold !== el.dataset.hold) return refresh()
        const type = el.dataset.operation
        if (type === 'market') return dispatch({ type:'panel', id:'market' })
        if (type === 'view') return finish({ type, view:'cockpit' })
        if (type === 'jump') {
          const to = s.mode === 'sandbox' ? ui.sector.value : undefined
          if (!jumpStatus(s,to).ok) return refresh()
          return finish(to ? { type, place:to } : { type })
        }
        if (type) finish({ type })
        return
      }
      case 'travel': {
        const to = ui.sector.value
        if (s.mode === 'sandbox' && !hold && to !== s.place && Object.hasOwn(SECTORS,to)) {
          finish({ type:'travel', place:to })
        }
      }
    }
  }

  const { scope } = ui
  const events = new AbortController()
  const listen = (element, type, handler) => element.addEventListener(type,handler,{ signal:events.signal })
  listen(panel,'click',click)
  listen(ui.sector,'change',() => { if (s && mode === 'sandbox') inspect(ui.sector.value) })
  listen(scope,'wheel',event => {
    if (!s || system || event.ctrlKey) return
    event.preventDefault()
    const box = scope.getBoundingClientRect()
    const delta = event.deltaY * (event.deltaMode ? 16 : 1)
    zoom(Math.exp(-clamp(delta,-240,240)*.003), event.clientX-box.left-box.width/2, event.clientY-box.top-box.height/2)
  })
  listen(scope,'pointerdown',event => {
    if (!s || system || drag || event.button !== 0) return
    drag = { id:event.pointerId, x:event.clientX, y:event.clientY, frame,
      contact:event.target.closest('[data-contact]')?.dataset.contact }
    scope.setPointerCapture(event.pointerId)
  })
  listen(scope,'pointermove',event => {
    if (drag?.id !== event.pointerId) return
    const dx = event.clientX-drag.x, dy = event.clientY-drag.y
    if (!drag.moved && Math.hypot(dx,dy) < 5) return
    drag.moved = true
    const { x,z,scale } = drag.frame
    framing = { x:x-dx/scale, z:z-dy/scale, scale }
    draw()
  })
  listen(scope,'pointerup',event => {
    if (drag?.id !== event.pointerId) return
    if (!drag.moved && drag.contact) choose(drag.contact)
    drag = null
  })
  listen(scope,'lostpointercapture',() => { drag = null })
  const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    const field = system ? ui.sky : scope
    if (s && field.clientWidth && field.clientHeight) draw()
  }) : null
  resize?.observe(scope)
  resize?.observe(ui.sky)

  function dispose() {
    disposed = true
    events.abort()
    resize?.disconnect()
    panel.remove()
    s = drag = null
  }
  return { update, dispose }
}
