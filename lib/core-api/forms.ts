import { memberAuthClient, type MemberAuthSettings } from '@/lib/member-auth/client'
import { isDate, localized, MAX_FILE_BYTES, structureValid, type Answers, type FileKind, type Localized, type Participation, type Structure, type Text } from '@/lib/forms/rules'

/*
 * Registration forms (Core ADR 0046), as the website uses them.
 *
 *   GET    /forms/{id}                    a published form (server side, the site's API key)
 *   GET    /projects/{id}/forms           a published project's forms (server side)
 *   POST   /forms/{id}/registrations      a guest registers, from the visitor's browser
 *   POST   /forms/{id}/uploads            a file answer, stored before the registration is sent
 *   POST   /me/forms/{id}/registrations   a signed-in member registers (identity from the profile)
 *   GET    /me/forms/{id}/registration    the member's own registration
 *   PATCH  /me/forms/{id}/registration    the member edits their answers, when the form allows it
 *   DELETE /me/forms/{id}/registration    the member withdraws, when the form allows it
 *   GET    /me/forms                      the member's registrations in forms without an event
 *   GET, POST /me/forms/{id}/attendance   the member's check-in (ADR 0047; see member-events.ts)
 *
 * Browser calls carry no cookie and no API key; a member's calls carry their Supabase access token.
 * Core and its database decide every rule (state, capacity, duplicates, answers, teams, files); this
 * side only renders the form and helps before sending. Nothing is retried automatically.
 */

export type Acceptance = 'automatic' | 'manual'
export type ParticipationMode = 'individual' | 'team' | 'either'
export type PhoneMode = 'hidden' | 'optional' | 'required'
export type FormRegistrationStatus = 'pending' | 'confirmed' | 'waitlisted' | 'rejected' | 'withdrawn' | 'superseded'

export type FormContext =
  | { kind: 'event'; eventId: string; title: Text; date: string | null; location: string | null }
  | { kind: 'project'; projectId: string | null; title: Text }
  | { kind: 'standalone' }

/**
 * Why a form isn't taking registrations: closed, event_unavailable, not_open, ended (or a status),
 * or `method`, when its event registers elsewhere or not at all (Core ADR 0053).
 */
export type FormState = {
  open: boolean
  reason: string | null
  full: boolean
  waitlistAvailable: boolean
  opensAt: string | null
  closesAt: string | null
  phoneMode: PhoneMode
}

/** When and where a form's activity takes place (Core ADR 0047); an event's form has the event's. */
export type FormActivity = { startsAt: string | null; endsAt: string | null; location: string | null }

export type PublicForm = {
  id: string
  title: Text
  description: Text
  context: FormContext
  status: 'published' | 'closed'
  acceptance: Acceptance
  participation: ParticipationMode
  teamMin: number | null
  teamMax: number | null
  teamMembers: 'anyone' | 'members'
  audience: 'anyone' | 'members'
  allowEdit: boolean
  allowWithdraw: boolean
  confirmation: Text
  state: FormState
  version: number
  structure: Structure
  /** Null from a Core before ADR 0047. */
  activity: FormActivity | null
  /** Whether the form takes attendance. */
  attendance: boolean
  /** The questions a team leader collects from teammates (Core ADR 0053); none from an older Core. */
  teammateQuestions: string[]
}

export type ProjectFormLink = { id: string; title: Text; status: 'published' | 'closed'; open: boolean; closesAt: string | null }

export type TeamEntry = { name: string; members: { name: string; email: string }[] }

export type OwnRegistration = {
  id: string
  status: FormRegistrationStatus
  name: string
  email: string
  phone: string | null
  registeredAt: string
  answers: Answers
  team: { name: string; members: { name: string; email: string; member: boolean }[] } | null
  uploads: { id: string; questionId: string; fileName: string; mediaType: string; byteSize: number }[]
  canEdit: boolean
  canWithdraw: boolean
  /** The version of the form this registration answered (its questions and labels). */
  structure: Structure | null
}

export type UploadedFile = { uploadId: string; fileName: string; mediaType: string; byteSize: number }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isFormId = (value: string) => UUID.test(value)

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is Text =>
  isRecord(v) && Object.entries(v).every(([k, s]) => (k === 'en' || k === 'ar') && (typeof s === 'string' || s === null || s === undefined))
