'use client'

import type { ReactNode } from 'react'
import { acceptFor } from '@/lib/core-api/forms'
import { localized, shownLanguage, TEXT_DEFAULT, type Item, type Language, type Text } from '@/lib/forms/rules'
import type { RegistrationFormsCopy } from '@/lib/i18n/dictionaries/pages/registration-forms'
import styles from './Forms.module.css'

/** What a question's input holds while the visitor answers (converted to an answer on sending). */
export type RawValue = string | string[] | boolean
export type FileState = { status: 'uploading' | 'ready' | 'error'; name: string; uploadId?: string; error?: string }

/** Text the organizers wrote, in the visitor's language or (marked as such) the other one. */
export function FormText({ text, lang, as: Tag = 'span', className }: { text: Text | undefined; lang: Language; as?: 'span' | 'p' | 'h1' | 'h2' | 'h3'; className?: string }) {
  const value = localized(text, lang)
  if (!value) return null
  const shown = shownLanguage(text, lang)
  return (
    <Tag className={className} lang={shown === lang ? undefined : shown} dir={shown === lang ? undefined : 'auto'}>
      {value}
    </Tag>
  )
}

function Marker({ required, copy }: { required: boolean; copy: RegistrationFormsCopy }) {
  return required ? (
    <span className={styles.requiredMark}>
      <span aria-hidden="true"> *</span>
      <span className="visually-hidden"> ({copy.required})</span>
    </span>
  ) : (
    <span className={styles.optionalMark}> ({copy.optional})</span>
  )
}

function ErrorText({ id, message }: { id: string; message: string | null }) {
  return message ? (
    <p id={id} className={styles.fieldError}>
      {message}
    </p>
  ) : null
}

