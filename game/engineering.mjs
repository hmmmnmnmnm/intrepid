import { clamp } from './math.mjs'
import { kgPerGWSecond, limits, orders, rating } from './power.mjs'

const names = { drive: 'Drive', shields: 'Shields', weapons: 'Weapons', services: 'Services' }
const systems = Object.keys(names)
const profiles = Object.keys(orders)
const capacity = 2 * rating.plant
const wholeKg = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const pct = n => Math.round(clamp(n, 0, 100)) + '%'
const icons = {
  drive: 'M4 16V8l3-5 3 5v8zM14 16V8l3-5 3 5v8zM7 19v3M17 19v3M3 12h18',
  shields: 'M12 2 3 6v5q0 6 9 11 9-5 9-11V6zM12 6v11M7 10h10',
  weapons: 'M2 12h6m8 0h6M12 2v6m0 8v6M5 9a8 8 0 0 1 4-4m6 0a8 8 0 0 1 4 4m0 6a8 8 0 0 1-4 4m-6 0a8 8 0 0 1-4-4',
  services: 'M4 7h16v13H4zM8 7V3m8 4V3M7 11h10m-10 4h3m3 0h4',
  robot: 'M6 6h12l2 4-2 7H6l-2-7zM12 6V2m-2 0h4M4 10H2v5m18-5h2v5M8 10h2m4 0h2m-7 4h6M7 17v4m10-4v4',
  seal: 'M4 5h16v14H4zM8 5l4 4v6l-4 4M16 5l-4 4m0 6 4 4',
  close: 'M5 5l14 14M19 5 5 19',
}

function icon(id) {
  return `<svg aria-hidden="true" class="ep-icon" viewBox="0 0 24 24">
    <path d="${icons[id]}" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>`
}

// Two separate feed meters. The inner crystal is the cartridge, the outer arc
// shows instantaneous electrical output against one plant's 450 GW rating.
function converter(id, side) {
  return `<div class="ep-plant">
    <svg viewBox="-36 -36 72 72" aria-hidden="true" fill="none" stroke="currentColor">
      <circle r="32" stroke-dasharray="1.2 3.83" stroke-width="4" opacity=".48"/>
      <circle r="26" stroke-width="3" opacity=".18"/>
      <circle r="26" stroke-width="3" pathLength="${rating.plant}" data-ref="arc${id}" transform="rotate(-90)"/>
      <path d="M-16-6-9-14H9L16-6 0 16Z" fill="currentColor" fill-opacity=".1" stroke-width="1.6"/>
      <path d="M-16-6H16M-9-14-6-6 0 16 6-6 9-14M-6-6 0-14 6-6"/>
    </svg>
    <div class="ep-label">${id} · ${side}</div>
    <div class="ep-digit"><b data-ref="out${id}"></b><small>/${rating.plant} GW</small></div>
    <span class="ep-rod" data-ref="rod${id}"></span>
  </div>`
}

function wiring() {
  return `<svg class="ep-wires" viewBox="0 0 80 400" preserveAspectRatio="none" fill="none"
      stroke="currentColor" stroke-width="1.5" aria-hidden="true">
    <path d="M1 100H40M1 300H40M40 50V350" opacity=".7"/>
    <path d="M4 95v10m5-10v10M4 295v10m5-10v10M38 170v60m4-60v60"/>
    <path d="M36 96h8v8h-8zM36 296h8v8h-8z" fill="currentColor"/>
    ${systems.map((key, i) => `<g transform="translate(40 ${50 + 100 * i})" data-ref="wire-${key}">
      <path d="M0 0h13M26 0h12"/>
      <path class="ep-blade" d="M13 0h13"/>
      <circle r="3" fill="currentColor"/><circle cx="26" r="2" fill="currentColor"/>
    </g>`).join('')}
  </svg>`
}

function circuit(key) {
  const step = key === 'services' ? 5 : 10
  const nudge = sign => `<button type="button" data-circuit="${key}" data-nudge="${sign * step}"
    aria-label="${sign < 0 ? 'Reduce' : 'Increase'} ${names[key]} by ${step} GW">${sign < 0 ? '−' : '+'}</button>`
  return `<div class="ep-circuit" data-ref="row-${key}">
    <div class="ep-name">${icon(key)}<div>
      <b data-ref="name-${key}">${names[key]}</b>
      <small data-ref="effect-${key}"></small>
    </div></div>
    ${nudge(-1)}
    <input type="range" min="0" max="${limits[key]}" step="1" data-circuit="${key}"
      aria-label="${names[key]} allocation" data-ref="slider-${key}">
    ${nudge(1)}
    <span class="ep-digit"><b data-ref="gw-${key}"></b><small> GW</small></span>
  </div>`
}

