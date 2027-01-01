import {rating} from './power.mjs'
import {lot,reserve,pumpOrders,pumpPrices,tonnes} from './fuel.mjs'
import {CAPACITY, CELL_PRICE, GOODS, PORTS, haulOffer, hold, rates, tradePort, tradeQuote} from './trade.mjs'

const format = new Intl.NumberFormat('en-US')
const amount = n => format.format(n)
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + amount(Math.abs(n))
const lots = [1, 2, 4, CAPACITY]
const glyphs = {
  filters: 'M3 5h18v14H3zM3 9h18M3 15h18M7 9l2 6 3-6 3 6 2-6',
  helium: 'M7 5V3h10v2M9 5h6l3 3v11l-2 2H8l-2-2V8zM6 10h12M6 17h12M12 12v3',
  seeds: 'M12 21V10M12 17Q3 17 3 8q9 0 9 9Zm0-5Q12 3 21 3q0 9-9 9ZM6 21h12',
  optics: 'M19 12a7 10 0 1 1-14 0 7 10 0 1 1 14 0ZM12 2q-6 10 0 20M3 12h6m6 0h6',
  tea: 'M3 7l9-4 9 4v11l-9 4-9-4zM3 7l9 4 9-4M12 11v11M3 12l9 4 9-4M8 5l9 4',
}

function row({id, name}) {
  const order = (type, label) => `<div role="cell">
    <button type="button" data-cmd="${type}" data-id="${id}" data-ui="${type}-${id}">${label}
      <b data-ui="${type}-price-${id}"></b>
    </button>
  </div>`
  return `<div role="row" class="mx-row">
    <div role="rowheader" class="mx-good">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${glyphs[id]}"/></svg>
      <div>${name}<small data-ui="compact-${id}"></small></div>
    </div>
    <div role="cell" class="mx-stock"><span data-ui="stock-${id}"></span><i data-ui="bar-${id}"></i></div>
    <div role="cell" class="mx-held" data-ui="held-${id}"></div>
    ${order('buy', 'Buy')}${order('sell', 'Sell')}
    <div role="cell" class="mx-quote" data-ui="quote-${id}">
      <b data-ui="bid-${id}"></b><span data-ui="net-${id}"></span>
    </div>
  </div>`
}

// A side elevation of each two-high rack, with the carrier between them.
function stowage() {
  const cells = Array.from({length: CAPACITY}, (_, i) => {
    // Load port and starboard in pairs, filling the bottom tier first.
    const x = (i % 2 ? 217 : 5) + Math.floor((i % 4) / 2) * 59
    const y = i < 4 ? 33 : 5
    return `<g transform="translate(${x} ${y})" data-slot="${i}">
      <rect x=".5" y=".5" width="54" height="23" rx="1"/>
      <path d="M4 3v3m46-3v3M4 18v3m46-3v3M10 4v16m7-16v16m7-16v16m7-16v16m7-16v16m7-16v16"/>
      <path class="mx-seal" d="M1 1l53 22M1 23 54 1"/>
    </g>`
  }).join('')
  return `<svg class="mx-bays" viewBox="0 0 336 67" aria-hidden="true">
    <path d="M1 1h124v61H1zM212 1h123v61H212zM125 31h10m65 0h12M20 66h85m126 0h85" opacity=".45"/>
    ${cells}
    <g transform="translate(138 3)" stroke-width="1.35">
      <path d="M3 24h6L21 9h19l7 10 10 5v10H3zM8 24h45M25 9V4h10v5M20 19l5-6h11l5 6z"/>
      <path d="M10 36h40l-5 6H15zM1 29h59M27 35v6m8-6v6"/>
      <text x="30" y="57" fill="currentColor" stroke="none" text-anchor="middle">APC</text>
    </g>
  </svg>`
}

