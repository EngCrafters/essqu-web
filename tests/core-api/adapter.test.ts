import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { EVENT_DRAWINGS, drawingFor, organiserFor, splitDescription, toEventView, toHomeEvent } from '@/lib/core-api/adapter'
import { parseEvent } from '@/lib/core-api/schemas'
import type { CoreEvent } from '@/lib/core-api/types'
import { IDS, coreEvent } from '../support/core'

const event = (overrides: Record<string, unknown> = {}): CoreEvent => {
  const parsed = parseEvent(coreEvent(overrides))
  if (!parsed.ok) throw new Error('fixture does not parse')
  return parsed.value
}

describe('description', () => {
  it('uses a short first paragraph as the summary without repeating it below', () => {
    assert.deepEqual(splitDescription('Short opening.\nMore detail.'), { summary: 'Short opening.', rest: 'More detail.' })
    assert.deepEqual(splitDescription('Only this.'), { summary: 'Only this.', rest: '' })
    assert.deepEqual(splitDescription('Opening.\r\n\r\nSecond.\r\n\r\n1. One\r\n2. Two'), {
      summary: 'Opening.',
      rest: 'Second.\r\n\r\n1. One\r\n2. Two',
    })
  })

  it('shortens a long opening for the summary and keeps it whole below', () => {
    const long = 'word '.repeat(120).trim()
    const { summary, rest } = splitDescription(`${long}\nSecond.`)
    assert.ok(summary.length <= 281 && summary.endsWith('…'))
    assert.equal(rest, `${long}\nSecond.`)
  })

  it('keeps a description that opens with a heading or a list whole, and sums it up', () => {
    const text = 'About the competition:\n- Teams of three\n- Any robot\nBring your own tools.'
    assert.deepEqual(splitDescription(text), { summary: 'Bring your own tools.', rest: text })
    const list = '1. Register\n2. Build'
    assert.equal(splitDescription(list).rest, list)
    assert.ok(splitDescription(list).summary.length > 0)
  })
})

describe('drawingFor', () => {
  it('is stable per event and always one of the site’s drawings', () => {
    assert.equal(drawingFor(IDS.open), drawingFor(IDS.open))
    for (const id of Object.values(IDS)) assert.ok(EVENT_DRAWINGS.includes(drawingFor(id)))
    // Different events don't all share one drawing.
    assert.ok(new Set(Object.values(IDS).map(drawingFor)).size > 1)
  })
})

describe('organiserFor', () => {
  it('names the committee as Core’s database does, in both languages (Core ADR 0054)', () => {
    assert.deepEqual(organiserFor('Support and Assistance Committee', 'لجنة الدعم والاسناد'), {
      organizerName: { en: 'Support and Assistance Committee', ar: 'لجنة الدعم والاسناد' },
    })
  })

  it('keeps no list of its own: without an Arabic name, Core’s English name reads in both', () => {
    for (const ar of [null, undefined, ''])
      assert.deepEqual(organiserFor('Media Committee', ar), { organizerName: { en: 'Media Committee', ar: 'Media Committee' } })
    assert.deepEqual(organiserFor(''), {})
  })
})

describe('toEventView', () => {
  it('maps the contract and invents nothing Core did not send', () => {
    const view = toEventView(event({ availability: 'waitlist', location: null, committeeName: 'Forum Committee' }))
    assert.equal(view.slug, IDS.open)
    assert.equal(view.sample, false)
    assert.deepEqual(view.title, { en: 'Synthetic Workshop', ar: 'Synthetic Workshop' })
    assert.equal(view.start, '2030-03-10T12:00:00.000Z')
    assert.equal(view.registration, 'waitlist')
    assert.equal(view.location, null)
    assert.deepEqual(view.summary.en, 'A short first paragraph.')
    assert.deepEqual(view.description?.en, { text: 'A second paragraph with details.', language: 'en' })
    assert.deepEqual(view.about, [])
    assert.deepEqual(view.organizerName?.en, 'Forum Committee')
    for (const absent of ['type', 'end', 'capacity', 'registered', 'waitlist', 'attended', 'image', 'activity', 'featured'] as const) {
      assert.equal(view[absent], undefined, absent)
    }
    assert.deepEqual(view.disciplines, [])
    assert.deepEqual(view.schedule, [])
  })
})

describe('toHomeEvent', () => {
  it('gives the homepage the summary and Core’s availability', () => {
    const home = toHomeEvent(event({ availability: 'closed' }))
    assert.equal(home.id, IDS.open)
    assert.equal(home.sample, false)
    assert.equal(home.registration, 'closed')
    assert.equal(home.description.en, 'A short first paragraph.')
    assert.equal(home.type, undefined)
    assert.equal(home.end, undefined)
  })

  it('names the organising committee as Core sends it, Arabic included (Core ADR 0054)', () => {
    assert.deepEqual(toHomeEvent(event({ committeeName: 'Media Committee', committeeNameAr: 'اللجنة الإعلامية' })).organiser, {
      en: 'Media Committee',
      ar: 'اللجنة الإعلامية',
    })
    // An older Core, or a committee without an Arabic name: Core's English name, never a guess.
    assert.deepEqual(toHomeEvent(event({ committeeName: 'Evening Committee' })).organiser, { en: 'Evening Committee', ar: 'Evening Committee' })
    // A malformed Arabic name reads as none.
    assert.deepEqual(toHomeEvent(event({ committeeName: 'Evening Committee', committeeNameAr: 7 })).organiser, {
      en: 'Evening Committee',
      ar: 'Evening Committee',
    })
    assert.equal('organiser' in toHomeEvent(event({ committeeName: '' })), false)
  })
})
