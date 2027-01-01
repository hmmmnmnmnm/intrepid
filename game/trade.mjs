import {pumpOrders,fuelQuote,transferFuel,callTender} from './fuel.mjs'

// The patrol fit leaves two stacks of two twenty-foot containers on each side.
export const CAPACITY = 8
export const CELL_PRICE = 120
const fairStock = 16, exchangeFee = 2, turnover = 4
export const GOODS = [
  {id: 'filters', name: 'Intake filters', base: 90, step: 3},
  {id: 'helium', name: 'Helium-3', base: 135, step: 5},
  {id: 'seeds', name: 'Seed cultures', base: 98, step: 3},
  {id: 'optics', name: 'Lens blanks', base: 150, step: 5},
  {id: 'tea', name: 'Pressed tea', base: 42, step: 2},
]

// Local production and consumption pull stocks back towards these levels.
// The sealed freight circuit also gives a penniless pilot a way back into trade.
export const PORTS = {
  orbit: {
    name: 'Caldera Exchange', short: 'Caldera', to: 'jovian',
    stock: {filters: 30, helium: 15, seeds: 10, optics: 2, tea: 27},
    cargo: 'Skimmer pump heads', pay: 180,
    bulletin: 'The hot shops run three shifts. Filter mesh comes off the line still warm.',
  },
  jovian: {
    name: 'Pelagos Anchorage', short: 'Pelagos', to: 'earth',
    stock: {filters: 3, helium: 30, seeds: 13, optics: 11, tea: 6},
    cargo: 'Cloud samples', pay: 260,
    bulletin: 'Ice has closed the lower intakes. Skimmers are bringing up a rich helium cut.',
  },
  earth: {
    name: 'Meridian Station', short: 'Meridian', to: 'deep',
    stock: {filters: 12, helium: 2, seeds: 30, optics: 12, tea: 29},
    cargo: 'Winter mail', pay: 220,
    bulletin: 'Planting season on the outer stations. The seed vaults are open for export.',
  },
  deep: {
    name: 'Lantern Depot', short: 'Lantern', to: 'orbit',
    stock: {filters: 8, helium: 6, seeds: 2, optics: 29, tea: 2},
    cargo: 'Beacon mirrors', pay: 240,
    bulletin: 'The night watch trades telescope glass for anything that grows in sunlight.',
  },
}

const empty = () => Object.fromEntries(GOODS.map(g => [g.id, 0]))
const ports = Object.keys(PORTS)

export function initTrade(s) {
  s.trade = {
    credits: 900, cell: false, cargo: empty(), cost: empty(),
    stock: Object.fromEntries(ports.map(id => [id, {...PORTS[id].stock}])),
    contract: null, deliveries: 0, sold: 0, profit: 0, lastPort: '', receipt: null, sellAtHome: false,
  }
}

export function tradePort(s) {
  return s.voyage?.docked && (!s.voyage.outside || s.shore?.near === 'exchange') && !s.landed && !s.nav?.jumping &&
    !s.approach?.active && ports.includes(s.place) ? s.place : ''
}

export function hold(t) {
  const freight = GOODS.reduce((n, g) => n + t.cargo[g.id], 0)
  const sealed = t.contract?.qty ?? 0
  return {freight, sealed, free: CAPACITY - freight - sealed}
}

// Price each container at its own stock level. The same container sold straight
// back crosses the same step in reverse, less the exchange fee on each side.
export function rates(t, place, good, qty) {
  if (!Number.isInteger(qty) || qty < 0 || qty > CAPACITY) return {buy: null, sell: null}
  const stock = t.stock[place][good.id]
  const value = n => good.base + good.step * (fairStock - Math.min(n, 2 * fairStock))
  let buy = 0, sell = 0
  for (let i = 0; i < qty; i++) {
    buy += value(stock - i) + exchangeFee
    sell += value(stock + i + 1) - exchangeFee
  }
  return {buy: stock >= qty ? buy : null, sell}
}