function markup() {
  return `<style>${styles}</style>
  <div class="mx-desk">
    <header>
      <svg class="mx-mark" viewBox="0 0 48 48" aria-hidden="true">
        <path d="M24 2 44 13v22L24 46 4 35V13ZM4 13l20 11 20-11M24 24v22M14 8l20 11v9"/>
        <path d="M10 30h9m-4-4 4 4-4 4m16 2 7-5m-7 5v-5m0 5h5"/>
      </svg>
      <div class="mx-place"><div class="mx-label" data-ui="desk"></div><h2 data-ui="station"></h2></div>
      <div class="mx-total mx-earned" title="Cargo profit, net propellant sales and paid hauls, before yard fees">
        <span class="mx-label">Trade net</span><b data-ui="profit"></b>
      </div>
      <div class="mx-total"><span class="mx-label">Balance</span><b data-ui="credits"></b></div>
      <button type="button" data-cmd="close" aria-label="Close exchange"><span>Close</span><b>×</b></button>
    </header>
    <div class="mx-off" data-ui="offline" hidden></div>
    <div data-ui="exchange">
      <section class="mx-bulletin" data-ui="banner">
        <svg class="mx-cell" viewBox="0 0 56 56" aria-hidden="true" data-ui="cellArt">
          <path d="M18 8h20l4 6v28l-4 6H18l-4-6V14ZM14 16h28M14 40h28M21 5V2h14v3M21 51v3h14v-3"/>
          <path d="M24 21v14m4-14v14m4-14v14M5 28h5m36 0h5M3 20h6m38 0h6M3 36h6m38 0h6"/>
        </svg>
        <div><h3 data-ui="headline"></h3><p data-ui="copy"></p></div>
        <button type="button" data-cmd="cell" data-id="cell" data-ui="cell"></button>
        <svg class="mx-orbit" data-ui="orbitArt" viewBox="0 0 180 66" aria-hidden="true">
          <circle cx="90" cy="33" r="27"/><circle cx="90" cy="33" r="23" stroke-dasharray="2 5"/>
          <path d="M2 33h176M90 1v64" opacity=".36"/>
          <ellipse cx="90" cy="33" rx="85" ry="13" transform="rotate(-14 90 33)"/>
          <path d="M23 42h14m-7-7v14M145 14l6-6 6 6-6 6zM70 46q18 6 39-13M78 17q15 6 27-1"/>
        </svg>
      </section>
      <div class="mx-main">
        <section class="mx-rates" aria-label="Freight and fuel prices">
          <div class="mx-tools">
            <div class="mx-tabs" role="group" aria-label="Exchange counter">
              <button type="button" data-cmd="freightTab" data-ui="freightTab">Freight</button>
              <button type="button" data-cmd="fuelTab" data-ui="fuelTab">Fuel</button>
            </div>
            <span class="mx-label" data-ui="fuelTitle" hidden>Fuel pier · station rates in cr</span>
            <div class="mx-lots" data-ui="lotsMenu" role="group" aria-label="Order quantity in TEU" title="One TEU is one twenty-foot container.">
              <span class="mx-label">Lot · TEU</span>
              ${lots.map(n => `<button type="button" data-lot="${n}" aria-label="${n} TEU">${n}</button>`).join('')}
            </div>
            <label data-ui="compare"><span class="mx-label">Sell at</span>
              <select data-ui="destination" aria-label="Compare sale at station"></select>
            </label>
          </div>
          <section data-ui="pier" class="mx-pier" aria-label="Fuel pier" hidden>
            <div class="mx-pump">
              <div class="mx-line"><h3>Carbon &amp; water</h3><strong data-ui="inventory"></strong></div>
              <div class="mx-meter" aria-hidden="true"><i data-ui="tankLevel"></i><b data-ui="floor"></b></div>
              <div class="mx-line mx-key"><span>800 t protected</span><span data-ui="lots"></span></div>
              <div class="mx-pair">
                <button type="button" data-cmd="buyFuel" data-ui="buyFuel"></button>
                <button type="button" data-cmd="sellFuel" data-ui="sellFuel"></button>
              </div>
              <p data-ui="pumpHint"></p>
            </div>
            <div class="mx-prices" aria-label="Fuel prices in credits per 50 tonnes">
              <div class="mx-label"><span>Pier · 50 t</span><span>Buy</span><span>Sell</span></div>
              ${Object.entries(PORTS).map(([key,port])=>`<div data-ui="rate-${key}"><span>${port.short}</span><span>${pumpPrices[key].ask}</span><span>${pumpPrices[key].bid}</span></div>`).join('')}
            </div>
            <div class="mx-rods">
              <div><h3>Reactor cartridges</h3><p data-ui="reactant"></p></div>
              <button type="button" data-cmd="replaceRods" data-ui="replaceRods"></button>
            </div>
          </section>
          <div role="table" data-ui="table" class="mx-table" aria-label="Local prices and projected sale in credits">
            <div role="row" class="mx-row mx-heading mx-label">
              <div role="columnheader">Cargo</div><div role="columnheader">Stock</div>
              <div role="columnheader">Held</div><div role="columnheader">Buy here</div>
              <div role="columnheader">Sell here</div><div role="columnheader" data-ui="port"></div>
            </div>
            ${GOODS.map(row).join('')}
          </div>
          <div class="mx-estimate" data-ui="estimate">
            <div><span aria-hidden="true">↗</span> <b data-ui="forecast"></b></div>
            <p data-ui="totals"></p>
          </div>
        </section>
        <aside>
          <section class="mx-hold">
            <div class="mx-line"><h3>Patrol hold</h3><b data-ui="load"></b></div>
            ${stowage()}
            <div class="mx-line mx-key"><span data-ui="freight"></span><span data-ui="sealed"></span><span data-ui="free"></span></div>
          </section>
          <section class="mx-job">
            <div class="mx-line"><span class="mx-label" data-ui="jobState"></span><b data-ui="reward"></b></div>
            <h3 data-ui="job"></h3>
            <p data-ui="delivery"></p>
            <button type="button" data-cmd="haul" data-ui="haul"></button>
          </section>
          <section class="mx-yard">
            <div class="mx-line"><h3>Repair yard</h3><span data-ui="hull"></span></div>
            <button type="button" data-cmd="dockRepair" data-ui="repair"></button>
          </section>
        </aside>
      </div>
      <footer>
        <div role="status" aria-live="polite" data-ui="receipt"></div>
        <button type="button" data-cmd="sellAtHome" data-ui="home" aria-pressed="false">
          <b aria-hidden="true"></b>Sell freight on docking at Meridian
        </button>
      </footer>
    </div>
  </div>`
}

