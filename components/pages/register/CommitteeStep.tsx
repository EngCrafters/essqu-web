'use client'

import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { useI18n } from '@/components/i18n/I18nProvider'
import { acceptsRegistrants, type OptionalText, type RegistrationCommittee } from '@/lib/core-api/membership-options'
import styles from './Register.module.css'

/** The combobox value for "no committee"; any other value is a committee id. */
export const SOCIETY_ONLY = 'society'
/** The team value for "the committee itself". */
export const NO_TEAM = 'none'

export type CommitteeChoice = { committee: string; team: string }
export type CommitteeErrors = { committee?: string; team?: string }

/** Names: Arabic from Core, else the site's translation of a seeded committee, else English. */
export function useCommitteeText() {
  const { t, locale } = useI18n()
  const translated = t.platform.leadershipPage.committeeNames as Record<string, string>
  const name = (c: RegistrationCommittee) => (locale === 'ar' ? (c.name.ar ?? translated[c.slug] ?? c.name.en) : c.name.en)
  const teamName = (n: { en: string; ar: string | null }) => (locale === 'ar' ? (n.ar ?? n.en) : n.en)
  // A description written in one language only is still shown, in that language.
  const describe = (d: OptionalText) => (locale === 'ar' ? (d.ar ?? d.en) : (d.en ?? d.ar))
  const lang = (d: OptionalText) => (locale === 'ar' ? (d.ar ? 'ar' : 'en') : d.en ? 'en' : 'ar')
  return { name, teamName, describe, lang }
}

/** Whether a choice is complete: a committee needs a team when it accepts members only through teams. */
export function choiceProblem(committees: RegistrationCommittee[], choice: CommitteeChoice): 'committee' | 'team' | null {
  if (!choice.committee) return 'committee'
  if (choice.committee === SOCIETY_ONLY) return null
  const c = committees.find((x) => x.id === choice.committee)
  if (!c || !acceptsRegistrants(c)) return 'committee'
  // No team, or "the committee itself": allowed only when the committee itself is open.
  if (!choice.team || choice.team === NO_TEAM) return c.open ? null : 'team'
  const team = c.teams.find((t) => t.id === choice.team)
  return team && team.open ? null : 'team'
}

/**
 * Step 2 of registration (Core ADR 0036): every active committee as a card with its teams and
 * whether it accepts applications, then a searchable committee choice and a dependent team choice.
 * "Join the Society only" is always available. A committee that is closed itself can still be
 * chosen through one of its open teams; one closed throughout cannot be chosen at all.
 */
