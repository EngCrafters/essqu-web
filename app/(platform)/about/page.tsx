import { ComingSoon } from '@/components/platform/ComingSoon'
import { gatePage } from '@/lib/page-gate'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import { ScrollReveals } from '@/components/motion/ScrollReveals'
import { Convergence } from '@/components/pages/about/Convergence'
import styles from '@/components/pages/about/About.module.css'
import { RecordChart } from '@/components/pages/about/RecordChart'
import { boardLeadership } from '@/components/pages/leadership/board'
import { LeadershipTree } from '@/components/sections/LeadershipTree'
import { StatsStrip } from '@/components/sections/StatsStrip'
import { CtaBand } from '@/components/platform/Platform'
import { IconArrowRight } from '@/components/ui/icons'
import { ACTIVITIES, leadPhoto } from '@/content/activities'
import { SOCIETY_PHOTOS } from '@/content/media'
import { OVERVIEW } from '@/content/overview'
import { SOCIETY_FACTS } from '@/content/stats'
import { getLeadership } from '@/lib/core-api/leadership.server'
import { recordYears, statsFor } from '@/lib/core-api/statistics'
import { getPublicStatistics } from '@/lib/core-api/statistics.server'
import { getI18n } from '@/lib/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  if (gatePage('about') === 'coming-soon') {
    const soon = t.platform.comingSoon
    return { title: soon.metaTitle(soon.modules.about.name), description: soon.modules.about.note }
  }
  return { title: t.platform.aboutPage.metaTitle, description: t.platform.aboutPage.metaDescription }
}

