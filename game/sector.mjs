import { add, clamp, dot, len, mul, seedRandom, sub } from './math.mjs'

const shipRadius = 33

// Surveyed outcrops in metres. Keep the crossings between *all* the fixes
// navigable, including the shortcut to the recorder and the fight at the wreck.
const shoals = [
  [-738,-535,-1540,146], [980,-325,-2060,205], [-1540,-430,-3270,128],
  [1030,560,-3830,102], [-1100,1150,-5180,190], [1790,-340,-6030,245],
  [-2670,-600,-6640,172], [510,960,-7590,170], [-4490,240,-7700,204],
  [-1270,-650,-9110,142], [-1870,1390,-10750,154], [500,-690,-11700,160],
  [-2000,70,-13480,111], [2900,540,-13300,280], [870,520,-15120,148],
  [3380,-165,-15900,144], [1650,880,-18420,160], [3890,-390,-18900,208],
  [2260,-920,-20160,175], [2900,690,-22270,231],
]

function population(place, seed) {
  const entities = []
  function put(id, kind, name, p, r, v = [0,0,0]) {
    entities.push({ id, kind, name, p, v, r, hp:100, maxHp:100,
      hostile:false, scanned:false, dead:false })
  }
  const gate = (name, p) => put('gate','beacon',name,p,96)
  const station = (name, p, r) => put('station','station',name,p,r)
  const site = (name, p) => put('site','buoy',name,p,64)
  function rocks(count) {
    const random = seedRandom(seed ^ 0x51ce)
    for (let i = 0; i < count; i++) {
      const [x,y,z,r] = shoals[i]
      const number = String(i+1).padStart(2, '0')
      const jitter = () => 80 * random() - 40
      put('rock-' + number, 'rock', (place === 'rings' ? 'Ice ' : 'Basalt ') + number,
        [x+jitter(), y+jitter(), z+jitter()], Math.round(r * (.94 + random() * .12)))
    }
  }

  // Deliberately offset each port from the straight course to the jump
  // beacon. Arrivals, transfers and departures use the same open corridor.
  switch (place) {
    case 'orbit':
      station('Caldera Exchange', [1420,120,-4760], 270)
      gate('Caldera jump beacon', [0,0,-5000])
      put('buoy', 'buoy', 'Departure log', [-960,190,-2130], 24, [.14,-.03,.06])
      break
    case 'jovian':
      put('stream', 'buoy', 'Pelagos stream', [230,-130,-3480], 190)
      station('Pelagos Anchorage', [2400,120,-4700], 266)
      gate('Pelagos jump beacon', [-2220,280,-6470])
      break
    case 'rocky':
      site('Vesper field site', [360,-420,-3340])
      gate('Vesper jump beacon', [-1430,390,-5440])
      break
    case 'moon':
      site('Nacre lunar station', [-380,-440,-3880])
      gate('Nacre jump beacon', [1580,280,-5890])
      put('four','cache','Lost probe 04',[-1770,390,-2380],13,[.19,.07,.1])
      break
    case 'rings':
      put('relay', 'beacon', 'Survey relay', [300,160,-4300], 64)
      put('wreck', 'derelict', 'DSS Sable · Research vessel', [-2900,400,-9400], 144)
      put('pod', 'pod', 'Escape pod', [2200,-480,-15700], 11, [.03,-.21,-.12])
      gate('Homeward beacon', [3100,-150,-21100])
      put('cache', 'cache', 'Survey recorder', [-5230,1220,-8440], 14, [-.23,.08,.11])
      rocks(shoals.length)
      break
    case 'earth':
      station('Meridian Station', [0,0,-5600], 220)
      gate('Meridian jump beacon', [1970,180,-7530])
      break
    case 'deep':
      station('Lantern Depot', [-1010,-120,-3960], 248)
      gate('Outer jump beacon', [960,200,-6250])
      put('buoy','buoy','Survey buoy',[1160,190,-2980],24,[.04,-.02,.04])
      break
    case 'belt':
      put('cache', 'cache', 'Prospector cache', [480,-85,-4090], 14, [-.025,.024,-.04])
      gate('Belt jump beacon', [-1050,155,-5840])
      rocks(8)
      break
    case 'atmosphere':
      site('Estuary tide station', [150,-340,-3200])
      gate('Atmospheric jump beacon', [1890,110,-5400])
      break
  }
  return entities
}

export function initSector(s) {
  loadSector(s, s.place ?? 'berth')
}

export function loadSector(s, place) {
  s.place = place
  s.landed = place === 'berth'
  s.target = ''
  s.entities = population(place, s.seed)
  if(place==='moon'&&s.voyage?.records?.fourLog){
    const four=s.entities.find(e=>e.id==='four')
    four.scanned=true
    four.dead=!!s.voyage.records.fourHome
  }
  Object.assign(s.flight, {
    p:[0,0,0], v:[0,0,0], q:[0,0,0,1], omega:[0,0,0],
    speed:0, thrust:0, assist:false,
  })
  // An id can be reused on both sides of a jump. No incoming fire, lock
  // or probe from the old origin should attach to the new contact.
  if (s.combat) Object.assign(s.combat, { bolts:[], incoming:[], lock:0 })
  if (s.survey) Object.assign(s.survey, { active:[], progress:0 })
}

function contact(s, e) {
  const f = s.flight
  const radius = e.r + shipRadius
  const x = f.p[0]-e.p[0], y = f.p[1]-e.p[1], z = f.p[2]-e.p[2]
  const d2 = x*x + y*y + z*z
  if (d2 > radius*radius) return

  const d = Math.sqrt(d2)
  const relative = sub(f.v, e.v)
  // Also recover from an exact centre overlap, e.g. a restored test flight.
  const n = d > 1e-8 ? [x/d, y/d, z/d]
    : len(relative) > 1e-8 ? mul(relative, -1/len(relative)) : [0,0,1]
  f.p = add(e.p, mul(n, radius + .05))
  const closing = -dot(relative, n)
  if (closing <= 0) return
  f.v = add(f.v, mul(n, closing * 1.24))
  f.speed = len(f.v)
  if (closing < 8) return

  const p = add(e.p, mul(n, e.r))
  const amount = clamp(closing * .21, 3, 95)
  s.damage.hits.push({ amount, p, source:e.name })
  s.events.push({ type:'impact', p, amount })
}

export function tickSector(s, dt) {
  if (s.landed || s.nav?.jumping) return
  for (const e of s.entities) {
    if (e.dead || e.kind === 'drone') continue
    for (let i = 0; i < 3; i++) e.p[i] += e.v[i] * dt
    if (e.kind === 'rock' || e.kind === 'derelict') contact(s, e)
  }
}
