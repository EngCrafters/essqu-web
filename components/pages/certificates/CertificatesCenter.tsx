'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChipGroup, SearchField, Skeleton, StateMessage } from '@/components/discovery/Discovery'
import { useI18n } from '@/components/i18n/I18nProvider'
import { StatusBadge, type StatusTone } from '@/components/platform/Platform'
import { downloadOwnCertificate, fetchOwnCertificates, saveBlob, type OwnCertificate } from '@/lib/core-api/certificates'
import { certificateCenterCopy } from '@/lib/i18n/dictionaries/pages/certificate-center'
import type { MemberAuthSettings } from '@/lib/member-auth/client'
import { useMemberAccount } from '@/lib/member-auth/account'
import styles from './Certificates.module.css'
import { VerifyPanel } from './VerifyPanel'

const TONE: Record<OwnCertificate['status'], StatusTone> = { issued: 'positive', processing: 'waiting', revoked: 'negative' }
const group = (kind: OwnCertificate['kind']) => (kind === 'event' || kind === 'automatic' ? 'event' : kind === 'project' ? 'project' : 'other')

/** The member's certificate list with download, used by the Certificates Center and the profile. */
export function useOwnCertificates(authSettings: MemberAuthSettings | null, baseUrl: string | null) {
  const { account } = useMemberAccount()
  const member = account.status === 'signed-in' && account.kind === 'member'
  const [state, setState] = useState<{ kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; list: OwnCertificate[] }>({ kind: 'loading' })
  const load = useCallback(async () => {
    if (!authSettings || !baseUrl) return setState({ kind: 'error' })
    setState({ kind: 'loading' })
    const result = await fetchOwnCertificates(authSettings, baseUrl)
    setState(result.ok ? { kind: 'ready', list: result.data } : { kind: 'error' })
  }, [authSettings, baseUrl])
  useEffect(() => {
    if (!member) return
    const id = setTimeout(() => void load(), 0)
    return () => clearTimeout(id)
  }, [member, load])
  // A certificate still being prepared is ready a moment later.
  useEffect(() => {
    if (state.kind !== 'ready' || !state.list.some((c) => c.status === 'processing')) return
    const id = setTimeout(() => void load(), 4000)
    return () => clearTimeout(id)
  }, [state, load])
  return { account, member, state, load }
}

export function CertificateRecord({
  certificate,
  authSettings,
  baseUrl,
  compact = false,
}: {
  certificate: OwnCertificate
  authSettings: MemberAuthSettings | null
  baseUrl: string | null
  compact?: boolean
}) {
  const { locale, intl } = useI18n()
  const c = certificateCenterCopy[locale]
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const date = certificate.issuedAt ? new Intl.DateTimeFormat(intl, { dateStyle: 'medium', timeZone: 'Asia/Muscat' }).format(new Date(certificate.issuedAt)) : ''
  return (
    <article className={styles.record} data-status={certificate.status}>
      <div className={styles.recordMain}>
        <p className={styles.recordTitle} dir="auto">
          {certificate.title}
        </p>
        {certificate.activityName && (
          <p className={styles.recordActivity} dir="auto">
            {c.activity} {certificate.activityName}
          </p>
        )}
        <p className={styles.fileRow}>
          <StatusBadge tone={TONE[certificate.status]}>{c.statuses[certificate.status]}</StatusBadge>
          <span className={styles.fileCode}>{certificate.number}</span>
        </p>
        {!compact && (
          <p className={styles.recordMeta} dir="auto">
            {c.issuer} {certificate.committee}
            {date ? ` · ${c.issued} ${date}` : ''}
          </p>
        )}
        {certificate.status === 'processing' && <p className={styles.recordMeta}>{c.preparing}</p>}
        {certificate.status === 'revoked' && <p className={styles.recordMeta}>{certificate.replacedBy ? c.replacedNote(certificate.replacedBy) : c.revokedNote}</p>}
        {failed && (
          <p role="alert" className={styles.verifyError}>
            {c.downloadFailed}
          </p>
        )}
      </div>
      <div className={styles.recordActions}>
        {certificate.status === 'issued' && (
          <button
            type="button"
            className="btn btn--primary btn--compact"
            disabled={busy || !authSettings || !baseUrl}
            onClick={async () => {
              setBusy(true)
              setFailed(false)
              const result = await downloadOwnCertificate(authSettings!, baseUrl!, certificate)
              setBusy(false)
              if (result.ok) saveBlob(result.data.blob, result.data.filename)
              else setFailed(true)
            }}
          >
            {busy ? c.downloading : c.download}
          </button>
        )}
        {certificate.status !== 'processing' && (
          <Link href={`/certificates/verify/${encodeURIComponent(certificate.number)}`} className="btn btn--quiet btn--compact">
            {c.verifyLink}
          </Link>
        )}
      </div>
    </article>
  )
}

