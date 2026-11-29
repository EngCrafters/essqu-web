import type { Metadata } from 'next'
import Link from 'next/link'
import { ScrollReveals } from '@/components/motion/ScrollReveals'
import { LeadershipChart } from '@/components/pages/leadership/LeadershipChart'
import styles from '@/components/pages/leadership/Leadership.module.css'
import { ComingSoon } from '@/components/platform/ComingSoon'
import { CtaBand, PlatformHero } from '@/components/platform/Platform'
import { IconArrowRight } from '@/components/ui/icons'
import { getLeadership } from '@/lib/core-api/leadership.server'
import { getI18n } from '@/lib/i18n/server'
import { gatePage } from '@/lib/page-gate'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  if (gatePage('leadership') === 'coming-soon')
    return { title: t.platform.comingSoon.metaTitle(t.platform.comingSoon.modules.leadership.name), description: t.platform.comingSoon.modules.leadership.note }
  return { title: t.platform.leadershipPage.metaTitle, description: t.platform.leadershipPage.metaDescription }
}

/** The society's leadership tree, from Core's current appointments (Core ADR 0034). */
export default async function LeadershipPage() {
  if (gatePage('leadership') === 'coming-soon') return <ComingSoon module="leadership" />
  const { t, locale } = await getI18n()
  const c = t.platform.leadershipPage
  const tree = await getLeadership()
  const leaders = tree ? tree.committees.reduce((n, cm) => n + cm.leaders.length + cm.teams.reduce((m, tm) => m + tm.leaders.length, 0), 0) : 0

  return (
    <>
      <PlatformHero eyebrow={c.eyebrow} title={c.title} lead={<p>{c.lead}</p>} layout="stack" tone="paper">
        <p className={`preview-note ${styles.note}`}>
          <span className="status-dot" aria-hidden="true" />
          <span>{c.updatedNote}</span>
        </p>
      </PlatformHero>

      {tree === null ? (
        <section className="section" aria-live="polite">
          <div className="container">
            <p role="status">
              <strong>{c.unavailableTitle}</strong> {c.unavailableBody}
            </p>
          </div>
        </section>
      ) : (
        <>
          {leaders === 0 && (
            <section className="section" aria-live="polite">
              <div className="container">
                <p role="status">
                  <strong>{c.emptyTitle}</strong> {c.emptyBody}
                </p>
              </div>
            </section>
          )}
          <LeadershipChart tree={tree} locale={locale} c={c} />
        </>
      )}

      <CtaBand title={c.closingTitle} body={c.closingBody}>
        <Link href="/register" className="btn btn--on-dark">
          {c.closingJoin}
          <IconArrowRight className="btn__arrow" />
        </Link>
        <Link href="/about" className="btn btn--outline-dark">
          {c.closingAbout}
        </Link>
      </CtaBand>
      <ScrollReveals />
    </>
  )
}
