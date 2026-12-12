'use client'

import Link from 'next/link'
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useI18n } from '@/components/i18n/I18nProvider'
import { Modal, StatusBadge, type StatusTone } from '@/components/platform/Platform'
import { useRegistrationOutcome } from '@/components/platform/RegistrationOutcome'
import {
  checkFile,
  fetchOwnRegistration,
  formatDateOnly,
  formatMoment,
  memberToken,
  submissionBody,
  submitForm,
  updateOwnAnswers,
  uploadFormFile,
  withdrawOwn,
  type FieldError,
  type FormOutcome,
  type FormRegistrationStatus,
  type OwnRegistration,
  type PublicForm,
} from '@/lib/core-api/forms'
import { isMemberProfile, memberCall, normalizePhone, type MemberProfile } from '@/lib/core-api/member-events'
import { checkAnswers, isQuestion, localized, pages, visibleItems, type AnswerValue, type Item, type Participation, type Structure } from '@/lib/forms/rules'
import { WrittenLine } from '@/components/ui/WrittenText'
import { teammateText } from '@/lib/forms/teammates'
import { registrationForms, type RegistrationFormsCopy } from '@/lib/i18n/dictionaries/pages/registration-forms'
import type { MemberAuthSettings } from '@/lib/member-auth/client'
import { routes } from '@/lib/routes'
import { FormItem, FormProse, FormText, Marker, TeamFields, widths, type FileState, type RawValue, type TeamDraft } from './FormFields'
import styles from './Forms.module.css'

/** Wall-clock milliseconds, for event handlers only (never read while rendering). */
const wallClock = () => Date.now()

const CONTROL = /[\u0000-\u001f\u007f]/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ACTIVE: readonly FormRegistrationStatus[] = ['pending', 'confirmed', 'waitlisted']
const TONE: Record<FormRegistrationStatus, StatusTone> = {
  pending: 'waiting',
  confirmed: 'positive',
  waitlisted: 'waiting',
  rejected: 'negative',
  withdrawn: 'neutral',
  superseded: 'neutral',
}
/** Keys that live on the first page: the identity, how they take part, and the team. */
const FIRST_PAGE = /^(name|email|phone|participation|team(\..*)?)$/

type Who =
  | { kind: 'checking' }
  | { kind: 'guest'; note?: 'no-membership' }
  | { kind: 'member'; token: string; profile: MemberProfile }
  | { kind: 'blocked'; message: string }
  | { kind: 'failed' }

/** The answers as Core takes them: numbers as numbers, files as their upload ids. */
function toAnswers(structure: Structure, raw: Record<string, RawValue>, files: Record<string, FileState>) {
  const out: Record<string, unknown> = {}
  for (const item of structure.items) {
    if (!isQuestion(item.type)) continue
    if (item.type === 'file') {
      const f = files[item.id]
      if (f?.status === 'ready' && f.uploadId) out[item.id] = f.uploadId
      continue
    }
    const v = raw[item.id]
    if (v === undefined) continue
    if (item.type === 'number') {
      if (typeof v === 'string' && v.trim() !== '') {
        const n = Number(v)
        out[item.id] = Number.isFinite(n) ? n : v
      }
      continue
    }
    out[item.id] = v
  }
  return out
}

/**
 * Who is registering: a signed-in member (with their profile and any registration of theirs), a
 * guest, an account without a membership (a guest on open forms, refused on members-only ones),
 * or unknown because Core couldn't be asked.
 */
async function identify(
  authSettings: MemberAuthSettings | null,
  baseUrl: string | null,
  formId: string,
  membersOnly: boolean,
  noMembership: string,
): Promise<{ who: Who; own: OwnRegistration | null }> {
  const token = await memberToken(authSettings)
  if (!token || !baseUrl || !authSettings) return { who: { kind: 'guest' }, own: null }
  const [mine, profile] = await Promise.all([fetchOwnRegistration(baseUrl, formId, token), memberCall<unknown>(authSettings, baseUrl, '/me/profile')])
  if (mine.kind === 'signed-out' || (!profile.ok && profile.code === 'SIGNED_OUT')) return { who: { kind: 'guest' }, own: null }
  if (mine.kind === 'no-member' || (!profile.ok && profile.status === 403))
    return { who: membersOnly ? { kind: 'blocked', message: noMembership } : { kind: 'guest', note: 'no-membership' }, own: null }
  if (mine.kind === 'unavailable' || !profile.ok || !isMemberProfile(profile.data)) return { who: { kind: 'failed' }, own: null }
  return { who: { kind: 'member', token, profile: profile.data }, own: mine.kind === 'found' ? mine.registration : null }
}

