// Deep Survey Service · SC-07. The ship and all lighting behind this overlay are live.
import {nextQuality,qualityOf} from './quality.mjs'

const insignia = `<svg class="drm-crest" viewBox="0 0 56 52" aria-hidden="true" fill="none">
  <path d="M9 30a20 20 0 0 1 26-23M47 22a20 20 0 0 1-26 23" stroke="currentColor" stroke-width="2"/>
  <path d="M39 12C47 9 52 9 53 11C56 18 9 46 3 41C1 39 4 35 12 29" stroke="currentColor" stroke-width="2"/>
  <path d="M28 1L32 20L44 24L32 28L28 46L24 28L12 24L24 20Z" fill="currentColor"/>
  <path d="M44 1L46 6L51 8L46 10L44 15L42 10L37 8L42 6Z" fill="var(--drm-gold)"/>
</svg>`

// Custom lettering keeps the title's optical margins independent of loaded fonts.
const wordmark = `<h1 class="drm-lockup">
  <span class="drm-sr">Intrepid </span>
  <svg class="drm-name" viewBox="0 0 521 88" fill="currentColor" fill-rule="evenodd" aria-hidden="true">
    <path d="M0 0H19V88H0Z"/>
    <path d="M31 88V0H49L86 54V0H104V88H86L49 34V88Z"/>
    <path d="M113 0H181V17H157V88H137V17H113Z"/>
    <path d="M190 88V0H246L260 14V46L247 59L265 88H243L226 60H209V88Z
      M209 17V44H236L241 39V22L236 17Z"/>
    <path d="M273 0H335L327 17H292V36H325V52H292V71H335V88H273Z"/>
    <path d="M345 88V0H400L414 14V48L400 62H364V88Z
      M364 17V45H390L395 40V22L390 17Z"/>
    <path d="M424 0H443V88H424Z"/>
    <path d="M455 88V0H504L521 17V71L504 88Z
      M474 17V71H495L502 64V24L495 17Z"/>
  </svg>
  <span class="drm-sub"><span>Dead Reckoning</span></span>
</h1>`

const mast = `<header class="drm-mast">${insignia}Deep Survey Service <span>SC-07</span></header>`
const signal = `<span class="drm-signal" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>`
const icon = paths => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none"
  stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${paths}</svg>`
const arrow = icon('<path d="M2 12H21M15 6L21 12L15 18"/>')
const external = icon('<path d="M5 19L19 5M6 5H19V18"/>')
const speaker = icon(`<path d="M3 9H7L13 4V20L7 15H3Z"/>
  <path class="drm-on" d="M16 8Q19 12 16 16"/>
  <path class="drm-on drm-wave" d="M19 5Q25 12 19 19"/>
  <path class="drm-off" d="M17 10L22 15M22 10L17 15"/>`)
const quality = icon(`<path d="M2 8L12 3L22 8L12 13ZM2 12L12 17L22 12"/>
  <path class="drm-detail" d="M2 16L12 21L22 16"/>`)

const settings = `<div class="drm-settings">
  <button type="button" data-action="mute" aria-label="Sound">${speaker}Sound <b></b></button>
  <button type="button" data-action="quality">${quality}Quality <b></b></button>
</div>`
const credits = `<nav class="drm-links" aria-label="About Intrepid">
  <a href="https://gersham.github.io/intrepid/">Ship file &amp; credits ${external}</a>
  <a href="../viewer/">3D viewer ${external}</a>