const text = (v: Text): Text => ({ ...(typeof v.en === 'string' ? { en: v.en } : {}), ...(typeof v.ar === 'string' ? { ar: v.ar } : {}) })
const isTime = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v))
const timeOrNull = (v: unknown) => (v === null || v === undefined ? null : isTime(v) ? v : undefined)
const oneOf = <T extends string>(v: unknown, values: readonly T[]): v is T => typeof v === 'string' && (values as readonly string[]).includes(v)
const countOrNull = (v: unknown) => (v === null || v === undefined ? null : Number.isInteger(v) && (v as number) >= 1 ? (v as number) : undefined)

function parseContext(v: unknown): FormContext | null {
  if (!isRecord(v)) return null
  if (v.kind === 'standalone') return { kind: 'standalone' }
  if (v.kind === 'event') {
    if (typeof v.eventId !== 'string' || !UUID.test(v.eventId) || !isText(v.title)) return null
    const date = timeOrNull(v.date)
    if (date === undefined || (v.location !== null && v.location !== undefined && typeof v.location !== 'string')) return null
    return { kind: 'event', eventId: v.eventId.toLowerCase(), title: text(v.title), date, location: typeof v.location === 'string' && v.location.trim() ? v.location.trim() : null }
  }
  if (v.kind === 'project') {
    const id = v.projectId
    if ((id !== null && id !== undefined && (typeof id !== 'string' || !UUID.test(id))) || (v.title !== undefined && !isText(v.title))) return null
    return { kind: 'project', projectId: typeof id === 'string' ? id.toLowerCase() : null, title: isText(v.title) ? text(v.title) : {} }
  }
  return null
}

function parseState(v: unknown): FormState | null {
  if (!isRecord(v) || typeof v.open !== 'boolean' || typeof v.full !== 'boolean' || typeof v.waitlistAvailable !== 'boolean') return null
  if (v.reason !== null && v.reason !== undefined && typeof v.reason !== 'string') return null
  const opensAt = timeOrNull(v.opensAt)
  const closesAt = timeOrNull(v.closesAt)
  if (opensAt === undefined || closesAt === undefined || !oneOf(v.phoneMode, ['hidden', 'optional', 'required'] as const)) return null
  return { open: v.open, reason: typeof v.reason === 'string' ? v.reason : null, full: v.full, waitlistAvailable: v.waitlistAvailable, opensAt, closesAt, phoneMode: v.phoneMode }
}

/** An activity; anything missing or malformed is left out, never shown wrong. */
export function parseActivity(v: unknown): FormActivity | null {
  if (!isRecord(v)) return null
  return {
    startsAt: isTime(v.startsAt) ? v.startsAt : null,
    endsAt: isTime(v.endsAt) && v.endsAt !== v.startsAt ? v.endsAt : null,
    location: typeof v.location === 'string' && v.location.trim() ? v.location.trim() : null,
  }
}

/** GET /forms/{id}: `{ data: PublicForm }`. A form this site can't render safely is not rendered. */
export function parsePublicForm(input: unknown): PublicForm | null {
  if (!isRecord(input) || !isRecord(input.data)) return null
  const f = input.data
  if (typeof f.id !== 'string' || !UUID.test(f.id) || !isText(f.title) || !isText(f.description) || !isText(f.confirmation)) return null
  const context = parseContext(f.context)
  const state = parseState(f.state)
  const teamMin = countOrNull(f.teamMin)
  const teamMax = countOrNull(f.teamMax)
  if (
    !context ||
    !state ||
    !oneOf(f.status, ['published', 'closed'] as const) ||
    !oneOf(f.acceptance, ['automatic', 'manual'] as const) ||
    !oneOf(f.participation, ['individual', 'team', 'either'] as const) ||
    !oneOf(f.teamMembers, ['anyone', 'members'] as const) ||
    !oneOf(f.audience, ['anyone', 'members'] as const) ||
    typeof f.allowEdit !== 'boolean' ||
    typeof f.allowWithdraw !== 'boolean' ||
    teamMin === undefined ||
    teamMax === undefined ||
    (f.participation !== 'individual' && (teamMin === null || teamMax === null || teamMin > teamMax)) ||
    !Number.isInteger(f.version) ||
    !structureValid(f.structure)
  )
    return null
  return {
    id: f.id.toLowerCase(),
    title: text(f.title),
    description: text(f.description),
    context,
    status: f.status,
    acceptance: f.acceptance,
    participation: f.participation,
    teamMin,
    teamMax,
    teamMembers: f.teamMembers,
    audience: f.audience,
    allowEdit: f.allowEdit,
    allowWithdraw: f.allowWithdraw,
    confirmation: text(f.confirmation),
    state,
    version: f.version as number,
    structure: f.structure,
    activity: parseActivity(f.activity),
    attendance: f.attendance === true,
    teammateQuestions: Array.isArray(f.teammateQuestions) ? f.teammateQuestions.filter((id) => typeof id === 'string') : [],
  }
}