/** A saved registration back into the inputs, for editing. */
function fromRegistration(own: OwnRegistration) {
  const raw: Record<string, RawValue> = {}
  const files: Record<string, FileState> = {}
  for (const [id, value] of Object.entries(own.answers)) {
    const upload = own.uploads.find((u) => u.id === value)
    if (upload) files[id] = { status: 'ready', name: upload.fileName, uploadId: upload.id }
    else raw[id] = typeof value === 'number' ? String(value) : value
  }
  return { raw, files }
}

function answerShown(item: Item, value: AnswerValue, own: OwnRegistration, copy: RegistrationFormsCopy, lang: 'en' | 'ar', intl: string) {
  const option = (id: string) => localized(item.options?.find((o) => o.id === id)?.label, lang) || id
  switch (item.type) {
    case 'dropdown':
    case 'single_choice':
      return option(String(value))
    case 'multiple_choice':
      return (Array.isArray(value) ? value : [String(value)]).map(option).join(lang === 'ar' ? '، ' : ', ')
    case 'yes_no':
    case 'consent':
      return value === true ? copy.yes : copy.no
    case 'file':
      return own.uploads.find((u) => u.id === value)?.fileName ?? ''
    case 'date':
      return formatDateOnly(String(value), intl)
    default:
      return Array.isArray(value) ? value.join(', ') : String(value)
  }
}

/**
 * A published registration form (Core ADR 0046): any event's, project's or standalone form. Guests
 * register with their name and email; a signed-in member registers from their profile, sees their
 * registration here, and may edit or withdraw it when the form allows. Core decides every outcome;
 * nothing is claimed until it answers, and a pending request can't be sent twice.
 *
 * On an event's page (`section`) it brings its own section, with the introduction beside it, and
 * leaves the page alone when it has nothing to offer: the event's card already says why.
 */
