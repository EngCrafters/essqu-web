import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { toEventView, toHomeEvent } from '@/lib/core-api/adapter'
import { parseEvent } from '@/lib/core-api/schemas'
import { isPast } from '@/components/platform/registration'
import { coreEvent } from '../support/core'

// Core ADR 0051: an event's optional end time. It shapes the time range and when an event counts as
// past; a malformed end is dropped without dropping the event.
const parsed = (overrides: Record<string, unknown>) => {
  const p = parseEvent(coreEvent(overrides))
  if (!p.ok) throw new Error('fixture does not parse')
  return p.value
}

describe('event end time', () => {
  it('keeps an end after the start and gives it to every view', () => {
    const e = parsed({ eventDate: '2030-03-10T12:00:00.000Z', endsAt: '2030-03-10T14:30:00.000Z' })
    assert.equal(e.endsAt, '2030-03-10T14:30:00.000Z')
    assert.equal(toEventView(e).end, '2030-03-10T14:30:00.000Z')
    assert.equal(toHomeEvent(e).end, '2030-03-10T14:30:00.000Z')
  })

  it('drops an end that is missing, malformed or not after the start, keeping the event', () => {
    for (const endsAt of [undefined, null, 'tomorrow', 42, '2030-03-10T12:00:00.000Z', '2030-03-09T12:00:00.000Z']) {
      const e = parsed({ eventDate: '2030-03-10T12:00:00.000Z', endsAt })
      assert.equal(e.endsAt, null)
      assert.equal('end' in toEventView(e), false)
    }
  })

  it('counts an event that has started but not ended as not past yet', () => {
    const view = toEventView(parsed({ eventDate: '2030-03-10T12:00:00.000Z', endsAt: '2030-03-10T16:00:00.000Z' }))
    assert.equal(isPast(view, '2030-03-10T13:00:00.000Z'), false)
    assert.equal(isPast(view, '2030-03-10T16:30:00.000Z'), true)
  })
})
