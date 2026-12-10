'use client'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useI18n } from '@/components/i18n/I18nProvider'
import { attendancePath, fetchMemberAttendance, memberCall, isMemberProfile, type MemberEvent } from '@/lib/core-api/member-events'
import type { MemberAuthSettings } from '@/lib/member-auth/client'
import { eventManagement } from '@/lib/i18n/dictionaries/pages/event-management'
import { eventDateParts } from '@/lib/format'
import { routes } from '@/lib/routes'
import { MemberPass } from './MemberPass'
import styles from './Events.module.css'

/** What the visitor checks in to: an event, or a registration form without one (Core ADR 0047). */
export type AttendanceSubject = { kind: 'event' | 'form'; id: string; title: string; start: string | null; location: string | null }

export function AttendanceConfirmation({
  subject,
  authSettings,
  baseUrl,
}: {
  subject: AttendanceSubject
  authSettings: MemberAuthSettings | null
  baseUrl: string | null
}) {
  const { locale, intl } = useI18n()
  const { kind, id } = subject
  const base = eventManagement[locale]
  const c = kind === 'form' ? { ...base, ...base.forForm } : base
  const [data, setData] = useState<MemberEvent | null>(null)
  const [problem, setProblem] = useState('')
  const [loading, setLoading] = useState(true)
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const [savedWalkIn, setSavedWalkIn] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const [challenge, setChallenge] = useState('')
  const inFlight = useRef(false)
  const storageKey = `essqu-attendance:${id}`
  const page = kind === 'form' ? routes.form(id) : routes.event(id)
  const returnPath = `${page}/attendance`
  const signIn = useCallback(() => window.location.replace(`/login?next=${encodeURIComponent(returnPath)}`), [returnPath])
  const message = (code: string) => {
    if (code === 'CHECKIN_CLOSED') return c.closed
    if (code === 'CHECKIN_PAUSED') return c.paused
    if (code === 'CHECKIN_NOT_STARTED') return c.notStarted
    if (code === 'CHALLENGE_EXPIRED') return c.expired
    if (code === 'INVALID_CHALLENGE') return c.invalid
    if (code === 'NOT_REGISTERED') return c.notRegistered
    if (code === 'WAITLISTED') return c.waitlisted
    if (code === 'PENDING_REVIEW') return c.pendingReview
    if (kind === 'form' && code === 'NOT_FOUND') return base.forForm.notTaken
    if (code === 'MEMBER_REQUIRED' || code === 'EMAIL_UNCONFIRMED') return c.memberRequired
    return c.unavailable
  }
  const load = useCallback(async () => {
    if (!authSettings || !baseUrl) {
      setProblem('UNAVAILABLE')
      setLoading(false)
      return
    }
    setLoading(true)
    setProblem('')
    const result = await fetchMemberAttendance(authSettings, baseUrl, { kind, id })
    if (!result.ok) {
      if (result.status === 401) {
        signIn()
        return
      }
      setProblem(result.code)
      setLoading(false)
      return
    }
    if (
      !isMemberProfile(result.data.profile) ||
      typeof result.data.checkinOpen !== 'boolean' ||
      (result.data.registration !== null && !['confirmed', 'waitlisted', 'pending'].includes(result.data.registration?.status))
    ) {
      setProblem('UNAVAILABLE')
      setLoading(false)
      return
    }
    setData(result.data)
    setLoading(false)
  }, [authSettings, baseUrl, kind, id, signIn])

  useEffect(() => {
    // The challenge is public and short-lived, never a login token. Fragments
    // never reach servers; remove it from history before any API/navigation.
    const fragment = new URLSearchParams(window.location.hash.slice(1))
    const scanned = fragment.get('checkin')
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search)
    let token = /^[0-9a-f]{64}$/.test(scanned ?? '') ? scanned! : ''
    try {
      // Core accepts a code for three minutes from first display; never keep it longer.
      if (token) sessionStorage.setItem(storageKey, JSON.stringify({ token, until: Date.now() + 180_000 }))
      else {
        const cached = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')
        if (cached && cached.until > Date.now() && /^[0-9a-f]{64}$/.test(cached.token)) token = cached.token
        else sessionStorage.removeItem(storageKey)
      }
    } catch {
      /* A signed-in scanner can still confirm without browser storage. */
    }
    const task = setTimeout(() => {
      setChallenge(token)
      void load()
    }, 0)
    return () => clearTimeout(task)
  }, [storageKey, load])

  const confirm = async () => {
    if (inFlight.current || !authSettings || !baseUrl || !challenge) return
    inFlight.current = true
    setPending(true)
    setProblem('')
    try {
      const result = await memberCall<{ checkedInAt: string; walkIn?: boolean }>(authSettings, baseUrl, attendancePath({ kind, id }), 'POST', {
        challenge,
      })
      if (!result.ok) {
        if (result.status === 401) {
          signIn()
          return
        }
        setProblem(result.code)
        return
      }
      if (!Number.isFinite(Date.parse(result.data.checkedInAt))) {
        setProblem('UNAVAILABLE')
        return
      }
      setSaved(result.data.checkedInAt)
      setSavedWalkIn(result.data.walkIn === true)
      try {
        sessionStorage.removeItem(storageKey)
      } catch {
        /* No retained challenge. */
      }
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }
  const attendedAt = saved ?? data?.registration?.checkedInAt
  const attended = Boolean(saved || data?.registration?.attended)
  // ADR 0032: open attendance admits any signed-in member; an older Core sends no mode.
  const open = data?.mode === 'open'
  const registered = data?.registration?.status === 'confirmed'
  // A registration awaiting review is neither a seat nor a walk-in (Core ADR 0047).
  const awaiting = data?.registration?.status === 'pending'
  const eligible = registered || (open && !awaiting)
  const state = data?.checkinState ?? (data?.checkinOpen ? 'live' : 'closed')
  const statusText = attended
    ? c.already
    : awaiting
      ? c.pendingReview
      : !open && !data?.registration
        ? c.notRegistered
        : !eligible
          ? c.waitlisted
          : state === 'paused'
            ? c.paused
            : state === 'scheduled'
              ? c.notStarted
              : !data?.checkinOpen
                ? c.closed
                : !challenge
                  ? c.missing
                  : registered
                    ? c.confirmed
                    : c.openReady
  return (
    <div className={styles.panel} style={{ maxWidth: '46rem', margin: '0 auto' }} aria-busy={loading || pending}>
      <h2 className={styles.blockTitle}>{subject.title}</h2>
      <dl className={styles.meta}>
        {subject.start && (
          <div>
            <dt>{locale === 'ar' ? 'التاريخ والوقت' : 'Date and time'}</dt>
            <dd>
              {eventDateParts(subject.start, intl).long} ·{' '}
              {new Intl.DateTimeFormat(intl, { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Muscat' }).format(new Date(subject.start))} (UTC+04:00)
            </dd>
          </div>
        )}
        {subject.location && (
          <div>
            <dt>{locale === 'ar' ? 'المكان' : 'Location'}</dt>
            <dd dir="auto">{subject.location}</dd>
          </div>
        )}
        {data && (
          <div>
            <dt>{c.member}</dt>
            <dd dir="auto">{data.profile.name}</dd>
          </div>
        )}
        {!attended && state === 'scheduled' && data?.opensAt && (
          <div>
            <dt>{c.opensAt}</dt>
            <dd>{new Intl.DateTimeFormat(intl, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Muscat' }).format(new Date(data.opensAt))}</dd>
          </div>
        )}
        {attendedAt && (
          <div>
            <dt>{c.checkedInAt}</dt>
            <dd>{new Intl.DateTimeFormat(intl, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Muscat' }).format(new Date(attendedAt))}</dd>
          </div>
        )}
      </dl>
      {loading ? (
        <p role="status">{c.checking}</p>
      ) : (
        <p role="status" className={attended ? styles.done : undefined}>
          {saved ? (savedWalkIn ? c.savedWalkIn : c.saved) : statusText}
        </p>
      )}
      {problem && (
        <p role="alert" className={styles.fieldError}>
          {message(problem)}
        </p>
      )}
      <div className={styles.panelActions}>
        {!attended && (
          <button
            type="button"
            className="btn btn--primary"
            disabled={loading || pending || !eligible || !data?.checkinOpen || !challenge}
            onClick={() => void confirm()}
          >
            {pending ? c.sending : c.confirm}
          </button>
        )}
        {!pending && (
          <button type="button" className="btn btn--secondary" disabled={loading} onClick={() => void load()}>
            {c.retry}
          </button>
        )}
        {data && !attended && (
          <button type="button" className="btn btn--secondary" aria-expanded={showPass} onClick={() => setShowPass((v) => !v)}>
            {showPass ? c.passHide : c.passShow}
          </button>
        )}
        <Link href={page} className="btn btn--quiet">
          {c.eventLink}
        </Link>
      </div>
      {data && !attended && showPass && <MemberPass authSettings={authSettings} baseUrl={baseUrl} />}
    </div>
  )
}