export function RegistrationForm({
  form,
  baseUrl,
  authSettings,
  section,
}: {
  form: PublicForm
  baseUrl: string | null
  authSettings: MemberAuthSettings | null
  section?: { id: string; title: string; intro?: ReactNode; returnTo: string }
}) {
  const { locale, intl } = useI18n()
  const copy: RegistrationFormsCopy = registrationForms[locale]
  const baseId = useId()
  const [who, setWho] = useState<Who>({ kind: 'checking' })
  const [own, setOwn] = useState<OwnRegistration | null>(null)
  const [mode, setMode] = useState<'new' | 'edit'>('new')
  const [notice, setNotice] = useState<string | null>(null)
  const [result, setResult] = useState<'confirmed' | 'waitlisted' | 'pending' | null>(null)

  const fixed: Participation | null = form.participation === 'either' ? null : form.participation
  const [participation, setParticipation] = useState<Participation | null>(fixed)
  const [identity, setIdentity] = useState({ name: '', email: '', phone: '' })
  const [raw, setRaw] = useState<Record<string, RawValue>>({})
  const [files, setFiles] = useState<Record<string, FileState>>({})
  const emptyTeam = useCallback(
    (): TeamDraft => ({ name: '', members: Array.from({ length: Math.max(0, (form.teamMin ?? 1) - 1) }, () => ({ name: '', email: '' })) }),
    [form.teamMin],
  )
  const [team, setTeam] = useState<TeamDraft>(emptyTeam)
  const [page, setPage] = useState(0)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [waitlist, setWaitlist] = useState(form.state.full && form.state.waitlistAvailable)
  const [needsPhone, setNeedsPhone] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)

  const { report } = useRegistrationOutcome()
  const inFlight = useRef(false)
  const retryAt = useRef(0)
  const refs = useRef<Record<string, HTMLElement | null>>({})
  const focusNext = useRef<string | null>(null)
  const topRef = useRef<HTMLDivElement>(null)
  const doneRef = useRef<HTMLDivElement>(null)

  // ---------------------------------------------------------------- who is registering

  const membersOnly = form.audience === 'members'
  const load = useCallback(
    () =>
      identify(authSettings, baseUrl, form.id, membersOnly, copy.noMembership).then((found) => {
        setOwn(found.own)
        setWho(found.who)
      }),
    [authSettings, baseUrl, form.id, membersOnly, copy.noMembership],
  )

  useEffect(() => {
    let live = true
    identify(authSettings, baseUrl, form.id, membersOnly, copy.noMembership).then((found) => {
      if (!live) return
      setOwn(found.own)
      setWho(found.who)
    })
    return () => {
      live = false
    }
  }, [authSettings, baseUrl, form.id, membersOnly, copy.noMembership])

  // The answer from Core takes the focus once it is on screen, so assistive technology announces it.
  // The form it replaces was longer than the screen, so the answer is also brought into view, at once:
  // a smooth scroll is cut short when the page's length changes under it.
  useEffect(() => {
    if (!result && !notice) return
    doneRef.current?.focus({ preventScroll: true })
    doneRef.current?.scrollIntoView({ block: 'center', behavior: 'instant' })
  }, [result, notice])

  // The event's card beside the description follows what is known here.
  const active = own && ACTIVE.includes(own.status) ? own : null
  const known = active ? (active.status as 'confirmed' | 'waitlisted' | 'pending') : result
  const isOwn = Boolean(active)
  useEffect(() => {
    report(known ? { status: known, own: isOwn } : null)
  }, [known, isOwn, report])

  // After a page change or a refused submission: the first problem, or the top of the new page.
  useEffect(() => {
    const key = focusNext.current
    if (key === null) return
    focusNext.current = null
    const target = key === '' ? topRef.current : refs.current[key]
    target?.focus()
    if (key === '') topRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }, [page, errors])

  // ---------------------------------------------------------------- derived state

  const member = who.kind === 'member' ? who : null
  const takingPart: Participation = participation ?? 'individual'
  const answers = toAnswers(form.structure, raw, files)
  const visible = visibleItems(form.structure, answers, takingPart)
  const shownPages = pages(form.structure)
    .map((p) => p.filter((i) => visible.has(i.id)))
    .filter((p, i) => i === 0 || p.length > 0)
  const current = Math.min(page, shownPages.length - 1)
  const last = current === shownPages.length - 1
  const pageOf = (key: string) => (FIRST_PAGE.test(key) ? 0 : Math.max(0, shownPages.findIndex((p) => p.some((i) => i.id === key))))
  const askPhone = member ? (form.state.phoneMode === 'required' || needsPhone) && !member.profile.phone : form.state.phoneMode !== 'hidden'
  const phoneRequired = member ? true : form.state.phoneMode === 'required' || needsPhone

  // ---------------------------------------------------------------- checks

  const problems = (): Record<string, string> => {
    const out: Record<string, string> = {}
    if (!member) {
      const name = identity.name.trim()
      if (!name || name.length > 200 || CONTROL.test(name)) out.name = copy.nameError
      const email = identity.email.trim()
      if (!email || email.length > 254 || !EMAIL.test(email) || CONTROL.test(email)) out.email = copy.emailError
    }
    if (askPhone && (identity.phone.trim() || phoneRequired) && !normalizePhone(identity.phone)) out.phone = copy.phoneError
    if (!participation) out.participation = copy.participationError
    if (takingPart === 'team') {
      const min = form.teamMin ?? 2
      const max = form.teamMax ?? 50
      const teamName = team.name.trim()
      if (!teamName || teamName.length > 120 || CONTROL.test(teamName)) out['team.name'] = copy.teamNameError
      if (team.members.length + 1 < min || team.members.length + 1 > max) out['team.members'] = copy.teamSizeError(min, max)
      const seen = new Set([(member?.profile.email ?? identity.email).trim().toLowerCase()])
      team.members.forEach((m, i) => {
        const email = m.email.trim().toLowerCase()
        const key = `team.members.${i}`
        if (!m.name.trim() || m.name.trim().length > 200 || CONTROL.test(m.name) || !EMAIL.test(email) || email.length > 254) out[key] = copy.errors.invalid
        else if (seen.has(email)) out[key] = copy.errors.duplicate
        seen.add(email)
      })
    }
    for (const p of checkAnswers(form.structure, takingPart, answers).problems) if (p.question && !out[p.question]) out[p.question] = copy.errors[p.code]
    for (const item of form.structure.items) if (item.type === 'file' && visible.has(item.id) && files[item.id]?.status === 'uploading') out[item.id] = copy.fileErrors.busy
    return out
  }

  /** Shows these problems: the page holding the first one, with the focus on it. */
  const show = (found: Record<string, string>, message: string | null = copy.checkAnswers) => {
    setErrors(found)
    const keys = Object.keys(found)
    if (!keys.length) return
    const first = keys.reduce((a, b) => (pageOf(b) < pageOf(a) ? b : a))
    focusNext.current = first
    setPage(pageOf(first))
    setFailure(message)
  }

  const clear = (key: string) =>
    setErrors((e) => {
      if (!(key in e)) return e
      const next = { ...e }
      delete next[key]
      return next
    })

  const conflictMessage = (reason: Extract<FormOutcome, { kind: 'conflict' }>['reason']) => {
    switch (reason) {
      case 'already-registered':
        return copy.outcome.alreadyRegistered
      case 'already-waitlisted':
        return copy.outcome.alreadyWaitlisted
      case 'already-pending':
        return copy.outcome.alreadyPending
      case 'already-in-team':
        return copy.outcome.alreadyInTeam
      case 'event-full':
        return copy.outcome.eventFull
      case 'waitlist-unavailable':
        return copy.outcome.waitlistUnavailable
      case 'registration-closed':
        return copy.outcome.registrationClosed
      case 'registration-available':
        return copy.outcome.registrationAvailable
      case 'not-open':
        return copy.outcome.notOpen
      case 'members-only':
        return copy.outcome.membersOnly
      case 'edit-not-allowed':
        return copy.outcome.editNotAllowed
      case 'withdraw-not-allowed':
        return copy.outcome.withdrawNotAllowed
      default:
        return copy.outcome.conflict
    }
  }

  // ---------------------------------------------------------------- files

  const onFile = async (item: Item, file: File | null) => {
    clear(item.id)
    if (!file) {
      setFiles((f) => {
        const next = { ...f }
        delete next[item.id]
        return next
      })
      return
    }
    const problem = checkFile(file, item.validation?.types)
    if (problem) {
      setFiles((f) => ({ ...f, [item.id]: { status: 'error', name: file.name } }))
      setErrors((e) => ({ ...e, [item.id]: copy.fileErrors[problem] }))
      return
    }
    if (!baseUrl) return
    setFiles((f) => ({ ...f, [item.id]: { status: 'uploading', name: file.name } }))
    const outcome = await uploadFormFile(baseUrl, form.id, item.id, file, member?.token ?? null)
    if (outcome.kind === 'uploaded') {
      setFiles((f) => ({ ...f, [item.id]: { status: 'ready', name: outcome.file.fileName, uploadId: outcome.file.uploadId } }))
      return
    }
    setFiles((f) => ({ ...f, [item.id]: { status: 'error', name: file.name } }))
    const message =
      outcome.kind === 'file'
        ? copy.fileErrors[outcome.code]
        : outcome.kind === 'rate-limited'
          ? copy.outcome.rateLimited
          : outcome.kind === 'conflict'
            ? conflictMessage(outcome.reason)
            : copy.fileErrors.failed
    setErrors((e) => ({ ...e, [item.id]: message }))
  }

  // ---------------------------------------------------------------- sending

  /** Core's named problems as messages on the fields they belong to. */
  const fieldErrors = (list: FieldError[]): Record<string, string> => {
    const out: Record<string, string> = {}
    for (const { field, code } of list) {
      if (field === 'name') out.name = copy.nameError
      else if (field === 'email') out.email = copy.emailError
      else if (field === 'phone') {
        setNeedsPhone(true)
        out.phone = copy.phoneError
      } else if (field === 'participation') out.participation = copy.participationError
      else if (field === 'team.name' || field === 'team') out['team.name'] = copy.teamNameError
      else if (field === 'team.members') out['team.members'] = copy.teamSizeError(form.teamMin ?? 2, form.teamMax ?? 50)
      else if (/^team\.members\.\d+$/.test(field)) out[field] = copy.errors[code as keyof typeof copy.errors] ?? copy.errors.invalid
      else if (form.structure.items.some((i) => i.id === field)) out[field] = copy.errors[code as keyof typeof copy.errors] ?? copy.errors.invalid
    }
    return out
  }

  const fail = (outcome: FormOutcome | { kind: 'updated' } | { kind: 'withdrawn' }) => {
    switch (outcome.kind) {
      case 'invalid': {
        const found = fieldErrors(outcome.errors)
        if (Object.keys(found).length) return show(found)
        return setFailure(copy.outcome.conflict)
      }
      case 'conflict':
        if (outcome.reason === 'event-full') setWaitlist(true)
        if (outcome.reason === 'registration-available') setWaitlist(false)
        return setFailure(conflictMessage(outcome.reason))
      case 'forbidden':
        return setFailure(outcome.code === 'EMAIL_UNCONFIRMED' ? copy.outcome.emailUnconfirmed : copy.outcome.noMember)
      case 'signed-out':
        return setFailure(copy.outcome.signedOut)
      case 'not-found':
        return setFailure(copy.outcome.notFound)
      case 'too-large':
        return setFailure(copy.outcome.tooLarge)
      case 'rate-limited':
        if (outcome.retryAfterSeconds) retryAt.current = wallClock() + outcome.retryAfterSeconds * 1000
        return setFailure(outcome.retryAfterSeconds ? copy.outcome.rateLimitedIn(Math.ceil(outcome.retryAfterSeconds / 60)) : copy.outcome.rateLimited)
      default:
        return setFailure(copy.outcome.unavailable)
    }
  }

  const refreshOwn = async (token: string) => {
    if (!baseUrl) return
    const mine = await fetchOwnRegistration(baseUrl, form.id, token)
    setOwn(mine.kind === 'found' ? mine.registration : null)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (inFlight.current || !baseUrl || who.kind === 'checking') return
    setFailure(null)
    if (!last) {
      // Next: this page's problems only.
      const here = Object.fromEntries(Object.entries(problems()).filter(([k]) => pageOf(k) === current))
      if (Object.keys(here).length) return show(here)
      setErrors({})
      focusNext.current = ''
      setPage(current + 1)
      return
    }
    const found = problems()
    if (Object.keys(found).length) return show(found)
    const wait = retryAt.current - wallClock()
    if (wait > 0) return setFailure(copy.outcome.rateLimitedIn(Math.ceil(wait / 60000)))
    const checked = checkAnswers(form.structure, takingPart, answers).answers
    const phone = askPhone ? normalizePhone(identity.phone) : null
    inFlight.current = true
    setPending(true)
    try {
      if (member) {
        if (phone && authSettings) {
          const saved = await memberCall<MemberProfile>(authSettings, baseUrl, '/me/profile', 'PATCH', { phone })
          if (!saved.ok || !isMemberProfile(saved.data)) return setFailure(copy.outcome.phoneSaveFailed)
          setWho({ ...member, profile: saved.data })
        }
        if (mode === 'edit') {
          const outcome = await updateOwnAnswers(baseUrl, form.id, member.token, {
            ...(form.participation === 'either' ? { participation: takingPart } : {}),
            answers: checked,
            ...(takingPart === 'team' ? { team: { name: team.name.trim(), members: team.members.map((m) => ({ name: m.name.trim(), email: m.email.trim() })) } } : {}),
          })
          if (outcome.kind !== 'updated') return fail(outcome)
          await refreshOwn(member.token)
          setMode('new')
          setNotice(copy.updated)
          return
        }
      }
      const body = submissionBody({
        guest: member ? null : { name: identity.name, email: identity.email, phone },
        waitlist,
        participation: takingPart,
        chooseParticipation: form.participation === 'either',
        answers: checked,
        team: takingPart === 'team' ? team : null,
      })
      const outcome = await submitForm(baseUrl, form.id, body, member?.token ?? null)
      if (outcome.kind !== 'done') return fail(outcome)
      setResult(outcome.status)
      setErrors({})
      // What was typed isn't needed any more, so it isn't kept.
      setIdentity({ name: '', email: '', phone: '' })
      setRaw({})
      setFiles({})
      setTeam(emptyTeam())
      setPage(0)
      if (member) await refreshOwn(member.token)
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }

  const startEdit = () => {
    if (!own) return
    const { raw: r, files: f } = fromRegistration(own)
    setRaw(r)
    setFiles(f)
    setParticipation(own.team ? 'team' : fixed === 'team' ? 'team' : (fixed ?? 'individual'))
    setTeam(own.team ? { name: own.team.name, members: own.team.members.map((m) => ({ name: m.name, email: m.email })) } : emptyTeam())
    setErrors({})
    setFailure(null)
    setNotice(null)
    setResult(null)
    setPage(0)
    setMode('edit')
    focusNext.current = ''
  }

  const withdraw = async () => {
    if (!member || !baseUrl || inFlight.current) return
    inFlight.current = true
    setPending(true)
    try {
      const outcome = await withdrawOwn(baseUrl, form.id, member.token)
      setWithdrawing(false)
      if (outcome.kind !== 'withdrawn') return fail(outcome)
      await refreshOwn(member.token)
      setResult(null)
      setNotice(copy.withdrawn)
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }

  // ---------------------------------------------------------------- rendering

  const Heading = section ? 'h3' : 'h2'
  const signIn = `${routes.login}?next=${encodeURIComponent(section?.returnTo ?? routes.form(form.id))}`
  /** `settled`: the visitor is registered, so the introduction (what to prepare) has done its work. */
  const frame = (content: ReactNode, settled = false) =>
    section ? (
      <section id={section.id} aria-labelledby={`${baseId}-title`} className={styles.eventForm}>
        <div className={styles.eventFormIntro}>
          <h2 id={`${baseId}-title`} className={styles.eventFormTitle}>
            <WrittenLine text={section.title} language={locale} />
          </h2>
          {!settled && section.intro}
        </div>
        <div className={styles.eventFormBody}>{content}</div>
      </section>
    ) : (
      content
    )

  if (who.kind === 'checking')
    return section && !form.state.open
      ? null
      : frame(
          <p className={styles.note} role="status">
            {copy.checking}
          </p>,
        )
  if (who.kind === 'failed')
    return frame(
      <div className={styles.panel}>
        <p className={styles.formError} role="alert">
          {copy.outcome.unavailable}
        </p>
        <button
          type="button"
          className="btn btn--secondary"
          onClick={() => {
            setWho({ kind: 'checking' })
            void load()
          }}
        >
          {copy.retry}
        </button>
      </div>,
    )

  const announcement = (result || notice) && (
    <div ref={doneRef} className={styles.done} role="status" tabIndex={-1}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
      <div>
        <p className={styles.doneTitle}>{result ? copy.done[result] : notice}</p>
        {result && <FormProse text={form.confirmation} lang={locale} className={styles.confirmation} />}
      </div>
    </div>
  )

  // A member's active registration: its status and answers, and what they may do with it.
  if (active && mode === 'new') {
    const structure = active.structure ?? form.structure
    const answered = structure.items.filter((i) => isQuestion(i.type) && active.answers[i.id] !== undefined)
    return frame(
      <div className={styles.stack}>
        {announcement}
        <section className={styles.panel} aria-labelledby={`${baseId}-own`}>
          <div className={styles.panelHead}>
            <Heading id={`${baseId}-own`} className={styles.sectionTitle}>
              {copy.ownTitle}
            </Heading>
            <StatusBadge tone={TONE[active.status]}>{copy.statuses[active.status]}</StatusBadge>
          </div>
          <dl className={styles.answers}>
            <div>
              <dt>{copy.registeredOn}</dt>
              <dd>{formatMoment(active.registeredAt, intl)}</dd>
            </div>
            {active.team && (
              <div>
                <dt>{copy.teamLabel}</dt>
                <dd>
                  <bdi>{active.team.name}</bdi>: {[active.name, ...active.team.members.map((m) => m.name)].join(locale === 'ar' ? '، ' : ', ')}
                </dd>
              </div>
            )}
            {answered.map((item) => (
              <div key={item.id}>
                <dt>
                  <FormText text={item.label} lang={locale} />
                </dt>
                <dd dir="auto">{answerShown(item, active.answers[item.id]!, active, copy, locale, intl) || copy.noAnswer}</dd>
              </div>
            ))}
          </dl>
          {failure && (
            <p className={styles.formError} role="alert">
              {failure}
            </p>
          )}
          <div className={styles.actions}>
            {active.canEdit && (
              <button type="button" className="btn btn--secondary" onClick={startEdit} disabled={pending}>
                {copy.edit}
              </button>
            )}
            {active.canWithdraw && (
              <button type="button" className={styles.quiet} onClick={() => setWithdrawing(true)} disabled={pending}>
                {copy.withdraw}
              </button>
            )}
          </div>
        </section>
        <Modal
          open={withdrawing}
          onClose={() => setWithdrawing(false)}
          title={copy.withdrawTitle}
          footer={
            <>
              <button type="button" className="btn btn--secondary" onClick={() => setWithdrawing(false)}>
                {copy.keep}
              </button>
              <button type="button" className="btn btn--primary" onClick={() => void withdraw()} disabled={pending} aria-disabled={pending}>
                {pending ? copy.sending : copy.withdrawConfirm}
              </button>
            </>
          }
        >
          <p>{copy.withdrawBody}</p>
        </Modal>
      </div>,
      true,
    )
  }

  if (result && !member) return frame(announcement, true)

  // Why no form is offered.
  const closedReason = !form.state.open
    ? form.state.reason === 'not_open'
      ? `${copy.notOpen}${form.state.opensAt ? ` ${copy.opens}: ${formatMoment(form.state.opensAt, intl)}.` : ''}`
      : form.state.reason === 'ended'
        ? copy.ended
        : form.state.reason === 'event_unavailable'
          ? copy.eventUnavailable
          : form.state.reason === 'method'
            ? copy.elsewhere
            : copy.closed
    : form.state.full && !form.state.waitlistAvailable
      ? copy.full
      : null
  if (closedReason && mode === 'new')
    return section && !announcement
      ? null
      : frame(
          <div className={styles.stack}>
            {announcement}
            <p className={styles.panel}>{closedReason}</p>
          </div>,
        )
  if (who.kind === 'blocked')
    return frame(
      <div className={styles.panel}>
        <p>{who.message}</p>
      </div>,
    )
  if (form.audience === 'members' && !member)
    return frame(
      <div className={styles.panel}>
        <p>{copy.membersOnly}</p>
        {authSettings && (
          <Link href={signIn} className="btn btn--primary">
            {copy.signIn}
          </Link>
        )}
      </div>,
    )
  if (!baseUrl)
    return frame(
      <p className={styles.panel} role="status">
        {copy.outcome.unavailable}
      </p>,
    )

  const errorFor = (key: string) => errors[key] ?? null
  const register = (key: string) => (el: HTMLElement | null) => {
    refs.current[key] = el
  }
  const identityField = (key: 'name' | 'email' | 'phone', label: string, input: { type: string; autoComplete: string; max: number; help?: string }) => (
    <div className={styles.field} data-width={input.help ? 'alone' : 'half'} data-invalid={errorFor(key) ? '' : undefined}>
      <label htmlFor={`${baseId}-${key}`}>
        {label}
        <Marker required={key !== 'phone' || phoneRequired} copy={copy} />
      </label>
      {input.help && (
        <p id={`${baseId}-${key}-help`} className={styles.help}>
          {input.help}
        </p>
      )}
      <input
        ref={register(key)}
        id={`${baseId}-${key}`}
        type={input.type}
        dir={key === 'name' ? 'auto' : 'ltr'}
        autoComplete={input.autoComplete}
        inputMode={key === 'email' ? 'email' : key === 'phone' ? 'tel' : undefined}
        placeholder={key === 'phone' ? '+968 9123 4567' : undefined}
        maxLength={input.max}
        value={identity[key]}
        disabled={pending}
        required={key !== 'phone' || phoneRequired}
        onChange={(e) => {
          setIdentity((v) => ({ ...v, [key]: e.target.value }))
          clear(key)
        }}
        aria-invalid={Boolean(errorFor(key))}
        aria-describedby={[input.help ? `${baseId}-${key}-help` : '', errorFor(key) ? `${baseId}-${key}-error` : ''].filter(Boolean).join(' ') || undefined}
      />
      {errorFor(key) && (
        <p id={`${baseId}-${key}-error`} className={styles.fieldError}>
          {errorFor(key)}
        </p>
      )}
    </div>
  )

  const width = widths(shownPages[current] ?? [], locale)
  return frame(
    <div className={styles.stack}>
      {announcement}
      {own && !active && mode === 'new' && !result && <p className={styles.note}>{copy.previous(copy.statuses[own.status])}</p>}
      {waitlist && mode === 'new' && <p className={styles.note}>{copy.fullWaitlist}</p>}
      <form className={styles.form} onSubmit={submit} noValidate aria-busy={pending} aria-label={copy.metaTitle}>
        {/* Where the form begins again: a new page, or a registration being edited. A single page needs no label. */}
        {(mode === 'edit' || shownPages.length > 1) && (
          <div ref={topRef} tabIndex={-1} className={styles.pageHead}>
            <p>{[mode === 'edit' ? copy.edit : '', shownPages.length > 1 ? copy.page(current + 1, shownPages.length) : ''].filter(Boolean).join(' · ')}</p>
            {shownPages.length > 1 && (
              <span className={styles.progress} aria-hidden="true">
                <span style={{ inlineSize: `${((current + 1) / shownPages.length) * 100}%` }} />
              </span>
            )}
          </div>
        )}

        {current === 0 && (
          <>
            <fieldset className={styles.block} disabled={pending}>
              <legend className={styles.sectionTitle}>{copy.yourDetails}</legend>
              {member ? (
                <p>{copy.memberIdentity(member.profile.name, member.profile.email)}</p>
              ) : (
                <>
                  {who.kind === 'guest' && who.note === 'no-membership' ? (
                    <p className={styles.help}>{copy.guestNoMembership}</p>
                  ) : (
                    authSettings && (
                      <p className={styles.help}>
                        {copy.guestNote} <Link href={signIn}>{copy.guestSignIn}</Link>
                      </p>
                    )
                  )}
                  {identityField('name', copy.name, { type: 'text', autoComplete: 'name', max: 200 })}
                  {identityField('email', copy.email, { type: 'email', autoComplete: 'email', max: 254 })}
                </>
              )}
              {askPhone && identityField('phone', copy.phone, { type: 'tel', autoComplete: 'tel', max: 32, help: member ? copy.memberPhoneHelp : copy.phoneHelp })}
            </fieldset>

            {form.participation === 'either' && (
              <fieldset className={styles.group} data-invalid={errorFor('participation') ? '' : undefined} disabled={pending}>
                <legend>
                  {copy.participation}
                  <Marker required copy={copy} />
                </legend>
                <div className={`${styles.choices} ${styles.inline}`}>
                  {(['individual', 'team'] as const).map((p, i) => (
                    <label key={p} className={styles.choice}>
                      <input
                        ref={i === 0 ? register('participation') : undefined}
                        type="radio"
                        name={`${baseId}-participation`}
                        checked={participation === p}
                        onChange={() => {
                          setParticipation(p)
                          clear('participation')
                        }}
                      />
                      <span>{p === 'team' ? copy.team : copy.individual}</span>
                    </label>
                  ))}
                </div>
                {errorFor('participation') && <p className={styles.fieldError}>{errorFor('participation')}</p>}
              </fieldset>
            )}

            {takingPart === 'team' && (
              <TeamFields
                baseId={baseId}
                copy={copy}
                team={team}
                min={form.teamMin ?? 2}
                max={form.teamMax ?? 50}
                membersOnly={form.teamMembers === 'members'}
                disabled={pending}
                errors={errors}
                message={teammateText({
                  title: localized(form.context.kind === 'event' ? form.context.title : form.title, locale),
                  structure: form.structure,
                  questions: form.teammateQuestions,
                  teamMembers: form.teamMembers,
                  teamMin: form.teamMin,
                  teamMax: form.teamMax,
                  language: locale,
                  words: copy.teammateMessage,
                })}
                onChange={(next) => {
                  setTeam(next)
                  setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith('team'))))
                }}
                register={(key, el) => {
                  refs.current[key] = el
                }}
              />
            )}
          </>
        )}

        {shownPages[current]?.map((item) => (
          <FormItem
            key={item.id}
            item={item}
            heading={Heading}
            width={width[item.id]}
            baseId={baseId}
            lang={locale}
            copy={copy}
            value={raw[item.id]}
            error={errorFor(item.id)}
            disabled={pending}
            file={files[item.id]}
            onChange={(value) => {
              setRaw((r) => {
                const next = { ...r }
                if (value === undefined) delete next[item.id]
                else next[item.id] = value
                return next
              })
              clear(item.id)
            }}
            onFile={(file) => void onFile(item, file)}
            register={register(item.id)}
          />
        ))}

        {failure && (
          <p className={styles.formError} role="alert">
            {failure}
          </p>
        )}
        <div className={styles.actions}>
          {current > 0 && (
            <button
              type="button"
              className="btn btn--secondary"
              disabled={pending}
              onClick={() => {
                setFailure(null)
                setErrors({})
                focusNext.current = ''
                setPage(current - 1)
              }}
            >
              {copy.back}
            </button>
          )}
          <button type="submit" className="btn btn--primary" disabled={pending} aria-disabled={pending}>
            {pending ? copy.sending : !last ? copy.next : mode === 'edit' ? copy.saveChanges : waitlist ? copy.submitWaitlist : copy.submit}
          </button>
          {mode === 'edit' && (
            <button
              type="button"
              className={styles.quiet}
              disabled={pending}
              onClick={() => {
                setMode('new')
                setErrors({})
                setFailure(null)
              }}
            >
              {copy.cancelEdit}
            </button>
          )}
        </div>
        <p className={styles.note}>{copy.privacy}</p>
      </form>
    </div>,
  )
}
