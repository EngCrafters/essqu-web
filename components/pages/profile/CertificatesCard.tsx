'use client'

import Link from 'next/link'
import { CertificateRecord, useOwnCertificates } from '@/components/pages/certificates/CertificatesCenter'
import styles from '@/components/pages/certificates/Certificates.module.css'
import { useI18n } from '@/components/i18n/I18nProvider'
import { certificateCenterCopy } from '@/lib/i18n/dictionaries/pages/certificate-center'
import type { MemberAuthSettings } from '@/lib/member-auth/client'

/** The member's latest certificates on their profile (Core ADR 0033), with downloads. */
export function CertificatesCard({ authSettings, coreBase }: { authSettings: MemberAuthSettings | null; coreBase: string | null }) {
  const { locale } = useI18n()
  const c = certificateCenterCopy[locale]
  const { member, state, load } = useOwnCertificates(authSettings, coreBase)
  if (!member) return null
  return (
    <div id="certificates" style={{ display: 'grid', gap: 'var(--space-4)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)' }}>
        <h2 style={{ margin: 0 }}>{c.profileTitle}</h2>
        <Link href="/certificates" className="btn btn--quiet btn--compact">
          {c.profileAll}
        </Link>
      </div>
      {state.kind === 'loading' ? (
        <p role="status" className={styles.recordMeta}>
          {c.verifying}
        </p>
      ) : state.kind === 'error' ? (
        <p role="alert" className={styles.recordMeta}>
          {c.errorTitle}{' '}
          <button type="button" className="btn btn--quiet btn--compact" onClick={() => void load()}>
            {c.retry}
          </button>
        </p>
      ) : state.list.length === 0 ? (
        <p className={styles.recordMeta}>{c.emptyBody}</p>
      ) : (
        <ul className={styles.records}>
          {state.list.slice(0, 4).map((x) => (
            <li key={x.id}>
              <CertificateRecord certificate={x} authSettings={authSettings} baseUrl={coreBase} compact />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