export function CommitteeStep({
  committees,
  value,
  onChange,
  errors,
  disabled,
}: {
  committees: RegistrationCommittee[]
  value: CommitteeChoice
  onChange: (next: CommitteeChoice) => void
  errors: CommitteeErrors
  disabled: boolean
}) {
  const { t } = useI18n()
  const c = t.platform.registerPage.committee
  const text = useCommitteeText()
  const uid = useId()
  const [query, setQuery] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const anyOpen = committees.some(acceptsRegistrants)
  const chosen = committees.find((x) => x.id === value.committee) ?? null

  const options = useMemo(() => {
    const all = [
      { value: SOCIETY_ONLY, label: c.societyOnly, hint: c.societyOnlyHint, disabled: false },
      ...committees.map((x) => ({
        value: x.id,
        label: text.name(x),
        hint: !acceptsRegistrants(x) ? c.unavailableOption : x.open ? '' : c.teamsOnly,
        disabled: !acceptsRegistrants(x),
        search: `${x.name.en} ${x.name.ar ?? ''} ${text.name(x)}`.toLowerCase(),
      })),
    ]
    const q = (query ?? '').trim().toLowerCase()
    return q ? all.filter((o) => ('search' in o ? o.search : o.label.toLowerCase()).includes(q)) : all
  }, [committees, query, c, text])

  const selectedLabel = value.committee === SOCIETY_ONLY ? c.societyOnly : chosen ? text.name(chosen) : ''
  const choose = (committee: string) => {
    // A new committee starts its team choice again; the committee itself is the default when allowed.
    const next = committees.find((x) => x.id === committee)
    onChange({ committee, team: next && next.open && next.teams.length ? NO_TEAM : '' })
    setQuery(null)
    setOpen(false)
  }

  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((i) => (options.length ? (i + step + options.length) % options.length : 0))
    } else if (event.key === 'Enter') {
      if (!open) return
      event.preventDefault()
      const option = options[active]
      if (option && !option.disabled) choose(option.value)
    } else if (event.key === 'Escape') {
      setOpen(false)
      setQuery(null)
    }
  }

  const listId = `${uid}-committees`
  const optionId = (i: number) => `${uid}-option-${i}`
  const teamsField = chosen && acceptsRegistrants(chosen) && chosen.teams.length > 0

  return (
    <div className={styles.committeeStep}>
      <div className={styles.stepIntro}>
        <p className={styles.separate}>{c.separate}</p>
        {!anyOpen ? (
          <p className="preview-note" role="status">
            <span className="status-dot" aria-hidden="true" />
            <span>{c.noneOpen}</span>
          </p>
        ) : null}
      </div>

      <ul className={styles.committeeGrid} aria-label={c.title}>
        {committees.map((x) => {
          const accepts = acceptsRegistrants(x)
          const description = text.describe(x.description)
          const selected = value.committee === x.id
          return (
            <li key={x.id}>
              <article className={styles.committeeCard} data-selected={selected || undefined} data-closed={!accepts || undefined}>
                <header className={styles.committeeHead}>
                  <h3 className={styles.committeeName}>{text.name(x)}</h3>
                  <span className={styles.committeeStatus} data-state={x.open ? 'open' : accepts ? 'teams' : 'closed'}>
                    {x.open ? c.open : accepts ? c.teamsOnly : c.closed}
                  </span>
                </header>
                <p className={styles.committeeText} lang={text.lang(x.description)} dir="auto" data-empty={!description || undefined}>
                  {description ?? c.noDescription}
                </p>
                {x.teams.length ? (
                  <div className={styles.committeeTeams}>
                    <p className={styles.teamsLabel}>{c.teams}</p>
                    <ul>
                      {x.teams.map((tm) => {
                        const about = text.describe(tm.description)
                        return (
                          <li key={tm.id} data-closed={!tm.open || undefined}>
                            <span className={styles.teamName}>{text.teamName(tm.name)}</span>
                            {!tm.open ? <span className={styles.teamClosed}>{c.closed}</span> : null}
                            {about ? (
                              <span className={styles.teamText} lang={text.lang(tm.description)} dir="auto">
                                {about}
                              </span>
                            ) : null}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ) : (
                  <p className={styles.committeeNote}>{c.noTeams}</p>
                )}
                <button
                  type="button"
                  className={`btn ${selected ? 'btn--primary' : 'btn--secondary'} btn--compact ${styles.committeeChoose}`}
                  disabled={!accepts || disabled}
                  aria-pressed={selected}
                  onClick={() => choose(x.id)}
                >
                  {selected ? c.selected : c.selectCard(text.name(x))}
                </button>
              </article>
            </li>
          )
        })}
      </ul>

      <div className={styles.choiceRow}>
        <div className={styles.field} data-invalid={Boolean(errors.committee) || undefined}>
          <label htmlFor={`${uid}-committee`}>{c.choose}</label>
          <p id={`${uid}-committee-hint`} className={styles.hint}>
            {c.chooseHint}
          </p>
          <div className={styles.combo}>
            <input
              id={`${uid}-committee`}
              role="combobox"
              aria-expanded={open}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={open && options[active] ? optionId(active) : undefined}
              aria-invalid={Boolean(errors.committee)}
              aria-describedby={[`${uid}-committee-hint`, errors.committee ? `${uid}-committee-error` : ''].filter(Boolean).join(' ')}
              autoComplete="off"
              placeholder={c.placeholder}
              value={query ?? selectedLabel}
              disabled={disabled}
              onChange={(e) => {
                setQuery(e.target.value)
                setOpen(true)
                setActive(0)
              }}
              onFocus={() => setOpen(true)}
              onBlur={() => {
                setOpen(false)
                setQuery(null)
              }}
              onKeyDown={onKey}
            />
            {open ? (
              <ul id={listId} role="listbox" className={styles.comboList}>
                {options.length === 0 ? (
                  <li className={styles.comboEmpty} role="presentation">
                    {c.noMatches}
                  </li>
                ) : (
                  options.map((o, i) => (
                    <li
                      key={o.value}
                      id={optionId(i)}
                      role="option"
                      aria-selected={value.committee === o.value}
                      aria-disabled={o.disabled || undefined}
                      data-active={i === active || undefined}
                      className={styles.comboOption}
                      // Keep the focus in the input while choosing with the pointer.
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => {
                        if (!o.disabled) choose(o.value)
                      }}
                    >
                      <span>{o.label}</span>
                      {o.hint ? <span className={styles.comboHint}>{o.hint}</span> : null}
                    </li>
                  ))
                )}
              </ul>
            ) : null}
          </div>
          {errors.committee ? (
            <p id={`${uid}-committee-error`} className={styles.error}>
              {errors.committee}
            </p>
          ) : null}
        </div>

        {teamsField ? (
          <div className={styles.field} data-invalid={Boolean(errors.team) || undefined}>
            <label htmlFor={`${uid}-team`}>{c.team}</label>
            <p id={`${uid}-team-hint`} className={styles.hint}>
              {chosen.open ? c.teamOptional : c.teamRequired}
            </p>
            <select
              id={`${uid}-team`}
              value={value.team}
              disabled={disabled}
              aria-invalid={Boolean(errors.team)}
              aria-describedby={[`${uid}-team-hint`, errors.team ? `${uid}-team-error` : ''].filter(Boolean).join(' ')}
              onChange={(e) => onChange({ committee: value.committee, team: e.target.value })}
            >
              {chosen.open ? <option value={NO_TEAM}>{c.noTeam}</option> : <option value="">{c.teamPlaceholder}</option>}
              {chosen.teams.map((tm) => (
                <option key={tm.id} value={tm.id} disabled={!tm.open}>
                  {text.teamName(tm.name)}
                  {tm.open ? '' : ` (${c.unavailableOption})`}
                </option>
              ))}
            </select>
            {errors.team ? (
              <p id={`${uid}-team-error`} className={styles.error}>
                {errors.team}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}
