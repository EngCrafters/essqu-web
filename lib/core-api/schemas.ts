import { isRegistrationEmail, isRegistrationUrl } from './event-registration'
import type {
  CoreAvailability,
  CoreConflictReason,
  CoreEvent,
  CoreEventList,
  CoreEventRegistration,
  CoreProblem,
  CoreProblemCode,
  CoreRegistrationMethod,
  CoreRegistrationState,
  CoreRegistrationStatus,
} from './types'

/*
 * Runtime validation of Core's JSON at the HTTP boundary. A response that isn't the v1 shape
 * becomes a controlled `invalid-response`, never a crash or a half-rendered card. Hand-written
 * on purpose: the contract is seven fields, so a schema library would cost more than it saves.
 */

export type Parsed<T> = { ok: true; value: T } | { ok: false }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const AVAILABILITY: readonly CoreAvailability[] = ['open', 'waitlist', 'closed']
const PROBLEM_CODES: readonly CoreProblemCode[] = [
  'bad-request',
  'unsupported-media-type',
  'payload-too-large',
  'invalid-fields',
  'unauthorized',
  'forbidden',
  'not-found',
  'conflict',
  'rate-limited',
  'service-unavailable',
]
const CONFLICT_REASONS: readonly CoreConflictReason[] = [
  'already-registered',
  'already-waitlisted',
  'event-full',
  'registration-closed',
  'registration-available',
  'form-required',
]

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Core event ids are UUIDs; anything else is answered as not found without asking Core. */
export const isEventId = (value: string) => UUID.test(value)

/** ISO 8601 date-time with an explicit offset (`Z` or `±hh:mm`), as the contract specifies. */
const isDateTime = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v))

/** An optional language text (Core ADR 0050): kept when it is a non-blank string, otherwise dropped. */
const languageText = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)

const METHODS: readonly CoreRegistrationMethod[] = ['internal', 'external', 'email', 'none']
const STATES: readonly CoreRegistrationState[] = ['open', 'waitlist', 'full', 'not_open', 'closed', 'none']

/**
 * How an event takes registrations (Core ADR 0053). One this site can't follow safely (an unknown
 * method, or an open registration without a link or address it may use) is dropped, not fatal: the
 * event then shows what `availability` says, and no unsafe link is ever rendered.
 */
function parseEventRegistration(input: unknown): CoreEventRegistration | undefined {
  if (!isRecord(input)) return undefined
  const method = METHODS.find((m) => m === input.method)
  const state = STATES.find((s) => s === input.state)
  if (!method || !state || (method === 'none') !== (state === 'none')) return undefined
  const open = state === 'open'
  const url = open && method === 'external' && isRegistrationUrl(input.url) ? input.url : null
  const email = open && method === 'email' && isRegistrationEmail(input.email) ? input.email : null
  if (open && ((method === 'external' && !url) || (method === 'email' && !email))) return undefined
  return {
    method,
    state,
    opensAt: isDateTime(input.opensAt) ? input.opensAt : null,
    closesAt: isDateTime(input.closesAt) ? input.closesAt : null,
    url,
    email,
  }
}

