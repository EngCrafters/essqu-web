'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useI18n } from '@/components/i18n/I18nProvider'
import {
  changeOwnCommittee,
  choicesFor,
  fetchOwnCommittees,
  type CommitteeChange,
  type CommitteePlace,
  type Named,
  type OwnCommittees,
} from '@/lib/core-api/member-committees'
import { memberProfileCopy } from '@/lib/i18n/dictionaries/pages/member-profile'
import type { MemberAuthSettings } from '@/lib/member-auth/client'
import m from './MemberProfile.module.css'

type Load = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; state: OwnCommittees }
/** Which place is being changed: a committee id, `join` for a member on none, or nothing. */
type Editing = string | 'join' | null
/** Codes after which the choices on screen may be stale: they are read again. */
const STALE = ['CLOSED', 'VALIDATION_ERROR', 'NOT_FOUND', 'ALREADY_ON_COMMITTEE', 'COMMITTEE_ARCHIVED']

/**
 * "Committee & team" (Core ADR 0038): the member's committee and team, changed directly with no
 * approval. Core re-checks every change, refuses while the member leads there, and answers with
 * the new state, which replaces what is shown. Leadership and dashboard access never change here.
 */
export function CommitteeMembershipCard({ authSettings, coreBase }: { authSettings: MemberAuthSettings; coreBase: string }) {
  const { locale } = useI18n()
  const c = memberProfileCopy[locale].profile.committees
  const id = useId()
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [editing, setEditing] = useState<Editing>(null)
  const [leaving, setLeaving] = useState<string | null>(null)
  const [committee, setCommittee] = useState('')
  const [team, setTeam] = useState('')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const inFlight = useRef(false)
  const name = (n: Named) => (locale === 'ar' ? (n.ar ?? n.en) : n.en)

  useEffect(() => {
    let cancelled = false
    fetchOwnCommittees(authSettings, coreBase).then((result) => {
      if (!cancelled) setLoad(result.ok ? { kind: 'ready', state: result.data } : { kind: 'failed' })
    })
    return () => {
      cancelled = true
    }
  }, [authSettings, coreBase, attempt])

  const start = (place: CommitteePlace | null) => {
    setEditing(place ? place.committeeId : 'join')
    setLeaving(null)
    setCommittee(place?.committeeId ?? '')
    setTeam(place?.teamId ?? '')
    setTouched(false)
    setProblem(null)
    setDone(null)
  }
  const close = () => {
    setEditing(null)
    setLeaving(null)
    setTouched(false)
  }

  const send = async (change: CommitteeChange, message: string) => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setProblem(null)
    setDone(null)
    const result = await changeOwnCommittee(authSettings, coreBase, change)
    inFlight.current = false
    setBusy(false)
    if (result.ok) {
      setLoad({ kind: 'ready', state: result.data })
      close()
      setDone(message)
      return
    }
    const known = c.errors as Record<string, string>
    setProblem(known[result.code] ?? c.errors.failed)
    if (STALE.includes(result.code)) {
      close()
      setAttempt((n) => n + 1)
    }
  }

  if (load.kind === 'loading')
    return (
      <Shell id={id} title={c.title} lead={c.lead}>
        <p className={m.note} role="status" aria-busy="true">
          {c.loading}
        </p>
      </Shell>
    )
  if (load.kind === 'failed')
    return (
      <Shell id={id} title={c.title} lead={c.lead}>
        <div className={m.emptyBox} role="alert">
          <p>{c.unavailable}</p>
          <button
            type="button"
            className="btn btn--secondary btn--compact"
            onClick={() => {
              setLoad({ kind: 'loading' })
              setAttempt((n) => n + 1)
            }}
          >
            {c.retry}
          </button>
        </div>
      </Shell>
    )

  const { state } = load
  const place = editing && editing !== 'join' ? (state.memberships.find((p) => p.committeeId === editing) ?? null) : null
  const choices = editing ? choicesFor(state, place) : []
  const chosen = choices.find((x) => x.id === committee) ?? null
  const teamRequired = Boolean(chosen && !chosen.open)
  const problems = { committee: !chosen, team: teamRequired && !team }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (problems.committee || problems.team) return
    void send({ from: place?.committeeId ?? null, committee, team: team || null }, c.saved)
  }

  const form = (
    <form className={m.form} onSubmit={submit} noValidate aria-busy={busy}>
      {choices.length === 0 ? (
        <p className={m.note}>{c.nothingOpen}</p>
      ) : (
        <>
          <div className={m.field} data-invalid={(touched && problems.committee) || undefined}>
            <label htmlFor={`${id}-committee`}>{c.committee}</label>
            <select
              id={`${id}-committee`}
              value={committee}
              // A leader stays on their committee; only the team can change.
              disabled={Boolean(place?.leadsCommittee)}
              onChange={(e) => {
                setCommittee(e.target.value)
                setTeam('')
                setProblem(null)
              }}
              aria-invalid={Boolean(touched && problems.committee)}
              aria-describedby={touched && problems.committee ? `${id}-committee-error` : undefined}
            >
              <option value="">{c.committeePlaceholder}</option>
              {choices.map((x) => (
                <option key={x.id} value={x.id}>
                  {name(x.name)}
                </option>
              ))}
            </select>
            {touched && problems.committee ? (
              <p id={`${id}-committee-error`} className={m.problem}>
                {c.errors.committee}
              </p>
            ) : null}
          </div>
          {chosen && chosen.teams.length > 0 ? (
            <div className={m.field} data-invalid={(touched && problems.team) || undefined}>
              <label htmlFor={`${id}-team`}>{c.team}</label>
              <select
                id={`${id}-team`}
                value={team}
                onChange={(e) => {
                  setTeam(e.target.value)
                  setProblem(null)
                }}
                aria-invalid={Boolean(touched && problems.team)}
                aria-describedby={touched && problems.team ? `${id}-team-error` : teamRequired ? `${id}-team-hint` : undefined}
              >
                <option value="">{teamRequired ? c.teamPlaceholder : c.noTeam}</option>
                {chosen.teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {name(t.name)}
                  </option>
                ))}
              </select>
              {teamRequired ? (
                <p id={`${id}-team-hint`} className={m.hint}>
                  {c.teamsOnly}
                </p>
              ) : null}
              {touched && problems.team ? (
                <p id={`${id}-team-error`} className={m.problem}>
                  {c.errors.team}
                </p>
              ) : null}
            </div>
          ) : null}
          <div className={m.actions}>
            <button type="submit" className="btn btn--primary btn--compact" disabled={busy}>
              {busy ? c.saving : place ? c.save : c.join}
            </button>
            {place || state.memberships.length > 0 ? (
              <button type="button" className="btn btn--secondary btn--compact" onClick={close} disabled={busy}>
                {c.cancel}
              </button>
            ) : null}
          </div>
        </>
      )}
    </form>
  )

  return (
    <Shell id={id} title={c.title} lead={c.lead}>
      {state.memberships.length === 0 ? (
        <>
          <p>{c.none}</p>
          {editing === 'join' ? (
            form
          ) : (
            <div className={m.actions}>
              <button type="button" className="btn btn--secondary btn--compact" onClick={() => start(null)}>
                {c.join}
              </button>
            </div>
          )}
        </>
      ) : (
        <ul className={m.rows} aria-label={c.title}>
          {state.memberships.map((p) => (
            <li key={p.committeeId} className={m.roleRow}>
              <span className={m.roleHead}>
                <span>
                  <span className={m.note}>{c.committee}: </span>
                  <strong dir="auto">{name(p.committee)}</strong>
                </span>
              </span>
              <span>
                <span className={m.note}>{c.team}: </span>
                <span dir="auto">{p.team ? name(p.team) : c.noTeam}</span>
              </span>
              {p.archived ? (
                <span className={m.note}>{c.archived}</span>
              ) : p.leadsTeam ? (
                <span className={m.note}>{c.leadsTeam}</span>
              ) : p.leadsCommittee ? (
                <span className={m.note}>{c.leads}</span>
              ) : null}
              {editing === p.committeeId ? (
                form
              ) : leaving === p.committeeId ? (
                <div role="group" aria-label={c.leave}>
                  <p className={m.note}>{c.leaveConfirm(name(p.committee))}</p>
                  <div className={m.actions}>
                    <button
                      type="button"
                      className="btn btn--primary btn--compact"
                      disabled={busy}
                      onClick={() => void send({ from: p.committeeId, committee: null, team: null }, c.left)}
                    >
                      {busy ? c.saving : c.leaveYes}
                    </button>
                    <button type="button" className="btn btn--secondary btn--compact" onClick={close} disabled={busy}>
                      {c.cancel}
                    </button>
                  </div>
                </div>
              ) : p.archived || p.leadsTeam ? null : (
                <div className={m.actions}>
                  <button type="button" className="btn btn--secondary btn--compact" onClick={() => start(p)}>
                    {c.change}
                  </button>
                  {p.leadsCommittee ? null : (
                    <button
                      type="button"
                      className="btn btn--secondary btn--compact"
                      onClick={() => {
                        setLeaving(p.committeeId)
                        setEditing(null)
                        setProblem(null)
                        setDone(null)
                      }}
                    >
                      {c.leave}
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {done ? (
        <p className={`preview-note ${m.saved}`} role="status">
          <span className="status-dot" aria-hidden="true" />
          <span>{done}</span>
        </p>
      ) : null}
      {problem ? (
        <p className={m.problem} role="alert">
          {problem}
        </p>
      ) : null}
    </Shell>
  )
}

function Shell({ id, title, lead, children }: { id: string; title: string; lead: string; children: React.ReactNode }) {
  return (
    <section className={m.card} aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className={m.cardTitle}>
        {title}
      </h3>
      <p className={m.note}>{lead}</p>
      {children}
    </section>
  )
}
