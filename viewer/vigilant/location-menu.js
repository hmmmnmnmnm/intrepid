import { places } from './locations.js'
import { icon } from '../interface/markup.js'
import { nextRow, reveal } from '../interface/navigation.js'

export function createLocations({ panel, trigger, on, select }) {
  const list = panel.querySelector('.iv-scroll')
  const name = trigger.querySelector('b')
  const rows = places.map(({ id, title, symbol = id }, index) => {
    const button = panel.ownerDocument.createElement('button')
    button.type = 'button'
    button.dataset.environment = id
    button.style.setProperty('--view-position', (100 * index / (places.length - 1)) + '%')
    button.setAttribute('aria-pressed', 'false')
    button.innerHTML = icon(symbol) + '<span></span>' + icon('check')
    button.querySelector('span').textContent = title
    on(button, 'click', () => select(id))
    list.append(button)
    return { id, title, symbol, button }
  })
  on(list, 'keydown', event => {
    const row = nextRow(event, rows, rows.find(row => row.button === event.target))
    if (row) reveal(row.button)
  })

  let current
  function update(state) {
    const id = state.environment || (state.landed ? 'berth' : 'earth')
    if (current?.id === id) return
    const row = rows.find(row => row.id === id) || rows[0]
    if (row === current) return
    current?.button.setAttribute('aria-pressed', 'false')
    current = row
    row.button.setAttribute('aria-pressed', 'true')
    trigger.firstElementChild.outerHTML = icon(row.symbol)
    name.textContent = row.title
    trigger.title = 'Change location · ' + row.title
    trigger.setAttribute('aria-label', 'Location, ' + row.title)
  }
  return { update, open: () => reveal(current.button) }
}