export default async function AboutPage() {
  if (gatePage('about') === 'coming-soon') return <ComingSoon module="about" />
  const { t, l, locale } = await getI18n()
  const c = t.platform.aboutPage
  const records = SOCIETY_FACTS.filter((f) => f.id === 'exhibitions' || f.id === 'gatherings')
  // Core ADR 0039: the published figures and record, and the Board Administration's appointed leaders.
  const [statistics, tree] = await Promise.all([getPublicStatistics(), getLeadership()])
  const stats = statistics ? statsFor(statistics.pages.about, t.stats.labels) : []
  const currentYear = Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Muscat' }).format(new Date()))
  const record = statistics?.chart ? recordYears(statistics.chart, currentYear) : null
  const board = boardLeadership(tree)

  return (
    <>
      <Convergence>
        <p className={`${styles.eyebrow} intro-item`} style={{ '--i': 0 } as CSSProperties}>
          {c.eyebrow}
        </p>
        <h1 id="about-title" className={`${styles.title} intro-item`} style={{ '--i': 1 } as CSSProperties}>
          {c.title}
        </h1>
        <p className={`${styles.lead} intro-item`} style={{ '--i': 2 } as CSSProperties}>
          {c.lead}
        </p>
        <p className={styles.cue} aria-hidden="true">
          {c.scrollCue}
        </p>
      </Convergence>

      {stats.length > 0 && <StatsStrip stats={stats} />}

      {/* Purpose: the society's own overview, set as a specification. */}
      <section className={`section ${styles.purpose}`} aria-labelledby="purpose-title">
        <div className="container">
          <div className={styles.purposeGrid}>
            <div>
              <p className={styles.eyebrow}>{c.purposeEyebrow}</p>
              <h2 id="purpose-title" className="section-title" data-reveal="heading">
                {l(OVERVIEW.heading)}
              </h2>
            </div>
            <p className={styles.purposeBody} data-reveal="rise">
              {l(OVERVIEW.paragraphs[1]!)}
            </p>
          </div>
          {/* The community the overview describes, in one of the society's own photographs. */}
          <figure className={styles.community} data-reveal="rise">
            <span className={styles.communityFrame}>
              <Image
                src={SOCIETY_PHOTOS.sablah2025.src}
                alt={l(SOCIETY_PHOTOS.sablah2025.alt)}
                fill
                sizes="(min-width: 75rem) 1200px, calc(100vw - 2rem)"
                className={styles.communityPhoto}
                style={{ objectPosition: SOCIETY_PHOTOS.sablah2025.focus }}
              />
            </span>
            <figcaption className={styles.communityCaption}>
              <span className={styles.communityMark} aria-hidden="true" />
              {l(SOCIETY_PHOTOS.sablah2025.caption)}
            </figcaption>
          </figure>
          <ol className={styles.spec} data-reveal="points">
            {OVERVIEW.points.map((p) => (
              <li key={p.id} className={styles.specItem}>
                <span className={styles.specRule} data-part="rule" aria-hidden="true" />
                <h3 className={styles.specTitle} data-part="text">
                  {l(p.title)}
                </h3>
                <p className={styles.specBody} data-part="text">
                  {l(p.body)}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* The six activities as a programme board. */}
      <section className={`section ${styles.activities}`} aria-labelledby="activities-title">
        <div className="container">
          <div className="section-head">
            <div>
              <p className={styles.eyebrow}>{c.activitiesEyebrow}</p>
              <h2 id="activities-title" className="section-title" data-reveal="heading">
                {c.activitiesTitle}
              </h2>
            </div>
            <p className="section-lead" data-reveal="rise">
              {c.activitiesLead}
            </p>
          </div>
          <ol className={styles.board} data-reveal="rows">
            {ACTIVITIES.map((a, i) => {
              const photo = leadPhoto(a)
              const main = locale === 'ar' ? a.nameAr : a.nameEn
              const other = locale === 'ar' ? a.nameEn : a.nameAr
              return (
                <li key={a.id} className={styles.boardRow}>
                  <span data-part="rule" />
                  <Link href={`/activities?category=${a.id}`} className={styles.boardLink} data-part="row" aria-label={c.openArchive(main)}>
                    <span className={styles.boardIndex}>{String(i + 1).padStart(2, '0')}</span>
                    <span className={styles.boardNames}>
                      <span className={styles.boardName}>{main}</span>
                      <span className={styles.boardOfficial} lang={locale === 'ar' ? 'en' : 'ar'}>
                        {other}
                      </span>
                    </span>
                    <span className={styles.boardDesc} data-pending={a.descriptionStatus === 'needs-input' || undefined}>
                      {l(a.description)}
                    </span>
                    {photo && (
                      <span className={styles.boardThumb}>
                        <Image src={photo.src} alt="" fill sizes="144px" />
                      </span>
                    )}
                    <IconArrowRight className={styles.boardArrow} />
                  </Link>
                </li>
              )
            })}
          </ol>
        </div>
      </section>

      {/* The record: activities and projects each year from the founding to today, read left
          to right (right to left in Arabic), with the verified facts beneath. */}
      <section className={`section ${styles.milestones}`} aria-labelledby="milestones-title">
        <div className="container">
          <div className="section-head">
            <div>
              <p className={styles.eyebrow}>{c.milestonesEyebrow}</p>
              <h2 id="milestones-title" className="section-title" data-reveal="heading">
                {c.milestonesTitle}
              </h2>
            </div>
            <p className="section-lead" data-reveal="rise">
              {c.recordLead}
            </p>
          </div>
          {record && <RecordChart years={record} />}
          <dl className={styles.verified}>
            <div>
              <dt>{c.founded}</dt>
              <dd className={styles.markerYear}>{c.foundedYear}</dd>
            </div>
            {records.map((r) => (
              <div key={r.id}>
                <dt>
                  {l(r.label)} <span className={styles.recordTag}>· {c.onRecord}</span>
                </dt>
                <dd>{r.stat.kind === 'count' ? r.stat.value : null}</dd>
              </div>
            ))}
          </dl>
          <p className={styles.recordsNote}>{c.recordsNote}</p>
        </div>
      </section>

      {/* How the society is led: the Board Administration's leaders, drawn by the home page's tree. */}
      <section id="structure" className="section" style={{ borderTop: '1px solid var(--border)', scrollMarginTop: 'var(--nav-height)' }} aria-labelledby="structure-title">
        <div className={`container ${styles.teaser}`}>
          <div>
            <p className={styles.eyebrow}>{c.structureEyebrow}</p>
            <h2 id="structure-title" className="section-title" data-reveal="heading">
              {c.structureTitle}
            </h2>
            <p className="section-lead" style={{ marginTop: 'var(--space-5)' }} data-reveal="rise">
              {c.structureLead}
            </p>
            <Link href="/leadership" className={`btn btn--secondary ${styles.teaserLink}`}>
              {c.structureLink}
              <IconArrowRight className="btn__arrow" />
            </Link>
          </div>
          <div className={styles.leaders}>
            {board ? (
              <LeadershipTree
                leadership={board}
                size="compact"
                labels={{ root: t.leadership.seniorLeadership, second: t.leadership.seniorLeadership }}
              />
            ) : (
              <p className={styles.recordsNote}>
                <strong>{t.leadership.noneStrong}</strong> {t.leadership.noneBody}
              </p>
            )}
          </div>
        </div>
      </section>

      <CtaBand title={c.closingTitle} body={c.closingBody}>
        <Link href="/register" className="btn btn--on-dark">
          {c.closingJoin}
          <IconArrowRight className="btn__arrow" />
        </Link>
        <Link href="/events" className="btn btn--outline-dark">
          {c.closingEvents}
        </Link>
      </CtaBand>
      <ScrollReveals />
    </>
  )
}
