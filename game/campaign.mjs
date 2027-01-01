import { message } from './whispers.mjs'
import { breach } from './damage.mjs'
import { byId, dist } from './math.mjs'

const HELM = 'Mara · Helm'
const OPS = 'Orr · Ops'
const KIT = 'Kit Vale'
const acts = ['Caldera 09', 'Pelagos', 'Vesper', 'Nacre', 'The Rings', 'Meridian']
const sectors = ['orbit', 'jovian', 'rocky', 'moon', 'rings', 'earth']

// Only a completed local task grants a course. Navigation owns the actual jump.
const leg = (stage, objective, targetId = '', jumpTo = '') => ({ stage, objective, targetId, jumpTo })
const orders = {
  launch:       leg(0, 'Lift off from Caldera 09'),
  exchange:     leg(0, 'Dock at Caldera Exchange', 'station'),
  cell:         leg(0, 'Buy a survey cell'),
  undock:       leg(0, 'Undock from Caldera Exchange'),
  outbound:     leg(0, 'Jump to Pelagos', 'gate', 'jovian'),

  scoop:        leg(1, 'Scoop gas from the Pelagos stream', 'stream'),
  vesperJump:   leg(1, 'Jump to Vesper', 'gate', 'rocky'),

  vesper:       leg(2, 'Land at the Vesper field site', 'site'),
  vesperField:  leg(2, 'Go outside on Vesper'),
  vesperReturn: leg(2, 'Return to Intrepid’s lift'),
  vesperLaunch: leg(2, 'Lift off from Vesper'),
  nacreJump:    leg(2, 'Jump to Nacre', 'gate', 'moon'),

  nacre:        leg(3, 'Land at the Nacre outpost', 'site'),
  nacreField:   leg(3, 'Go outside on Nacre'),
  nacreReturn:  leg(3, 'Return to Intrepid’s lift'),
  nacreLaunch:  leg(3, 'Lift off from Nacre'),
  ringsJump:    leg(3, 'Jump to the rings', 'gate', 'rings'),

  relay:        leg(4, 'Scan the relay for Kit’s bearing', 'relay'),
  wreck:        leg(4, 'Scan the wreck for a launch record', 'wreck'),
  repair:       leg(4, 'Seal the hull breach'),
  pod:          leg(4, 'Recover Kit Vale’s escape pod', 'pod'),
  homeward:     leg(4, 'Jump home with Kit', 'gate', 'earth'),

  station:      leg(5, 'Dock at Meridian Station', 'station'),
  complete:     leg(5, 'Kit Vale is home'),
}

// Core validates a restored flight against the same phases used at the helm.
export function stageOf(phase) {
  return orders[phase]?.stage
}

const sites = {
  mast: 'the recorder mast', fossil: 'the glass seam', resonator: 'the resonator',
  airlock: 'the airlock', quarters: 'the crew quarters', lab: 'the lab', recorder: 'the recorder',
}

// These play on the first visit only. The pilot can leave a job unfinished,
// trade for a while, land again or return to the surface for missed evidence.
const transmissions = {
  launch: [OPS, 'Kit Vale is missing. Five taps on her suit channel, all the way from Pelagos.'],
  exchange: [HELM, 'Kit’s my little sister. I left the galley light on for her. Let’s keep it on.'],
  cell: [OPS, 'Ask for a survey cell. I want a recording of the gaps between those taps.'],
  outbound: [HELM, 'Kit always took the long way out. Said the clouds were worth it.'],
  scoop: [OPS, 'That pulse is moving with the weather. Let’s take a sample through the scoops.'],
  vesperJump: [OPS, 'The dust in our filters is ringing. Kit logged the same spectrum on Vesper.'],
  vesper: [HELM, 'Kit left a survey mark down there. I’ll mind the ship. Take the cell.'],
  vesperLaunch: [OPS, 'The trail runs to Nacre. Nobody’s signed in at that outpost for eleven months.'],
  nacre: [HELM, 'I just called Kit’s bunk. Someone picked up. All I could hear was breathing.'],
  ringsJump: [HELM, 'I used to know my sister’s voice anywhere. I wish I still did.'],
  relay: [OPS, 'Two calls in Kit’s voice. She told us to follow the first. Get me the relay log.'],
  repair: [HELM, 'Four taps in my headset. On the fifth, the port weld shattered like glass.', 'warn'],
  pod: [HELM, 'Dead reckoning puts the pod here. Orr, get a blanket out of my cabin.'],
  homeward: [KIT, 'Mara? I tapped three on the glass. For nine days the ice answered with two.', 'good'],
  station: [KIT, 'Would you listen to the berth before we dock? I want to know if it followed us.'],
}

