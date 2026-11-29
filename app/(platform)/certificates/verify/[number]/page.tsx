import type { Metadata } from 'next'
import { VerifyPanel } from '@/components/pages/certificates/VerifyPanel'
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
  return { title: `${c.verifyTitle} · ${c.metaTitle}`, robots: { index: false, follow: false }, referrer: 'no-referrer' }
}

/** Where a certificate's QR code leads (Core ADR 0033): its verification, checked from this browser. */
export default async function VerifyCertificatePage({ params }: { params: Promise<{ number: string }> }) {
  if (gatePage('certificates') === 'coming-soon') return <ComingSoon module="certificates" />
  const { number } = await params
  const value = decodeURIComponent(number).toUpperCase().slice(0, 40)
  return (
    <section className={styles.vault}>
      <div className="container" style={{ maxWidth: '44rem' }}>
        <VerifyPanel baseUrl={getRegistrationBaseUrl()} initialNumber={value} headingLevel={1} />
      </div>
    </section>
  )
}
