import type { DrawingId } from '@/components/ui/drawings'
import type { HomeEvent } from '@/content/events'
import type { EventView, Written } from '@/content/platform/events'
import { COMMITTEES } from '@/content/structure'
import type { Localized } from '@/lib/i18n'
import { imageSrcSet, STORED_LONGEST } from './images'
import type { CoreEvent } from './types'
import { parseDescription, plainDescription, shownText } from '@/lib/event-description'

/*
 * Core API DTO → the site's own view models. Presentation only: it takes the summary off a
 * description, picks a decorative drawing and recognises a committee the site already names. It invents no
 * facts: no type, end time, capacity, programme, discipline or photograph that Core didn't send
 * (an end time comes only from Core's `endsAt`, Core ADR 0051).
 */

/** Text Core has in one language only (a place, a committee's name): it reads the same in both. */
const both = (value: string): Localized => ({ en: value, ar: value })

/**
 * An event's title in both languages (Core ADR 0050): each language's own text,
 * otherwise the other language's, otherwise the display text an older Core sends alone.
 */
function inBoth(en: string | null | undefined, ar: string | null | undefined, display: string): Localized {
  return { en: en ?? ar ?? display, ar: ar ?? en ?? display }
}

/**
 * The description for each page language (Core ADR 0050, 0053): that language's own text, otherwise
 * the other one's, each split on its own into the summary and what follows it.
 */
function describe(event: CoreEvent): { summary: Localized; description: Record<'en' | 'ar', Written | null> } {
  const texts = {
    // An older Core sends the display text alone.
    en: event.descriptionEn ?? (event.descriptionAr ? null : event.description),
    ar: event.descriptionAr,
  }
  const forPage = (language: 'en' | 'ar') => {
    const shown = shownText(texts, language)
    if (!shown) return { summary: '', rest: null }
    const { summary, rest } = splitDescription(shown.text, shown.language)
    return { summary, rest: rest ? { text: rest, language: shown.language } : null }
  }
  const en = forPage('en')
  const ar = forPage('ar')
  return { summary: { en: en.summary, ar: ar.summary }, description: { en: en.rest, ar: ar.rest } }
}

const titleOf = (event: CoreEvent) => inBoth(event.titleEn, event.titleAr, event.title)

/** Longest summary shown whole under a title or on a card; longer openings are shortened. */
const SUMMARY_MAX = 280