export function createMarket(root, dispatch) {
  const doc = root.ownerDocument
  const panel = doc.createElement('section')
  panel.className = 'dr-market'
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-label', 'Station exchange')
  panel.innerHTML = markup()
  root.append(panel)
  const ref = Object.fromEntries([...panel.querySelectorAll('[data-ui]')].map(el => [el.dataset.ui, el]))
  const slots = Array.from(panel.querySelectorAll('[data-slot]'))
  const buttons = Array.from(panel.querySelectorAll('[data-lot]'))
  const text = (key, value) => {
    if (ref[key].textContent !== String(value)) ref[key].textContent = value
  }
  let s, place, destination, previousTrade, qty = 1, showFuel = false, disposed = false

  function ports() {
    const choices = s.mode === 'campaign' && place === 'orbit' ? ['jovian', 'earth']
      : s.mode === 'campaign' && place === 'jovian' ? ['earth']
      : Object.keys(PORTS).filter(id => id !== place)
    const to = s.trade.contract?.to
    destination = choices.includes(to) ? to : PORTS[place].to
    ref.destination.replaceChildren(...choices.map(id => {
      const option = doc.createElement('option')
      option.value = id
      option.textContent = PORTS[id].short
      return option
    }))
    ref.destination.value = destination
    ref.destination.disabled = choices.length < 2
  }

  function bulletin() {
    const caldera = place === 'orbit', needed = caldera && !s.trade.cell
    ref.banner.dataset.state = needed ? 'order' : 'ready'
    ref.cellArt.toggleAttribute('hidden', !caldera)
    ref.orbitArt.toggleAttribute('hidden', caldera)
    ref.cell.hidden = !caldera
    if (!caldera) {
      text('headline', 'Port dispatch')
      text('copy', PORTS[place].bulletin)
      return
    }
    ref.cell.disabled = !needed
    if (!needed) {
      text('headline', 'Survey cell installed')
      text('copy', s.mode === 'sandbox' ? PORTS.orbit.bulletin : s.voyage.outside
        ? 'Freight is optional. Take the lift back to Intrepid when ready.'
        : 'Freight is optional. Close the exchange and undock when ready.')
      text('cell', '✓  Fitted')
      return
    }
    const {price} = tradeQuote(s, {type: 'buy', id: 'cell'})
    text('headline', s.mode === 'campaign' ? 'Required for departure' : 'Survey equipment')
    text('copy', price < CELL_PRICE ? `The Service covers ${CELL_PRICE - price} cr. No hold space required.`
      : 'Fit the survey cell in the sensor rack. It uses no cargo space.')
    text('cell', price ? `Buy survey cell  ·  ${price} cr` : 'Get survey cell  ·  Grant')
  }

  function board() {
    const t = s.trade, port = PORTS[destination].short
    for (const button of buttons) button.setAttribute('aria-pressed', String(+button.dataset.lot === qty))
    text('port', port + ' / net')
    let best, canSell = false, proceeds = 0, local = 0, cost = 0
    for (const good of GOODS) {
      const {id, name} = good
      const stock = t.stock[place][id], held = t.cargo[id]
      text('stock-' + id, stock)
      text('held-' + id, held)
      text('compact-' + id, `${stock} local · ${held} held`)
      ref['bar-' + id].style.transform = `scaleX(${Math.min(1, stock / 32)})`
      const buy = tradeQuote(s, {type: 'buy', id, qty})
      const sell = tradeQuote(s, {type: 'sell', id, qty})
      if (!sell.reason) canSell = true
      for (const [type, offer] of [['buy', buy], ['sell', sell]]) {
        const button = ref[type + '-' + id]
        const price = offer.price == null ? '—' : amount(offer.price)
        text(type + '-price-' + id, price)
        button.disabled = !!offer.reason
        button.title = offer.reason || `${name} · ${qty} TEU · ${price} cr`
        button.setAttribute('aria-label', `${type} ${qty} TEU of ${name} for ${price} cr. ${offer.reason || ''}`)
      }
      const bid = rates(t, destination, good, qty).sell
      const net = buy.price == null ? null : bid - buy.price
      text('bid-' + id, amount(bid))
      text('net-' + id, net == null ? '—' : signed(net))
      ref['net-' + id].dataset.sign = net < 0 ? 'loss' : 'gain'
      ref['quote-' + id].title = `${port} pays ${bid} cr for ${qty} TEU of ${name}.`
      if (!buy.reason && (!best || net > best.net)) best = {net, name}
      proceeds += rates(t, destination, good, held).sell
      local += rates(t, place, good, held).sell
      cost += t.cost[id]
    }
    const {free, freight} = hold(t)
    const hint = free < qty ? `${free} TEU free. Choose a smaller lot or unload first.`
      : best?.net > 0 ? `${best.name} to ${port} · ${signed(best.net)} cr on ${qty} TEU`
      : !best ? 'Try a smaller lot or take a paid haul.' : 'No profitable loads at this size. Check another route.'
    text('forecast', freight ? `Net on your ${freight} TEU · Here ${signed(local - cost)} cr · ${port} ${signed(proceeds - cost)} cr` : hint)
    text('totals', freight && !canSell && !best
      ? `No single cargo line holds ${qty} TEU. Pick a smaller lot to sell.`
      : `Board prices in cr for ${qty} TEU. Net compares buying here with selling at ${port}. Prices move with each load.`)
  }

  function pier() {
    const p = s.power
    ref.fuelTab.hidden = !p
    const fuel = !!(p && showFuel)
    ref.freightTab.setAttribute('aria-pressed', String(!fuel))
    ref.fuelTab.setAttribute('aria-pressed', String(fuel))
    for (const key of ['lotsMenu','compare','table','estimate']) ref[key].hidden = fuel
    ref.pier.hidden = !fuel
    ref.fuelTitle.hidden = !fuel
    if (!fuel) return
    const count = Math.max(0, Math.floor((p.propellant - reserve) / lot))
    text('inventory', tonnes(p.propellant))
    text('lots', count + (count === 1 ? ' lot to sell' : ' lots to sell'))
    ref.tankLevel.style.width = 100 * Math.min(1, p.propellant / rating.propellant) + '%'
    ref.floor.style.left = 100 * reserve / rating.propellant + '%'
    text('reactant', p.diamond.toFixed(2) + ' / ' + (2 * rating.rod).toFixed(2) + ' kg  ·  paired charge')
    for (const key of Object.keys(PORTS)) ref['rate-'+key].setAttribute('aria-current', String(key===place))
    const buy = tradeQuote(s,{type:'buyFuel'})
    const sell = tradeQuote(s,{type:'sellFuel'})
    const rods = tradeQuote(s,{type:'replaceRods'})
    text('buyFuel', buy.kg ? 'Buy ' + tonnes(buy.kg) + ' · ' + buy.price + ' cr' : buy.reason)
    text('sellFuel', 'Sell 50 t · ' + sell.price + ' cr')
    text('replaceRods', rods.kg ? 'Exchange pair · ' + rods.price + ' cr' : rods.reason)
    for (const [key,quote] of [['buyFuel',buy],['sellFuel',sell],['replaceRods',rods]]) {
      ref[key].disabled = !!quote.reason
      ref[key].title = quote.reason || ''
    }
    const extra = buy.kg && buy.reason || rods.kg && rods.reason || ''
    text('pumpHint', extra || (count ? 'Only the surplus goes ashore. Check the next port’s bid before selling.'
      : 'Skim at Pelagos to sell your surplus. Leave 800 t for flight. The pumps bypass the cargo hold.'))
  }

  function services() {
    const t = s.trade
    const {sealed, freight, free} = hold(t)
    text('load', `${CAPACITY - free} / ${CAPACITY} TEU`)
    text('freight', `${freight} cargo`)
    text('sealed', `${sealed} sealed`)
    text('free', `${free} free`)
    for (const [i, slot] of slots.entries()) {
      slot.dataset.load = i < sealed ? 'sealed' : i < sealed + freight ? 'freight' : 'free'
    }

    const job = t.contract || haulOffer(t, place)
    const offer = tradeQuote(s, {type: t.contract ? 'releaseHaul' : 'haul'})
    text('jobState', t.contract ? 'Sealed haul aboard' : 'Optional haul')
    text('reward', `+${amount(job.reward)} cr`)
    text('job', `${job.name}  ·  ${job.qty} TEU`)
    const bonus = job.reward - PORTS[job.from].pay
    text('delivery', `Paid on docking at ${PORTS[job.to].name}.` + (bonus ? ` Includes ${bonus} cr for repeat service.` : ''))
    ref.haul.disabled = !!offer.reason
    text('haul', offer.reason || (t.contract ? 'Hand back without pay' : 'Accept haul'))

    const repair = tradeQuote(s, {type: 'dockRepair'})
    text('hull', s.damage?.breach ? 'Hull breach' : `Hull ${Math.floor(s.damage?.hull ?? 0)}%`)
    text('repair', repair.reason || `Repair hull  ·  ${amount(repair.price)} cr`)
    ref.repair.disabled = !!repair.reason
    ref.home.hidden = s.mode !== 'campaign' || place === 'earth'
    ref.home.setAttribute('aria-pressed', String(t.sellAtHome))
    text('receipt', t.receipt?.text || 'Buy low, sell high. Sealed freight needs no deposit.')
    ref.receipt.dataset.tone = t.receipt?.tone || 'info'
  }

  function update(state) {
    if (disposed) return
    s = state
    const port = tradePort(s)
    const open = port && (!s.mission?.result || s.mission.result === 'playing')
    ref.offline.hidden = !!open
    ref.exchange.hidden = !open
    text('desk', `SC–07  /  ${s.voyage?.outside ? 'Ticket window' : 'Ship exchange'}`)
    text('station', PORTS[port]?.name || 'Station exchange')
    text('profit', signed(s.trade.profit) + ' cr')
    ref.profit.dataset.sign = s.trade.profit < 0 ? 'loss' : 'gain'
    text('credits', amount(s.trade.credits) + ' cr')
    if (!open) {
      text('offline', tradeQuote(s, {type: 'buy', id: 'cell'}).reason)
      place = ''
      return
    }
    if (place !== port || previousTrade !== s.trade) {
      previousTrade = s.trade
      place = port
      panel.dataset.port = port
      qty = 1
      showFuel = false
      ports()
      panel.scrollTop = 0
    }
    bulletin()
    board()
    pier()
    services()
    if (place === 'orbit' && !s.trade.cell && !root.hidden && !panel.contains(doc.activeElement)) {
      ref.cell.focus({preventScroll: true})
    }
  }

  function click(e) {
    const button = e.target.closest('button')
    if (!button || button.disabled) return
    const {lot, cmd, id} = button.dataset
    if (cmd === 'close') return dispatch({type: 'close'})
    if (!place) return
    if (cmd === 'fuelTab' || cmd === 'freightTab') {
      showFuel = cmd === 'fuelTab'
      pier()
      return
    }
    if (pumpOrders.includes(cmd)) {
      if (showFuel && e.detail <= 1) dispatch({type:cmd})
      return
    }
    if (lot) { qty = Number(lot); board(); return }
    if (cmd === 'cell') return dispatch({type: 'buy', id: 'cell'})
    if (cmd === 'buy' || cmd === 'sell') return dispatch({type: cmd, id, qty})
    if (e.detail > 1 && (cmd === 'haul' || cmd === 'sellAtHome')) return
    if (cmd === 'haul') return dispatch({type: s.trade.contract ? 'releaseHaul' : 'haul'})
    if (cmd === 'sellAtHome') return dispatch({type: cmd, enabled: !s.trade.sellAtHome})
    if (cmd === 'dockRepair') dispatch({type: cmd})
  }
  function change(e) {
    if (e.target !== ref.destination || !place) return
    destination = ref.destination.value
    board()
  }
  panel.addEventListener('click', click)
  panel.addEventListener('change', change)
  return {
    update,
    dispose() {
      disposed = true
      panel.removeEventListener('click', click)
      panel.removeEventListener('change', change)
      panel.remove()
      s = previousTrade = null
    },
  }
}

