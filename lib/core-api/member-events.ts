import { memberAuthClient, type MemberAuthSettings } from '@/lib/member-auth/client'
import { fetchOwnMembership } from '@/lib/member-auth/membership'

export type MemberProfile = { name: string; email: string; phone: string | null }
export type MemberEvent = {
  profile: MemberProfile
  /** `pending` (Core ADR 0047): a form's registration the organizers haven't accepted yet. */
  registration: { status: 'confirmed' | 'waitlisted' | 'pending'; attended: boolean; checkedInAt: string | null; walkIn?: boolean } | null
  /** True only while the session is live. */
  checkinOpen: boolean
  closesAt: string | null
  /** Core's ADR 0032 fields; absent from an older Core, which behaves as registration_required. */
  checkinState?: 'closed' | 'scheduled' | 'live' | 'paused'
  mode?: 'registration_required' | 'open'
  opensAt?: string | null
}
/** The member's own check-in pass (Core ADR 0032): a token that changes every minute, as a QR. */
export type MemberPass = { name: string; token: string; qr: string; refreshAt: string; validMinutes: number }
export type MemberResult<T> = { ok: true; data: T } | { ok: false; code: string; status: number; retryAfterSeconds?: number; requestId?: string }

export const normalizePhone = (value: string): string | null => {
  const compact = value.trim().replace(/[ ()-]/g, '')
  return /^\+[1-9][0-9]{6,14}$/.test(compact) ? compact : null
}

/**
 * A refused or failed member call, as the pages use it: Core's code, the status and, when Core
 * gave one, its request id (exposed through CORS), which names the failing request in Core's
 * logs. Pure, so it is tested.
 */
export function memberFailure(status: number, headers: Headers, json: unknown): Extract<MemberResult<never>, { ok: false }> {
  const body = (json && typeof json === 'object' ? json : {}) as { errors?: { code?: unknown }[]; reason?: unknown; code?: unknown; requestId?: unknown }
  const code = [body.errors?.[0]?.code, body.reason, body.code].find((v): v is string => typeof v === 'string') ?? 'UNAVAILABLE'
  const requestId = headers.get('x-request-id') ?? (typeof body.requestId === 'string' ? body.requestId : null)
  return {
    ok: false,
    status,
    code,
    ...(status === 429 ? { retryAfterSeconds: Number(headers.get('retry-after')) || 600 } : {}),
    ...(requestId && /^[A-Za-z0-9-]{8,64}$/.test(requestId) ? { requestId } : {}),
  }
}

/** Uses the existing Supabase session; never forwards account identity from form fields. */
export async function memberCall<T>(
  settings: MemberAuthSettings,
  base: string,
  path: string,
  method = 'GET',
  body?: object,
  fetchImpl: typeof fetch = fetch,
): Promise<MemberResult<T>> {
  try {
    const { data, error } = await memberAuthClient(settings).auth.getSession()
    if (error || !data.session) return { ok: false, code: 'SIGNED_OUT', status: 401 }
    const response = await fetchImpl(`${base}${path}`, {
      method,
      headers: { Authorization: `Bearer ${data.session.access_token}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      credentials: 'omit',
      cache: 'no-store',
      mode: 'cors',
      signal: AbortSignal.timeout(15_000),
    })
    const json = await response.json().catch(() => null)
    if (!response.ok) return memberFailure(response.status, response.headers, json)
    if (!json?.data || typeof json.data !== 'object') return { ok: false, code: 'UNAVAILABLE', status: 503 }
    return { ok: true, data: json.data as T }
  } catch {
    return { ok: false, code: 'UNAVAILABLE', status: 503 }
  }
}

export function isMemberProfile(value: unknown): value is MemberProfile {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return typeof v.name === 'string' && typeof v.email === 'string' && (v.phone === null || typeof v.phone === 'string')
}

/** What a member checks in to: an event, or a registration form without one (Core ADR 0047). */
export type AttendanceScope = { kind: 'event' | 'form'; id: string }
/** Core's attendance endpoint for a scope; both answer the same way. */
export const attendancePath = (scope: AttendanceScope) => `/me/${scope.kind === 'form' ? 'forms' : 'events'}/${scope.id}/attendance`

export const fetchMemberEvent = (settings: MemberAuthSettings, base: string, eventId: string) => fetchMemberAttendance(settings, base, { kind: 'event', id: eventId })

/** Complete only the existing 0027 activation path when an approval happened
 * during a long-lived session. Missing membership infrastructure fails closed. */
export async function fetchMemberAttendance(settings: MemberAuthSettings, base: string, scope: AttendanceScope): Promise<MemberResult<MemberEvent>> {
  const path = attendancePath(scope)
  const result = await memberCall<MemberEvent>(settings, base, path)
  if (result.ok || result.status !== 403 || result.code !== 'MEMBER_REQUIRED') return result
  try {
    const { data, error } = await memberAuthClient(settings).auth.getSession()
    if (error || !data.session) return { ok: false, code: 'SIGNED_OUT', status: 401 }
    const membership = await fetchOwnMembership(base, data.session.access_token)
    if (membership.kind === 'unavailable') return { ok: false, code: 'UNAVAILABLE', status: 503 }
    if (membership.kind === 'signed-out') return { ok: false, code: 'SIGNED_OUT', status: 401 }
    return membership.kind === 'member' ? memberCall<MemberEvent>(settings, base, path) : result
  } catch {
    return { ok: false, code: 'UNAVAILABLE', status: 503 }
  }
}

/** Core's pass answer as the page uses it: a PNG data URL only, never a remote image. Pure, so it is tested. */
export function toMemberPass(value: unknown): MemberPass | null {
  if (!value || typeof value !== 'object') return null
  const d = value as Record<string, unknown>
  if (
    typeof d.name !== 'string' ||
    typeof d.token !== 'string' ||
    !/^ESSQU-P1\.[0-9a-f-]{36}\.[0-9a-f]{32}$/.test(d.token) ||
    typeof d.qr !== 'string' ||
    !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(d.qr) ||
    typeof d.refreshAt !== 'string' ||
    !Number.isFinite(Date.parse(d.refreshAt))
  )
    return null
  return { name: d.name, token: d.token, qr: d.qr, refreshAt: d.refreshAt, validMinutes: typeof d.validMinutes === 'number' ? d.validMinutes : 3 }
}

/** The signed-in member's current pass. A malformed answer is treated as unavailable. */
export async function fetchMemberPass(settings: MemberAuthSettings, base: string, fetchImpl: typeof fetch = fetch): Promise<MemberResult<MemberPass>> {
  const result = await memberCall<unknown>(settings, base, '/me/attendance-pass', 'GET', undefined, fetchImpl)
  if (!result.ok) return result
  const pass = toMemberPass(result.data)
  return pass ? { ok: true, data: pass } : { ok: false, code: 'UNAVAILABLE', status: 503 }
}