const saves = new Set(['exchange', 'cell', 'outbound', 'scoop', 'vesperJump', 'vesper',
  'vesperField', 'vesperLaunch', 'nacre', 'nacreField', 'nacreLaunch', 'relay',
  'wreck', 'pod', 'homeward', 'station'])

function radio(s, speaker, text, tone = 'info') {
  s.events.push({ type: 'log', speaker, text, tone })
}

function probing(s, id) {
  return s.survey.active.some(p => p.target === id && p.phase !== 'return' && p.phase !== 'dock')
}

function enter(s, phase) {
  const m = s.mission
  const stage = stageOf(phase)
  m.phase = phase
  m.stage = stage
  m.title = acts[stage]
  if (m.visited[phase]) return
  m.visited[phase] = true

  if (phase === 'repair' && !s.damage.breach) breach(s)
  const knownWreck = phase === 'wreck' && byId(s, 'wreck')?.scanned
  if (knownWreck) {
    radio(s, HELM, 'The first call matches the wreck you scanned. I’ve got the launch time.')
  } else if (phase === 'wreck') {
    radio(s, HELM, !m.cache && byId(s, 'cache')
      ? 'That bearing hits a wreck. Check the pod rails. A survey recorder broke free, too.'
      : 'A wreck on that bearing. If the pod got clear, I can work out its drift.')
  } else if (transmissions[phase]) {
    radio(s, ...transmissions[phase])
  }

  if(phase==='nacre'&&byId(s,'four')&&!s.voyage.records?.fourLog){
    radio(s,'Intrepid','I lost a storm probe here two years ago. She just turned her dish to look at us. N → Local → Lost probe 04 if we have time.')
  }
  // A probe can reach the wreck before the relay. Keep the last quiet save.
  const imminent = knownWreck || (phase === 'wreck' && probing(s, 'wreck'))
  if (saves.has(phase) && !s.damage.breach && !s.voyage.outside && !imminent) {
    s.events.push({ type: 'checkpoint' })
  }
}

function readClues(s) {
  const m = s.mission
  if (s.place === 'orbit' && !m.buoy && byId(s, 'buoy')?.scanned) {
    m.buoy = true
    radio(s, OPS, 'The departure log has two takes of those five taps. Exactly eleven minutes apart.')
  }
  if (s.place === 'jovian' && s.voyage.docked && !m.anchorage) {
    m.anchorage = true
    radio(s, HELM, 'The dockers know that beat. Every time a ship leaves, the empty berth taps twice.')
  }
  if (s.place === 'rings' && !m.cache && byId(s, 'cache')?.scanned) {
    m.cache = true
    radio(s, OPS, 'Kit’s heater died on day one. Each reply warmed the ice around her pod.', 'good')
  }
  if (s.place === 'earth' && !m.reply && byId(s, 'station')?.scanned) {
    m.reply = true
    if (m.buoy) radio(s, OPS, 'Eleven minutes before we arrived, the berth mic picked up Kit saying “stars”.')
    else if (s.evidence.found.quarters) radio(s, HELM, 'The berth is saying “stars”. It even gets the whistle on her S right.')
    else radio(s, OPS, 'Two taps from the far side of the docking collar. That berth is empty.')
  }
}

function surfacePhase(s, world, departure) {
  const done = s.evidence[world]
  if (s.voyage.outside) return done ? world + 'Return' : world + 'Field'
  if (s.landed && s.voyage.landedAt === s.place) return done ? world + 'Launch' : world + 'Field'
  return done ? departure : world
}

function recover(s, input) {
  const pod = byId(s, 'pod')
  if (!pod || pod.dead || s.view === 'walk' || s.damage.breach) return 'pod'
  const range = dist(s.flight.p, pod.p)
  if (s.target === pod.id && range < 400 && s.flight.speed < 25 &&
      input.actions?.some(a => a?.type === 'interact' && a.id === pod.id)) {
    pod.dead = true
    s.stats.rescued++
    s.events.push({ type: 'dock', p: pod.p.slice() })
    return 'homeward'
  }
  if (range < 900 && !s.mission.sighted) {
    s.mission.sighted = true
    radio(s, HELM, 'There’s a glove against the glass. Captain, she’s tapping three.')
  }
  return 'pod'
}