/** GET /projects/{id}/forms: `{ data: ProjectFormLink[] }`; one malformed entry is dropped. */
export function parseProjectForms(input: unknown): ProjectFormLink[] | null {
  if (!isRecord(input) || !Array.isArray(input.data)) return null
  const out: ProjectFormLink[] = []
  for (const v of input.data.slice(0, 20)) {
    if (!isRecord(v) || typeof v.id !== 'string' || !UUID.test(v.id) || !isText(v.title) || !oneOf(v.status, ['published', 'closed'] as const) || typeof v.open !== 'boolean')
      continue
    const closesAt = timeOrNull(v.closesAt)
    if (closesAt === undefined) continue
    out.push({ id: v.id.toLowerCase(), title: text(v.title), status: v.status, open: v.open, closesAt })
  }
  return out
}

const STATUSES = ['pending', 'confirmed', 'waitlisted', 'rejected', 'withdrawn', 'superseded'] as const

/** GET /me/forms/{id}/registration: the member's own registration, or null when malformed. */
export function parseOwnRegistration(input: unknown): OwnRegistration | null {
  if (!isRecord(input) || !isRecord(input.data) || !isRecord(input.data.registration)) return null
  const d = input.data
  const r = input.data.registration as Record<string, unknown>
  if (typeof r.id !== 'string' || !oneOf(r.status, STATUSES) || typeof r.name !== 'string' || typeof r.email !== 'string' || !isTime(r.registeredAt)) return null
  if (r.phone !== null && r.phone !== undefined && typeof r.phone !== 'string') return null
  if (!isRecord(r.answers)) return null
  const answers: Answers = {}
  for (const [k, v] of Object.entries(r.answers))
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || (Array.isArray(v) && v.every((x) => typeof x === 'string'))) answers[k] = v as Answers[string]
  let team: OwnRegistration['team'] = null
  if (isRecord(r.team) && typeof r.team.name === 'string' && Array.isArray(r.team.members))
    team = {
      name: r.team.name,
      members: r.team.members
        .filter((m): m is Record<string, unknown> => isRecord(m) && typeof m.name === 'string' && typeof m.email === 'string')
        .map((m) => ({ name: m.name as string, email: m.email as string, member: m.member === true })),
    }
  const uploads = Array.isArray(r.uploads)
    ? r.uploads
        .filter((u): u is Record<string, unknown> => isRecord(u) && typeof u.id === 'string' && typeof u.questionId === 'string' && typeof u.fileName === 'string')
        .map((u) => ({
          id: u.id as string,
          questionId: u.questionId as string,
          fileName: u.fileName as string,
          mediaType: typeof u.mediaType === 'string' ? u.mediaType : '',
          byteSize: typeof u.byteSize === 'number' ? u.byteSize : 0,
        }))
    : []
  return {
    id: r.id,
    status: r.status,
    name: r.name,
    email: r.email,
    phone: typeof r.phone === 'string' ? r.phone : null,
    registeredAt: r.registeredAt,
    answers,
    team,
    uploads,
    canEdit: d.canEdit === true,
    canWithdraw: d.canWithdraw === true,
    structure: structureValid(d.structure) ? d.structure : null,
  }
}

// ------------------------------------------------------------------------------- outcomes

/** A refusal Core explains with `reason` (409). Unknown reasons fall back to the general message. */
export type FormConflict =
  | 'already-registered'
  | 'already-waitlisted'
  | 'already-pending'
  | 'already-in-team'
  | 'event-full'
  | 'waitlist-unavailable'
  | 'registration-closed'
  | 'registration-available'
  | 'not-open'
  | 'members-only'
  | 'edit-not-allowed'
  | 'withdraw-not-allowed'
const CONFLICTS: readonly FormConflict[] = [
  'already-registered',
  'already-waitlisted',
  'already-pending',
  'already-in-team',
  'event-full',
  'waitlist-unavailable',
  'registration-closed',
  'registration-available',
  'not-open',
  'members-only',
  'edit-not-allowed',
  'withdraw-not-allowed',
]

