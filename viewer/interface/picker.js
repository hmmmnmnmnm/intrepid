import { icon } from './markup.js'
import { createPreview } from './deck.js'
import { nextRow, normalize, reveal as revealButton } from './navigation.js'

const defaultKeys = ['orbit', 'stern', 'deckplan', 'bridge', 'lounge', 'hold', 'magazine']
const defaultAliases = new Map([
  ['captain', 'captain cabin port'],
  ['guest', 'office guest cabin port bunks folding berths'],
  ['crew', 'crew1 cabin starboard single berth'],
  ['crew2', 'cabin starboard single berth'],
  ['wash', 'wc shared toilet washroom'],
  ['shower', 'en suite private shower'],
  ['hatches', 'cargo freight doors aft'],
  ['receiving', 'loading rollers starboard freight threshold'],
  ['bow', 'sensor dome array nose prow'],
  ['wingline', 'port wing surface taper'],
  ['winghead', 'bow front elevation'],
  ['transom', 'stern aft ramp upsweep'],
  ['exhaust', 'aft torch nozzles louvres louvers cooling heat shield engine'],
  ['wingroot', 'dorsal port coolant pipes trays skin inspection panels'],
  ['baya', 'dorsal forward mission package module cartridge A reactor deck hatches'],
  ['sternmark', 'aft tail intrepid lettering registry'],
  ['rescuelid', 'emergency hatch escape overhead outside'],
  ['jumpseats', 'bridge folding aft wall flight restraints'],
  ['stabilizers', 'vertical tail fins stabilisers rudders'],
  ['intake', 'gas intakes shutters'],
  ['gear', 'undercarriage skids landing main legs'],
  ['crossstairs', 'landing steps stairs'],
  ['hydraulics', 'hydraulic pump accumulators reservoir port under stair ramp'],
  ['compressor', 'pneumatic air tyre tire hose starboard under stair'],
  ['command', 'folding bridge jump seats'],
  ['auxseat', 'folding crash seats'],
  ['overhead', 'attic upper maintenance tunnel jeffries tubes crawlspace'],
  ['bilge', 'basement lower machinery tunnels jeffries tubes crawlspace'],
  ['tubeplan', 'shaft ladders crossovers maintenance network'],
  ['torchP', 'p4 port torch engine maintenance fuel tank'],
  ['torchS', 's4 starboard torch engine maintenance fuel tank'],
  ['tankage', 'propellant tanks fuel reaction mass graphite pellets flooded beds torch water overview'],
  ['tailtanks', 'stern aft ramp truss'],
  ['attictanks', 'attic overhead roof'],
  ['store', 'P1 port H6 humanoids repair robots Patch Tally'],
  ['stores', 'S1 starboard H6 humanoids repair robots Grease Lefty'],
  ['crawlers', 'D8 mini spider bots robot drone maintenance damage control charger rack S1'],
  ['groundcrew', 'apron ground crew human EVA astronaut lunar geologist inspector pressure spacesuit tablet'],
  ['suits', 'EVA pressure spacesuit locker crew geologist helmet purge'],
  ['rampfoot', 'apron folding fold-out plate lip toe ramp extension tread threshold exit APC'],
  ['apronkeel', 'underside belly hull skin behind forward lift seal plating underbody'],
  ['keeltanks', 'lower hull belly underside bilge'],
  ['wingtanks', 'wing roots outboard torches'],
  ['water', 'freshwater potable crew drinking bow tanks'],
  ['canisters', 'diamond rod matter conversion reactor fuel cartridge canister underbelly ventral'],
  ['refuel', 'refueling refuelling ports ground underside fuel'],
  ['baylockP', 'port vehicle airlock stairs'],
  ['baylockS', 'starboard vehicle airlock stairs'],
  ['rescue', 'emergency escape access port junction'],
  ['freight', 'cargo hold']
])

function bestMatch(visible, query, words) {
  // Keep the group order while prioritizing the most specific camera. For
  // example, "crew" names a berth view as well as an entire deck.
  let best
  let most = -1
  for (const view of visible) {
    if (view.name === query || normalize(view.id) === query) return view
    const hits = words.filter(word => view.name.includes(word)).length
    if (hits > most || (hits === most && view.name.startsWith(query) && !best.name.startsWith(query))) {
      best = view
      most = hits
    }
  }
  return best
}

