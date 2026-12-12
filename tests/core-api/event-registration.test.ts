import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { toEventView, toHomeEvent } from '@/lib/core-api/adapter'
import { isRegistrationEmail, isRegistrationUrl, mailtoHref, registrationSite } from '@/lib/core-api/event-registration'
import { parseEvent } from '@/lib/core-api/schemas'
import { coreEvent } from '../support/core'

// How an event registers people (Core ADR 0053): this site, another platform, email, or not at all.

const FORM = 'https://forms.gle/Synthetic123'
const registration = (over: Record<string, unknown> = {}) => ({
  method: 'external',
  state: 'open',
  opensAt: null,
  closesAt: '2030-03-01T12:00:00.000Z',
  url: FORM,
  email: null,
  ...over,
})
const view = (over?: Record<string, unknown>, event: Record<string, unknown> = {}) => {
  const parsed = parseEvent(coreEvent({ availability: 'closed', ...event, ...(over ? { registration: over } : {}) }))
  assert.ok(parsed.ok)
  return toEventView(parsed.value)
}

describe('registration links', () => {
  it('follows ordinary web addresses only', () => {
    for (const url of [FORM, 'http://example.com', 'https://docs.google.com/forms/d/e/abc/viewform?usp=sf_link&x=1#top', 'https://example.co.uk:8443/a'])
      assert.equal(isRegistrationUrl(url), true, url)
    for (const url of [
      'javascript:alert(1)',
      'data:text/html,hello',
      'ftp://example.com/a',
      'mailto:a@example.com',
      '//example.com/a',
      '/events',
      'https://user:secret@example.com/',
      'https://example.com@evil.test/',
      'https://localhost/form',
      'https://127.0.0.1/form',
      'https://[::1]/form',
      'https://example.com/a b',
      'https://example.com/"onclick="x',
      'https://example.com/\nX',
      'https:\\\\example.com',
      `https://example.com/${'a'.repeat(2000)}`,
      '',
      null,
      5,
    ])
      assert.equal(isRegistrationUrl(url), false, String(url))
  })

  it('names the platform a link leads to, otherwise its address', () => {
    assert.equal(registrationSite(FORM), 'Google Forms')
    assert.equal(registrationSite('https://docs.google.com/forms/d/e/abc/viewform'), 'Google Forms')
    assert.equal(registrationSite('https://docs.google.com/document/d/abc'), 'docs.google.com')
    assert.equal(registrationSite('https://forms.office.com/r/abc'), 'Microsoft Forms')
    assert.equal(registrationSite('https://www.example.com/register'), 'example.com')
    // Looks like a platform, isn't one.
    assert.equal(registrationSite('https://forms.gle.evil.test/x'), 'forms.gle.evil.test')
    assert.equal(registrationSite('https://notypeform.com/x'), 'notypeform.com')
  })
})

describe('registration by email', () => {
  it('takes an address, and nothing that could add to the message', () => {
    for (const email of ['events@example.com', "o'neil+events@mail.example.com"]) assert.equal(isRegistrationEmail(email), true, email)
    for (const email of ['events@example', 'a b@example.com', 'a@example.com?cc=b@example.com', 'a@example.com,b@example.com', 'a@example.com\nBcc: b', '.a@example.com', null])
      assert.equal(isRegistrationEmail(email), false, String(email))
  })

  it('opens a message with the event’s title as its subject, in any language', () => {
    assert.equal(mailtoHref('events@example.com', 'Registration: Sumo & Co?'), 'mailto:events@example.com?subject=Registration%3A%20Sumo%20%26%20Co%3F')
    const href = mailtoHref('a+b@example.com', 'التسجيل: سومو روبوت')
    assert.ok(href.startsWith('mailto:a%2Bb@example.com?subject='))
    assert.equal(decodeURIComponent(href.split('subject=')[1]!), 'التسجيل: سومو روبوت')
  })
})

describe('an event’s registration from Core', () => {
  it('shows each method as it is', () => {
    const external = view(registration())
    assert.equal(external.registration, 'open')
    assert.deepEqual(external.registerBy, { method: 'external', opensAt: null, closesAt: '2030-03-01T12:00:00.000Z', url: FORM, email: null })
    const email = view(registration({ method: 'email', url: null, email: 'events@example.com' }))
    assert.equal(email.registerBy?.email, 'events@example.com')
    const none = view(registration({ method: 'none', state: 'none', url: null, closesAt: null }))
    assert.equal(none.registration, 'none')
    assert.equal(none.registerBy?.method, 'none')
    for (const state of ['open', 'waitlist', 'full', 'not_open', 'closed'])
      assert.equal(view(registration({ method: 'internal', state, url: null })).registration, state)
  })

  it('keeps reading an older Core, which says only whether registration is open', () => {
    const older = view(undefined, { availability: 'waitlist' })
    assert.equal(older.registration, 'waitlist')
    assert.equal(older.registerBy, undefined)
  })

  it('never carries a link or address that isn’t open or isn’t safe', () => {
    const closed = view(registration({ state: 'closed' }))
    assert.equal(closed.registration, 'closed')
    assert.equal(closed.registerBy?.url, null)
    assert.equal(view(registration({ method: 'email' })).registerBy, undefined)
    // The event itself still shows, with what `availability` says: nothing registers through it here.
    for (const bad of [
      registration({ url: 'javascript:alert(1)' }),
      registration({ method: 'fax' }),
      registration({ state: 'soon' }),
      registration({ method: 'none', state: 'open' }),
      registration({ method: 'external', state: 'none' }),
    ]) {
      const event = view(bad)
      assert.equal(event.registerBy, undefined)
      assert.equal(event.registration, 'closed')
    }
  })

  it('gives the homepage the same state', () => {
    const parsed = parseEvent(coreEvent({ availability: 'closed', registration: registration() }))
    assert.ok(parsed.ok)
    assert.equal(toHomeEvent(parsed.value).registration, 'open')
  })
})