// The SC–07 plan follows the wing roots, twin outboard torches and aft notch.
// No inferred hit location. A breach changes the hull trace as a whole.
function plan() {
  return `<svg viewBox="-33 -11 66 108" aria-hidden="true" fill="none" stroke-width=".8">
    <path d="M-32 42h5m54 0h5M0-11v5m0 97v5M-29 4h5m-5 0v5M29 4h-5m5 0v5M-29 81h5m-5 0v-5M29 81h-5m5 0v-5"
      stroke="currentColor" opacity=".45"/>
    <ellipse cy="42" rx="29" ry="50" stroke="currentColor" stroke-dasharray="1 2" opacity=".4"/>
    <path d="M0-8A29 50 0 1 1 0 92A29 50 0 1 1 0-8" pathLength="100"
      stroke="var(--ep-shield)" data-ref="screen" stroke-width=".85"/>
    ${[1, -1].map(side => `<g transform="scale(${side} 1)">
      <path d="M0-2H1.5L5.2 16 9.4 42 22.6 65V76.5H14.6L9.3 80.5V86H0"
        stroke="var(--ep-hull)" fill="var(--ep-hull)" fill-opacity=".11"/>
      <path d="M0 1H1L4 16 6.5 34V75L4.5 81H0M0 16H4M0 29H6M0 42H9.4M0 49H6M0 55H6M0 60H6M0 75H6.5
        M9.4 42 10 72M22.6 65 14 61M14 69H22M0 32H3.5V38H0M2 63V73H5V63Z" stroke="var(--ep-hull)" opacity=".65" stroke-width=".5"/>
      <path d="M10.5 57 12.3 53 14.1 57V77H10.5ZM10.5 70H14.1M10.5 73H14.1"
        stroke="var(--ep-drive)" fill="var(--ep-drive)" fill-opacity=".24"/>
    </g>`).join('')}
    <path d="M0-2V86" stroke="var(--ep-hull)" opacity=".5" stroke-width=".4"/>
  </svg>`
}

const bar = id => `<div class="ep-bar" aria-hidden="true"><i data-ref="bar-${id}"></i></div>`

function panel() {
  return `<style>${styles}</style>
  <div class="ep-frame">
    <header>
      <svg class="ep-mark" viewBox="0 0 40 44" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M20 2 37 12V32L20 42 3 32V12Z M3 12 20 22 37 12M20 22V42M11 17V27L20 32 29 27V17M11 7 29 17M29 7 11 17"/>
      </svg>
      <div><div class="ep-label">SC–07 &nbsp;/&nbsp; Deep Survey Service</div><h2>Engineering</h2></div>
      <div class="ep-draw"><span class="ep-label">Plant draw</span>
        <span class="ep-digit"><b data-ref="draw"></b><small> GW</small></span>
      </div>
      <button type="button" data-cmd="close" aria-label="Close engineering">Close ${icon('close')}</button>
    </header>
    <div class="ep-main">
      <section class="ep-route" aria-label="Power distribution">
        <div class="ep-line">
          <h3>Power bus</h3>
          <span class="ep-totals"><b data-ref="allocated"></b> / ${capacity} GW <small>routed</small><span data-ref="spare"></span></span>
        </div>
        ${bar('bus')}
        <div class="ep-orders" role="group" aria-label="Power presets">
          ${profiles.map(id => `<button type="button" data-preset="${id}">${id[0].toUpperCase() + id.slice(1)}</button>`).join('')}
        </div>
        <div class="ep-grid">
          <div class="ep-plants">${converter('01', 'Port')}${converter('02', 'Stbd')}</div>
          ${wiring()}
          <div class="ep-breakers">${systems.map(circuit).join('')}</div>
        </div>
        <div class="ep-share ep-line">
          <b data-ref="shared"></b><span role="status" data-ref="rule"></span>
        </div>
      </section>
      <section class="ep-repairs" aria-label="Damage control">
        <h3>Damage control</h3>
        <div class="ep-health" data-ref="health">
          <div class="ep-plan">${plan()}</div>
          <div class="ep-readings">
            ${['hull', 'shield', 'drive'].map(key => `<div style="color:var(--ep-${key})">
              <div class="ep-line"><span>${key}</span><b data-ref="${key}"></b></div>${bar(key)}
            </div>`).join('')}
          </div>
        </div>
        <div class="ep-seal ep-line" data-ref="seal">
          <div>${icon('seal')}<b role="status" data-ref="pressure"></b></div>
          <button type="button" data-cmd="isolate" data-ref="isolate" aria-label="Isolate breach">Isolate</button>
        </div>
        <div class="ep-robot">
          <div class="ep-line"><b>${icon('robot')} Repair robot</b><span data-ref="repair"></span></div>
          ${bar('repair')}
        </div>
        <div class="ep-actions">
          <button type="button" data-cmd="repair" data-ref="send">Dispatch robot</button>
          <button type="button" data-cmd="station" data-ref="workshop">Walk to workshop</button>
        </div>
        <div class="ep-help" data-ref="help"></div>
      </section>
    </div>
    <footer>
      <div data-ref="propellantStore">
        <div class="ep-line"><span class="ep-label">Carbon + water</span><span data-ref="flow"></span></div>
        <div class="ep-digit"><b data-ref="propellant"></b><small> kg</small></div>
        ${bar('propellant')}
      </div>
      <div data-ref="diamondStore">
        <div class="ep-line"><span class="ep-label">Diamond rods</span><span data-ref="feed"></span></div>
        <div class="ep-digit"><b data-ref="diamond"></b><small> kg</small></div>
        ${bar('diamond')}
      </div>
      <div data-ref="field">
        <div class="ep-line"><span class="ep-label">Jump field</span><span data-ref="phase"></span></div>
        <div class="ep-digit"><b>${rating.fieldC}</b><small> c</small> <span> / </span><b>${rating.jump}</b><small> GW</small></div>
        ${bar('jump')}
      </div>
    </footer>
  </div>`
}

