import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { toEventView, toHomeEvent } from '@/lib/core-api/adapter'
import { registrationTitle, toRegistrations } from '@/lib/core-api/member-profile'
import { parseEvent } from '@/lib/core-api/schemas'
import type { CoreEvent } from '@/lib/core-api/types'
import { coreEvent } from '../support/core'

// Core ADR 0050: an event's title and description in English, Arabic or both, each language falling
// back to the other, and an older Core (display text only) reading as before.
const event = (overrides: Record<string, unknown> = {}): CoreEvent => {
  const parsed = parseEvent(coreEvent(overrides))
  if (!parsed.ok) throw new Error('fixture does not parse')
  return parsed.value
}

const BILINGUAL = {
  title: 'Robotics Night',
  titleEn: 'Robotics Night',
  titleAr: 'ليلة الروبوتات',
  description: 'Build a robot.\nTeams of three.\nBring a laptop.',
  descriptionEn: 'Build a robot.\nTeams of three.\nBring a laptop.',
  descriptionAr: 'ابنِ روبوتًا.\nفرق من ثلاثة.',
}

describe('bilingual events: parsing', () => {
  it('keeps each language text Core sends', () => {
    const e = event(BILINGUAL)
    assert.equal(e.titleEn, 'Robotics Night')
    assert.equal(e.titleAr, 'ليلة الروبوتات')
    assert.equal(e.descriptionAr, 'ابنِ روبوتًا.\nفرق من ثلاثة.')
  })

  it('drops a malformed or blank language text without dropping the event', () => {
    const e = event({ titleAr: 42, titleEn: '   ', descriptionAr: null })
    assert.equal(e.title, 'Synthetic Workshop')
    assert.equal(e.titleAr, null)
    assert.equal(e.titleEn, null)
    assert.equal(e.descriptionAr, null)
  })

  it('reads an event from an older Core, without language fields, as before', () => {
    const view = toEventView(event())
    assert.deepEqual(view.title, { en: 'Synthetic Workshop', ar: 'Synthetic Workshop' })
    assert.deepEqual(view.summary, { en: 'A short first paragraph.', ar: 'A short first paragraph.' })
  })
})

describe('bilingual events: pages', () => {
  it('shows each language its own title, summary and paragraphs', () => {
    const view = toEventView(event(BILINGUAL))
    assert.deepEqual(view.title, { en: 'Robotics Night', ar: 'ليلة الروبوتات' })
    assert.deepEqual(view.summary, { en: 'Build a robot.', ar: 'ابنِ روبوتًا.' })
    // Each language keeps its own lines; they are not paired up.
    assert.deepEqual(view.description, {
      en: { text: 'Teams of three.\nBring a laptop.', language: 'en' },
      ar: { text: 'فرق من ثلاثة.', language: 'ar' },
    })
    assert.deepEqual(view.image, undefined)
  })

  it('falls back to Arabic on the English site for an Arabic-only event', () => {
    const view = toEventView(
      event({ title: 'ورشة', titleEn: null, titleAr: 'ورشة', description: 'نص.', descriptionEn: null, descriptionAr: 'نص.' }),
    )
    assert.deepEqual(view.title, { en: 'ورشة', ar: 'ورشة' })
    assert.deepEqual(view.summary, { en: 'نص.', ar: 'نص.' })
  })

  it('says which language the text shown is written in, whichever field it was saved in', () => {
    const arabicOnly = toEventView(event({ ...BILINGUAL, descriptionEn: null }))
    assert.deepEqual(arabicOnly.description?.en, { text: 'فرق من ثلاثة.', language: 'ar' })
    const englishOnly = toEventView(event({ ...BILINGUAL, descriptionAr: '  ' }))
    assert.deepEqual(englishOnly.description?.ar, { text: 'Teams of three.\nBring a laptop.', language: 'en' })
    // Arabic text saved in the English field, as several events have it.
    const misplaced = toEventView(event({ description: 'نص.\nتفاصيل.', descriptionEn: 'نص.\nتفاصيل.', descriptionAr: null }))
    assert.deepEqual(misplaced.description?.en, { text: 'تفاصيل.', language: 'ar' })
    assert.deepEqual(misplaced.description?.ar, { text: 'تفاصيل.', language: 'ar' })
  })

  it('falls back to English on the Arabic site for an English-only event', () => {
    const home = toHomeEvent(event({ titleEn: 'Talk', titleAr: null, title: 'Talk', descriptionEn: 'About it.', description: 'About it.' }))
    assert.deepEqual(home.title, { en: 'Talk', ar: 'Talk' })
    assert.deepEqual(home.description, { en: 'About it.', ar: 'About it.' })
  })

  it('gives the cover image the title in both languages', () => {
    const view = toEventView(event({ ...BILINGUAL, coverImageUrl: '/v1/events/' + coreEvent().id + '/image' }))
    assert.deepEqual(view.image?.alt, { en: 'Robotics Night', ar: 'ليلة الروبوتات' })
  })
})

describe('bilingual events: the member profile', () => {
  const row = (extra: Record<string, unknown>) => ({
    eventId: coreEvent().id,
    title: 'Robotics Night',
    eventDate: '2026-09-28T14:00:00.000Z',
    location: null,
    status: 'confirmed',
    attended: true,
    checkedInAt: null,
    registeredAt: null,
    ...extra,
  })

  it('names a registered event in the page language, falling back to the other', () => {
    const [both, arabicOnly, older] = toRegistrations({
      registrations: [
        row({ titleEn: 'Robotics Night', titleAr: 'ليلة الروبوتات' }),
        row({ title: 'ورشة', titleEn: null, titleAr: 'ورشة' }),
        row({}),
      ],
    })!
    assert.equal(registrationTitle(both, 'ar'), 'ليلة الروبوتات')
    assert.equal(registrationTitle(both, 'en'), 'Robotics Night')
    assert.equal(registrationTitle(arabicOnly, 'en'), 'ورشة')
    assert.equal(registrationTitle(older, 'ar'), 'Robotics Night')
  })

  it('ignores a malformed language title', () => {
    const [r] = toRegistrations({ registrations: [row({ titleAr: 7 })] })!
    assert.equal(r.titleAr, null)
    assert.equal(registrationTitle(r, 'ar'), 'Robotics Night')
  })
})