function shorten(text: string, max: number) {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–—-]+$/, '')}…`
}

/**
 * The summary is the description's first line when it is a short sentence; "About this event" then
 * holds the rest, as it was typed, so nothing is said twice. A long first line, one with a link or a
 * description that opens with a heading or a list is summed up, and kept whole below.
 */
export function splitDescription(description: string, language: 'en' | 'ar' = 'en'): { summary: string; rest: string } {
  const { blocks } = parseDescription(description, language)
  const paragraph = blocks.find((block) => block.kind === 'paragraph')
  if (!paragraph) return { summary: shorten(plainDescription(description).replace(/\s+/g, ' ').trim(), SUMMARY_MAX), rest: description.trim() }
  const pieces = paragraph.lines[0]!.runs.flatMap((run) => run.pieces)
  const first = pieces.map((piece) => piece.text).join('')
  if (paragraph !== blocks[0] || first.length > SUMMARY_MAX || pieces.some((piece) => piece.href))
    return { summary: shorten(first, SUMMARY_MAX), rest: description.trim() }
  return { summary: first, rest: description.trim().replace(/^.*(?:\r\n?|\n|$)/, '').trim() }
}

/** The event-sheet drawings, in a fixed order. An event keeps the same one on every page. */
export const EVENT_DRAWINGS: readonly DrawingId[] = [
  'robotics-workshop',
  'careers-panel',
  'site-visit',
  'truss',
  'sensor-node',
  'shelter',
  'water-bench',
  'rover',
]

/** A stable decorative fallback for events without a cover image. */
export function drawingFor(id: string): DrawingId {
  // FNV-1a with a final avalanche, so ids that differ in a few characters still spread out.
  let hash = 2166136261
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  hash ^= hash >>> 16
  hash = Math.imul(hash, 0x85ebca6b)
  hash ^= hash >>> 13
  return EVENT_DRAWINGS[(hash >>> 0) % EVENT_DRAWINGS.length]!
}

const normalise = (s: string) => s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()

/**
 * The organising committee: when Core's name is exactly one the site already lists (in English or
 * Arabic), that committee's id, so the page shows its bilingual name and links to the structure.
 * Otherwise Core's name as written. No fuzzy matching: a near miss would name the wrong committee.
 */
export function organiserFor(committeeName: string): { organizer?: string; organizerName?: Localized } {
  if (!committeeName) return {}
  const key = normalise(committeeName)
  const known = COMMITTEES.find((c) => normalise(c.name.en) === key || normalise(c.name.ar) === key)
  return known ? { organizer: known.id } : { organizerName: both(committeeName) }
}

/** An event's registration state, and how people register; an older Core says only whether it is open here. */
function registrationOf(event: CoreEvent): Pick<EventView, 'registration' | 'registerBy'> {
  if (!event.registration) return { registration: event.availability }
  const { state, ...registerBy } = event.registration
  return { registration: state, registerBy }
}

/** /events and /events/[slug]. */
export function toEventView(event: CoreEvent): EventView {
  const { summary, description } = describe(event)
  const title = titleOf(event)
  return {
    slug: event.id,
    sample: false,
    title,
    start: event.eventDate,
    ...(event.endsAt ? { end: event.endsAt } : {}),
    location: event.location ? both(event.location) : null,
    summary,
    about: [],
    description,
    disciplines: [],
    ...organiserFor(event.committeeName),
    ...registrationOf(event),
    schedule: [],
    drawing: drawingFor(event.id),
    phoneRequired: event.phoneRequired ?? false,
    ...(event.registrationForm ? { registrationForm: event.registrationForm } : {}),
    ...(event.coverImageUrl
      ? {
          image: coverImage(event.id, event.coverImageUrl, title),
        }
      : {}),
  }
}

/**
 * An event's cover through this site's proxy. A cover from Core's image pipeline (a WebP version)
 * has a card and a thumbnail beside it, offered by width; an older cover is resized by Next.
 */
function coverImage(eventId: string, coverImageUrl: string, alt: Localized) {
  const query = coverImageUrl.includes('?') ? coverImageUrl.slice(coverImageUrl.indexOf('?')) : ''
  const src = `/media/events/${eventId}${query}`
  const version = new URLSearchParams(query).get('v') ?? ''
  return version.endsWith('.webp') ? { src, alt, srcSet: imageSrcSet(src, STORED_LONGEST.event) } : { src, alt }
}

/** The committee's name as shown: the site's bilingual name for one it lists, otherwise Core's. */
export function organiserName(committeeName: string): Localized | undefined {
  const { organizer, organizerName } = organiserFor(committeeName)
  return organizer ? COMMITTEES.find((c) => c.id === organizer)?.name : organizerName
}

/** The homepage's events section. */
export function toHomeEvent(event: CoreEvent): HomeEvent {
  const organiser = organiserName(event.committeeName)
  const title = titleOf(event)
  return {
    id: event.id,
    sample: false,
    title,
    start: event.eventDate,
    ...(event.endsAt ? { end: event.endsAt } : {}),
    location: event.location ? both(event.location) : null,
    description: describe(event).summary,
    registration: registrationOf(event).registration,
    drawing: drawingFor(event.id),
    ...(event.coverImageUrl
      ? {
          image: coverImage(event.id, event.coverImageUrl, title),
        }
      : {}),
    ...(organiser ? { organiser } : {}),
  }
}