function attr(el, key, value) {
  if (el.getAttribute(key) !== String(value)) el.setAttribute(key, value)
}

function disable(button, off) {
  if (button.disabled !== off) button.disabled = off
}

function level(n) {
  return n < 30 ? 'var(--ep-red)' : n < 65 ? 'var(--ep-amber)' : 'var(--ep-cyan)'
}

export function createEngineering(root, dispatch) {
  const el = root.ownerDocument.createElement('div')
  el.className = 'dr-eng'
  el.setAttribute('role', 'dialog')
  el.setAttribute('aria-label', 'Engineering')
  el.innerHTML = panel()
  root.append(el)

  const ref = Object.fromEntries(Array.from(el.querySelectorAll('[data-ref]'), n => [n.dataset.ref, n]))
  const buttons = [...el.querySelectorAll('[data-preset]')]
  const steps = [...el.querySelectorAll('[data-nudge]')]
  const text = (key, value) => {
    if (ref[key].textContent !== String(value)) ref[key].textContent = value
  }
  const meter = (key, fraction) => {
    const bar = ref['bar-' + key]
    const width = 'scaleX(' + Math.round(clamp(fraction, 0, 1) * 10000) / 10000 + ')'
    if (bar.style.transform !== width) bar.style.transform = width
  }

  function click(e) {
    const button = e.target.closest('button')
    if (!button || button.disabled) return
    const { preset, cmd, circuit } = button.dataset
    if (preset) dispatch({ type: 'power', preset })
    else if (circuit) dispatch({ type: 'allocate', system: circuit, value: Number(button.value) })
    else if (cmd === 'station') dispatch({ type: 'station', id: 'engineering' })
    else if (cmd) dispatch({ type: cmd })
  }

  function slide(e) {
    const slider = e.target
    if (!slider.disabled && slider.type === 'range') {
      dispatch({ type: 'allocate', system: slider.dataset.circuit, value: Number(slider.value) })
    }
  }

  function distribution(p, d) {
    const online = p.diamond > 0
    const jump = p.jump > 0
    const draw = p.draw ?? p.services
    const defence = p.shields + p.weapons
    const total = (jump ? p.jump : p.drive) + defence + p.services
    text('allocated', total)
    text('spare', online ? capacity - total + ' GW free' : 'Offline')
    text('draw', draw)
    meter('bus', total / capacity)
    attr(el, 'data-offline', !online)
    for (const id of ['01', '02']) {
      text('out' + id, draw / 2)
      text('rod' + id, (p.diamond / 2).toFixed(3) + ' kg rod')
      attr(ref['arc' + id], 'stroke-dasharray', draw / 2 + ' ' + rating.plant)
    }
    for (const button of buttons) {
      const order = orders[button.dataset.preset]
      const selected = systems.every(k => order[k] === (jump && k === 'drive' ? p.returnDrive : p[k]))
      attr(button, 'aria-pressed', selected)
      disable(button, !online)
    }
    for (const key of systems) {
      const field = jump && key === 'drive'
      const value = field ? p.jump : p[key]
      const slider = ref['slider-' + key]
      const name = field ? 'Jump field' : names[key]
      text('name-' + key, name)
      text('gw-' + key, value)
      attr(ref['wire-' + key], 'data-open', !value)
      attr(ref['row-' + key], 'data-off', !value)
      attr(slider, 'aria-label', name + ' allocation')
      attr(slider, 'aria-valuetext', value + ' gigawatts')
      if (slider.value !== String(value)) slider.value = value
      const fill = (100 * value / limits[key]).toFixed(2) + '%'
      if (slider.style.getPropertyValue('--level') !== fill) slider.style.setProperty('--level', fill)
      disable(slider, !online || field)
    }
    for (const button of steps) {
      const { circuit, nudge } = button.dataset
      const value = clamp(p[circuit] + Number(nudge), 0, limits[circuit])
      if (button.value !== String(value)) button.value = value
      disable(button, !online || (jump && circuit === 'drive') || value === p[circuit])
    }
    const g = p.propellant > 0 ? 10 * p.drive * d.drive / rating.drive : 0
    text('effect-drive', jump ? rating.fieldC + ' c' : g.toFixed(1) + ' g limit')
    text('effect-shields', Math.round(100 * p.shields / orders.balanced.shields) + '% regen')
    text('effect-weapons', Math.round(100 * p.weapons / orders.balanced.weapons) + '% feed')
    text('effect-services', 'Auxiliaries')
    text('shared', 'Defence ' + defence + ' / ' + rating.defence + ' GW')
    text('rule', !online ? 'Rods spent · emergency controls only'
      : jump ? 'Drive after transit · ' + p.returnDrive + ' GW'
      : p.trimmed ? names[p.trimmed] + ' reduced to ' + p[p.trimmed] + ' GW'
      : 'Shields and weapons share power. Last change wins.')
    attr(ref.rule, 'data-notice', !online || jump || !!p.trimmed)
  }

  function repairs(s, d) {
    const damaged = d.breach || d.hull < 100 || d.drive < 1
    const local = s.view === 'walk' && ['eng', 'engineering', 'workshop'].includes(s.room)
    const manual = damaged && !!d.manual
    const partial = damaged && d.repair > 0 && d.repair < 1
    const isolated = d.breach && d.isolated
    for (const key of ['hull', 'shield', 'drive']) {
      const value = key === 'drive' ? d.drive * 100 : d[key]
      text(key, pct(value))
      meter(key, value / 100)
      const color = key === 'hull' && d.breach ? 'var(--ep-red)' : level(value)
      const property = '--ep-' + key
      if (ref.health.style.getPropertyValue(property) !== color) ref.health.style.setProperty(property, color)
    }
    attr(ref.screen, 'stroke-dasharray', d.shield + ' 100')
    attr(ref.seal, 'data-state', isolated ? 'isolated' : d.breach ? 'breach' : 'sealed')
    text('pressure', isolated ? 'Breach isolated' : d.breach ? 'Hull breach' : 'Hull sealed')
    disable(ref.isolate, !d.breach || !!isolated)
    const work = manual ? 'Manual' : d.bot ? 'Active' : partial ? 'Progress' : ''
    text('repair', work ? work + ' ' + pct(d.repair * 100) : 'Standby')
    meter('repair', work ? d.repair : 0)
    disable(ref.send, !damaged || !!d.bot || manual)
    text('send', d.bot ? 'Robot deployed' : 'Dispatch robot')
    attr(ref.workshop, 'data-cmd', local ? 'manualRepair' : 'station')
    text('workshop', local ? 'Repair by hand' : 'Walk to workshop')
    disable(ref.workshop, local && (!damaged || manual))
    text('help', d.breach && !isolated ? 'Isolate the breach to limit damage.'
      : manual ? 'Workshop repair in progress.'
      : d.bot ? 'The robot is working. You can return to flight.'
      : local ? 'Manual repair takes about 8 seconds.'
      : 'Robot 45–75 s · Workshop ~8 s (press I)')
  }

  function stores(p, nav) {
    text('propellant', wholeKg.format(p.propellant))
    text('diamond', p.diamond.toFixed(4))
    text('flow', (p.flow ?? 0).toFixed(1) + ' kg/s')
    text('feed', ((p.draw ?? p.services) * kgPerGWSecond * 1e6).toFixed(2) + ' mg/s')
    const propellant = p.propellant / rating.propellant
    const diamond = p.diamond / (2 * rating.rod)
    meter('propellant', propellant)
    meter('diamond', diamond)
    attr(ref.propellantStore, 'data-low', propellant <= 0.2)
    attr(ref.diamondStore, 'data-low', diamond <= 0.2)
    text('phase', p.jump ? '1 s = 1 h' : p.diamond ? 'Standby' : 'Offline')
    attr(ref.field, 'data-live', p.jump > 0)
    meter('jump', p.jump ? nav?.progress ?? 0 : 0)
  }

  el.addEventListener('click', click)
  el.addEventListener('input', slide)
  return {
    update(s) {
      distribution(s.power, s.damage)
      repairs(s, s.damage)
      stores(s.power, s.nav)
    },
    dispose() {
      el.removeEventListener('click', click)
      el.removeEventListener('input', slide)
      el.remove()
    },
  }
}