export function parseEvent(input: unknown): Parsed<CoreEvent> {
  if (!isRecord(input)) return { ok: false }
  const { id, title, description, eventDate, location, committeeName, availability } = input
  if (typeof id !== 'string' || !isEventId(id)) return { ok: false }
  if (typeof title !== 'string' || title.trim() === '') return { ok: false }
  if (typeof description !== 'string') return { ok: false }
  if (!isDateTime(eventDate)) return { ok: false }
  if (location !== null && typeof location !== 'string') return { ok: false }
  if (typeof committeeName !== 'string') return { ok: false }
  if (typeof availability !== 'string' || !AVAILABILITY.includes(availability as CoreAvailability)) return { ok: false }
  if (input.phoneRequired !== undefined && typeof input.phoneRequired !== 'boolean') return { ok: false }
  // Core ADR 0046. A malformed form reference is dropped, not fatal: the event still registers.
  const form = input.registrationForm
  const registrationForm =
    typeof form === 'object' && form !== null && typeof (form as Record<string, unknown>).id === 'string' && UUID.test((form as { id: string }).id)
      ? { id: (form as { id: string }).id.toLowerCase(), custom: (form as Record<string, unknown>).custom === true }
      : undefined
  const registration = parseEventRegistration(input.registration)
  if (
    input.coverImageUrl !== undefined &&
    input.coverImageUrl !== null &&
    // A WebP cover comes from Core's image pipeline (Core ADR 0044); JPEG and PNG covers came before.
    (typeof input.coverImageUrl !== 'string' || !new RegExp(`^/v1/events/${id}/image(?:\\?v=[a-f0-9-]{36}\\.(?:jpg|png|webp))?$`, 'i').test(input.coverImageUrl))
  )
    return { ok: false }
  return {
    ok: true,
    value: {
      id: id.toLowerCase(),
      title: title.trim(),
      description,
      eventDate,
      location: location?.trim() ? location.trim() : null,
      committeeName: committeeName.trim(),
      // Core ADR 0054; a malformed or missing Arabic name reads as none.
      committeeNameAr: languageText(input.committeeNameAr)?.trim() ?? null,
      availability: availability as CoreAvailability,
      ...(input.phoneRequired !== undefined ? { phoneRequired: input.phoneRequired as boolean } : {}),
      // A malformed language text is dropped, not fatal: the display text is still there.
      // An end that isn't a date after the start is dropped, not fatal (Core ADR 0051).
      endsAt: isDateTime(input.endsAt) && Date.parse(input.endsAt) > Date.parse(eventDate) ? input.endsAt : null,
      titleEn: languageText(input.titleEn)?.trim() ?? null,
      titleAr: languageText(input.titleAr)?.trim() ?? null,
      descriptionEn: languageText(input.descriptionEn),
      descriptionAr: languageText(input.descriptionAr),
      ...(input.coverImageUrl !== undefined ? { coverImageUrl: input.coverImageUrl as string | null } : {}),
      ...(registrationForm ? { registrationForm } : {}),
      ...(registration ? { registration } : {}),
    },
  }
}

/**
 * GET /events. A malformed envelope fails the whole page; a single malformed event is dropped
 * and counted, so one bad record can't take the timeline down with it.
 */
export function parseEventList(input: unknown): Parsed<CoreEventList & { dropped: number }> {
  if (!isRecord(input) || !Array.isArray(input.data) || !isRecord(input.meta)) return { ok: false }
  const cursor = input.meta.nextCursor
  if (cursor !== null && (typeof cursor !== 'string' || cursor === '')) return { ok: false }
  const data: CoreEvent[] = []
  let dropped = 0
  for (const item of input.data) {
    const parsed = parseEvent(item)
    if (parsed.ok) data.push(parsed.value)
    else dropped++
  }
  return { ok: true, value: { data, meta: { nextCursor: cursor }, dropped } }
}

/** GET /events/{eventId}: `{ data: Event }`. */
export function parseEventDetail(input: unknown): Parsed<CoreEvent> {
  return isRecord(input) ? parseEvent(input.data) : { ok: false }
}

/** An `application/problem+json` body, or nothing usable. */
export function parseProblem(input: unknown): CoreProblem | null {
  if (!isRecord(input) || typeof input.code !== 'string' || !PROBLEM_CODES.includes(input.code as CoreProblemCode)) return null
  const errors = Array.isArray(input.errors)
    ? input.errors.filter((e): e is { field: string; code: string } => isRecord(e) && typeof e.field === 'string' && typeof e.code === 'string')
    : undefined
  // A reason means something only on a conflict, and only from the published vocabulary.
  const reason =
    input.code === 'conflict' && typeof input.reason === 'string' && CONFLICT_REASONS.includes(input.reason as CoreConflictReason)
      ? (input.reason as CoreConflictReason)
      : undefined
  return {
    status: typeof input.status === 'number' ? input.status : 0,
    code: input.code as CoreProblemCode,
    requestId: typeof input.requestId === 'string' ? input.requestId : '',
    ...(reason ? { reason } : {}),
    ...(errors?.length ? { errors } : {}),
  }
}

/** 201 `{ data: { status } }`. Anything else is never reported to a visitor as success. */
export function parseRegistrationStatus(input: unknown): CoreRegistrationStatus | null {
  if (!isRecord(input) || !isRecord(input.data)) return null
  const status = input.data.status
  return status === 'confirmed' || status === 'waitlisted' ? status : null
}
