'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useI18n } from '@/components/i18n/I18nProvider'
import { StatusBadge, type StatusTone } from '@/components/platform/Platform'
import { IconArrowRight } from '@/components/ui/icons'
import { CERTIFICATE_NUMBER, verifyCertificate, type Verification } from '@/lib/core-api/certificates'
import { certificateCenterCopy } from '@/lib/i18n/dictionaries/pages/certificate-center'
import styles from './Certificates.module.css'

const TONE: Record<Verification['status'], StatusTone> = { valid: 'positive', revoked: 'negative', replaced: 'waiting' }

/**
 * Public verification (Core ADR 0033): a number typed in or read from a certificate's QR code is
 * checked against Core from the visitor's own browser. Only what the certificate itself shows is
 * returned, never an email.
 */
export function VerifyPanel({ baseUrl, initialNumber, headingLevel = 2 }: { baseUrl: string | null; initialNumber?: string | null; headingLevel?: 1 | 2 }) {
  const { locale, intl } = useI18n()
  const c = certificateCenterCopy[locale]
  const [number, setNumber] = useState(initialNumber ?? '')
  const [state, setState] = useState<{ kind: 'idle' | 'checking' | 'format' | 'none' | 'limited' | 'error' } | { kind: 'found'; result: Verification }>({
    kind: 'idle',
  })
  const check = useCallback(
    async (value: string) => {
      const n = value.trim().toUpperCase()
      if (!CERTIFICATE_NUMBER.test(n)) return setState({ kind: 'format' })
      if (!baseUrl) return setState({ kind: 'error' })
      setState({ kind: 'checking' })
      const result = await verifyCertificate(baseUrl, n)
      if (result.ok) setState({ kind: 'found', result: result.data })
      else setState({ kind: result.status === 404 ? 'none' : result.status === 429 ? 'limited' : 'error' })
    },
    [baseUrl],
  )
  useEffect(() => {
    if (!initialNumber) return
    const id = setTimeout(() => void check(initialNumber), 0)
    return () => clearTimeout(id)
  }, [initialNumber, check])
  const date = (iso: string | null) =>
    iso ? new Intl.DateTimeFormat(intl, { dateStyle: 'long', timeZone: 'Asia/Muscat' }).format(new Date(iso.length === 10 ? `${iso}T12:00:00+04:00` : iso)) : ''
  const Heading = headingLevel === 1 ? 'h1' : 'h2'
  return (
    <section className={styles.verify} aria-labelledby="verify-title">
      <Heading id="verify-title" className={styles.verifyTitle}>
        {c.verifyTitle}
      </Heading>
      <p className={styles.verifyLead}>{c.verifyLead}</p>
      <form
        className={styles.verifyForm}
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          void check(number)
        }}
      >
        <label htmlFor="verify-number" className={styles.verifyLabel}>
          {c.verifyLabel}
        </label>
        <div className={styles.verifyRow}>
          <input
            id="verify-number"
            value={number}
            dir="ltr"
            autoComplete="off"
            spellCheck={false}
            maxLength={40}
            placeholder={c.verifyPlaceholder}
            onChange={(e) => setNumber(e.target.value.toUpperCase())}
            aria-invalid={state.kind === 'format'}
            aria-describedby="verify-hint"
          />
          <button type="submit" className="btn btn--primary" disabled={state.kind === 'checking'}>
            {state.kind === 'checking' ? c.verifying : c.verify}
          </button>
        </div>
        <p id="verify-hint" className={state.kind === 'format' ? styles.verifyError : styles.verifyTip}>
          {c.verifyFormat}
        </p>
      </form>
      <div aria-live="polite">
        {(state.kind === 'none' || state.kind === 'limited' || state.kind === 'error') && (
          <div className={styles.verifyResult} data-kind="none">
            <p className={styles.verifyResultTitle}>{state.kind === 'none' ? c.verifyNone : state.kind === 'limited' ? c.verifyLimited : c.verifyUnavailable}</p>
            {state.kind === 'none' && <p className={styles.verifyTip}>{c.verifyNoneBody}</p>}
          </div>
        )}
        {state.kind === 'found' && (
          <div className={styles.verifyResult} data-kind={state.result.status === 'valid' ? 'valid' : 'revoked'}>
            <p className={styles.verifyResultTitle}>
              {c.verifyFound}
              <StatusBadge tone={TONE[state.result.status]}>{c.verdict[state.result.status]}</StatusBadge>
            </p>
            <dl className={styles.verifyFacts}>
              <div>
                <dt>{c.awardedTo}</dt>
                <dd dir="auto">{state.result.recipientName}</dd>
              </div>
              <div>
                <dt>{c.certificate}</dt>
                <dd dir="auto">
                  {state.result.title}
                  {state.result.activityName ? ` · ${state.result.activityName}` : ''}
                </dd>
              </div>
              <div>
                <dt>{c.issuer}</dt>
                <dd dir="auto">{state.result.issuer}</dd>
              </div>
              <div>
                <dt>{c.issued}</dt>
                <dd>{date(state.result.issuedAt)}</dd>
              </div>
              <div>
                <dt>{c.number}</dt>
                <dd className={styles.fileCode}>{state.result.number}</dd>
              </div>
              {state.result.replacedBy && (
                <div>
                  <dt>{c.replacedBy}</dt>
                  <dd className={styles.fileCode}>{state.result.replacedBy}</dd>
                </div>
              )}
            </dl>
            <p className={styles.verifyTip}>{c.verdictNote[state.result.status]}</p>
            {state.result.replacedBy && (
              <Link href={`/certificates/verify/${encodeURIComponent(state.result.replacedBy)}`} className={styles.verifyLink}>
                {c.openReplacement}
                <IconArrowRight className="btn__arrow" />
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
