// Vigilant's adaptation of Gersham’s view list. Keep aliases, number search and
// shortcuts local so the scout can use its original camera controls unchanged.
import { searchQuery } from './terminology.js'
import { viewTerms, matchingViews, roomLinks } from './view-picker.js'
import { icon } from '../interface/markup.js'
import { createPreview } from '../interface/deck.js'
import { nextRow, normalize, reveal as revealButton } from '../interface/navigation.js'

function bestMatch(visible, query, words) {
  const room = roomLinks.get(query)?.split('?')[0]
  const exact = room && visible.find(view => view.id === room)
  if (exact) return exact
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

export function createPicker({ picker, presets, chart, on, select, keys, aliases }) {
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
      const terms = viewTerms(preset, aliases)
      const view = { ...preset, name, group, terms, caption: normalize(preset.text || ''), button, index: views.length }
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
    const query = searchQuery(normalize(search.value))
    const words = query.split(/\s+/).filter(Boolean)
    visible = matchingViews(views, query)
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