export function haulOffer(t, from) {
  const port = PORTS[from]
  const bonus = 15 * Math.min(4, t.deliveries)
  return {from, to: port.to, name: port.cargo, qty: 2, reward: port.pay + bonus}
}

// The panel and the simulation use the same quote. Always recalculate before
// committing, including for successive orders in the same simulation tick.
export function tradeQuote(s, action) {
  const {type, id, qty = 1} = action
  const t = s.trade, place = tradePort(s)
  if (!place) return {reason: s.voyage?.docked && s.voyage.outside
    ? 'Visit the exchange window or return aboard.' : 'Dock at a trading station first.'}
  if (s.mission?.result && s.mission.result !== 'playing') return {reason: 'The manifest is closed.'}
  if (type === 'sellAtHome') {
    return {reason: s.mode === 'campaign' && place !== 'earth' && typeof action.enabled === 'boolean'
      ? '' : 'Home sales are available on the outbound survey.'}
  }
  if (!Number.isInteger(qty) || qty < 1 || qty > CAPACITY) return {reason: 'Choose a load of 1–8 TEU.'}
  if (pumpOrders.includes(type)) {
    if (qty !== 1) return {reason: 'One transfer at a time.'}
    return fuelQuote(s, place, type)
  }
  if (type === 'buy' && id === 'cell') {
    if (t.cell) return {reason: 'Survey cell already installed.'}
    if (place !== 'orbit') return {reason: 'Caldera Exchange supplies the survey cell.'}
    if (qty !== 1) return {reason: 'The sensor rack takes one cell.'}
    return {price: Math.min(t.credits, CELL_PRICE)}
  }
  if (type === 'dockRepair') {
    const d = s.damage
    if (!(d?.hull > 0)) return {reason: 'Hull unavailable.'}
    if (d.hull >= 100 && !d.breach && d.drive >= 1) return {reason: 'Hull sound.'}
    const price = 24 + Math.ceil((100 - d.hull) * 4)
    return {price, reason: price > t.credits ? `Short ${price - t.credits} cr. H sends Patch for free.` : ''}
  }
  if (type === 'haul') {
    if (t.contract) return {reason: 'A sealed load is already aboard.'}
    const contract = haulOffer(t, place)
    return {contract, reason: hold(t).free < contract.qty ? `Free ${contract.qty} TEU for this haul.` : ''}
  }
  if (type === 'releaseHaul') return {reason: t.contract ? '' : 'No sealed freight aboard.'}
  const good = GOODS.find(g => g.id === id)
  if (!good || (type !== 'buy' && type !== 'sell')) return {reason: 'Only listed freight can be traded.'}
  const {buy, sell} = rates(t, place, good, qty)
  if (type === 'sell') return {good, price: sell, reason: t.cargo[id] < qty ? 'Too few aboard.' : ''}
  const reason = buy === null ? 'Not enough local stock.' : hold(t).free < qty ? 'Too little hold space.'
    : buy > t.credits ? `Short by ${buy - t.credits} cr.` : ''
  return {good, price: buy, reason}
}

function receipt(s, text, tone = 'good') {
  s.trade.receipt = {text, tone}
  s.events.push({type: 'log', speaker: 'Exchange', text, tone})
}

function unload(t, place, id, qty, price) {
  // Carry integer cost basis forward, including any rounding on partial sales.
  const basis = Math.round(t.cost[id] * qty / t.cargo[id])
  t.cost[id] -= basis
  t.cargo[id] -= qty
  t.stock[place][id] += qty
  t.sold += qty
  t.credits += price
  t.profit += price - basis
  return price - basis
}