// Act changes follow the sector loaded by core. Local transitions use durable
// results from the other systems, never a button press or an elapsed timer.
function nextPhase(s, input) {
  const { phase, stage, jumpTo } = s.mission
  if (phase === 'launch') return s.place === 'orbit' && !s.landed ? 'exchange' : phase
  if (s.place !== sectors[stage] && s.place !== jumpTo) return phase
  switch (s.place) {
    case 'orbit':
      if (s.voyage.docked) return s.trade.cell ? 'undock' : 'cell'
      return s.trade.cell ? 'outbound' : 'exchange'
    case 'jovian':
      return s.scoop.complete || phase === 'vesperJump' ? 'vesperJump' : 'scoop'
    case 'rocky': return surfacePhase(s, 'vesper', 'nacreJump')
    case 'moon': return surfacePhase(s, 'nacre', 'ringsJump')
    case 'rings':
      if (phase === 'ringsJump') return 'relay'
      if (phase === 'relay' && byId(s, 'relay')?.scanned) return 'wreck'
      if (phase === 'wreck' && byId(s, 'wreck')?.scanned) return 'repair'
      if (phase === 'repair' && !s.damage.breach) return 'pod'
      if (phase === 'pod') return recover(s, input)
      break
    case 'earth':
      return phase === 'station' && s.voyage.docked && s.stats.rescued > 0 ? 'complete' : 'station'
  }
  return phase
}

function finish(s) {
  const m = s.mission
  m.result = 'won'
  const found = Object.keys(sites).filter(id => s.evidence.found[id]).length
  const records = [m.buoy, m.cache, m.reply].filter(Boolean).length
  const logs = Object.keys(s.voyage.records ?? {}).filter(id => id.endsWith('-notice') || id.endsWith('-scope'))
  const hauls = s.trade.deliveries || 0
  const port = logs.length ? ` · ${logs.length} port ${logs.length === 1 ? 'log' : 'logs'}` : ''
  const four = s.voyage.records?.fourReceipt ? (s.voyage.records.fourHome ? ' · Four aboard' : ' · Four listening') : ''
  m.debrief = `${found}/7 sites · ${records}/3 signals${port}${four} · ${hauls} ${hauls === 1 ? 'haul' : 'hauls'} · ${s.trade.credits} cr`
  // A passenger notice or a trace at the observatory makes the final reply personal.
  if (s.voyage.records?.ceramic) {
    m.hint = 'Kit takes her cup from the table. Down in the sealed locker, a spoon clinks against the rim.'
  } else if (m.reply && logs.some(id => id.endsWith('-notice'))) {
    m.hint = 'Kit steps out with Mara. “Thank you for the berth,” says Kit, still inside.'
  } else if (m.reply && logs.some(id => id.endsWith('-scope'))) {
    m.hint = 'The scope shows two ships marked Intrepid. Only one of us has docked.'
  } else if (m.reply) {
    m.hint = m.anchorage
      ? 'Mara hugs Kit. Just like at Pelagos, every empty berth answers twice.'
      : 'Kit taps three on the airlock. Two taps answer from the vacuum outside.'
  } else if (m.cache) {
    m.hint = m.buoy
      ? 'First contact was a rescue. The ice kept Kit warm between eleven-minute calls.'
      : 'Kit’s film goes to the archive. The ice kept her warm for nine days.'
  } else {
    m.hint = 'Three taps on the galley door. Two back from Mara. The light’s still on.'
  }
  if(s.voyage.records?.secondWatch)m.hint+=' Intrepid · “'+message(s.voyage.records)+'”'
  radio(s, 'Meridian', m.hint, 'good')
  s.events.push({ type: 'win', text: m.hint })
}

function scanHint(s) {
  if (probing(s, s.target)) return 'Probe away. Keep clear while it takes a reading.'
  if (s.survey.canScan) return 'Hold F to scan. Keep the target ahead.'
  return s.survey.probes > 0
    ? 'Aim and hold F inside 1.5 km or press B for a probe inside 6 km.'
    : 'Aim and hold F inside 1.5 km.'
}

function repairHint(s) {
  const progress = Math.floor(s.damage.repair * 100)
  if (s.damage.manual) return `Workshop sealing hull · ${progress}% · C returns you to the pilot’s seat.`
  if (s.view === 'walk') return 'Use I at the workshop in engineering or H for a repair robot.'
  if (!s.damage.bot && !s.damage.isolated) return 'Y isolates the leak. H sends Patch. Or use I at the workshop in engineering.'
  if (!s.damage.bot) return 'H sends Patch, our repair robot. Or press C to walk, then I at the workshop.'
  const status = `Patch · ${progress}% sealed.`
  if (!s.mission.cache && byId(s, 'cache')) {
    if (s.target === 'cache') return `${status} ${scanHint(s)}`
    return `${status} Optional · Press N to find the survey recorder.`
  }
  return `${status} P opens engineering for pressure and repair status.`
}

