import test from 'node:test'
import assert from 'node:assert/strict'
import { initEvidence, tickEvidence } from '../evidence.mjs'

const vesper = ['mast', 'fossil', 'resonator']
const nacre = ['airlock', 'quarters', 'lab', 'recorder']
const inspect = id => ({ type: 'inspect', id })
const text = events => events.map(e => e.text).join(' ')
const restore = s => JSON.parse(JSON.stringify(s))

function start(place = 'rocky', mode = 'campaign') {
  const s = {
    place, mode, landed: true, events: [], view: 'walk', nav: { jumping: false },
    mission: { result: 'playing', targetId: 'site' },
    voyage: { outside: true, landedAt: place, docked: false }
  }
  initEvidence(s)
  return s
}

function frame(s, ...actions) {
  tickEvidence(s, 1 / 60, { actions })
  return s.events.splice(0)
}

function visit(s, place, outside = true) {
  s.place = place
  s.landed = place === 'rocky' || place === 'moon'
  s.voyage.landedAt = s.landed ? place : ''
  s.voyage.outside = s.landed && outside
  s.view = s.voyage.outside ? 'walk' : 'cockpit'
  return frame(s)
}

test('following the bearings solves both mysteries without collecting every clue', () => {
  const s = start('orbit')
  const e = s.evidence
  assert.equal(e.next, '')
  visit(s, 'rocky')
  assert.equal(e.next, 'mast')
  assert.match(text(frame(s, inspect(e.next))), /three short/i)
  assert.equal(e.next, 'resonator')
  const vesperFix = text(frame(s, inspect(e.next)))
  assert.match(vesperFix, /Kit Vale/)
  assert.match(vesperFix, /three short, two long/i)
  assert.match(vesperFix, /Nacre/i)
  assert.ok(e.vesper && !e.nacre && !e.found.fossil)
  assert.equal(e.next, 'lift')
  assert.match(e.hint, /glass seam/)

  visit(s, 'rocky', false)
  visit(s, 'warp')
  assert.equal(e.next, '')
  assert.equal(e.hint, '')
  visit(s, 'moon', false)
  assert.equal(e.next, 'airlock')
  visit(s, 'moon')
  assert.match(text(frame(s, inspect(e.next))), /03:17/)
  assert.equal(e.next, 'quarters')
  assert.match(text(frame(s, inspect(e.next))), /whistle/)
  assert.equal(e.next, 'recorder')
  const replay = frame(s, inspect(e.next))
  assert.match(text(replay), /relay in the rings/)
  assert.ok(replay.some(line => line.speaker === 'Kit · Archive'))
  assert.ok(e.vesper && e.nacre && !e.found.lab)
  assert.equal(e.next, 'lift')
  assert.match(e.hint, /lab/)
  assert.deepEqual(visit(s, 'moon', false), [])
  visit(s, 'rings')
  assert.equal(e.next, '')
  assert.equal(s.mission.targetId, 'site')
})

test('late samples resolve stored traces and the optional readings change what they mean', () => {
  const s = start()
  assert.match(text(frame(s, inspect('resonator'))), /mast or the glass seam/)
  assert.equal(s.evidence.next, 'mast')
  assert.match(text(frame(s, inspect('fossil'))), /last two taps/)
  assert.equal(s.evidence.vesperVia, 'fossil')
  assert.equal(s.evidence.next, 'lift')
  assert.match(text(frame(s, inspect('mast'))), /eleven minutes/)
  assert.equal(s.evidence.vesperVia, 'fossil')
  assert.deepEqual(frame(s, inspect('mast'), inspect('resonator')), [])

  visit(s, 'moon')
  frame(s, inspect('recorder'))
  frame(s, inspect('lab'))
  assert.equal(s.evidence.next, 'airlock')
  assert.match(text(frame(s, inspect('airlock'))), /chip of Vesper/)
  assert.equal(s.evidence.nacreVia, 'lab')
  assert.equal(s.evidence.next, 'lift')
  assert.match(text(frame(s, inspect('quarters'))), /tenth try/)
  assert.equal(s.evidence.nacreVia, 'lab')
  assert.equal(s.evidence.next, 'lift')

  // Saving at the lift preserves the last discovery and its one-time return cue.
  const atLift = restore(s)
  assert.deepEqual(frame(atLift), [])
  const aboard = visit(atLift, 'moon', false)
  assert.equal(aboard.length, 1)
  assert.match(text(aboard), /footsteps.*Kit’s bunk/)
  const resumed = restore(atLift)
  assert.deepEqual(frame(resumed), [])
  visit(resumed, 'moon')
  assert.deepEqual(frame(resumed, inspect('quarters')), [])
  assert.deepEqual(visit(resumed, 'moon', false), [])

  // Free travel can bypass the lift. A later landing is a fresh excursion.
  const skipped = restore(s)
  skipped.mode = 'sandbox'
  visit(skipped, 'rings')
  assert.deepEqual(visit(skipped, 'moon', false), [])
  assert.equal(skipped.evidence.next, 'lift')
})

test('a choice travels with the crew, but never locks them into one interpretation', () => {
  const s = start()
  for (const id of ['fossil', 'resonator', 'mast']) frame(s, inspect(id))
  visit(s, 'moon')
  const chart = text(frame(s, inspect('airlock')))
  assert.match(chart, /03:06.*03:17.*Eleven minutes/)
  assert.equal(s.evidence.next, 'lab')
  const other = restore(s)
  assert.match(text(frame(s, inspect('lab'))), /glass on Vesper/)
  frame(other, inspect('quarters'))
  for (const copy of [s, other]) {
    assert.equal(copy.evidence.next, 'recorder')
    frame(copy, inspect('recorder'))
    assert.equal(copy.evidence.next, 'lift')
  }
  assert.equal(s.evidence.nacreVia, 'lab')
  assert.equal(other.evidence.nacreVia, 'quarters')

  const reverse = start('moon', 'sandbox')
  frame(reverse, inspect('lab'))
  visit(reverse, 'rocky')
  assert.equal(reverse.evidence.next, 'fossil')
  assert.match(text(frame(reverse, inspect('fossil'))), /Nacre lab/)
  assert.equal(reverse.evidence.next, 'resonator')
})

