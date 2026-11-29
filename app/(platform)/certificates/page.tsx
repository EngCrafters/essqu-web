import type { Metadata } from 'next'
import { CertificatesCenter } from '@/components/pages/certificates/CertificatesCenter'
import styles from '@/components/pages/certificates/Certificates.module.css'
import { ComingSoon } from '@/components/platform/ComingSoon'
import { gatePage } from '@/lib/page-gate'
import { getRegistrationBaseUrl } from '@/lib/core-api/events.server'
import { certificateCenterCopy } from '@/lib/i18n/dictionaries/pages/certificate-center'
import { getI18n } from '@/lib/i18n/server'
import { getMemberAuthConfig } from '@/lib/member-auth/config.server'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getI18n()
  if (gatePage('certificates') === 'coming-soon')
    return { title: t.platform.comingSoon.metaTitle(t.platform.comingSoon.modules.certificates.name), description: t.platform.comingSoon.modules.certificates.note }
  const c = certificateCenterCopy[locale]
  return { title: c.metaTitle, description: c.metaDescription, referrer: 'no-referrer' }
}

/** The Certificates Center (Core ADR 0033): the member's certificates and public verification. */
export default async function CertificatesPage() {
  if (gatePage('certificates') === 'coming-soon') return <ComingSoon module="certificates" />
  const { locale } = await getI18n()
  const c = certificateCenterCopy[locale]
  return (
    <>
      <header className={styles.vaultHero}>
        <div className={`container ${styles.vaultHeroGrid}`}>
          <div>
            <p className={`${styles.eyebrow} intro-item`}>{c.eyebrow}</p>
            <h1 className={`${styles.title} intro-item`}>{c.title}</h1>
            <p className={`${styles.lead} intro-item`}>{c.lead}</p>
          </div>
        </div>
      </header>
      <section className={styles.vault} aria-label={c.eyebrow}>
        <div className="container">
          <CertificatesCenter authSettings={getMemberAuthConfig()} baseUrl={getRegistrationBaseUrl()} />
        </div>
      </section>
    </>
  )
}