function arrive(s, place) {
  const t = s.trade
  // Only other ports turn stock. The next port honours the displayed bid,
  // and cycling the docking clamps never refreshes prices.
  for (const other of ports) {
    if (other === place) continue
    for (const {id} of GOODS) {
      const stock = t.stock[other]
      const gap = PORTS[other].stock[id] - stock[id]
      stock[id] += Math.max(-turnover, Math.min(turnover, gap))
    }
  }
  t.lastPort = place
  t.receipt = null
  if (t.contract?.to === place) {
    const {name, reward} = t.contract
    t.credits += reward
    t.profit += reward
    t.deliveries++
    t.contract = null
    receipt(s, `${name} delivered at ${PORTS[place].short}. Haul paid +${reward} cr.`)
  }
  // The debrief can follow docking immediately. Only settle loose cargo if the
  // pilot posted a sell order on the way out. The desk stays open during play.
  if (s.mode === 'campaign' && place === 'earth' && t.sellAtHome) {
    t.sellAtHome = false
    const {freight} = hold(t)
    const before = t.credits
    for (const good of GOODS) {
      const qty = t.cargo[good.id]
      if (qty) unload(t, place, good.id, qty, rates(t, place, good, qty).sell)
    }
    if (freight) receipt(s, `Meridian received ${freight} TEU. Cargo paid +${t.credits - before} cr.`)
  }
}

function execute(s, action) {
  const t = s.trade, {type, id, qty = 1} = action
  const quote = tradeQuote(s, action)
  const {reason, good, price, contract} = quote
  if (reason) return receipt(s, reason, 'warn')
  if (pumpOrders.includes(type)) return receipt(s, transferFuel(s, type, quote))
  if (type === 'sellAtHome') {
    t.sellAtHome = action.enabled
    return receipt(s, action.enabled ? 'Meridian will buy your loose freight on docking.'
      : 'Home sale cancelled. Freight stays aboard.', 'info')
  }
  if (type === 'haul') {
    t.contract = contract
    return receipt(s, `${contract.name} sealed. Dock at ${PORTS[contract.to].name} for ${contract.reward} cr.`)
  }
  if (type === 'releaseHaul') {
    t.contract = null
    return receipt(s, 'Sealed freight left with the quay master. No payment due.', 'info')
  }
  if (type === 'dockRepair') {
    const amount = 100 - s.damage.hull
    t.credits -= price
    Object.assign(s.damage, {hull: 100, drive: 1, pressure: 1, breach: false,
      isolated: false, manual: false, bot: false, repair: 0})
    s.stats.repairs++
    s.events.push({type: 'repair', amount, p: [...s.flight.p]})
    return receipt(s, `Hull sealed. Drive cleared for flight. Yard fee −${price} cr.`)
  }
  if (type === 'sell') {
    const net = unload(t, s.place, id, qty, price)
    const margin = net < 0 ? `${-net} cr loss` : `${net} cr profit`
    return receipt(s, `Sold ${qty} TEU · ${good.name} · +${price} cr · ${margin}.`, net < 0 ? 'info' : 'good')
  }
  t.credits -= price
  if (id === 'cell') {
    t.cell = true
    const grant = price < CELL_PRICE ? ` Survey grant covered ${CELL_PRICE - price} cr.` : ''
    const charge = price ? ` · −${price} cr` : ''
    const next = s.voyage.outside ? 'Return to the lift to board.' : 'Ready to undock.'
    return receipt(s, `Survey cell installed${charge}.${grant} ${next}`)
  }
  t.stock[s.place][id] -= qty
  t.cargo[id] += qty
  t.cost[id] += price
  receipt(s, `Loaded ${qty} TEU · ${good.name} · −${price} cr.`)
}

const commands = new Set([...pumpOrders, 'buy', 'sell', 'haul', 'releaseHaul', 'dockRepair', 'sellAtHome'])

export function tickTrade(s, dt, input) {
  if (s.paused || (s.mission?.result && s.mission.result !== 'playing')) return
  const place = tradePort(s)
  if (place && s.trade.lastPort !== place) arrive(s, place)
  for (const action of input?.actions ?? []) {
    if (action?.type === 'tender') callTender(s)
    else if (commands.has(action?.type)) execute(s, action)
  }
}