test('boarding after every clue, changing sectors and reloading preserves progress in either order', () => {
  let s = start('moon', 'sandbox')
  const path = ['lab', 'fossil', 'recorder', 'quarters', 'mast', 'airlock', 'resonator']
  for (const [i, id] of path.entries()) {
    const place = vesper.includes(id) ? 'rocky' : 'moon'
    visit(s, place)
    const baseline = restore(s)
    const events = frame(s, inspect(id))
    assert.deepEqual(events, frame(baseline, inspect(id)))
    assert.deepEqual(s, baseline)
    assert.equal(Object.keys(s.evidence.found).length, i + 1)
    const next = s.evidence.next
    const aboard = visit(s, place, false)
    if (i === path.length - 1) assert.match(text(aboard), /back to the resonator/)
    else assert.deepEqual(aboard, [])
    s = restore(s)
    visit(s, 'jovian')
    assert.equal(s.evidence.next, '')
    visit(s, place)
    assert.equal(s.evidence.next, next)
    assert.deepEqual(frame(s, inspect(id)), [])
  }
  assert.ok(s.evidence.vesper && s.evidence.nacre)
  assert.equal(s.evidence.echoAt, '')
})

test('inspections require the right surface and an active excursion', () => {
  for (const patch of [
    { paused: true }, { landed: false }, { voyage: { outside: false } },
    { mission: { result: 'lost' } }, { mission: { result: 'won' } },
    { nav: { jumping: true } }, { approach: { active: true } }
  ]) {
    const s = Object.assign(start(), patch)
    const before = restore(s.evidence)
    assert.deepEqual(frame(s, inspect('mast')), [])
    assert.deepEqual(s.evidence, before)
  }
  const s = start()
  tickEvidence(s, 1 / 60, { actions: inspect('mast') })
  assert.deepEqual(frame(s, null, {}, { type: 'interact', id: 'mast' },
    ...[...nacre, 'lift', 'constructor', '__proto__', 'toString', null, ['mast']].map(inspect)), [])
  assert.deepEqual(s.evidence.found, {})
  assert.equal(frame(s, inspect('mast'), inspect('mast')).length, 1)
  visit(s, 'moon')
  assert.deepEqual(frame(s, ...vesper.map(inspect)), [])
  visit(s, 'atmosphere')
  assert.deepEqual(frame(s, ...vesper.map(inspect), ...nacre.map(inspect)), [])
  assert.deepEqual(s.evidence.found, { mast: true })
})

test('from every saved subset, following the next marker works on re-entry to either world', () => {
  const ids = [...vesper, ...nacre]
  for (let mask = 0; mask < 2 ** ids.length; mask++) {
    const saved = start('rocky', 'sandbox')
    for (const [i, id] of ids.entries()) {
      if (!(mask & (1 << i))) continue
      visit(saved, vesper.includes(id) ? 'rocky' : 'moon')
      frame(saved, inspect(id))
    }
    visit(saved, saved.place, false)
    visit(saved, 'orbit')
    for (const place of ['rocky', 'moon']) {
      const s = restore(saved)
      visit(s, place)
      const e = s.evidence
      for (let n = 0; n < (place === 'rocky' ? 2 : 3) && e.next !== 'lift'; n++) {
        assert.ok(!e.found[e.next])
        frame(s, inspect(e.next))
      }
      assert.equal(e.next, 'lift')
      assert.ok(place === 'rocky' ? e.vesper : e.nacre)
    }
  }
})

function* routes(ids) {
  if (!ids.length) yield []
  for (const id of ids) {
    for (const tail of routes(ids.filter(other => other !== id))) yield [id, ...tail]
  }
}

test('all 5,040 discovery orders leave a usable bearing, two fixes and one return cue', () => {
  let count = 0
  for (const path of routes([...vesper, ...nacre])) {
    const s = start('rocky', 'sandbox')
    const e = s.evidence
    let fixes = 0, trials = 0, imitations = 0
    for (const id of path) {
      const rocky = vesper.includes(id)
      s.place = s.voyage.landedAt = rocky ? 'rocky' : 'moon'
      const events = frame(s, inspect(id))
      assert.ok(events.length >= 1 && events.length <= 2)
      for (const line of events) {
        assert.ok(line.type === 'log' && line.speaker && line.text.length <= 115, line.text)
        if (line.tone === 'good') fixes++
        if (line.text.includes('glass waits')) trials++
        if (line.text.includes('tenth try')) imitations++
      }
      const f = e.found
      assert.equal(f[id], true)
      assert.equal(e.vesper, !!(f.resonator && (f.mast || f.fossil)))
      assert.equal(e.nacre, !!(f.recorder && f.airlock && (f.lab || f.quarters)))
      if (rocky ? e.vesper : e.nacre) assert.equal(e.next, 'lift')
      else assert.ok((rocky ? vesper : nacre).includes(e.next) && !f[e.next])
    }
    assert.equal(fixes, 2)
    assert.equal(trials, 1)
    assert.equal(imitations, 1)
    assert.equal(e.echoAt, path.at(-1))
    assert.equal(visit(s, s.place, false).length, 1)
    assert.deepEqual(frame(s), [])
    count++
  }
  assert.equal(count, 5040)
})
