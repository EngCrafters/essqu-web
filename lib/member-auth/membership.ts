/**
 * The signed-in visitor's own membership, from Core's `GET /v1/me/membership` (ADR 0019). The
 * visitor's Supabase access token goes in the Authorization header, never in a URL; no cookie is
 * sent. Signing in proves who someone is; only this answer says whether they are a member.
 *
 * A temporary failure (no connection, a timeout, Core or Supabase briefly unavailable) is tried
 * again a bounded number of times, with growing, jittered pauses, inside an overall time budget. An
 * answer that will not change by asking again (signed out, refused, malformed) is never retried.
 * Every attempt carries an `X-Request-Id` (`web-<reference>-<attempt>`) that Core echoes and logs
 * with its errors; the reference is shown when the status can't be loaded, so a report can be
 * matched to Core's logs, or shown never to have reached Core.
 */

export type ApplicationStage = 'pending_review' | 'verified' | 'approved' | 'rejected'

/** Why the status couldn't be loaded: no answer at all, too slow, Core said so, or an odd answer. */
export type MembershipProblem = 'network' | 'timeout' | 'server' | 'answer'

export type OwnMembership =
  | { kind: 'member'; since: string }
  | { kind: 'application'; stage: ApplicationStage; submittedAt: string }
  | { kind: 'none' }
  | { kind: 'unconfirmed' }
  | { kind: 'signed-out' }
  | { kind: 'unavailable'; reference?: string; problem?: MembershipProblem }

export type MembershipRequestOptions = {
  /** Attempts in all, the first included. */
  attempts?: number
  /** How long one attempt may take. */
  attemptTimeoutMs?: number
  /** How long all attempts and pauses may take together. */
  budgetMs?: number
  /** The first pause; each later one is three times longer, give or take a quarter. */
  baseDelayMs?: number
  // Test seams.
  sleep?: (ms: number) => Promise<void>
  now?: () => number
  random?: () => number
  reference?: string
}

export const MEMBERSHIP_REQUEST = { attempts: 3, attemptTimeoutMs: 8_000, budgetMs: 20_000, baseDelayMs: 600 } as const

/** Statuses worth asking again: a timeout, a rate limit, or Core, Supabase or Vercel briefly failing. */
const TRANSIENT = new Set([408, 425, 429, 500, 502, 503, 504])
/** The longest pause a Retry-After header may ask for. */
const MAX_RETRY_AFTER_MS = 5_000
/** An attempt is only worth starting with at least this much of the budget left. */
const MIN_ATTEMPT_MS = 2_000

const STAGES: readonly ApplicationStage[] = ['pending_review', 'verified', 'approved', 'rejected']
const isDate = (value: unknown): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value))

function newReference(random: () => number) {
  const uuid = globalThis.crypto?.randomUUID?.()
  if (uuid) return uuid.replace(/-/g, '').slice(0, 10)
  return Array.from({ length: 10 }, () => Math.floor(random() * 16).toString(16)).join('')
}

const isTimeout = (error: unknown) => {
  const name = (error as { name?: unknown } | null)?.name
  return name === 'TimeoutError' || name === 'AbortError'
}

function retryAfterMs(response: Response): number | null {
  const header = response.headers.get('retry-after')
  if (!header) return null
  const seconds = Number(header)
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, MAX_RETRY_AFTER_MS)
  const at = Date.parse(header)
  return Number.isNaN(at) ? null : Math.min(Math.max(at - Date.now(), 0), MAX_RETRY_AFTER_MS)
}

async function readMembership(response: Response): Promise<OwnMembership | null> {
  const body = (await response.json().catch(() => null)) as { data?: Record<string, unknown> } | null
  const data = body?.data
  if (!data || typeof data !== 'object') return null
  if (data.emailConfirmed === false) return { kind: 'unconfirmed' }
  const member = data.member as { status?: unknown; since?: unknown } | null | undefined
  if (member && (member.status === 'member' || member.status === 'graduate') && isDate(member.since)) {
    return { kind: 'member', since: member.since }
  }
  const application = data.application as { status?: unknown; submittedAt?: unknown } | null | undefined
  if (application) {
    const stage = STAGES.find((s) => s === application.status)
    return stage && isDate(application.submittedAt) ? { kind: 'application', stage, submittedAt: application.submittedAt } : null
  }
  return member === null && application === null ? { kind: 'none' } : null
}

async function requestMembership(
  baseUrl: string,
  accessToken: string,
  fetchImpl: typeof fetch,
  options: MembershipRequestOptions,
): Promise<OwnMembership> {
  const o = { ...MEMBERSHIP_REQUEST, ...options }
  const random = o.random ?? Math.random
  const now = o.now ?? Date.now
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))
  const reference = o.reference ?? newReference(random)
  const started = now()
  let problem: MembershipProblem = 'network'

  /** Waits before the next attempt; false when there is no attempt or no time left for one. */
  const pause = async (attempt: number, asked: number | null) => {
    if (attempt >= o.attempts) return false
    const delay = asked ?? o.baseDelayMs * 3 ** (attempt - 1) * (0.75 + random() * 0.5)
    if (now() - started + delay + MIN_ATTEMPT_MS > o.budgetMs) return false
    await sleep(delay)
    return true
  }

  for (let attempt = 1; attempt <= o.attempts; attempt++) {
    const remaining = o.budgetMs - (now() - started)
    if (remaining <= 0) break
    let response: Response
    try {
      response = await fetchImpl(`${baseUrl}/me/membership`, {
        method: 'GET',
        headers: { authorization: `Bearer ${accessToken}`, 'x-request-id': `web-${reference}-${attempt}` },
        credentials: 'omit',
        cache: 'no-store',
        signal: AbortSignal.timeout(Math.min(o.attemptTimeoutMs, remaining)),
      })
    } catch (error) {
      problem = isTimeout(error) ? 'timeout' : 'network'
      if (await pause(attempt, null)) continue
      break
    }
    if (response.status === 401) return { kind: 'signed-out' }
    if (!response.ok) {
      problem = 'server'
      if (TRANSIENT.has(response.status) && (await pause(attempt, retryAfterMs(response)))) continue
      break
    }
    const membership = await readMembership(response)
    if (membership) return membership
    problem = 'answer'
    break
  }
  return { kind: 'unavailable', reference, problem }
}

/** Requests in flight, so the page and the navigation bar asking at once share one. */
const inFlight = new Map<string, Promise<OwnMembership>>()

export function fetchOwnMembership(
  baseUrl: string,
  accessToken: string,
  fetchImpl: typeof fetch = fetch,
  options: MembershipRequestOptions = {},
): Promise<OwnMembership> {
  const key = `${baseUrl}\n${accessToken}`
  const pending = inFlight.get(key)
  if (pending) return pending
  const request = requestMembership(baseUrl, accessToken, fetchImpl, options).finally(() => inFlight.delete(key))
  inFlight.set(key, request)
  return request
}