export type FieldError = { field: string; code: string }

export type FormOutcome =
  | { kind: 'done'; status: 'confirmed' | 'waitlisted' | 'pending' }
  | { kind: 'conflict'; reason?: FormConflict }
  /** 422: the answers, team members or identity fields Core named. */
  | { kind: 'invalid'; errors: FieldError[] }
  /** 403: a member call without a member profile (`MEMBER_REQUIRED`) or an unconfirmed email. */
  | { kind: 'forbidden'; code: string | null }
  | { kind: 'signed-out' }
  | { kind: 'not-found' }
  | { kind: 'too-large' }
  | { kind: 'rate-limited'; retryAfterSeconds: number | null }
  | { kind: 'unavailable' }

/** Core's answer to a registration, an edit or a withdrawal. Pure, so every branch is tested. */
export function formOutcomeFor(status: number, body: unknown, retryAfter: string | null): FormOutcome {
  const problem = isRecord(body) ? body : {}
  const code = typeof problem.code === 'string' ? problem.code : null
  if (status === 201 || status === 200) {
    const s = isRecord(problem.data) ? problem.data.status : undefined
    return s === 'confirmed' || s === 'waitlisted' || s === 'pending' ? { kind: 'done', status: s } : { kind: 'unavailable' }
  }
  const errors: FieldError[] = Array.isArray(problem.errors)
    ? problem.errors.filter((e): e is FieldError => isRecord(e) && typeof e.field === 'string' && typeof e.code === 'string').slice(0, 100)
    : []
  if (status === 409 || code === 'conflict') {
    const reason = problem.reason
    return oneOf(reason, CONFLICTS) ? { kind: 'conflict', reason } : { kind: 'conflict' }
  }
  if (status === 404 || code === 'not-found') return { kind: 'not-found' }
  if (status === 401 || code === 'unauthorized') return { kind: 'signed-out' }
  if (status === 403 || code === 'forbidden') return { kind: 'forbidden', code: errors.find((e) => e.field === 'member')?.code ?? null }
  if (status === 413 || code === 'payload-too-large') return { kind: 'too-large' }
  if (status === 429 || code === 'rate-limited') {
    const seconds = retryAfter === null ? NaN : Number(retryAfter)
    return { kind: 'rate-limited', retryAfterSeconds: Number.isInteger(seconds) && seconds > 0 ? seconds : null }
  }
  if (status === 422 || code === 'invalid-fields') return { kind: 'invalid', errors }
  return { kind: 'unavailable' }
}

export type Submission = {
  name?: string
  email?: string
  phone?: string
  intent: 'register' | 'join_waitlist'
  participation?: Participation
  answers: Answers
  team?: TeamEntry
}

/** The request body Core accepts: identity only for guests, the team only for team entries. */
export function submissionBody(input: {
  guest: { name: string; email: string; phone: string | null } | null
  waitlist: boolean
  participation: Participation
  chooseParticipation: boolean
  answers: Answers
  team: TeamEntry | null
}): Submission {
  return {
    ...(input.guest
      ? { name: input.guest.name.trim(), email: input.guest.email.trim(), ...(input.guest.phone ? { phone: input.guest.phone } : {}) }
      : {}),
    intent: input.waitlist ? 'join_waitlist' : 'register',
    ...(input.chooseParticipation ? { participation: input.participation } : {}),
    answers: input.answers,
    ...(input.participation === 'team' && input.team
      ? { team: { name: input.team.name.trim(), members: input.team.members.map((m) => ({ name: m.name.trim(), email: m.email.trim() })) } }
      : {}),
  }
}

export const FORM_TIMEOUT_MS = 15_000
export const UPLOAD_TIMEOUT_MS = 60_000

function requestIdHeader(): Record<string, string> {
  const id = globalThis.crypto?.randomUUID?.()
  return id ? { 'X-Request-Id': id } : {}
}

/** The signed-in member's access token, or null (signed out, or no member sign-in on this site). */
export async function memberToken(settings: MemberAuthSettings | null): Promise<string | null> {
  if (!settings) return null
  try {
    const { data, error } = await memberAuthClient(settings).auth.getSession()
    return error || !data.session ? null : data.session.access_token
  } catch {
    return null
  }
}