/** /certificates: the member's library and public verification (Core ADR 0033). */
export function CertificatesCenter({ authSettings, baseUrl }: { authSettings: MemberAuthSettings | null; baseUrl: string | null }) {
  const { locale } = useI18n()
  const c = certificateCenterCopy[locale]
  const { account, member, state, load } = useOwnCertificates(authSettings, baseUrl)
  const [query, setQuery] = useState('')
  const [kinds, setKinds] = useState<string[]>([])
  const [statuses, setStatuses] = useState<string[]>([])
  const list = useMemo(() => (state.kind === 'ready' ? state.list : []), [state])
  const matches = (x: OwnCertificate, skip?: 'kind' | 'status') =>
    (!query.trim() || `${x.title} ${x.activityName ?? ''} ${x.number} ${x.committee}`.toLowerCase().includes(query.trim().toLowerCase())) &&
    (skip === 'kind' || !kinds.length || kinds.includes(group(x.kind))) &&
    (skip === 'status' || !statuses.length || statuses.includes(x.status))
  const shown = list.filter((x) => matches(x))
  const toggle = (set: (f: (v: string[]) => string[]) => void, value: string) => set((v) => (v.includes(value) ? v.filter((x) => x !== value) : [...v, value]))
  return (
    <div className={styles.vaultGrid}>
      <section className={styles.library} aria-labelledby="mine-title">
        <h2 id="mine-title" className={styles.verifyTitle}>
          {c.mine}
        </h2>
        {account.status === 'unknown' || (account.status === 'signed-in' && account.kind === 'checking') ? (
          <Skeleton style={{ height: 120, width: '100%' }} />
        ) : !member ? (
          <StateMessage
            kind="empty"
            title={account.status === 'signed-in' ? c.emptyTitle : c.signInTitle}
            body={account.status === 'signed-in' ? c.applicantBody : c.signInBody}
            action={
              account.status === 'signed-in' ? undefined : (
                <Link href={`/login?next=${encodeURIComponent('/certificates')}`} className="btn btn--primary">
                  {c.signIn}
                </Link>
              )
            }
          />
        ) : state.kind === 'loading' ? (
          <Skeleton style={{ height: 160, width: '100%' }} />
        ) : state.kind === 'error' ? (
          <StateMessage
            kind="error"
            title={c.errorTitle}
            body={c.errorBody}
            action={
              <button type="button" className="btn btn--secondary" onClick={() => void load()}>
                {c.retry}
              </button>
            }
          />
        ) : list.length === 0 ? (
          <StateMessage kind="empty" title={c.emptyTitle} body={c.emptyBody} />
        ) : (
          <>
            <div className={styles.libraryHead}>
              <SearchField value={query} onChange={setQuery} placeholder={c.searchPlaceholder} label={c.search} />
              <div className={styles.libraryFilters}>
                <ChipGroup
                  label={c.kindLabel}
                  options={(['event', 'project', 'other'] as const)
                    .filter((k) => list.some((x) => group(x.kind) === k))
                    .map((k) => ({ value: k, label: c.kinds[k], count: list.filter((x) => group(x.kind) === k && matches(x, 'kind')).length }))}
                  selected={kinds}
                  onToggle={(v) => toggle(setKinds, v)}
                />
                <ChipGroup
                  label={c.statusLabel}
                  options={(['issued', 'processing', 'revoked'] as const)
                    .filter((s) => list.some((x) => x.status === s))
                    .map((s) => ({ value: s, label: c.statuses[s], count: list.filter((x) => x.status === s && matches(x, 'status')).length }))}
                  selected={statuses}
                  onToggle={(v) => toggle(setStatuses, v)}
                />
              </div>
              <p className={styles.recordMeta} aria-live="polite">
                {c.count(shown.length)}
              </p>
            </div>
            <ul className={styles.records}>
              {shown.map((x) => (
                <li key={x.id}>
                  <CertificateRecord certificate={x} authSettings={authSettings} baseUrl={baseUrl} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <VerifyPanel baseUrl={baseUrl} />
    </div>
  )
}