function fieldObjective(s, objective) {
  const { next, found } = s.evidence
  if (next === 'lift') {
    const other = s.place === 'rocky' ? ['mast', 'fossil'] : ['quarters', 'lab']
    const extra = other.find(id => !found[id])
    return extra ? `Board or inspect ${sites[extra]}` : objective
  }
  if (next === 'mast' || next === 'fossil') return 'Inspect the mast or glass seam'
  if (next === 'quarters' || next === 'lab') return 'Inspect the quarters or the lab'
  return sites[next] ? `Inspect ${sites[next]}` : objective
}

function fieldHint(s) {
  if (!s.voyage.outside) return 'Select Go outside. Walk with WASD and inspect with I.'
  if (s.voyage.docked) {
    if (s.shore?.near === 'exchange') return 'Use I at the terminal to open the exchange.'
    if (s.shore?.near === 'lift') return 'Use I at the transfer lift to board Intrepid.'
    if (s.shore?.near === 'notice') return 'Use I to read the request for passage.'
    if (s.shore?.near === 'scope') return 'Use I to check the observatory signal.'
    return shortHint(s.shore?.hint, 'Visit the exchange or take the transfer lift back to Intrepid.')
  }
  if (s.shore?.near === 'lift' && s.evidence.next === 'lift') {
    return 'Press I to board. You can explore further before leaving.'
  }
  if (s.shore?.near && s.shore.near !== 'lift' && !s.evidence.found[s.shore.near]) {
    return 'Press I to inspect the site. L opens your log.'
  }
  return shortHint(s.shore?.hint, 'Walk with WASD. Look around and press I to inspect a site.')
}

// The full instrument instructions still appear on the approach or field overlay.
function shortHint(text, fallback) {
  return text && text.length <= 85 ? text : fallback
}

function flightHint(s) {
  const m = s.mission
  const assist = s.flight.assist
  const fly = assist ? 'Assist engaged.' : 'G to approach.'
  const brake = assist ? 'Assist braking.' : 'Hold X to brake.'
  const target = byId(s, s.target)
  const exploring = s.target !== m.targetId
  const optionalPort = exploring && s.target === 'station'
  if (exploring && !optionalPort && s.target !== 'site' && s.target !== 'stream') {
    if (s.place === 'rings' && s.target === 'pod') {
      return 'Trace the launch record before opening the lock. T to resume the search.'
    }
    if ((s.place === 'rings' && s.target === 'wreck' && !target?.scanned) ||
        (s.place === 'rings' && s.target === 'cache' && !m.cache) ||
        (s.place === 'orbit' && s.target === 'buoy' && !m.buoy)) {
      return `${scanHint(s)} T to resume.`
    }
    return assist ? 'T steers assist back to the objective.' : 'Press T for your objective, then G to approach.'
  }

  if (!target || target.dead) return 'Press T for your objective. N opens the chart.'
  const range = dist(s.flight.p, target.p)
  const speed = s.flight.speed
  const haul = s.trade.contract
  switch (s.target) {
    case 'gate':
      if (s.place === 'jovian' && haul?.to === 'jovian') {
        return `N to deliver at Pelagos Anchorage for ${haul.reward} cr, or J at the beacon to leave.`
      }
      if (range <= 650) return speed < 45 ? 'Press J to jump.' : `${brake} Press J below 45 m/s.`
      if (s.place === 'orbit' && !m.buoy && byId(s, 'buoy')) {
        return `${fly} J at the beacon. Optional · N to find the departure log.`
      }
      if (s.place === 'jovian' && !m.anchorage) {
        return `${fly} J at the beacon. Optional · N to trade at Pelagos Anchorage.`
      }
      if (s.place === 'rings' && !m.cache && byId(s, 'cache')) {
        return `${fly} J at the beacon. Optional · N to find Kit’s survey recorder.`
      }
      return `${fly} Press J within 650 m below 45 m/s.`
    case 'station':
    case 'site':
    case 'stream': {
      const action = s.target === 'site' ? 'Land' : s.target === 'stream' ? 'Scoop fuel' : 'Dock'
      const reach = target.r + (s.target === 'stream' ? 600 : 450)
      if (range <= reach && speed >= 45) return `${brake} Choose ${action} below 45 m/s.`
      if (m.phase === 'station' && probing(s, 'station')) {
        return 'Probe listening at Meridian. You can wait for a reply or dock when ready.'
      }
      if (m.phase === 'station' && range <= reach) {
        return m.reply ? 'Choose Dock to bring Kit home.' : 'Dock to finish, or face the berth and hold F to listen first.'
      }
      if (range <= reach) return `Choose ${action} and follow the instruments.`
      if (optionalPort) return `${fly} Dock for trade, or press T to resume the survey.`
      if (exploring) return `${fly} Choose ${action} again, or press T to resume the survey.`
      if (s.target === 'stream' && haul?.to === 'jovian') {
        return `${fly} Choose Scoop fuel, or N for delivery at Pelagos Anchorage.`
      }
      if (m.phase === 'station' && !m.reply && s.survey.probes > 0) {
        return `${fly} Optional · B to listen to Meridian inside 6 km.`
      }
      return `${fly} Choose ${action} when in range, below 45 m/s.`
    }
    case 'relay':
    case 'wreck':
      return range <= 1500 || probing(s, s.target) ? scanHint(s) : `${fly} ${scanHint(s)}`
    case 'pod':
      if (range >= 400) return `${fly} Use I inside 400 m below 25 m/s.`
      return speed < 25 ? 'Press I to bring Kit aboard.' : `${brake} Press I below 25 m/s.`
  }
}