async function send(
  url: string,
  init: { method: string; body?: BodyInit; json?: boolean; token?: string | null; timeoutMs?: number },
  fetchImpl: typeof fetch,
): Promise<{ status: number; body: unknown; retryAfter: string | null } | null> {
  try {
    const response = await fetchImpl(url, {
      method: init.method,
      headers: {
        Accept: 'application/json',
        ...(init.json ? { 'Content-Type': 'application/json' } : {}),
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
        ...requestIdHeader(),
      },
      ...(init.body !== undefined ? { body: init.body } : {}),
      credentials: 'omit',
      mode: 'cors',
      cache: 'no-store',
      signal: AbortSignal.timeout(init.timeoutMs ?? FORM_TIMEOUT_MS),
    })
    return { status: response.status, body: await response.json().catch(() => null), retryAfter: response.headers.get('retry-after') }
  } catch {
    // Network failure, timeout, or a CORS refusal (reported by the browser as a network error).
    return null
  }
}

const formPath = (baseUrl: string, id: string, rest = '') => `${baseUrl}/forms/${encodeURIComponent(id)}${rest}`

/** Sends one registration: as a guest without a token, as the member with one. Never retried. */
export async function submitForm(baseUrl: string, formId: string, body: Submission, token: string | null, fetchImpl: typeof fetch = fetch): Promise<FormOutcome> {
  const url = token ? `${baseUrl}/me/forms/${encodeURIComponent(formId)}/registrations` : formPath(baseUrl, formId, '/registrations')
  const answer = await send(url, { method: 'POST', body: JSON.stringify(body), json: true, token }, fetchImpl)
  return answer ? formOutcomeFor(answer.status, answer.body, answer.retryAfter) : { kind: 'unavailable' }
}

export type OwnResult = { kind: 'found'; registration: OwnRegistration } | { kind: 'none' } | { kind: 'no-member' } | { kind: 'signed-out' } | { kind: 'unavailable' }

/** The member's own registration for a form (the newest, an active one first). */
export async function fetchOwnRegistration(baseUrl: string, formId: string, token: string, fetchImpl: typeof fetch = fetch): Promise<OwnResult> {
  const answer = await send(`${baseUrl}/me/forms/${encodeURIComponent(formId)}/registration`, { method: 'GET', token }, fetchImpl)
  if (!answer) return { kind: 'unavailable' }
  if (answer.status === 200) {
    const registration = parseOwnRegistration(answer.body)
    return registration ? { kind: 'found', registration } : { kind: 'unavailable' }
  }
  const outcome = formOutcomeFor(answer.status, answer.body, answer.retryAfter)
  if (outcome.kind === 'not-found') return { kind: 'none' }
  if (outcome.kind === 'signed-out') return { kind: 'signed-out' }
  if (outcome.kind === 'forbidden') return { kind: 'no-member' }
  return { kind: 'unavailable' }
}

/** PATCH: new answers (and team) for the member's registration. `done` carries no status. */
export async function updateOwnAnswers(
  baseUrl: string,
  formId: string,
  token: string,
  body: Pick<Submission, 'participation' | 'answers' | 'team'>,
  fetchImpl: typeof fetch = fetch,
): Promise<FormOutcome | { kind: 'updated' }> {
  const answer = await send(`${baseUrl}/me/forms/${encodeURIComponent(formId)}/registration`, { method: 'PATCH', body: JSON.stringify(body), json: true, token }, fetchImpl)
  if (!answer) return { kind: 'unavailable' }
  if (answer.status === 200) return isRecord(answer.body) && isRecord(answer.body.data) && answer.body.data.status === 'updated' ? { kind: 'updated' } : { kind: 'unavailable' }
  return formOutcomeFor(answer.status, answer.body, answer.retryAfter)
}

/** DELETE: the member withdraws their registration. */
export async function withdrawOwn(baseUrl: string, formId: string, token: string, fetchImpl: typeof fetch = fetch): Promise<FormOutcome | { kind: 'withdrawn' }> {
  const answer = await send(`${baseUrl}/me/forms/${encodeURIComponent(formId)}/registration`, { method: 'DELETE', token }, fetchImpl)
  if (!answer) return { kind: 'unavailable' }
  if (answer.status === 200) return isRecord(answer.body) && isRecord(answer.body.data) && answer.body.data.status === 'withdrawn' ? { kind: 'withdrawn' } : { kind: 'unavailable' }
  return formOutcomeFor(answer.status, answer.body, answer.retryAfter)
}

