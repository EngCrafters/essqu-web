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
import { trussGeometry } from '@/components/pages/leadership/truss'
import { StatsStrip } from '@/components/sections/StatsStrip'
import { CtaBand } from '@/components/platform/Platform'
import { IconArrowRight } from '@/components/ui/icons'
import { Portrait } from '@/components/ui/Portrait'
import { ACTIVITIES, leadPhoto } from '@/content/activities'
import { SOCIETY_PHOTOS } from '@/content/media'
import { OVERVIEW } from '@/content/overview'
import { SOCIETY_FACTS } from '@/content/stats'
import { COMMITTEES } from '@/content/structure'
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

/** The leadership drawing's frame, in truss units: room above the apex and below the deck. */
const FRAME = { x: -20, y: -330, w: 1240, h: 810 }
/** The President sits above the apex, joined to it by a stem, so the hierarchy reads top-down. */
const PRESIDENT_SEAT = -220
const at = (x: number, y: number) =>
  ({ left: `${((x - FRAME.x) / FRAME.w) * 100}%`, top: `${((y - FRAME.y) / FRAME.h) * 100}%` }) as CSSProperties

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
  const committeeCount = tree ? tree.committees.filter((cm) => !cm.board).length : COMMITTEES.length
  const others = board?.vicePresidents ?? []
  // The deck has room for every leader on the upper chord, however many there are.
  const truss = trussGeometry(Math.max(committeeCount, others.length + 1, 2), others.length)
  const seats = board
    ? [
        { position: board.president, joint: { x: truss.apex.x, y: PRESIDENT_SEAT }, rank: 'president' as const },
        ...others.map((position, i) => ({ position, joint: truss.upper[truss.vpIndex[i]!]!, rank: 'vp' as const })),
      ]
    : []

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

      {/* How the society is led, in miniature. */}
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
          <figure className={styles.leaders} aria-label={c.leadersLabel}>
            <svg className={styles.teaserDrawing} viewBox={`${FRAME.x} ${FRAME.y} ${FRAME.w} ${FRAME.h}`} aria-hidden="true" focusable="false">
              {truss.members.map((m, i) => (
                <line
                  key={i}
                  x1={m.a.x}
                  y1={m.a.y}
                  x2={m.b.x}
                  y2={m.b.y}
                  data-kind={m.kind}
                  strokeWidth={m.kind === 'web' ? 3 : m.kind === 'rafter' ? 5 : 7}
                />
              ))}
              <line x1={truss.apex.x} y1={PRESIDENT_SEAT} x2={truss.apex.x} y2={truss.apex.y} data-kind="rafter" strokeWidth={5} />
              <circle cx={truss.apex.x} cy={truss.apex.y} r="12" />
              {truss.upper.map((j, i) => (truss.vpIndex.includes(i) ? null : <circle key={`u${i}`} cx={j.x} cy={j.y} r="8" />))}
              {truss.deck.map((j, i) => (
                <circle key={`d${i}`} cx={j.x} cy={j.y} r="12" />
              ))}
            </svg>
            <ul className={styles.seats} data-reveal="stagger">
              {seats.map(({ position, joint, rank }) => (
                <li key={position.id} className={styles.seat} data-rank={rank} style={at(joint.x, joint.y)}>
                  <Portrait
                    person={position.holder}
                    size="sm"
                    alt={position.holder ? l(position.holder.name) : ''}
                    className={styles.seatPortrait}
                  />
                  <span className={styles.seatRole}>{l(position.title)}</span>
                  <span className={styles.seatName}>{position.holder ? l(position.holder.name) : t.leadership.nameToBeAnnounced}</span>
                </li>
              ))}
            </ul>
            {!board && (
              <p className={styles.recordsNote}>
                <strong>{t.leadership.noneStrong}</strong> {t.leadership.noneBody}
              </p>
            )}
            <figcaption className={styles.deckLabel} style={at(600, truss.deck[0]!.y + 46)}>
              {c.committeesLabel(committeeCount)}
            </figcaption>
          </figure>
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