export function createPicker({ picker, presets, chart, on, select, keys = defaultKeys, aliases = defaultAliases }) {
  const doc = picker.ownerDocument
  const list = picker.querySelector('.iv-scroll')
  const search = picker.querySelector('input')
  const empty = picker.querySelector('.iv-empty')
  const count = picker.querySelector('.iv-count')
  const preview = picker.querySelector('.iv-preview')
  const mode = preview.querySelector('span')
  const title = preview.querySelector('strong')
  const mark = createPreview(preview.querySelector('svg'), chart)
  const groups = new Map()
  const headings = new Map()
  const byId = new Map()
  const views = []
  let visible = views
  let current, preferred, candidate

  // Keep DOM order, arrow navigation and the footer's index in agreement.
  for (const preset of presets) {
    const group = preset.group || preset.mode
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group).push(preset)
  }
  for (const [group, entries] of groups) {
    const heading = doc.createElement('h3')
    heading.textContent = group
    headings.set(group, heading)
    list.append(heading)
    for (const preset of entries) {
      const button = doc.createElement('button')
      button.type = 'button'
      button.className = 'iv-option'
      button.dataset.id = preset.id
      button.innerHTML = icon('check')
      const label = doc.createElement('span')
      label.textContent = preset.title
      button.append(label)
      const key = keys.indexOf(preset.id) + 1
      if (key) {
        const kbd = doc.createElement('kbd')
        kbd.textContent = String(key)
        button.setAttribute('aria-keyshortcuts', String(key))
        button.append(kbd)
      }
      const name = normalize(preset.title)
      const terms = normalize([name, group, preset.mode, preset.id, aliases.get(preset.id)].join(' '))
      const view = { ...preset, name, group, terms, button, index: views.length }
      views.push(view)
      byId.set(view.id, view)
      on(button, 'click', () => select(view))
      list.append(button)
    }
  }

  function highlight(view) {
    if (view === candidate) return
    candidate?.button.classList.remove('iv-candidate')
    candidate = view
    preview.hidden = !view
    if (!view) return
    view.button.classList.add('iv-candidate')
    title.textContent = view.title
    mode.innerHTML = icon(view.mode)
    mode.append(doc.createTextNode(view.mode))
    mark(view)
  }

  function reveal(view) {
    if (!view) return
    revealButton(view.button)
    highlight(view)
  }

  function filter() {
    const query = normalize(search.value)
    const words = query.split(/\s+/).filter(Boolean)
    const ordinal = /^#?0*([1-9][0-9]*)$/.exec(search.value.trim())
    visible = ordinal ? views.filter(view => view.index + 1 === Number(ordinal[1])) : words.length ? views.filter(view => words.every(word => view.terms.includes(word))) : views
    const included = new Set(visible)
    const sections = new Set(visible.map(view => view.group))
    for (const view of views) view.button.hidden = !included.has(view)
    for (const [group, heading] of headings) heading.hidden = !sections.has(group)
    list.scrollTop = 0
    empty.hidden = !!visible.length
    list.hidden = !visible.length
    preferred = query ? bestMatch(visible, query, words) : current
    const matches = visible.length === 1 ? '1 view' : visible.length + ' views'
    count.textContent = preferred ? matches + ', ' + preferred.title : 'No matching views'
    highlight(preferred)
    if (!picker.hidden) preferred?.button.scrollIntoView?.({ block: 'nearest' })
  }

  function clear() {
    search.value = ''
    filter()
    search.focus({ preventScroll: true })
  }
  on(search, 'input', filter)
  on(empty.querySelector('button'), 'click', clear)
  on(search, 'keydown', event => {
    if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (candidate && !event.repeat) select(candidate)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      reveal(event.key === 'ArrowDown' ? preferred : visible.at(-1))
    }
  })
  on(picker, 'keydown', event => {
    if (event.key === 'Escape' && search.value && !event.isComposing) {
      event.preventDefault()
      clear()
    }
  })
  on(list, 'keydown', event => {
    reveal(nextRow(event, visible, byId.get(event.target.dataset.id)))
  })

  function previewRow(event) {
    const button = event.target.closest('.iv-option')
    if (button && event.pointerType !== 'touch') highlight(byId.get(button.dataset.id))
  }
  on(list, 'focusin', previewRow)
  // Moving the list beneath a stationary pointer during search must not change
  // what Enter selects.
  on(list, 'pointermove', previewRow)
  on(list, 'pointerleave', () => {
    highlight(byId.get(doc.activeElement?.dataset?.id) || preferred)
  })

  function open(view, searching) {
    current = view
    if (visible === views) preferred = current
    if (searching) {
      search.focus({ preventScroll: true })
      search.select()
      highlight(preferred)
      preferred?.button.scrollIntoView?.({ block: 'nearest' })
    } else reveal(current)
  }

  function reset() {
    if (search.value) {
      search.value = ''
      filter()
    }
  }
  return { views, byId, open, reset }
}
