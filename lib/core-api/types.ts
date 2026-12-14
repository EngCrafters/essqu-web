/**
 * The Core Public API v1 contract, as the landing consumes it. Source of truth: the Core
 * repository's `docs/api/openapi.v1.yaml` (engsoc-platform). Within v1 Core promises that no field
 * is removed, no type changes and no error code changes meaning; anything else is a /v2.
 *
 * These are wire shapes only. Components never see them: `adapter.ts` turns them into the site's
 * own view model.
 */

/**
 * Registration on this site only (`closed` for an event that registers elsewhere, Core ADR 0053).
 * Derived by Core from status, capacity and the waitlist. Never inferred on the landing.
 */
export type CoreAvailability = 'open' | 'waitlist' | 'closed'

/** Core ADR 0053: how people register for an event. `internal` is a form on this site. */
export type CoreRegistrationMethod = 'internal' | 'external' | 'email' | 'none'
/** Derived by Core from the method, the registration dates and status, and the event. */
export type CoreRegistrationState = 'open' | 'waitlist' | 'full' | 'not_open' | 'closed' | 'none'

export interface CoreEventRegistration {
  method: CoreRegistrationMethod
  state: CoreRegistrationState
  opensAt: string | null
  /** Never after the event starts. */
  closesAt: string | null
  /** The link or the address, only while registration is open. */
  url: string | null
  email: string | null
}

/** `components/schemas/Event`. */
export interface CoreEvent {
  /** UUID. */
  id: string
  /** The display title: the English one when there is one, otherwise the Arabic (Core ADR 0050). */
  title: string
  /** The display description; plain text, blank lines separate paragraphs. */
  description: string
  /** Core ADR 0050: each language's text, null where the event has none. Absent from an older Core. */
  titleEn?: string | null
  titleAr?: string | null
  descriptionEn?: string | null
  descriptionAr?: string | null
  /** ISO 8601 date-time with offset: the event's start. */
  eventDate: string
  /** Core ADR 0051: the optional end, after the start; null or absent without one. */
  endsAt?: string | null
  location: string | null
  committeeName: string
  /** Core ADR 0054: the committee's Arabic name from the database; null or absent without one. */
  committeeNameAr?: string | null
  availability: CoreAvailability
  coverImageUrl?: string | null
  phoneRequired?: boolean
  /** Core ADR 0046: the event's registration form; `custom` when it asks more than name and email. */
  registrationForm?: { id: string; custom: boolean }
  /** Core ADR 0053. Absent from an older Core, whose events all register on this site. */
  registration?: CoreEventRegistration
}

/** `components/schemas/EventList`. Pages hold at most 20 events; pass `nextCursor` back verbatim. */
export interface CoreEventList {
  data: CoreEvent[]
  meta: { nextCursor: string | null }
}

/** `components/schemas/Problem` `code`: the complete public error vocabulary of v1. */
export type CoreProblemCode =
  | 'bad-request'
  | 'unsupported-media-type'
  | 'payload-too-large'
  | 'invalid-fields'
  | 'unauthorized'
  | 'forbidden'
  | 'not-found'
  | 'conflict'
  | 'rate-limited'
  | 'service-unavailable'

/**
 * `components/schemas/Problem` `reason`: an optional, stable detail Core adds to a registration
 * 409 (`code` stays `conflict`). Older Core deployments omit it; an unknown one is ignored.
 */
export type CoreConflictReason =
  | 'already-registered'
  | 'already-waitlisted'
  | 'event-full'
  | 'registration-closed'
  | 'registration-available'
  /** Core ADR 0046: the event's form asks more than name and email; register through the form. */
  | 'form-required'

/** RFC 9457 problem details. `type` and `requestId` are never shown to visitors. */
export interface CoreProblem {
  status: number
  code: CoreProblemCode
  requestId: string
  /** Only ever present with `code: 'conflict'`. */
  reason?: CoreConflictReason
  errors?: { field: string; code: string }[]
}

/** POST /events/{eventId}/registrations request body. Core rejects any other field. */
export interface CoreRegistrationRequest {
  attendeeName: string
  attendeeEmail: string
  intent: 'register' | 'join_waitlist'
  attendeePhone?: string
}

/** 201 response `data.status`. */
export type CoreRegistrationStatus = 'confirmed' | 'waitlisted'