/** One layout item or question. */
export function FormItem({
  item,
  baseId,
  lang,
  copy,
  value,
  error,
  disabled,
  file,
  onChange,
  onFile,
  register,
}: {
  item: Item
  baseId: string
  lang: Language
  copy: RegistrationFormsCopy
  value: RawValue | undefined
  error: string | null
  disabled: boolean
  file?: FileState
  onChange: (value: RawValue | undefined) => void
  onFile: (file: File | null) => void
  /** The element that takes the focus when this question has a problem. */
  register: (el: HTMLElement | null) => void
}) {
  const id = `${baseId}-${item.id}`
  if (item.type === 'section')
    return (
      <div className={styles.section}>
        <FormText text={item.label} lang={lang} as="h2" className={styles.sectionTitle} />
        <FormText text={item.help} lang={lang} as="p" className={styles.help} />
      </div>
    )
  if (item.type === 'description') return <FormText text={item.help} lang={lang} as="p" className={styles.description} />
  if (item.type === 'page_break') return null

  const required = item.required === true
  const helpId = `${id}-help`
  const errorId = `${id}-error`
  const hasHelp = Boolean(localized(item.help, lang))
  const described = [hasHelp ? helpId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined
  const help = hasHelp ? <FormText text={item.help} lang={lang} as="p" className={styles.help} /> : null
  const helpBlock = help ? <div id={helpId}>{help}</div> : null
  const label = <FormText text={item.label} lang={lang} />
  const text = typeof value === 'string' ? value : ''
  const common = { disabled, 'aria-invalid': Boolean(error), 'aria-describedby': described, 'aria-required': required || undefined }

  const single = (children: ReactNode) => (
    <div className={styles.field} data-invalid={error ? '' : undefined}>
      <label htmlFor={id}>
        {label}
        <Marker required={required} copy={copy} />
      </label>
      {helpBlock}
      {children}
      <ErrorText id={errorId} message={error} />
    </div>
  )
  const group = (children: ReactNode, note?: string) => (
    <fieldset className={styles.group} data-invalid={error ? '' : undefined} aria-describedby={described}>
      <legend>
        {label}
        <Marker required={required} copy={copy} />
      </legend>
      {helpBlock}
      {note && <p className={styles.help}>{note}</p>}
      {children}
      <ErrorText id={errorId} message={error} />
    </fieldset>
  )

  switch (item.type) {
    case 'short_text':
    case 'email':
    case 'phone':
      return single(
        <input
          ref={register}
          id={id}
          type={item.type === 'email' ? 'email' : item.type === 'phone' ? 'tel' : 'text'}
          dir={item.type === 'short_text' ? 'auto' : 'ltr'}
          inputMode={item.type === 'email' ? 'email' : item.type === 'phone' ? 'tel' : undefined}
          autoComplete={item.type === 'email' ? 'email' : item.type === 'phone' ? 'tel' : 'off'}
          placeholder={item.type === 'phone' ? '+968 9123 4567' : undefined}
          maxLength={item.type === 'short_text' ? (item.validation?.maxLength ?? TEXT_DEFAULT.short_text) : item.type === 'email' ? 254 : 32}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          {...common}
        />,
      )
    case 'long_text':
      return single(
        <textarea
          ref={register}
          id={id}
          dir="auto"
          rows={5}
          maxLength={item.validation?.maxLength ?? TEXT_DEFAULT.long_text}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          {...common}
        />,
      )
    case 'number':
      return single(
        <input
          ref={register}
          id={id}
          type="number"
          dir="ltr"
          inputMode={item.validation?.integer ? 'numeric' : 'decimal'}
          step={item.validation?.integer ? 1 : 'any'}
          min={typeof item.validation?.min === 'number' ? item.validation.min : undefined}
          max={typeof item.validation?.max === 'number' ? item.validation.max : undefined}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          {...common}
        />,
      )
    case 'date':
      return single(
        <input
          ref={register}
          id={id}
          type="date"
          dir="ltr"
          min={typeof item.validation?.min === 'string' ? item.validation.min : undefined}
          max={typeof item.validation?.max === 'string' ? item.validation.max : undefined}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          {...common}
        />,
      )
    case 'dropdown':
      return single(
        <select ref={register} id={id} value={text} onChange={(e) => onChange(e.target.value || undefined)} {...common}>
          <option value="">{copy.choose}</option>
          {item.options?.map((o) => (
            <option key={o.id} value={o.id}>
              {localized(o.label, lang)}
            </option>
          ))}
        </select>,
      )
    case 'single_choice':
      return group(
        <div className={styles.choices}>
          {item.options?.map((o, i) => (
            <label key={o.id} className={styles.choice}>
              <input
                ref={i === 0 ? register : undefined}
                type="radio"
                name={id}
                value={o.id}
                checked={text === o.id}
                onChange={() => onChange(o.id)}
                disabled={disabled}
              />
              <FormText text={o.label} lang={lang} />
            </label>
          ))}
        </div>,
      )
    case 'multiple_choice': {
      const picked = Array.isArray(value) ? value : []
      const min = item.validation?.minSelected ?? 0
      const max = item.validation?.maxSelected
      return group(
        <div className={styles.choices}>
          {item.options?.map((o, i) => (
            <label key={o.id} className={styles.choice}>
              <input
                ref={i === 0 ? register : undefined}
                type="checkbox"
                value={o.id}
                checked={picked.includes(o.id)}
                onChange={(e) => {
                  // Kept in the form's own order, whatever order they were ticked in.
                  const next = e.target.checked ? [...picked, o.id] : picked.filter((p) => p !== o.id)
                  const ordered = (item.options ?? []).map((x) => x.id).filter((x) => next.includes(x))
                  onChange(ordered.length ? ordered : undefined)
                }}
                disabled={disabled}
                aria-invalid={Boolean(error)}
              />
              <FormText text={o.label} lang={lang} />
            </label>
          ))}
        </div>,
        max !== undefined || min > 0 ? copy.chooseUpTo(min, max ?? item.options?.length ?? 50) : undefined,
      )
    }
    case 'yes_no':
      return group(
        <div className={`${styles.choices} ${styles.inline}`}>
          {([true, false] as const).map((answer, i) => (
            <label key={String(answer)} className={styles.choice}>
              <input
                ref={i === 0 ? register : undefined}
                type="radio"
                name={id}
                checked={value === answer}
                onChange={() => onChange(answer)}
                disabled={disabled}
              />
              <span>{answer ? copy.yes : copy.no}</span>
            </label>
          ))}
        </div>,
      )
    case 'consent':
      return (
        <div className={styles.field} data-invalid={error ? '' : undefined}>
          {helpBlock}
          <label className={`${styles.choice} ${styles.consent}`}>
            <input
              ref={register}
              id={id}
              type="checkbox"
              checked={value === true}
              onChange={(e) => onChange(e.target.checked ? true : undefined)}
              {...common}
            />
            <span>
              {label}
              <Marker required={required} copy={copy} />
            </span>
          </label>
          <ErrorText id={errorId} message={error} />
        </div>
      )
    case 'file': {
      const kinds = item.validation?.types ?? ['pdf', 'image']
      const typesNote = copy.fileTypes(kinds.map((k) => copy.fileKinds[k]).join(lang === 'ar' ? ' أو ' : ' or '))
      return group(
        <div className={styles.file}>
          {file && (
            <p className={styles.fileName} role="status" data-state={file.status}>
              <span dir="auto">{file.name}</span>
              <span className={styles.fileState}>{file.status === 'uploading' ? copy.uploading : file.status === 'ready' ? copy.uploaded : ''}</span>
            </p>
          )}
          <div className={styles.fileActions}>
            <label className={`btn btn--secondary btn--compact ${styles.fileButton}`} data-disabled={disabled || file?.status === 'uploading' ? '' : undefined}>
              <input
                ref={register}
                id={id}
                type="file"
                className="visually-hidden"
                accept={acceptFor(kinds)}
                disabled={disabled || file?.status === 'uploading'}
                aria-invalid={Boolean(error)}
                aria-describedby={described}
                onChange={(e) => {
                  const chosen = e.target.files?.[0] ?? null
                  // The same file can be chosen again after a failure.
                  e.target.value = ''
                  if (chosen) onFile(chosen)
                }}
              />
              {file?.status === 'ready' ? copy.replaceFile : copy.chooseFile}
            </label>
            {file && file.status !== 'uploading' && (
              <button type="button" className={styles.quiet} onClick={() => onFile(null)} disabled={disabled}>
                {copy.removeFile}
              </button>
            )}
          </div>
        </div>,
        typesNote,
      )
    }
    default:
      return null
  }
}

export type TeamDraft = { name: string; members: { name: string; email: string }[] }

/** The team block: its name and the teammates (the registrant is the first member). */
export function TeamFields({
  baseId,
  copy,
  team,
  min,
  max,
  membersOnly,
  disabled,
  errors,
  onChange,
  register,
}: {
  baseId: string
  copy: RegistrationFormsCopy
  team: TeamDraft
  min: number
  max: number
  membersOnly: boolean
  disabled: boolean
  errors: Record<string, string>
  onChange: (team: TeamDraft) => void
  register: (key: string, el: HTMLElement | null) => void
}) {
  const setMember = (i: number, patch: Partial<{ name: string; email: string }>) =>
    onChange({ ...team, members: team.members.map((m, j) => (j === i ? { ...m, ...patch } : m)) })
  const sizeError = errors['team.members']
  return (
    <fieldset className={styles.team} aria-describedby={`${baseId}-team-note`}>
      <legend className={styles.sectionTitle}>{copy.teamTitle}</legend>
      <p id={`${baseId}-team-note`} className={styles.help}>
        {copy.teamSize(min, max)} {membersOnly ? copy.teamMembersOnly : ''}
      </p>
      <div className={styles.field} data-invalid={errors['team.name'] ? '' : undefined}>
        <label htmlFor={`${baseId}-team-name`}>
          {copy.teamName}
          <Marker required copy={copy} />
        </label>
        <input
          ref={(el) => register('team.name', el)}
          id={`${baseId}-team-name`}
          dir="auto"
          maxLength={120}
          value={team.name}
          disabled={disabled}
          onChange={(e) => onChange({ ...team, name: e.target.value })}
          aria-invalid={Boolean(errors['team.name'])}
          aria-describedby={errors['team.name'] ? `${baseId}-team-name-error` : undefined}
        />
        <ErrorText id={`${baseId}-team-name-error`} message={errors['team.name'] ?? null} />
      </div>
      <ol className={styles.teammates}>
        {team.members.map((m, i) => {
          const key = `team.members.${i}`
          const error = errors[key] ?? null
          return (
            <li key={i} className={styles.teammate} data-invalid={error ? '' : undefined}>
              <p className={styles.teammateTitle}>{copy.teammate(i + 1)}</p>
              <div className={styles.teammateFields}>
                <div className={styles.field}>
                  <label htmlFor={`${baseId}-${key}-name`}>{copy.teammateName}</label>
                  <input
                    ref={(el) => register(key, el)}
                    id={`${baseId}-${key}-name`}
                    dir="auto"
                    autoComplete="off"
                    maxLength={200}
                    value={m.name}
                    disabled={disabled}
                    onChange={(e) => setMember(i, { name: e.target.value })}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `${baseId}-${key}-error` : undefined}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor={`${baseId}-${key}-email`}>{copy.teammateEmail}</label>
                  <input
                    id={`${baseId}-${key}-email`}
                    type="email"
                    dir="ltr"
                    inputMode="email"
                    autoComplete="off"
                    maxLength={254}
                    value={m.email}
                    disabled={disabled}
                    onChange={(e) => setMember(i, { email: e.target.value })}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `${baseId}-${key}-error` : undefined}
                  />
                </div>
              </div>
              <ErrorText id={`${baseId}-${key}-error`} message={error} />
              {team.members.length + 1 > min && (
                <button type="button" className={styles.quiet} disabled={disabled} onClick={() => onChange({ ...team, members: team.members.filter((_, j) => j !== i) })}>
                  {copy.removeTeammate}
                </button>
              )}
            </li>
          )
        })}
      </ol>
      {team.members.length + 1 < max && (
        <button
          type="button"
          className="btn btn--secondary btn--compact"
          disabled={disabled}
          onClick={() => onChange({ ...team, members: [...team.members, { name: '', email: '' }] })}
        >
          {copy.addTeammate}
        </button>
      )}
      {sizeError && (
        <p className={styles.fieldError} role="alert">
          {sizeError}
        </p>
      )}
    </fieldset>
  )
}