const styles = `
.dr-market {
  --sea:#081724; --ivory:#f3edda; --cyan:#76e3df; --amber:#ffc068; --red:#ff9e86;
  --muted:#a7bfc8; --line:#76bad03d; --mono:var(--game-mono,monospace);
  position:absolute; inset:0; container:drmarket / size; display:flex; overflow:auto;
  overscroll-behavior:contain; color-scheme:dark; isolation:isolate; pointer-events:auto;
  color:var(--ivory); background:radial-gradient(ellipse at 42% 40%,#0a1c2ab5,#020810eb);
  font:14px/1.3 var(--game-sans,Arial,sans-serif); font-variant-numeric:tabular-nums;
}
.dr-market *, .dr-market *::before { box-sizing:border-box }
.dr-market [hidden] { display:none!important }
.dr-market .mx-desk {
  --px:clamp(15px,1.85cqw,26px); --py:clamp(10px,1.8cqh,20px); --row:clamp(50px,7.45cqh,70px);
  margin:auto; flex:none; width:min(95cqw,1340px); min-width:0;
  background:linear-gradient(120deg,#102838fa,#071622fd 70%); border:1px solid #47707f;
  border-top:2px solid var(--cyan); box-shadow:0 20px 82px #0009;
}
.dr-market :is(h2,h3,p) { margin:0 }
.dr-market h2 { font-size:clamp(23px,2.35cqw,32px); letter-spacing:-.025em; line-height:1.1 }
.dr-market h3 { font-size:clamp(17px,1.55cqw,21px); line-height:1.18; letter-spacing:-.012em }
.dr-market p, .dr-market [role=status], .dr-market .mx-off {
  font:normal 14px/1.38 Arial,sans-serif; color:#c3d8de; text-wrap:pretty
}
.dr-market .mx-label {
  font:600 11px/1.3 var(--mono); color:var(--muted); text-transform:uppercase; letter-spacing:.085em
}
.dr-market :is(button,select) {
  display:inline-flex; align-items:center; justify-content:center; gap:9px; min-width:36px; min-height:36px;
  margin:0; padding:6px 12px; font:600 14px/1.18 var(--game-sans,Arial,sans-serif); cursor:pointer;
  touch-action:manipulation; border:1px solid #527383; border-radius:2px; background:#122937; color:var(--ivory);
}
.dr-market button:disabled { color:#8ca6b2; background:#08172288; border-color:#819fac3d; cursor:default }
.dr-market :is(button,select):enabled:hover { background:#194252; border-color:var(--cyan); color:white }
.dr-market :is(button,select):focus-visible { outline:2px solid var(--amber); outline-offset:2px }
.dr-market :is(button,select):enabled:active { background:#205268 }
.dr-market svg { fill:none; stroke:currentColor; stroke-width:1.6; stroke-linejoin:round }
.dr-market [data-sign=loss], .dr-market [data-tone=warn] { color:var(--red) }
.dr-market [data-sign=gain], .dr-market [data-tone=good] { color:var(--cyan) }
.dr-market :is(header,footer,.mx-line,.mx-bulletin,.mx-tools,.mx-lots,.mx-tools label,.mx-good) {
  display:flex; align-items:center; gap:12px
}
.dr-market :is(header,footer) { padding:var(--py) var(--px); gap:var(--px); background:#05131d94 }
.dr-market .mx-mark { width:44px; flex:none; color:var(--cyan) }
.dr-market .mx-place { margin-right:auto; min-width:0 }
.dr-market .mx-place .mx-label { color:var(--cyan); margin-bottom:3px }
.dr-market .mx-total { text-align:right; white-space:nowrap }
.dr-market .mx-total b { display:block; margin-top:3px; font:500 clamp(17px,1.7cqw,24px)/1.1 var(--mono) }
.dr-market .mx-earned { border-right:1px solid var(--line); padding-right:var(--px) }
.dr-market [data-cmd=close] { background:transparent; gap:14px }
.dr-market [data-cmd=close] b { font:21px/1 var(--mono); color:var(--cyan) }
.dr-market .mx-off { padding:36px var(--px) }
.dr-market .mx-bulletin {
  padding:var(--py) var(--px); gap:18px; min-height:70px;
  background:linear-gradient(100deg,#113c43bb,#102c3966); border-block:1px solid var(--line);
}
.dr-market .mx-bulletin h3 { color:var(--cyan); margin-bottom:3px }
.dr-market .mx-bulletin svg { color:var(--cyan); flex:none }
.dr-market[data-port=deep] .mx-bulletin { background:linear-gradient(100deg,#382d4ac9,#211e327d) }
.dr-market[data-port=deep] .mx-bulletin :is(h3,svg) { color:#dec6ff }
.dr-market[data-port=earth] .mx-bulletin { background:linear-gradient(100deg,#163968c9,#102c3966) }
.dr-market[data-port=earth] .mx-bulletin :is(h3,svg) { color:#9acfff }
.dr-market .mx-cell { width:50px }
.dr-market .mx-orbit { width:144px; margin-left:auto; stroke-width:1.2; opacity:.8 }
.dr-market [data-state=order] { background:linear-gradient(103deg,#473224c9,#221e197d); border-color:#ffc06869 }
.dr-market [data-state=order] :is(svg,h3) { color:var(--amber) }
.dr-market [data-state=order] p { color:#f1e2c5 }
.dr-market [data-cmd=cell] {
  margin-left:auto; flex:none; min-height:44px; padding:8px 20px; color:#261909;
  font-size:16px; background:var(--amber); border-color:#ffdc9c;
}
.dr-market [data-cmd=cell]:enabled:hover { color:var(--sea); background:var(--ivory); border-color:var(--amber) }
.dr-market [data-cmd=cell]:focus-visible { outline-color:var(--ivory); outline-offset:3px }
.dr-market [data-cmd=cell]:disabled { color:var(--cyan); border-color:transparent; background:transparent }
.dr-market .mx-main { display:grid; grid-template-columns:minmax(0,1fr) clamp(316px,29cqw,400px) }
.dr-market .mx-rates { display:grid; grid-template-rows:auto 1fr auto; min-width:0; padding-inline:var(--px) }
.dr-market .mx-tools { padding-block:var(--py); justify-content:space-between; gap:8px }
.dr-market .mx-tools label, .dr-market .mx-lots { gap:5px }
.dr-market .mx-tools .mx-label { margin-right:4px }
.dr-market .mx-lots button { padding:4px; font:14px var(--mono) }
.dr-market .mx-lots [aria-pressed=true] { background:#433221; border-color:var(--amber); color:var(--amber) }
.dr-market select { display:block; color:var(--cyan); padding:5px 8px; min-width:115px }
.dr-market select:disabled { opacity:1; cursor:default }
.dr-market .mx-tabs { display:flex; gap:3px }
.dr-market .mx-tabs button { border:0; border-bottom:2px solid transparent; background:none; border-radius:0; padding:4px 9px; color:var(--muted) }
.dr-market .mx-tabs button[aria-pressed=true] { border-bottom-color:var(--cyan); background:#65e1e517; color:var(--cyan) }
.dr-market .mx-pier { grid-row:2/4; display:grid; align-content:center; grid-template-columns:minmax(0,1.65fr) minmax(185px,1fr); gap:var(--px); padding-bottom:var(--py); border-top:1px solid var(--line) }
.dr-market .mx-pump { align-self:center }
.dr-market .mx-pump strong { color:var(--cyan); font:600 19px var(--mono) }
.dr-market .mx-meter { position:relative; margin:17px 0 8px; height:28px; background:#08151e; border:1px solid #335467 }
.dr-market .mx-meter i { display:block; height:100%; background:linear-gradient(90deg,#15565e,#71f2d6) }
.dr-market .mx-meter::before { position:absolute; content:''; inset:0; background:repeating-linear-gradient(90deg,#05111b80 0 2px,transparent 2px 4%) }
.dr-market .mx-meter b { position:absolute; inset-block:-5px; width:3px; background:var(--amber); box-shadow:0 1px 9px #091921 }
.dr-market .mx-pump .mx-key span:first-child { color:var(--amber) }
.dr-market .mx-pump .mx-key span:last-child { color:var(--cyan) }
.dr-market .mx-pair { display:flex; gap:8px; margin:18px 0 12px }
.dr-market .mx-pair button { flex:1; padding:9px 4px }
.dr-market .mx-pair [data-cmd=sellFuel]:enabled { color:var(--amber); border-color:var(--amber); background:#33291e }
.dr-market .mx-pump p { font-size:13px }
.dr-market .mx-prices { display:grid; align-self:center; grid-template-rows:repeat(5,minmax(32px,5.6cqh)); background:#0016204d }
.dr-market .mx-prices>div { display:grid; gap:6px; grid-template-columns:minmax(84px,1.8fr) 1fr 1fr; align-items:center; padding-inline:9px; border-bottom:1px solid var(--line) }
.dr-market .mx-prices>div:not(:first-child) span:not(:first-child) { font:14px var(--mono) }
.dr-market .mx-prices span:not(:first-child) { text-align:right }
.dr-market .mx-prices [aria-current=true] { color:var(--cyan); background:#57d7da1a; box-shadow:inset 2px 0 var(--cyan) }
.dr-market .mx-rods { grid-column:1/-1; display:flex; gap:10px; align-items:center; justify-content:space-between; padding-top:var(--py); border-top:1px solid var(--line) }
.dr-market .mx-rods p { margin-top:3px }
@container drmarket (max-width:1020px){
  .dr-market .mx-pier { grid-template-columns:minmax(0,1.6fr) minmax(172px,1fr); gap:12px }
  .dr-market .mx-pair { margin:12px 0 7px }
  .dr-market .mx-pump .mx-line { flex-wrap:wrap; gap:4px }
  .dr-market .mx-pair button,.dr-market .mx-rods button { font-size:12px }
  .dr-market .mx-pump strong { font-size:16px }
}
@container drmarket (max-width:630px){
  .dr-market .mx-tools { flex-wrap:wrap }
  .dr-market .mx-pier { grid-template-columns:1fr; padding-top:9px }
  .dr-market .mx-rods { flex-wrap:wrap }
  .dr-market .mx-prices { grid-template-rows:repeat(5,29px) }
}
.dr-market .mx-table { display:grid; grid-template-rows:30px repeat(5,minmax(var(--row),1fr)) }
.dr-market .mx-row {
  display:grid; grid-template-columns:minmax(0,1.65fr) .55fr .45fr minmax(85px,1fr) minmax(85px,1fr) minmax(102px,1.25fr);
  align-items:center; gap:clamp(6px,.85cqw,14px); text-align:center; border-top:1px solid var(--line);
}
.dr-market .mx-row>:first-child { text-align:left }
.dr-market .mx-row>:last-child { text-align:right }
.dr-market .mx-heading { font-size:10px; letter-spacing:.065em }
.dr-market .mx-row:not(.mx-heading):hover { background:#90e8e907 }
.dr-market .mx-good { gap:9px; font-size:15px }
.dr-market .mx-good svg { width:24px; color:var(--cyan); flex:none }
.dr-market .mx-good small { display:none }
.dr-market :is(.mx-stock,.mx-held,.mx-quote,.mx-line b,[data-ui=hull],.mx-row button b) { font:14px/1.2 var(--mono) }
.dr-market .mx-stock { color:var(--muted) }
.dr-market .mx-stock i { margin:4px auto 0; display:block; width:32px; height:3px; background:#70c3c6; transform-origin:left }
.dr-market .mx-row button { width:100%; padding:5px 8px; gap:4px; justify-content:space-between }
.dr-market .mx-row button:enabled { color:var(--cyan); border-color:#5badaa9e; background:#16333f }
.dr-market .mx-row [data-cmd=sell]:enabled { color:var(--amber); border-color:#d8a45087; background:#342a20 }
.dr-market .mx-row button:enabled:hover { color:var(--sea); background:var(--cyan) }
.dr-market .mx-row [data-cmd=sell]:enabled:hover { color:var(--sea); background:var(--amber) }
.dr-market .mx-quote { display:flex; align-items:center; justify-content:flex-end; gap:6px }
.dr-market .mx-quote b { font-weight:400 }
.dr-market .mx-quote span { min-width:5.25ch }
.dr-market .mx-estimate { border-top:1px solid var(--line); padding:var(--py) 0 }
.dr-market .mx-estimate span { color:var(--cyan); font:18px var(--mono); margin-right:4px }
.dr-market .mx-estimate b { font-size:15px; font-weight:600 }
.dr-market .mx-estimate p { color:var(--muted); margin-top:3px; font-size:13px }
.dr-market aside { display:grid; grid-template-rows:auto 1fr auto; border-left:1px solid var(--line); background:#06152277 }
.dr-market aside section { padding:var(--py) var(--px); min-width:0 }
.dr-market .mx-line { justify-content:space-between }
.dr-market .mx-line b { color:var(--cyan); font-size:16px }
.dr-market .mx-bays { display:block; width:100%; height:clamp(54px,9cqh,75px); margin:10px 0 6px; color:#618797; stroke-width:1 }
.dr-market .mx-bays text { font:12px var(--mono); letter-spacing:.07em; color:var(--ivory) }
.dr-market .mx-bays [data-load=free] { opacity:.55 }
.dr-market .mx-bays [data-load=freight] { color:var(--cyan) }
.dr-market .mx-bays [data-load=sealed] { color:var(--amber) }
.dr-market .mx-bays rect { fill:currentColor; fill-opacity:.12 }
.dr-market .mx-bays [data-load]:not([data-load=sealed]) .mx-seal { display:none }
.dr-market .mx-key { font:12px var(--mono); color:var(--muted) }
.dr-market .mx-key :first-child { color:var(--cyan) }
.dr-market .mx-key :nth-child(2), .dr-market .mx-job .mx-label { color:var(--amber) }
.dr-market .mx-job {
  border-block:1px solid var(--line); display:flex; flex-direction:column; justify-content:center;
  background:linear-gradient(105deg,#ffd17308,transparent);
}
.dr-market .mx-job h3 { margin:8px 0 3px; font-size:17px }
.dr-market .mx-job p { font-size:13px }
.dr-market aside button { width:100%; margin-top:10px }
.dr-market [data-ui=hull] { color:var(--muted) }
.dr-market footer { border-top:1px solid var(--line); justify-content:space-between; min-height:54px; padding-block:9px }
.dr-market [role=status] { border-left:2px solid currentColor; padding:2px 0 2px 12px }
.dr-market [data-cmd=sellAtHome] { flex:none; padding-inline:8px; background:none; border-color:transparent; font-size:13px }
.dr-market [data-cmd=sellAtHome] b { display:grid; place-items:center; width:17px; height:17px; border:1px solid var(--muted) }
.dr-market [data-cmd=sellAtHome][aria-pressed=true] b { background:var(--cyan); border-color:var(--cyan) }
.dr-market [data-cmd=sellAtHome][aria-pressed=true] b::before { content:'✓'; color:var(--sea) }
@container drmarket (max-width:1100px) {
  .dr-market .mx-desk { width:98cqw; --px:14px }
  .dr-market .mx-row { gap:6px; grid-template-columns:minmax(0,1.6fr) 44px 36px 88px 88px 100px }
  .dr-market .mx-row button { padding:5px }
  .dr-market .mx-row button, .dr-market .mx-quote, .dr-market .mx-row button b { font-size:13px }
  .dr-market .mx-good { font-size:14px; gap:5px }
  .dr-market .mx-good svg { width:20px }
  .dr-market .mx-tools .mx-label { font-size:10px; margin:0; letter-spacing:.04em }
}
@container drmarket (max-height:660px) {
  .dr-market .mx-desk { --py:8px; --row:45px }
  .dr-market .mx-bays { height:47px; margin-block:6px }
  .dr-market .mx-bulletin { min-height:57px }
  .dr-market .mx-mark, .dr-market .mx-cell { width:36px }
  .dr-market .mx-orbit { width:105px }
  .dr-market .mx-job h3 { margin-top:4px }
  .dr-market aside button { margin-top:6px }
  .dr-market footer { padding-block:5px; min-height:42px }
}
@container drmarket (min-width:780px) and (max-width:985px) {
  .dr-market .mx-main { grid-template-columns:minmax(0,1fr) clamp(215px,28cqw,260px) }
  .dr-market .mx-desk { --px:10px }
  .dr-market .mx-row { gap:4px;grid-template-columns:minmax(0,1fr) 39px 29px 74px 74px 86px }
  .dr-market .mx-tools { gap:5px }
  .dr-market .mx-tools .mx-label { display:none }
  .dr-market .mx-orbit { width:85px }
  .dr-market .mx-quote { gap:3px }
  .dr-market .mx-quote, .dr-market .mx-row button, .dr-market .mx-row button b { font-size:12px }
  .dr-market .mx-key { font-size:11px;gap:4px }
  .dr-market .mx-cell { width:28px }
}
@container drmarket (min-width:780px) and (max-height:550px) {
  .dr-market .mx-desk { --py:5px; --row:37px }
  .dr-market .mx-good { font-size:13px }
  .dr-market .mx-tools { padding:4px 0 }
  .dr-market .mx-bulletin { min-height:45px; padding-block:5px }
  .dr-market button { min-height:30px }
  .dr-market .mx-bays { height:35px;margin-block:3px }
  .dr-market .mx-head { min-height:45px; padding-block:4px }
  .dr-market aside p { margin-block:3px; font-size:12px }
  .dr-market .mx-estimate p { display:none }
  .dr-market .mx-job h3 { font-size:15px }
  .dr-market .mx-heading { min-height:20px }
  .dr-market h3 { font-size:16px }
  .dr-market footer { min-height:36px; padding-block:3px }
}
@container drmarket (max-width:779px) {
  .dr-market .mx-main { grid-template-columns:minmax(0,1fr) }
  .dr-market aside { border:0; border-top:1px solid var(--line); grid-template-columns:1fr 1.1fr .8fr; grid-template-rows:auto }
  .dr-market .mx-job { border-block:0; border-inline:1px solid var(--line) }
  .dr-market .mx-yard { align-self:center }
  .dr-market .mx-yard .mx-line { flex-wrap:wrap; gap:4px }
  .dr-market .mx-bays { height:auto }
  .dr-market .mx-bulletin { gap:10px }
  .dr-market .mx-key { font-size:11px; gap:4px }
}
@container drmarket (max-width:710px) {
  .dr-market .mx-desk { --px:11px; --py:10px; width:100cqw }
  .dr-market .mx-tools h3, .dr-market .mx-earned, .dr-market .mx-orbit, .dr-market .mx-mark,
  .dr-market .mx-stock, .dr-market .mx-held, .dr-market .mx-heading>:is(:nth-child(2),:nth-child(3)) { display:none }
  .dr-market .mx-row { grid-template-columns:minmax(0,1fr) minmax(80px,.6fr) minmax(80px,.6fr) minmax(80px,.65fr) }
  .dr-market .mx-good small { display:block; color:var(--muted); margin-top:2px; font:11px var(--mono) }
  .dr-market aside { grid-template-columns:1fr 1fr }
  .dr-market .mx-job { grid-row:span 2; border:0; border-left:1px solid var(--line) }
  .dr-market .mx-yard { border-top:1px solid var(--line) }
  .dr-market .mx-yard h3,.dr-market .mx-job h3 { font-size:15px }
  .dr-market .mx-line b,.dr-market [data-ui=hull] { font-size:13px }
  .dr-market .mx-key { font-size:10px }
  .dr-market .mx-cell { display:none }
  .dr-market [data-cmd=close] { padding:4px }
  .dr-market [data-cmd=close] span { display:none }
  .dr-market footer { flex-wrap:wrap; gap:5px }
  .dr-market .mx-bulletin { flex-wrap:wrap }
  .dr-market [data-cmd=cell]:enabled { width:100% }
  .dr-market [data-cmd=cell]:disabled { display:none }
}
@container drmarket (max-width:515px) {
  .dr-market .mx-desk { --px:9px; --row:55px }
  .dr-market h2 { font-size:19px }
  .dr-market .mx-place .mx-label { font-size:9px }
  .dr-market .mx-total b { font-size:15px }
  .dr-market .mx-tools .mx-label, .dr-market .mx-good svg { display:none }
  .dr-market .mx-tools select { min-width:105px; font-size:13px }
  .dr-market .mx-row { grid-template-columns:minmax(0,1fr) 59px 59px 69px; gap:4px }
  .dr-market .mx-heading { font-size:9px; letter-spacing:0 }
  .dr-market .mx-good { font-size:13px; line-height:1.1 }
  .dr-market .mx-good small { font:10px/1.1 Arial,sans-serif }
  .dr-market .mx-row button { flex-direction:column; align-items:center; justify-content:center; gap:2px; padding:4px 1px; font-size:12px }
  .dr-market .mx-quote { flex-direction:column; gap:3px; align-items:flex-end }
  .dr-market .mx-key { flex-wrap:wrap }
  .dr-market .mx-job .mx-line { flex-direction:column; align-items:flex-start; gap:6px }
  .dr-market .mx-job p { font-size:12px }
}
`