// ------------------------------------------------------------------------------- files

export type FileProblem = 'too_large' | 'unsupported_type' | 'required'

const PDF = ['application/pdf']
const IMAGES = ['image/jpeg', 'image/png']

/** The `accept` attribute for a file question. */
export const acceptFor = (types: FileKind[] | undefined) =>
  (types ?? ['pdf', 'image']).flatMap((t) => (t === 'pdf' ? ['application/pdf', '.pdf'] : ['image/jpeg', 'image/png', '.jpg', '.jpeg', '.png'])).join(',')

/** Help before uploading; Core checks the file's content again. */
export function checkFile(file: { size: number; type: string; name: string }, types: FileKind[] | undefined): FileProblem | null {
  if (file.size === 0) return 'required'
  if (file.size > MAX_FILE_BYTES) return 'too_large'
  const allowed = (types ?? ['pdf', 'image']).flatMap((t) => (t === 'pdf' ? PDF : IMAGES))
  const byName = /\.pdf$/i.test(file.name) ? 'application/pdf' : /\.jpe?g$/i.test(file.name) ? 'image/jpeg' : /\.png$/i.test(file.name) ? 'image/png' : ''
  const type = file.type || byName
  return allowed.includes(type) ? null : 'unsupported_type'
}

export type UploadOutcome = { kind: 'uploaded'; file: UploadedFile } | { kind: 'file'; code: FileProblem | 'invalid' } | Exclude<FormOutcome, { kind: 'done' } | { kind: 'invalid' }>

/** Uploads one file answer. The returned id is the question's answer. */
export async function uploadFormFile(
  baseUrl: string,
  formId: string,
  questionId: string,
  file: File,
  token: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<UploadOutcome> {
  const body = new FormData()
  body.set('questionId', questionId)
  body.set('file', file, file.name)
  const answer = await send(formPath(baseUrl, formId, '/uploads'), { method: 'POST', body, token, timeoutMs: UPLOAD_TIMEOUT_MS }, fetchImpl)
  if (!answer) return { kind: 'unavailable' }
  if (answer.status === 201) {
    const d = isRecord(answer.body) && isRecord(answer.body.data) ? answer.body.data : null
    return d && typeof d.uploadId === 'string' && UUID.test(d.uploadId) && typeof d.fileName === 'string'
      ? {
          kind: 'uploaded',
          file: { uploadId: d.uploadId, fileName: d.fileName, mediaType: typeof d.mediaType === 'string' ? d.mediaType : '', byteSize: typeof d.byteSize === 'number' ? d.byteSize : file.size },
        }
      : { kind: 'unavailable' }
  }
  const outcome = formOutcomeFor(answer.status, answer.body, answer.retryAfter)
  if (outcome.kind === 'too-large') return { kind: 'file', code: 'too_large' }
  if (outcome.kind === 'invalid') {
    const code = outcome.errors.find((e) => e.field === 'file')?.code
    return { kind: 'file', code: code === 'too_large' || code === 'unsupported_type' || code === 'required' ? code : 'invalid' }
  }
  if (outcome.kind === 'done') return { kind: 'unavailable' }
  return outcome
}

// ------------------------------------------------------------------------------- display

/** A moment (opening, closing, registration time) in Oman time, as the event pages show times. */
export function formatMoment(iso: string, intl: string) {
  return new Intl.DateTimeFormat(intl, { timeZone: 'Asia/Muscat', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

/** A date-only YYYY-MM-DD as the visitor's calendar shows it (no time zone shift). */
export function formatDateOnly(value: string, intl: string) {
  if (!isDate(value)) return value
  return new Intl.DateTimeFormat(intl, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`))
}

/** A form's own title as the heading of its section on the event's page; empty when it has none or repeats the event's. */
export function formHeading(form: Pick<PublicForm, 'title' | 'context'>, lang: 'en' | 'ar') {
  const own = localized(form.title, lang)
  const event = form.context.kind === 'event' ? localized(form.context.title, lang) : ''
  return own.toLowerCase() === event.toLowerCase() ? '' : own
}

/** The title shown for a form: its own, or (for an event's form without one) the event's. */
export const formTitle = (form: Pick<PublicForm, 'title' | 'context'>): Text =>
  (form.title.en ?? '').trim() || (form.title.ar ?? '').trim() ? form.title : form.context.kind === 'event' ? form.context.title : form.title

export type { Localized }