</nav>`

function choices(...items) {
  return `<div class="drm-choices">${items.filter(Boolean).map(([action, label]) =>
    `<button type="button" data-action="${action}"><span>${label}</span>${arrow}</button>`
  ).join('')}</div>`
}

const help = ['help', 'Briefing & controls']
const mainMenu = ['title', 'Main menu']
const sandbox = ['sandbox', 'Free play']
const newVoyage = ['start', 'New voyage']

function title(saved,free,basin) {
  return `${mast}<div class="drm-center">
    <div class="drm-identity">${wordmark}
      <p class="drm-hook">${signal}Five taps. Mara knows that knock.</p>
    </div>
    ${choices(saved && ['continue', 'Continue voyage'], saved ? newVoyage : ['start', 'Start voyage'], free ? ['continue-free','Resume free play'] : sandbox, ['basin',basin || 'Prologue · Tern Basin'], help)}
  </div><footer>${settings}${credits}</footer>`
}

const nonnegative = value => Number.isFinite(value) ? Math.max(0, value) : 0
const two = value => String(Math.floor(value)).padStart(2, '0')
function elapsed(value) {
  const t = nonnegative(value)
  return [t / 3600, t / 60 % 60, t % 60].map(two).join(':')
}

function pause(s) {
  return `${mast}<div class="drm-center">
    <div>
      <p class="drm-kicker">${s?.mode === 'sandbox' ? 'Free play' : 'Voyage time'} <span>${elapsed(s?.time)}</span></p>
      <h1>Paused</h1>
      <p class="drm-leg"></p>
      <p class="drm-objective"></p>
    </div>
    ${choices(['resume', 'Resume'], ['photo', 'Survey camera · F2'], help, s?.mode==='sandbox'&&!s.charter&&['sandbox','New free play'], mainMenu)}
  </div><footer>${settings}</footer>`
}

function confirmReplace(free) {
  const name=free?'free play':'voyage'
  return `${mast}<div class="drm-center">
    <div><p class="drm-kicker">Flight recorder</p>
    <h1>New ${name}</h1>
    <p class="drm-objective">Starting over replaces your ${name} save and its last checkpoint. Your ${free?'voyage':'free play'} log stays on file.</p></div>
    ${choices(['title','Keep my save'],['confirm','Replace and start'])}</div>`
}

function debrief(won, s) {
  const stats = s?.stats
  const free = s?.mode === 'sandbox'
  const rescued = nonnegative(stats?.rescued)
  const jumps = Math.floor(nonnegative(stats?.jumps))
  const hull = Math.min(100, Math.round(nonnegative(s?.damage?.hull)))
  const tonnes = (nonnegative(s?.power?.propellant) / 1000).toFixed(1)
  const credits = s?.trade?.credits
  const balance = Number.isFinite(credits) ? `${credits.toLocaleString('en-US')} cr` : '—'
  const clues = Object.values(s?.evidence?.found ?? {}).filter(Boolean).length
  const outcome = won ? 'Voyage complete' : free ? 'Free play ended' : 'Voyage lost'
  const message = won
    ? rescued ? 'At Meridian Station, Mara knocks five times. This time Kit opens the door.'
      : 'Meridian Station has your signal. Welcome home, Intrepid.'
    : free ? 'Hull lost. The flight recorder kept the last transmission.'
      : 'The recorder runs for a few seconds after the hull goes quiet. Five taps.'
  const fields = [
    [won ? 'Rescued' : 'Recovered', two(rescued)],
    ['Clues', two(clues)],
    ['Hull', `${hull}<small>%</small>`]
  ]
  return `${mast}<div class="drm-center">
    <div>
      <p class="drm-kicker">${outcome} <span>${two(jumps)} ${jumps === 1 ? 'jump' : 'jumps'}</span></p>
      <h1>${won ? 'Home safe' : 'Signal lost'}</h1>
      <p class="drm-objective">${message}</p>
      <p class="drm-leg"></p>
    </div>
    <section class="drm-log" aria-label="Mission debrief">
      <dl>${fields.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
      <dl>
        <div><dt>Flight time</dt><dd>${elapsed(s?.time)}</dd></div>
        <div><dt>Exchange balance</dt><dd>${balance}</dd></div>
        <div><dt>Propellant</dt><dd>${tonnes} t</dd></div>
        <div><dt>Scans / probes left</dt><dd>${two(nonnegative(stats?.scans))} / ${two(nonnegative(s?.survey?.probes))}</dd></div>
      </dl>
    </section>
    ${won ? choices(['charter','Keep flying'],mainMenu, newVoyage)
      : choices(['retry', 'Retry from checkpoint'], free && ['sandbox', 'Restart free play'], mainMenu)}
  </div>`
}

const briefing = `<figure class="drm-voice">
  <blockquote>“Kit always knocked five times. Even when the door was open.”</blockquote>
  <figcaption>${signal}Mara Vale · Caldera 09</figcaption>
</figure>
<p>Mara’s sister Kit Vale is missing. Her knock is coming through on an empty channel. Take Intrepid out with Mara and Orr. Trace the signal.</p>
<ol class="drm-route">
  <li><h2>Caldera Exchange</h2>
    Launch with Enter. Press T to select the station, then G for a guided approach.
    Dock and open Exchange to buy a survey cell.</li>
  <li><h2>Pelagos</h2>
    Undock and approach the exit buoy. Press J within 650 m at less than 45 m/s.
    Start a scoop in the stream. G guides the skim. You can trade at Pelagos Anchorage.</li>
  <li><h2>Vesper and Nacre</h2>
    Land and go outside. Inspect each lead with I or Enter.
    Check the log with L. Return to the lift to board Intrepid.</li>
  <li><h2>The rings</h2>
    Scan the wreck and repair any breach. T keeps you on the rescue course.
    If the mail lift answers, you can take the tether across to Sable.</li>
</ol>`

const controls = [
  ['Flight', [
    ['W S', 'Thrust / reverse'], ['A D', 'Yaw'], ['↑ ↓ ← →', 'Pitch / yaw'],
    ['Q E', 'Roll'], ['U O', 'Slide'], ['Shift', 'Boost'], ['X', 'Full brake']
  ]],
  ['Navigation', [
    ['T', 'Target objective'], ['Tab', 'Cycle contacts'], ['G', 'Guidance'],
    ['N', 'Nav chart'], ['J', 'Jump'], ['F', 'Hold to scan · 1.5 km'], ['B', 'Probe · 6 km']
  ]],
  ['View & movement', [
    ['V', 'Chase / cockpit'], ['Right-drag', 'Orbit in chase'], ['C', 'Walk / take seat'],
    ['W A S D', 'Move on foot'], ['Mouse', 'Look around'], ['I Enter', 'Inspect / board']
  ]],
  ['Ship systems', [
    ['Enter', 'Context action'], ['L', 'Ship’s log'], ['P', 'Power'],
    ['H', 'Repair robot'], ['M', 'Mute'], ['F2', 'Survey camera'], ['Esc', 'Pause']
  ]]
]

const reference = `<div class="drm-keys">${controls.map(([name, rows]) => `<section>
    <h2>${name}</h2><dl>${rows.map(([keys, label]) => `<div>
      <dt>${keys.split(' ').map(key => `<kbd>${key}</kbd>`).join('')}</dt><dd>${label}</dd>
    </div>`).join('')}</dl></section>`).join('')}
  </div>
  <div class="drm-notes">
    <p><b>Enter</b> Use the highlighted action. L → Markets compares ports. Dock to trade at the Exchange.
      On foot, press I or Enter to inspect. Outside, N opens the site map and F switches your light.</p>
    <p><b>G</b> Guide flight, approaches and skimming. Use X to brake in flight. Y isolates a breach. H sends Patch. <b>L</b> lists stations. Cyan leads are from Intrepid.</p>
    <p class="drm-optional">Free play only · <kbd>K</kbd> starts a skirmish. <kbd>Space</kbd> fires guns. <kbd>R</kbd> launches a missile.</p>
  </div>`

let guideId = 0
function guide(back, id) {
  return `<div class="drm-guide-top">
    <header class="drm-guide-head">${insignia}<h1>Flight manual</h1>
      <button type="button" data-action="${back}">${arrow}${back === 'resume' ? 'Resume' : 'Back'}</button>
    </header>
    <div class="drm-tabs" role="tablist" aria-label="Flight manual">
      <button type="button" role="tab" id="${id}-brief" aria-controls="${id}-story">Mission briefing</button>
      <button type="button" role="tab" id="${id}-keys" aria-controls="${id}-reference">Controls</button>
    </div>
  </div>
  <section class="drm-brief" role="tabpanel" tabindex="0" id="${id}-story" aria-labelledby="${id}-brief">${briefing}</section>
  <section class="drm-reference" role="tabpanel" tabindex="0" id="${id}-reference" aria-labelledby="${id}-keys">${reference}</section>`
}

const labels = {
  title: 'Intrepid · Dead Reckoning', pause: 'Flight paused', help: 'Flight manual',
  won: 'Voyage complete', lost: 'Signal lost', replace:'Flight recorder'
}

// Optional third argument routes selection cues to the shell's existing audio graph.
// The shell owns gameplay input, audio contexts and storage.
export function createMenus(root, dispatch, onSelect = null) {
  const doc = root.ownerDocument
  const manual = `drm-guide-${++guideId}`
  const layer = doc.createElement('section')
  const style = doc.createElement('style')
  const frame = doc.createElement('div')
  layer.className = 'drm'
  layer.hidden = true
  layer.setAttribute('role', 'dialog')
  layer.setAttribute('aria-modal', 'true')
  style.textContent = styles
  frame.className = 'drm-frame'
  layer.append(style, frame)
  root.append(layer)

  let page, back, previousFocus, markup, current, muted, disposed = false
  let items = [], lastCue = -Infinity, rendering = false

  function highlight(item) {
    if (page === 'help') return
    const next = item?.closest('.drm-choices') ? item : items[0]
    if (next === current) return
    current?.removeAttribute('data-current')
    current = next
    current?.setAttribute('data-current', '')
  }

  function cue() {
    if (rendering || muted || !onSelect) return
    const now = performance.now()
    if (now - lastCue < 65) return
    lastCue = now
    onSelect({type: 'select'})
  }

  // The manual stays on the shell's Help page. Only its selected tab and
  // visible chapter belong in the keyboard loop alongside the Back button.
  function chapter(index) {
    const tabs = frame.querySelectorAll('[role="tab"]')
    const panels = frame.querySelectorAll('[role="tabpanel"]')
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index))
      tab.tabIndex = i === index ? 0 : -1
      panels[i].hidden = i !== index
    })
    items = [frame.querySelector('[data-action]'), tabs[index], panels[index]]
    layer.scrollTop = 0
    tabs[index].focus({preventScroll: true})
  }

  function show(next, s, info = {}) {
    if (disposed || !Object.hasOwn(labels, next)) return
    if (layer.hidden) previousFocus = doc.activeElement
    const changed = next !== page
    if (next === 'help') {
      // A second 'help' toggles back into Pause without putting the ship in motion.
      if (changed || info.returnTo) {
        const from = info.returnTo ?? page
        back = from === 'pause' ? 'help' : from === 'resume' ? 'resume' : 'title'
      }
    } else back = next === 'pause' ? 'resume' : next === 'title' ? null : 'title'
    muted = !!info.muted
    const html = next === 'title' ? title(info.saved,info.free,info.basin) : next === 'replace' ? confirmReplace(info.replace==='sandbox') : next === 'pause' ? pause(s)
      : next === 'help' ? guide(back, manual) : debrief(next === 'won', s)
    if (changed || markup !== html) {
      const focus = changed ? (page === 'help' ? 'help' : null) : doc.activeElement?.dataset?.action
      rendering = true
      layer.dataset.page = page = next
      layer.setAttribute('aria-label', labels[next])
      layer.hidden = false
      frame.innerHTML = markup = html
      if (page === 'help') chapter(back === 'title' ? 0 : 1)
      else {
        items = [...frame.querySelectorAll('button, a[href]')]
        const selected = items.find(item => focus && item.dataset.action === focus) ?? items[0]
        highlight(selected)
        layer.scrollTop = 0
        selected.focus({preventScroll: true})
      }
      rendering = false
    }
    if(page==='won'&&s?.mission?.hint){
      frame.querySelector('.drm-objective').textContent=s.mission.hint
      frame.querySelector('.drm-leg').textContent=s.mission.debrief||''
    }
    if (page === 'pause') {
      const {title, objective} = s?.mission ?? {}
      frame.querySelector('.drm-leg').textContent = title && objective && title !== objective ? title : ''
      frame.querySelector('.drm-objective').textContent = objective || title || ''
    }
    if (page === 'title' || page === 'pause') {
      const sound = frame.querySelector('[data-action="mute"]')
      sound.setAttribute('aria-pressed', String(!muted))
      sound.querySelector('b').textContent = muted ? 'Off' : 'On'
      sound.title = muted ? 'Enable sound' : 'Mute sound'
      const graphics = frame.querySelector('[data-action="quality"]')
      const quality = qualityOf(info.quality)
      graphics.dataset.quality = quality
      graphics.querySelector('b').textContent = quality[0].toUpperCase() + quality.slice(1)
      graphics.title = 'Switch to ' + nextQuality(quality) + ' quality'
    }
  }

  function hide() {
    if (layer.hidden) return
    const restore = layer.contains(doc.activeElement)
    layer.hidden = true
    page = back = null
    if (restore && previousFocus?.isConnected) previousFocus.focus({preventScroll: true})
    previousFocus = null
  }

  function keydown(e) {
    if (layer.hidden || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return
    e.stopPropagation()
    const key = e.key || e.code
    let shortcut
    if (key === 'Escape') shortcut = back
    else if (key === 'm' || key === 'M' || key === 'KeyM') shortcut = 'mute'
    else if (key === 'F2' && page === 'pause') shortcut = 'photo'
    else if (key === 'F1' && ['title', 'pause', 'help'].includes(page)) shortcut = 'help'
    if (shortcut) {
      e.preventDefault()
      if (!e.repeat) dispatch({type: shortcut})
      return
    }
    // Native buttons and links handle Enter/Space, including assistive input.
    if (key === 'Enter' || key === ' ') {
      if (e.repeat) e.preventDefault()
      return
    }
    if (page === 'help' && key !== 'Tab') {
      if (e.target.matches('[role="tab"]') && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) {
        e.preventDefault()
        const first = frame.querySelector('[role="tab"]')
        chapter(key === 'Home' ? 0 : key === 'End' || e.target === first ? 1 : 0)
      }
      return // Native scrolling on short screens.
    }
    const index = items.indexOf(doc.activeElement)
    let to
    if (key === 'Tab') to = index + (e.shiftKey ? -1 : 1)
    else if (key === 'ArrowDown' || key === 'ArrowRight') to = index + 1
    else if (key === 'ArrowUp' || key === 'ArrowLeft') to = index - 1
    else if (key === 'Home') to = 0
    else if (key === 'End') to = items.length - 1
    else return
    e.preventDefault()
    items[(to + items.length) % items.length].focus()
  }

  const itemAt = target => target?.closest?.('button, a[href]')
  const listeners = {
    keydown,
    pointerdown(e) {
      // Clicking empty sky should leave the menu reachable from the keyboard.
      if (e.pointerType === 'mouse' && !itemAt(e.target)) e.preventDefault()
    },
    click(e) {
      if (layer.hidden || e.defaultPrevented) return
      const item = itemAt(e.target)
      if (item?.matches('[role="tab"]')) {
        cue()
        chapter(item === frame.querySelector('[role="tab"]') ? 0 : 1)
        return
      }
      const type = item?.dataset.action
      if (type) {
        cue()
        dispatch({type})
      }
    },
    pointerover(e) {
      if (layer.hidden || e.pointerType === 'touch') return
      const item = itemAt(e.target)
      if (!item || item === itemAt(e.relatedTarget)) return
      highlight(item)
      cue()
    },
    pointerout(e) {
      if (e.pointerType !== 'touch' && !itemAt(e.relatedTarget)) highlight(doc.activeElement)
    },
    focusin(e) {
      if (layer.hidden) return
      const item = itemAt(e.target)
      if (!item) return
      highlight(item)
      if (item.matches(':focus-visible')) cue()
    }
  }
  for (const [type, fn] of Object.entries(listeners)) layer.addEventListener(type, fn)
  function dispose() {
    hide()
    disposed = true
    for (const [type, fn] of Object.entries(listeners)) layer.removeEventListener(type, fn)
    layer.remove()
  }
  return {show, hide, dispose}
}

const styles = `
.drm {
  --drm-ink: #060f19;
  --drm-paper: #f5f2e8;
  --drm-fog: #bacbd3;
  --drm-ice: #76e3df;
  --drm-gold: #ffc068;
  --drm-line: rgb(190 221 235 / 25%);
  --drm-accent: var(--drm-ice);
  --drm-left: max(env(safe-area-inset-left, 0px), clamp(24px, 5.8vw, 160px));
  --drm-column: clamp(285px, min(32.5vw, 74vh), 670px);
  --drm-rail: min(100%, clamp(282px, 26vw, 460px));
  --drm-fade: max(40%, 370px);
  --drm-step: clamp(45px, 7.25vh, 70px);
  --drm-mono: var(--game-mono, monospace);
  position: absolute;
  inset: 0;
  overflow: hidden auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--drm-fog) transparent;
  pointer-events: auto;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  color: var(--drm-paper);
  font: 500 clamp(14px, 1.1vw, 18px)/1.45 var(--game-sans, Arial, sans-serif);
  font-variant-numeric: tabular-nums;
  background: linear-gradient(90deg, #030b15ef, #030b15ce 43%, #030b1599 72%, #030b1557 88%, transparent)
    left top / var(--drm-fade) 100% no-repeat;
}
.drm, .drm *, .drm *::before, .drm *::after { box-sizing: border-box }
.drm[hidden], .drm [hidden] { display: none !important }
.drm :is(h1, h2, p, dl, dd, figure, blockquote, ol) { margin: 0 }
.drm :is(button, a) {
  min-height: 36px;
  margin: 0;
  border: 0;
  border-radius: 0;
  padding: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  text-decoration: none;
  text-transform: inherit;
  touch-action: manipulation;
  cursor: pointer;
  transition: color .14s ease, transform .14s ease;
}
.drm :is(button, a):focus-visible { outline: 2px solid var(--drm-ice); outline-offset: 3px }
.drm :is(button, a):active { transform: translateY(1px) }
.drm svg { display: block; flex: none; pointer-events: none }
.drm .drm-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%) }
.drm-frame {
  display: flex;
  flex-direction: column;
  gap: clamp(20px, 3.1vh, 46px);
  width: min(var(--drm-column), calc(100% - var(--drm-left) - 18px));
  min-height: 100%;
  margin-left: var(--drm-left);
  padding-block: max(env(safe-area-inset-top, 0px), 6.4vh) max(env(safe-area-inset-bottom, 0px), 4.7vh);
}
.drm-mast, .drm-guide-head { display: flex; align-items: center; gap: 1em }
.drm-mast {
  font-size: clamp(11px, .87vw, 15px);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .19em;
  white-space: nowrap;
}
.drm-crest { width: clamp(36px, 3.6vw, 64px); color: var(--drm-paper) }
.drm-mast span {
  padding-left: 1em;
  border-left: 1px solid var(--drm-line);
  color: var(--drm-ice);
  font: 600 1.12em/1.15 var(--drm-mono);
  letter-spacing: .1em;
}
.drm-center {
  display: flex;
  flex-direction: column;
  gap: clamp(30px, 5.8vh, 86px);
  margin-block: auto;
  animation: drm-arrive .45s cubic-bezier(.2,.68,.2,1) both;
}
.drm .drm-lockup { container-type: inline-size; font-size: inherit; line-height: 1 }
.drm-name { width: 100%; height: auto; filter: drop-shadow(0 2px 8px rgb(0 0 0 / 38%)) }
.drm-sub {
  display: flex;
  align-items: center;
  gap: .9em;
  margin-top: 4.1cqw;
  font-size: 5.1cqw;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .42em;
  white-space: nowrap;
  color: var(--drm-gold);
  text-shadow: 0 1px 7px #030810;
}
.drm-sub span { margin-right: -.42em }
.drm-sub::before, .drm-sub::after { content: ''; flex: 1; height: 1px; background: currentColor }
.drm .drm-hook, .drm-voice figcaption {
  display: flex;
  align-items: center;
  gap: 1em;
  margin-top: 1.35em;
  color: #d2dfe3;
  font-size: clamp(13px, 1.2vw, 20px);
  line-height: 1.3;
  letter-spacing: .025em;
  text-shadow: 0 1px 5px #030810;
}
.drm-signal { display: inline-flex; flex: none; align-items: center; gap: .38em; color: var(--drm-ice) }
.drm-signal i {
  display: block;
  width: 2px;
  height: .72em;
  background: currentColor;
  transform: skewX(-14deg);
  animation: drm-tap .58s ease-out .65s both;
}
.drm-signal i:nth-child(2) { animation-delay: .91s }
.drm-signal i:nth-child(3) { animation-delay: 1.17s }
.drm-signal i:nth-child(4) { animation-delay: 1.72s }
.drm-signal i:nth-child(5) { animation-delay: 1.98s }
.drm-choices { display: grid; gap: 4px; width: var(--drm-rail) }
.drm .drm-choices button {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: var(--drm-step);
  padding: .5em 2.6em .5em 1.2em;
  color: #d7e1e2;
  font-weight: 700;
  font-size: clamp(15px, 1.22vw, 21px);
  text-align: left;
  text-transform: uppercase;
  letter-spacing: .14em;
}
.drm .drm-choices button[data-action="basin"] span{letter-spacing:.06em}
.drm-choices button[data-action="help"] span { letter-spacing: .09em }
.drm-choices button::before, .drm-choices button::after {
  content: '';
  position: absolute;
  z-index: -1;
  inset: 0 10px 0 0;
  background: var(--drm-gold);
  opacity: 0;
  transform: scaleX(.93);
  transform-origin: left;
  clip-path: polygon(0 0, 100% 0, calc(100% - var(--drm-step) * .33) 100%, 0 100%);
  transition: opacity .14s, transform .25s cubic-bezier(.2,.68,.2,1);
}
.drm-choices button::after {
  inset: 0 0 0 auto;
  width: calc(5px + var(--drm-step) * .33);
  clip-path: polygon(calc(100% - 5px) 0, 100% 0, 5px 100%, 0 100%);
  transform: translateX(-8px);
}
.drm-choices button span::before {
  content: '';
  position: absolute;
  left: 0;
  top: calc(50% - .35em);
  width: 2px;
  height: .7em;
  background: var(--drm-line);
}
.drm-choices svg { width: 1.4em; opacity: 0; transform: translateX(-8px); transition: .2s ease-out }
.drm .drm-choices button[data-current] { color: var(--drm-ink); outline: none }
.drm-choices [data-current]::before, .drm-choices [data-current]::after,
.drm-choices [data-current] svg { opacity: 1; transform: none }
.drm-choices [data-current] span::before { display: none }
.drm-settings, .drm-links {
  display: flex;
  align-items: center;
  gap: clamp(18px, 2vw, 36px);
  color: var(--drm-fog);
  font-size: clamp(12px, .95vw, 16px);
  font-weight: 600;
  letter-spacing: .045em;
}
.drm-settings button, .drm-links a, .drm-guide-head button {
  display: inline-flex;
  gap: .48em;
  align-items: center;
  white-space: nowrap;
}
.drm-settings b { color: var(--drm-paper); font-weight: 700 }
.drm-settings svg { width: 1.5em; margin-right: .2em; color: var(--drm-ice) }
.drm-settings :is(svg, b, .drm-detail, .drm-wave) { transition: color .15s, opacity .2s, transform .2s }
.drm-settings [data-quality="balanced"] .drm-detail { opacity: .28 }
.drm-settings [data-quality="fast"] .drm-detail { opacity: 0 }
.drm-settings button:hover .drm-wave { transform: translateX(1px) }
.drm-settings button:hover .drm-detail { opacity: 1; transform: translateY(1px) }
.drm-settings [aria-pressed="false"] :is(svg, b) { color: var(--drm-fog) }
.drm-settings [aria-pressed="true"] .drm-off, .drm-settings [aria-pressed="false"] .drm-on { display: none }
.drm-links { color: #a8bcc9; font-weight: 500 }
.drm-links svg { width: 1em; transition: transform .16s }
.drm-links a:hover svg { transform: translate(1px,-1px) }
.drm :is(.drm-settings, .drm-links, .drm-guide-head) :is(a, button):is(:hover, :focus-visible),
.drm .drm-settings button:is(:hover, :focus-visible) :is(b, svg) { color: var(--drm-gold) }

.drm:not([data-page="title"]) {
  --drm-fade: max(46%, calc(var(--drm-left) + var(--drm-column) + 96px));
  background-image: linear-gradient(90deg, #030b15fa, #030b15e8 62%, #030b15a6 82%, transparent);
}
.drm[data-page="lost"] { --drm-accent: #ff9282 }
.drm .drm-kicker {
  display: flex;
  align-items: center;
  gap: 1em;
  margin-bottom: 1.1em;
  color: var(--drm-accent);
  text-transform: uppercase;
  letter-spacing: .15em;
  font: 600 clamp(11px, .92vw, 15px)/1.4 var(--drm-mono);
}
.drm-kicker::before {
  content: '';
  width: .65em;
  height: .65em;
  transform: rotate(45deg);
  background: currentColor;
}
.drm-kicker::after { content: ''; flex: 1; height: 1px; background: var(--drm-line) }
.drm-kicker span { order: 1; color: var(--drm-fog); letter-spacing: .07em }
.drm h1 {
  font-size: clamp(42px, min(5.15vw, 10vh), 104px);
  text-transform: uppercase;
  letter-spacing: -.035em;
  font-weight: 700;
  line-height: .97;
}
.drm .drm-objective {
  margin-top: 1em;
  color: #cddbe0;
  max-width: 38ch;
  overflow-wrap: anywhere;
  text-wrap: pretty;
}
.drm .drm-leg {
  margin-top: 1.5em;
  color: var(--drm-gold);
  text-transform: uppercase;
  letter-spacing: .1em;
  font-size: .92em;
  overflow-wrap: anywhere;
}
.drm .drm-leg:not(:empty) + .drm-objective { margin-top: .35em }
.drm-objective:empty, .drm-leg:empty { display: none }
.drm[data-page="replace"] .drm-center { width:min(98%, 530px); gap:24px }
.drm:is([data-page="won"], [data-page="lost"]) .drm-center { gap: clamp(20px, 4vh, 60px) }
.drm-log dl:first-child {
  display: grid;
  grid-template-columns: 1.2fr 1fr 1fr;
  border-block: 1px solid var(--drm-line);
  padding-block: clamp(12px, 2vh, 26px);
}
.drm-log dl:first-child > div + div { border-left: 1px solid var(--drm-line); padding-left: 18% }
.drm-log dt, .drm-keys h2 {
  font: 600 clamp(11px, .86vw, 15px)/1.5 var(--drm-mono);
  letter-spacing: .1em;
  text-transform: uppercase;
  color: var(--drm-fog);
}
.drm-log dl:first-child dd {
  font: 700 clamp(32px, 3vw, 56px)/1.05 var(--game-sans, Arial, sans-serif);
  letter-spacing: -.015em;
}
.drm-log dl:first-child div:first-child dd { color: var(--drm-accent) }
.drm-log small { font-size: .6em; padding-left: .08em }
.drm-log dl + dl { display: grid; gap: .2em; padding-top: .85em }
.drm-log dl + dl > div { display: flex; justify-content: space-between; align-items: baseline; gap: .6em }
.drm-log dl + dl dd { font: 500 .98em/1.5 var(--drm-mono); text-align: right; overflow-wrap: anywhere }

.drm[data-page="help"] {
  --drm-column: clamp(460px, 34vw, 670px);
  font-size: clamp(14px, min(1.1vw, 2vh), 18px);
}
.drm[data-page="help"] .drm-frame {
  gap: clamp(16px, 2.55vh, 38px);
  padding-block: max(env(safe-area-inset-top, 0px), clamp(16px, 12vh - 60px, 96px))
    max(env(safe-area-inset-bottom, 0px), 2.5vh);
}
.drm-guide-top { position: sticky; top: 0; z-index: 1 }
.drm-guide-head h1 { font-size: clamp(24px, 2.15vw, 37px); letter-spacing: .015em }
.drm .drm-guide-head button {
  margin-left: auto;
  padding-inline: .35em;
  color: var(--drm-gold);
  font-weight: 700;
  letter-spacing: .05em;
}
.drm-guide-head button svg { width: 1.25em; transform: rotate(180deg) }
.drm-tabs {
  display: flex;
  margin-top: .65em;
  border-bottom: 1px solid var(--drm-line);
  color: var(--drm-fog);
  text-transform: uppercase;
  letter-spacing: .12em;
}
.drm .drm-tabs button {
  position: relative;
  flex: 1;
  font-size: clamp(12px, .99vw, 16px);
  font-weight: 700;
  min-height: clamp(38px, 5.2vh, 52px);
}
.drm-tabs button::after {
  content: '';
  position: absolute;
  inset: auto 0 -1px;
  height: 2px;
  background: currentColor;
  transform: scaleX(0);
  transition: transform .2s ease-out;
}
.drm-tabs button:hover { color: var(--drm-paper) }
.drm .drm-tabs [aria-selected="true"] { color: var(--drm-gold); outline: none }
.drm .drm-tabs [aria-selected="true"]:focus-visible { background: rgb(255 192 104 / 9%) }
.drm-tabs [aria-selected="true"]::after { transform: scaleX(1) }
.drm [role="tabpanel"] { animation: drm-arrive .24s ease-out both }
.drm [role="tabpanel"]:focus-visible { outline: 1px solid var(--drm-ice); outline-offset: 6px }
.drm-brief { color: #cddbe0; font-size: clamp(15px, min(1.16vw, 2.1vh), 19px); text-wrap: pretty }
.drm .drm-voice { margin-block: 1.1em 1.35em }
.drm-voice blockquote {
  color: var(--drm-paper);
  font-weight: 700;
  font-size: clamp(26px, min(2.25vw, 4.2vh), 41px);
  line-height: 1.12;
  text-wrap: balance;
  letter-spacing: -.015em;
}
.drm-voice figcaption {
  font: 600 clamp(11px, .86vw, 15px)/1.4 var(--drm-mono);
  color: var(--drm-ice);
  letter-spacing: .1em;
  text-transform: uppercase;
}
.drm .drm-route {
  list-style: none;
  padding: 0;
  margin-top: 1.6em;
  counter-reset: drm-leg;
  display: grid;
  gap: 1.1em;
}
.drm-route li { position: relative; padding-left: 2.45em; counter-increment: drm-leg }
.drm-route li::before {
  content: counter(drm-leg, decimal-leading-zero);
  position: absolute;
  inset: .1em auto auto 0;
  color: var(--drm-gold);
  font: 500 .92em/1.4 var(--drm-mono);
}
.drm-route li:not(:last-child)::after {
  content: '';
  position: absolute;
  inset: 1.7em auto -.8em .54em;
  width: 1px;
  background: var(--drm-line);
}
.drm-route h2 { color: var(--drm-paper); font-size: 1.12em; line-height: 1.45; letter-spacing: .02em }
.drm-keys { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2.2vh clamp(18px, 2vw, 38px) }
.drm-keys h2 { color: var(--drm-ice); padding-bottom: .5em; border-bottom: 1px solid var(--drm-line) }
.drm-keys dl { margin-top: .45em }
.drm-keys dl > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .6em;
  min-height: clamp(24px, 3.65vh, 40px);
}
.drm-keys dt { order: 1; display: flex; gap: 4px }
.drm-keys kbd {
  text-align: center;
  font: 500 .9em/1.45 var(--drm-mono);
  color: var(--drm-paper);
  min-width: 1.8em;
  padding-inline: .4em;
  border: 1px solid #afc8d54d;
  border-bottom-width: 2px;
  background: #162538;
  border-radius: 3px;
}
.drm-notes { display: grid; margin-top: 1.8vh; gap: .45em; color: var(--drm-fog); font-size: .96em; text-wrap: pretty }
.drm-notes b { margin-right: .35em; color: var(--drm-gold) }
.drm-optional { padding-top: .5em; border-top: 1px solid var(--drm-line); font-size: .95em }
.drm-optional kbd { color: var(--drm-paper); font: bold .96em var(--drm-mono) }

@media (max-width: 980px) {
  .drm { --drm-left: max(env(safe-area-inset-left, 0px), 4.5vw) }
  .drm-mast { letter-spacing: .12em; gap: .8em }
  .drm-settings, .drm-links { gap: 16px }
  .drm .drm-choices button { padding-right: 2.2em; letter-spacing: .115em }
}
/* The narrow camera places the hull high in the middle of the frame. */
@media (max-aspect-ratio: 29/25) {
  .drm { --drm-left: max(env(safe-area-inset-left, 0px), 6vw); --drm-column: min(80vw, 410px) }
  .drm[data-page="title"] {
    background: linear-gradient(180deg, #030b15e6 0%, #030b1570 21%, transparent 36%,
      transparent 45%, #030b15b8 69%, #030b15eb 100%);
  }
  .drm-frame { padding-block: max(env(safe-area-inset-top, 0px), 4vh) max(env(safe-area-inset-bottom, 0px), 3vh) }
  .drm[data-page="title"] .drm-frame { gap: 2.2vh }
  .drm[data-page="title"] .drm-center { flex: 1; justify-content: space-between }
  .drm[data-page="title"] .drm-identity { margin-top: 1.3vh; max-width: max(270px, 44vh) }
  .drm .drm-hook { margin-top: .95em }
  .drm-sub { font-size: 5.5cqw; letter-spacing: .34em }
}
@media (max-width: 510px), (max-height: 700px), (min-aspect-ratio: 2/1) {
  .drm[data-page="help"] .drm-frame { padding-top: 0 }
  .drm-guide-top { padding-top: max(.7em, env(safe-area-inset-top, 0px)); background: #050e19 }
  .drm-guide-head { gap: .5em }
}
@media (max-width: 510px) {
  .drm[data-page="help"] { background: #030b15ec }
  .drm-guide-head h1 { font-size: clamp(18px, 5vw, 24px) }
  .drm-tabs { letter-spacing: .06em }
  .drm .drm-voice { margin-block: .4em 1em }
  .drm-keys { grid-template-columns: 1fr }
  .drm-keys dl > div { min-height: 32px }
  .drm-kicker span { letter-spacing: normal }
  .drm-log dt { letter-spacing: .05em }
}
@media (max-height: 640px) {
  .drm { --drm-step: clamp(36px, 7.7vh, 45px) }
  .drm-frame { gap: 14px; padding-block: 3vh }
  .drm .drm-center { gap: clamp(20px, 5vh, 34px) }
  .drm-crest { width: 32px }
  .drm .drm-choices button { font-size: 14px }
  .drm .drm-hook { margin-top: .85em; font-size: 13px }
  .drm .drm-objective { margin-top: .5em }
  .drm[data-page="replace"] .drm-center { width:min(98%, 530px); gap:24px }
.drm:is([data-page="won"], [data-page="lost"]) .drm-center { gap: 14px }
  .drm-log dl:first-child { padding-block: 8px }
  .drm-keys { row-gap: 12px }
}
@media (max-height: 620px) and (min-width: 700px) {
  .drm[data-page="help"] { --drm-column: min(560px, 70vw) }
  .drm-guide-top { padding-top: max(.35em, env(safe-area-inset-top, 0px)) }
  .drm-tabs { margin-top: 0 }
  .drm-keys dl { margin-top: .25em }
  .drm-keys dl > div { min-height: 23px }
  .drm-keys h2 { padding-bottom: .3em }
  .drm-notes { margin-top: .8vh; gap: .28em }
  .drm .drm-voice { margin-block: .4em 1em }
  .drm .drm-route { margin-top: 1.1em; gap: .9em }
}
@media (max-height: 560px) and (min-width: 590px) {
  .drm:is([data-page="won"], [data-page="lost"]) { --drm-column: clamp(530px, 65vw, 820px) }
  .drm:is([data-page="won"], [data-page="lost"]) .drm-center {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 3vw;
  }
  .drm-log { grid-area: 1 / 2 / span 2; align-self: center }
}
@media (max-height: 460px) {
  .drm { --drm-column: 254px }
  .drm .drm-mast { font-size: 10px; letter-spacing: .08em; gap: .7em }
  .drm .drm-frame { gap: 8px; padding-block: 8px }
  .drm .drm-center { gap: 14px }
  .drm .drm-hook { margin-top: .5em; font-size: 12px }
  .drm-choices { gap: 1px }
  .drm .drm-tabs button { min-height: 36px }
  .drm-tabs { margin-top: 0 }
  .drm-crest { width: 28px }
  .drm h1 { font-size: 36px }
  .drm-guide-head h1 { font-size: 21px }
}
@media (max-height: 390px) {
  .drm[data-page="title"] .drm-frame { padding-block: 6px; gap: 4px }
  .drm[data-page="title"] .drm-center { gap: 8px }
  .drm-choices { gap: 0 }
}
@media (min-width: 520px) and (max-height: 350px) {
  .drm[data-page="title"] .drm-frame { padding-block: 4px }
  .drm[data-page="title"] footer { display: flex; align-items: center; gap: 22px; width: max-content }
  .drm-settings, .drm-links { font-size: 11px; gap: 12px }
}
@media (max-width: 355px) {
  .drm { --drm-column: 88vw }
  .drm .drm-mast { font-size: 10px; gap: .65em; letter-spacing: .06em }
  .drm-settings, .drm-links { font-size: 11px; gap: 12px }
  .drm .drm-choices button { font-size: 13px }
  .drm .drm-hook { gap: .7em; font-size: 12px; letter-spacing: .01em }
  .drm-guide-head .drm-crest { display: none }
  .drm .drm-kicker { letter-spacing: .05em; gap: .55em }
  .drm h1 { font-size: 34px }
  .drm-guide-head h1 { font-size: 18px }
}
@keyframes drm-arrive {
  from { opacity: 0; transform: translateY(7px) }
  to { opacity: 1; transform: translateY(0) }
}
@keyframes drm-tap {
  from { opacity: .4; transform: skewX(-14deg) scaleY(.5) }
  20% { opacity: 1; transform: skewX(-14deg) scaleY(1.6); box-shadow: 0 0 8px currentColor }
  to { opacity: .9; transform: skewX(-14deg) }
}
@media (prefers-reduced-motion: reduce) {
  .drm *, .drm *::before, .drm *::after { animation: none !important; transition: none !important }
}
@media (forced-colors: active) {
  .drm .drm-choices button[data-current] { outline: 2px solid Highlight }
}
`
