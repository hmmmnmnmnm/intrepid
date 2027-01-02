import { places, logbook } from './locations.js'
import { legs, shipLine } from './patrol.js'
import { icon } from '../interface/markup.js'
import { nextRow, reveal } from '../interface/navigation.js'

const fact = (name, label) => '<div class="r-' + name + '"><dt>' + label + '</dt><dd></dd></div>'

export function createLocations({ panel, trigger, on, select, longShot, patrol }) {
  const list = panel.querySelector('.iv-scroll')
  const name = trigger.querySelector('b')
  const rows = places.map(({ id, title, symbol = id }, index) => {
    const button = panel.ownerDocument.createElement('button')
    button.type = 'button'
    button.dataset.environment = id
    button.style.setProperty('--view-position', (100 * index / (places.length - 1)) + '%')
    button.setAttribute('aria-pressed', 'false')
    button.innerHTML = icon(symbol) + '<span></span>' + icon('check')
    const label = button.querySelector('span')
    label.textContent = title
    // Say why she is there before the viewer goes.
    const order = panel.ownerDocument.createElement('small')
    order.textContent = logbook[id].order
    label.append(order)
    on(button, 'click', () => select(id))
    list.append(button)
    return { id, title, symbol, button }
  })
  on(list, 'keydown', event => {
    const row = nextRow(event, rows, rows.find(row => row.button === event.target))
    if (row) reveal(row.button)
  })

  // One card for the current place. Scene names what is drawn and Ship repeats
  // the simulation, so neither can be mistaken for the other.
  const card = panel.ownerDocument.createElement('section')
  card.className = 'r-place'
  card.setAttribute('aria-label', 'Watch log')
  card.innerHTML = '<dl class="r-facts">' + fact('look', 'Look') + fact('scene', 'Scene') + fact('live', 'Ship') + '</dl>' +
    '<div><button type="button"><span>Long shot</span><small></small></button>' +
    '<button type="button"><span></span><small></small></button></div>'
  list.after(card)
  const [look, scene, ship] = card.querySelectorAll('dd')
  const [wide, follow] = card.querySelectorAll('button')
  on(wide, 'click', () => longShot?.())
  on(follow, 'click', () => patrol?.(stop || 1))

  let current, stop = 0
  // The figures move while the list is open. Write only what has changed.
  function tick(state) {
    const line = shipLine(state)
    if (ship.textContent !== line) ship.textContent = line
  }
  function update(state) {
    const id = state.environment || (state.landed ? 'berth' : 'earth')
    const row = rows.find(row => row.id === id) || rows[0]
    if (row !== current) {
      current?.button.setAttribute('aria-pressed', 'false')
      current = row
      row.button.setAttribute('aria-pressed', 'true')
      trigger.firstElementChild.outerHTML = icon(row.symbol)
      name.textContent = row.title
      trigger.title = 'Change location · ' + row.title
      trigger.setAttribute('aria-label', 'Location, ' + row.title)
      const entry = logbook[row.id]
      look.textContent = entry.look
      scene.textContent = entry.scene
      wide.querySelector('small').textContent = entry.shot
    }
    const distant = !!state.view?.scenic
    wide.querySelector('span').textContent = distant ? 'Move closer' : 'Long shot'
    wide.setAttribute('aria-pressed', String(distant))
    stop = state.patrol || 0
    const leg = legs[stop - 1]
    follow.querySelector('span').textContent = leg ? 'Return to stop ' + stop : 'Follow the patrol'
    follow.querySelector('small').textContent = leg ? leg.title : legs.length + ' stops'
    tick(state)
  }
  return { update, tick, open: () => reveal(current.button) }
}
