import type { Metadata } from 'next'
import { LinkDownload } from '@/components/pages/certificates/LinkDownload'
import styles from '@/components/pages/certificates/Certificates.module.css'
import { ComingSoon } from '@/components/platform/ComingSoon'
import { gatePage } from '@/lib/page-gate'
import { getRegistrationBaseUrl } from '@/lib/core-api/events.server'
import { certificateCenterCopy } from '@/lib/i18n/dictionaries/pages/certificate-center'
import { getI18n } from '@/lib/i18n/server'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getI18n()
  const c = certificateCenterCopy[locale]
  return { title: `${c.downloadTitle} · ${c.metaTitle}`, robots: { index: false, follow: false }, referrer: 'no-referrer' }
}

/** The page an external recipient's emailed link opens (Core ADR 0033); no account is needed. */
export default function CertificateDownloadPage() {
  if (gatePage('certificates') === 'coming-soon') return <ComingSoon module="certificates" />
  return (
    <section className={styles.vault}>
      <div className="container">
        <LinkDownload baseUrl={getRegistrationBaseUrl()} />
      </div>
    </section>
  )
}