function guidance(s) {
  const phase = s.mission.phase
  if (s.voyage.outside) return fieldHint(s)
  if (s.view === 'walk' && !s.damage.breach) return 'Press C to return to the pilot’s seat.'
  if (s.voyage.docked) {
    if (phase === 'cell') return 'Choose Exchange or Visit station to buy a survey cell. Aid is available.'
    const haul = s.trade.contract
    if (haul?.to === 'jovian') return `Undock for Pelagos. Deliver at the Anchorage for ${haul.reward} cr.`
    if (haul?.to === 'earth') return `Freight aboard. Undock when ready. Meridian will pay ${haul.reward} cr.`
    return 'Undock when ready. Optional · Visit station for local notices or paid hauls.'
  }
  if (s.damage.breach) return repairHint(s)
  if (phase === 'launch') return 'Choose Takeoff to begin the search for Kit Vale.'
  if (s.landed) {
    if (phase === 'vesperLaunch' || phase === 'nacreLaunch') {
      return 'Select Lift off, or go outside again to study more sites.'
    }
    return fieldHint(s)
  }
  return flightHint(s)
}

function updateOrders(s, phase) {
  const m = s.mission
  const change = phase !== m.phase
  if (change) enter(s, phase)
  const order = orders[phase]
  const atPort = s.voyage.docked && s.place === 'jovian'
  const targetId = atPort ? '' : order.targetId
  // Only take the helm selection on a transition. T can restore it after a detour.
  if (change || m.targetId !== targetId) {
    m.targetId = targetId
    if (targetId || phase === 'repair') s.target = targetId
  }
  m.jumpTo = s.voyage.docked || s.landed || s.voyage.outside ? '' : order.jumpTo
  let objective = atPort ? 'Trade at Pelagos Anchorage' : order.objective
  if (s.voyage.outside && (phase === 'undock' || (atPort && s.shore?.next === 'lift'))) {
    objective = 'Return to the transfer lift'
  }
  if (s.voyage.outside && !s.voyage.docked) objective = fieldObjective(s, objective)
  if (objective !== m.objective) {
    m.objective = objective
    s.events.push({ type: 'objective', text: objective })
  }
  if (phase === 'complete') finish(s)
  else m.hint = guidance(s)
}

export function initCampaign(s) {
  s.mission = {
    stage: 0, title: 'Sandbox', objective: 'Explore at your own pace',
    hint: 'N opens the chart. Select a contact and press G to fly to it.',
    targetId: '', jumpTo: '', result: 'playing', visited: {},
    buoy: false, anchorage: false, cache: false, reply: false,
  }
  if (s.mode !== 'sandbox') updateOrders(s, 'launch')
}

export function tickCampaign(s, _dt, input = {}) {
  const m = s.mission
  if (s.mode === 'sandbox' || m.result !== 'playing' || s.paused) return
  if (s.nav.jumping || s.place === 'warp') {
    m.hint = 'Jump in progress. Stand by for arrival.'
    return
  }
  if (s.approach.active || s.scoop.active) {
    m.jumpTo = ''
    m.hint = s.approach.active
      ? shortHint(s.approach.hint, 'Follow the approach instruments.')
      : shortHint(s.scoop.hint, 'Keep the intake aligned with the stream.')
    return
  }
  readClues(s)
  if (m.phase === 'repair' && !m.plotting && s.damage.repair >= 0.2) {
    m.plotting = true
    radio(s, HELM, 'A launch time and a velocity. Orr, lend me your pencil.')
  }
  updateOrders(s, nextPhase(s, input))
}