const styles = `
.dr-eng {
  --ep-cyan:#76e3df; --ep-amber:#ffc068; --ep-red:#ff8377; --ep-white:#f3efdf;
  --ep-muted:#a4bac4; --ep-rule:#344a57; --ep-dark:#08141e;
  --ep-mono:var(--game-mono,monospace);
  position:absolute; inset:0; container:dreng / size; isolation:isolate;
  display:flex; overflow:auto; overscroll-behavior:contain; pointer-events:auto;
  color:var(--ep-white); background:radial-gradient(ellipse at 42% 36%,#091825aa,#020811ed);
  font:14px/1.25 var(--game-sans,Arial,sans-serif); font-variant-numeric:tabular-nums;
  letter-spacing:normal; text-align:left; text-transform:none; color-scheme:dark;
}
.dr-eng *, .dr-eng *::before, .dr-eng *::after { box-sizing:border-box }
.dr-eng .ep-frame {
  --pad:clamp(17px,2.15cqw,30px); --gap:clamp(9px,2cqh,18px);
  flex:none; margin:auto; width:min(94cqw,1260px); height:min(94cqh,800px);
  min-height:min-content; display:grid; grid-template-rows:auto 1fr auto;
  border:1px solid #465c68; border-top:2px solid #78919b;
  background:linear-gradient(115deg,#102433fa,#081621fc 66%);
  box-shadow:0 18px 68px #0009;
}
.dr-eng :is(header,footer) { background:#05111a80 }
.dr-eng header, .dr-eng .ep-line, .dr-eng .ep-name, .dr-eng .ep-seal>div,
.dr-eng .ep-robot b, .dr-eng .ep-draw { display:flex; align-items:center; gap:10px }
.dr-eng header { padding:var(--gap) var(--pad); gap:18px; border-bottom:1px solid var(--ep-rule) }
.dr-eng .ep-mark { width:40px; height:44px; color:var(--ep-amber) }
.dr-eng h2, .dr-eng h3 { margin:0; padding:0; color:var(--ep-white); font-weight:600; line-height:1.12 }
.dr-eng h2 { font-size:clamp(24px,2.4cqw,32px); letter-spacing:-.025em }
.dr-eng h3 { font-size:clamp(17px,1.65cqw,22px); letter-spacing:-.01em }
.dr-eng .ep-label { color:var(--ep-muted); font:600 11px/1.35 var(--ep-mono); text-transform:uppercase; letter-spacing:.11em }
.dr-eng header .ep-label { color:var(--ep-amber); margin-bottom:3px }
.dr-eng .ep-line { justify-content:space-between }
.dr-eng .ep-draw { margin-left:auto; padding-right:var(--pad); border-right:1px solid var(--ep-rule) }
.dr-eng .ep-draw .ep-label { margin:0; color:var(--ep-muted) }
.dr-eng .ep-draw b { color:var(--ep-cyan) }
.dr-eng .ep-digit { font:500 clamp(18px,1.85cqw,24px)/1.15 var(--ep-mono); white-space:nowrap }
.dr-eng .ep-digit small { font-size:12px; color:var(--ep-muted) }
.dr-eng .ep-icon { flex:none; width:21px; height:21px; color:var(--ep-cyan) }
.dr-eng button {
  display:inline-flex; align-items:center; justify-content:center; gap:8px;
  min-width:36px; min-height:36px; margin:0; padding:5px 10px; border:1px solid #476270;
  border-radius:3px; color:var(--ep-white); background:#162b39; cursor:pointer;
  font:600 14px/1.15 var(--game-sans,Arial,sans-serif); letter-spacing:normal; text-transform:none;
  touch-action:manipulation;
}
.dr-eng button:disabled { cursor:default; background:#0b1924; color:#758c99; border-color:#2a3c48 }
.dr-eng button[aria-pressed=true] {
  color:var(--ep-amber); border-color:#bb8c4f; background:#382e22; box-shadow:inset 0 -2px var(--ep-amber)
}
.dr-eng button:enabled:hover { color:var(--ep-amber); border-color:var(--ep-amber) }
.dr-eng button:enabled:active { color:var(--ep-dark); background:var(--ep-amber) }
.dr-eng :is(input,button):focus-visible { outline:2px solid var(--ep-amber); outline-offset:2px }
.dr-eng header button .ep-icon { width:16px; height:16px; color:inherit }
.dr-eng .ep-bar {
  height:5px; background:#2b404d; color:var(--ep-cyan); position:relative;
}
.dr-eng .ep-bar i { display:block; background:currentColor; height:100%; transform-origin:left }
.dr-eng .ep-bar::after {
  content:""; position:absolute; inset:0;
  background:repeating-linear-gradient(to right,transparent 0 calc(10% - 2px),#0a1923 calc(10% - 2px) 10%);
}
.dr-eng .ep-main { display:grid; grid-template-columns:minmax(0,1.9fr) minmax(0,1fr) }
.dr-eng .ep-route, .dr-eng .ep-repairs {
  display:grid; gap:var(--gap); padding:clamp(12px,2.7cqh,25px) var(--pad);
  grid-template-columns:minmax(0,1fr);
}
.dr-eng .ep-route { grid-template-rows:auto auto auto 1fr auto }
.dr-eng .ep-totals, .dr-eng .ep-share b, .dr-eng .ep-robot span {
  color:var(--ep-muted); font:13px/1.2 var(--ep-mono); white-space:nowrap
}
.dr-eng .ep-totals b { font-size:17px; color:var(--ep-white) }
.dr-eng .ep-totals small { font-size:inherit }
.dr-eng .ep-totals span { color:var(--ep-cyan); margin-left:12px }
.dr-eng .ep-route>.ep-bar { height:8px }
.dr-eng .ep-orders { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:5px }
.dr-eng .ep-orders button { min-height:clamp(36px,5.9cqh,46px); padding-inline:2px }
.dr-eng .ep-grid {
  display:grid; grid-template-columns:clamp(100px,10.6cqw,145px) clamp(40px,5cqw,72px) minmax(0,1fr);
  grid-template-rows:minmax(0,1fr); min-height:190px;
  background-image:radial-gradient(#9cd8e018 .85px,transparent 1px); background-size:12px 12px;
}
.dr-eng .ep-plants, .dr-eng .ep-breakers { display:grid; grid-auto-rows:1fr }
.dr-eng .ep-plant { display:grid; justify-items:center; align-content:center; gap:4px }
.dr-eng .ep-plant svg { color:var(--ep-cyan); height:clamp(43px,9cqh,80px); width:auto }
.dr-eng .ep-plant .ep-digit { font-size:16px }
.dr-eng .ep-plant small { margin-left:3px }
.dr-eng .ep-rod { font:11px/1.2 var(--ep-mono); color:var(--ep-muted) }
.dr-eng .ep-wires { display:block; width:100%; height:100%; min-height:0; color:var(--ep-cyan) }
.dr-eng .ep-wires path { vector-effect:non-scaling-stroke }
.dr-eng .ep-wires [data-open=true], .dr-eng[data-offline=true] :is(.ep-plant svg,.ep-wires,.ep-totals span) { color:#6a7f8b }
.dr-eng .ep-wires [data-open=true] .ep-blade { transform-origin:13px 0; transform:rotate(-30deg) }
.dr-eng .ep-circuit {
  display:grid; grid-template-columns:minmax(112px,1fr) 36px minmax(60px,1.8fr) 36px 76px;
  align-items:center; gap:clamp(5px,.7cqw,11px); padding-left:9px;
}
.dr-eng .ep-circuit+.ep-circuit { border-top:1px solid #2d4251 }
.dr-eng .ep-circuit button { padding:0; font:20px/1 var(--ep-mono); background:#112331 }
.dr-eng .ep-circuit .ep-digit { font-size:19px; text-align:right }
.dr-eng .ep-name b { font-size:15px }
.dr-eng .ep-name small { display:block; margin-top:3px; font:12px/1.15 var(--ep-mono); color:var(--ep-muted) }
.dr-eng .ep-circuit[data-off=true] :is(.ep-icon,.ep-digit) { color:var(--ep-muted) }
.dr-eng input[type=range] {
  appearance:none; width:100%; min-width:0; margin:0; padding:0; height:36px; border:none;
  background:
    repeating-linear-gradient(90deg,transparent 0 calc(10% - 2px),#0a1923 calc(10% - 2px) 10%) center/100% 7px no-repeat,
    linear-gradient(90deg,var(--ep-cyan) var(--level),#324957 var(--level)) center/100% 7px no-repeat;
  accent-color:var(--ep-amber); cursor:ew-resize; touch-action:pan-y;
}
.dr-eng input[type=range]:disabled { cursor:default; opacity:.6 }
.dr-eng input[type=range]::-webkit-slider-thumb {
  appearance:none; background:var(--ep-white); border:2px solid var(--ep-dark); width:12px; height:24px; border-radius:2px;
}
.dr-eng input[type=range]::-moz-range-thumb {
  background:var(--ep-white); border:2px solid var(--ep-dark); width:9px; height:21px; border-radius:2px;
}
.dr-eng input[type=range]:enabled:hover::-webkit-slider-thumb { background:var(--ep-amber) }
.dr-eng input[type=range]:enabled:hover::-moz-range-thumb { background:var(--ep-amber) }
.dr-eng .ep-share { padding-top:var(--gap); border-top:1px solid var(--ep-rule); color:var(--ep-muted); font-size:13px }
.dr-eng .ep-share b { color:var(--ep-white) }
.dr-eng .ep-share span { text-align:right }
.dr-eng [data-notice=true] { color:var(--ep-amber) }

.dr-eng .ep-repairs { grid-template-rows:auto 1fr auto auto auto auto; border-left:1px solid var(--ep-rule); background:#0002 }
.dr-eng .ep-health { display:grid; grid-template-columns:42% 1fr; gap:var(--gap); min-height:125px }
.dr-eng .ep-plan { position:relative; color:var(--ep-muted) }
.dr-eng .ep-plan svg { position:absolute; inset:0; width:100%; height:100% }
.dr-eng .ep-readings { display:grid; align-content:space-evenly; gap:5px }
.dr-eng .ep-readings span { color:var(--ep-white); text-transform:capitalize }
.dr-eng .ep-readings b { font:600 16px var(--ep-mono) }
.dr-eng .ep-readings .ep-bar { color:inherit; margin-top:6px }
.dr-eng .ep-seal { padding:9px 0; border-block:1px solid var(--ep-rule); color:var(--ep-cyan) }
.dr-eng .ep-seal .ep-icon { color:inherit }
.dr-eng .ep-seal[data-state=isolated] { color:var(--ep-amber) }
.dr-eng .ep-seal[data-state=breach] { color:var(--ep-red); border-color:currentColor }
.dr-eng [data-cmd=isolate]:enabled { color:var(--ep-dark); background:var(--ep-red); border-color:var(--ep-red) }
.dr-eng [data-cmd=isolate]:enabled:hover { color:var(--ep-dark); background:var(--ep-white) }
.dr-eng .ep-robot .ep-bar { margin-top:9px }
.dr-eng .ep-actions { display:grid; grid-template-columns:1fr 1.15fr; gap:8px }
.dr-eng .ep-actions button { min-height:clamp(36px,6.4cqh,48px); padding-inline:4px }
.dr-eng [data-cmd=repair]:enabled { color:var(--ep-dark); background:var(--ep-cyan) }
.dr-eng [data-cmd=repair]:enabled:hover { color:var(--ep-dark); background:var(--ep-white) }
.dr-eng .ep-help { font-size:13px; color:var(--ep-muted) }
.dr-eng footer { display:grid; grid-template-columns:1.1fr 1fr 1fr; padding:var(--gap) 0; border-top:1px solid var(--ep-rule) }
.dr-eng footer>div { padding:0 var(--pad) }
.dr-eng footer>div+div { border-left:1px solid var(--ep-rule) }
.dr-eng footer .ep-line { font:12px/1.2 var(--ep-mono); color:var(--ep-cyan) }
.dr-eng footer .ep-digit { margin-block:7px 10px }
.dr-eng footer .ep-digit span { color:#68808b }
.dr-eng footer [data-live=false] .ep-line { color:var(--ep-muted) }
.dr-eng footer [data-live=true] :is(.ep-line,.ep-bar) { color:var(--ep-amber) }
.dr-eng footer [data-low=true] :is(.ep-line,.ep-digit,.ep-bar) { color:var(--ep-red) }

@container dreng (max-width:1080px) {
  .dr-eng .ep-frame { --pad:15px; width:98cqw }
  .dr-eng .ep-main { grid-template-columns:minmax(0,1.8fr) minmax(0,1fr) }
  .dr-eng .ep-grid { grid-template-columns:100px 42px minmax(0,1fr) }
  .dr-eng .ep-plant .ep-digit { font-size:14px }
  .dr-eng .ep-plant small { font-size:11px }
  .dr-eng .ep-name .ep-icon { display:none }
  .dr-eng .ep-circuit { grid-template-columns:90px 36px minmax(50px,1fr) 36px 68px; padding-left:6px }
  .dr-eng .ep-circuit .ep-digit { font-size:17px }
  .dr-eng .ep-share, .dr-eng .ep-share b, .dr-eng .ep-help { font-size:12px }
  .dr-eng .ep-health { grid-template-columns:37% 1fr }
  .dr-eng button { font-size:13px }
}
@container dreng (max-width:890px) {
  .dr-eng .ep-frame { --pad:10px; width:100cqw }
  .dr-eng .ep-totals small, .dr-eng .ep-rod { display:none }
  .dr-eng .ep-grid { grid-template-columns:84px 34px minmax(0,1fr) }
  .dr-eng .ep-circuit { grid-template-columns:75px 36px minmax(45px,1fr) 36px 60px; gap:4px }
  .dr-eng .ep-name b, .dr-eng .ep-seal b, .dr-eng .ep-robot b { font-size:13px }
  .dr-eng .ep-totals, .dr-eng .ep-robot span, .dr-eng .ep-name small, .dr-eng .ep-label,
  .dr-eng .ep-share, .dr-eng .ep-share b, .dr-eng footer .ep-line { font-size:11px }
  .dr-eng .ep-digit small { font-size:10px }
  .dr-eng .ep-plant .ep-digit { font-size:12px }
  .dr-eng .ep-orders, .dr-eng .ep-line, .dr-eng .ep-actions { gap:4px }
  .dr-eng .ep-health { gap:8px }
  .dr-eng .ep-actions button { font-size:12px }
}
@container dreng (max-height:670px) {
  .dr-eng .ep-rod { display:none }
}
@container dreng (max-height:625px) {
  .dr-eng .ep-frame { --gap:7px; height:98cqh }
  .dr-eng header { gap:12px }
  .dr-eng h2 { font-size:22px }
  .dr-eng .ep-mark { width:32px; height:36px }
  .dr-eng .ep-route, .dr-eng .ep-repairs { padding-block:10px }
  .dr-eng .ep-grid { min-height:176px }
  .dr-eng .ep-plant svg { height:42px }
  .dr-eng .ep-health { min-height:100px }
  .dr-eng .ep-seal { padding-block:6px }
  .dr-eng footer .ep-digit { margin-block:3px 6px; font-size:18px }
}
@container dreng (max-height:470px) {
  .dr-eng .ep-frame { --gap:5px; height:100cqh; width:100cqw }
  .dr-eng header .ep-label, .dr-eng .ep-name small { display:none }
  .dr-eng .ep-route, .dr-eng .ep-repairs { padding-block:6px }
  .dr-eng .ep-grid { min-height:149px }
  .dr-eng .ep-plant { gap:1px }
  .dr-eng .ep-plant svg { height:32px }
  .dr-eng .ep-health { min-height:78px }
  .dr-eng .ep-readings .ep-bar, .dr-eng .ep-robot .ep-bar { margin-top:3px }
  .dr-eng .ep-seal { padding-block:3px }
  .dr-eng .ep-route>.ep-bar { height:5px }
  .dr-eng footer .ep-digit { margin-block:2px 4px; font-size:16px }
}
@container dreng (min-width:600px) and (max-width:700px) and (max-height:625px) {
  .dr-eng .ep-frame { --pad:7px }
  .dr-eng .ep-grid { grid-template-columns:74px 26px minmax(0,1fr) }
  .dr-eng .ep-circuit { grid-template-columns:64px 36px minmax(40px,1fr) 36px 53px; padding-left:2px }
  .dr-eng .ep-plant small { font-size:9px; margin-left:0 }
  .dr-eng .ep-circuit .ep-digit { font-size:14px }
  .dr-eng .ep-seal .ep-icon { display:none }
  .dr-eng .ep-orders button, .dr-eng .ep-actions button { font-size:11px }
  .dr-eng .ep-help, .dr-eng .ep-share { font-size:10px }
}
@container dreng (max-width:599px) or ((max-width:700px) and (min-height:626px)) {
  .dr-eng .ep-frame { --gap:7px; width:100cqw; height:auto; min-height:100% }
  .dr-eng .ep-main { grid-template-columns:minmax(0,1fr) }
  .dr-eng .ep-route, .dr-eng .ep-repairs { padding-block:9px }
  .dr-eng .ep-repairs { border:0; border-top:1px solid var(--ep-rule) }
  .dr-eng header { gap:10px }
  .dr-eng .ep-mark { width:27px; height:32px }
  .dr-eng header .ep-label { display:none }
  .dr-eng h2 { font-size:21px }
  .dr-eng h3 { font-size:16px }
  .dr-eng .ep-totals b { font-size:13px }
  .dr-eng .ep-totals span { margin-left:5px }
  .dr-eng .ep-grid { min-height:168px }
  .dr-eng .ep-plant svg { height:37px }
  .dr-eng .ep-health { min-height:0; grid-template-columns:minmax(0,1fr) }
  .dr-eng .ep-plan { display:none }
  .dr-eng .ep-readings { grid-template-columns:repeat(3,minmax(0,1fr)); gap:16px; align-content:center }
  .dr-eng .ep-readings b { font-size:13px }
  .dr-eng .ep-seal { padding-block:5px }
  .dr-eng .ep-robot .ep-bar, .dr-eng .ep-readings .ep-bar { height:4px; margin-top:4px }
  .dr-eng .ep-actions button { font-size:13px; min-height:36px }
  .dr-eng .ep-orders button { min-height:36px; font-size:12px }
  .dr-eng footer { grid-template-columns:repeat(3,minmax(0,1fr)) }
  .dr-eng footer .ep-line { display:flex; flex-direction:column; align-items:flex-start; gap:2px }
  .dr-eng footer .ep-digit { font-size:15px; margin-block:4px }
  .dr-eng footer .ep-label { font-size:10px; letter-spacing:.03em }
  .dr-eng .ep-share { gap:12px }
}
@container dreng (max-width:510px) {
  .dr-eng .ep-frame { --pad:8px }
  .dr-eng .ep-grid { grid-template-columns:minmax(0,1fr); grid-template-rows:auto 1fr; min-height:191px }
  .dr-eng .ep-wires, .dr-eng .ep-name small { display:none }
  .dr-eng .ep-plants { display:flex; justify-content:space-around; padding-bottom:4px; border-bottom:1px solid #477276 }
  .dr-eng .ep-plant { grid-template-columns:auto auto; grid-template-rows:auto auto; gap:0 7px }
  .dr-eng .ep-plant svg { grid-row:span 2; height:35px }
  .dr-eng .ep-circuit { padding-left:0; grid-template-columns:68px 36px minmax(45px,1fr) 36px 55px }
  .dr-eng .ep-circuit .ep-digit { font-size:15px }
  .dr-eng .ep-name b, .dr-eng .ep-readings span { font-size:12px }
  .dr-eng .ep-orders button { font-size:11px; padding-inline:0 }
  .dr-eng .ep-share { min-height:33px }
  .dr-eng .ep-readings { gap:10px }
  .dr-eng footer>div { padding-inline:6px }
  .dr-eng footer .ep-digit { font-size:13px }
  .dr-eng footer .ep-digit span { font-size:10px }
}
@container dreng (max-width:380px) {
  .dr-eng .ep-mark { display:none }
  .dr-eng .ep-share b, .dr-eng .ep-totals { font-size:10px }
  .dr-eng .ep-robot span, .dr-eng .ep-label, .dr-eng footer .ep-label { font-size:9px }
  .dr-eng .ep-orders { gap:2px }
  .dr-eng .ep-orders button, .dr-eng footer .ep-digit small { font-size:10px }
  .dr-eng footer>div { padding-inline:4px }
  .dr-eng footer .ep-digit { font-size:12px }
}
@container dreng (max-width:700px) and (max-height:715px) {
  .dr-eng .ep-frame { --gap:4px }
  .dr-eng .ep-route, .dr-eng .ep-repairs { padding-block:5px }
  .dr-eng .ep-seal { padding-block:3px }
  .dr-eng .ep-bar { height:4px }
}
@container dreng (max-width:510px) and (max-height:615px) {
  .dr-eng .ep-frame { --gap:2px }
  .dr-eng .ep-route, .dr-eng .ep-repairs { padding-block:2px }
  .dr-eng .ep-grid { min-height:182px }
  .dr-eng .ep-seal { padding-block:1px }
  .dr-eng .ep-plant svg { height:30px }
  .dr-eng .ep-share { min-height:29px }
  .dr-eng footer .ep-digit { margin-block:2px }
  .dr-eng header button { padding-inline:4px }
}
`
