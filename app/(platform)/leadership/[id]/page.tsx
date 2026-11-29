import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { committeeName } from '@/components/pages/leadership/LeadershipChart'
import styles from '@/components/pages/leadership/LeaderProfile.module.css'
import { ComingSoon } from '@/components/platform/ComingSoon'
import { Portrait } from '@/components/ui/Portrait'
import { findLeader, leaderPhoto } from '@/lib/core-api/leadership'
import { getLeadership } from '@/lib/core-api/leadership.server'
import { getI18n } from '@/lib/i18n/server'
import { gatePage } from '@/lib/page-gate'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function lookup(id: string) {
  if (!UUID.test(id)) return { tree: null, found: null }
  const tree = await getLeadership()
  return { tree, found: tree ? findLeader(tree, id) : null }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { t } = await getI18n()
  const c = t.platform.leadershipPage
  if (gatePage('leadership') === 'coming-soon')
    return { title: t.platform.comingSoon.metaTitle(t.platform.comingSoon.modules.leadership.name), description: t.platform.comingSoon.modules.leadership.note }
  const { found } = await lookup((await params).id)
  if (!found) return { title: c.metaTitle, robots: { index: false, follow: false } }
  return { title: c.profileMetaTitle(found.leader.name), description: c.profileMetaDescription(found.leader.name), robots: { index: false, follow: true } }
}

/**
 * A leader's public profile (Core ADR 0034): their name, photo and every position they hold now.
 * Only current leaders have one; anyone else, or a leader whose appointments ended, is not found.
 */
export default async function LeaderProfilePage({ params }: { params: Promise<{ id: string }> }) {
  if (gatePage('leadership') === 'coming-soon') return <ComingSoon module="leadership" />
  const { t, locale } = await getI18n()
  const c = t.platform.leadershipPage
  const { id } = await params
  const { tree, found } = await lookup(id)
  if (UUID.test(id) && tree === null)
    return (
      <section className="section">
        <div className="container">
          <p role="status">
            <strong>{c.unavailableTitle}</strong> {c.unavailableBody}
          </p>
        </div>
      </section>
    )
  if (!found) notFound()
  const label = (position: string) => tree!.positions.find((p) => p.id === position)?.label[locale] ?? position
  const first = found.roles[0]!
  const src = leaderPhoto(found.leader)
  const person = {
    name: { en: found.leader.name, ar: found.leader.name },
    portrait: src ? { src, width: 512, height: 512, alt: { en: found.leader.name, ar: found.leader.name } } : null,
    portraitFocus: '50% 40%',
  }
  return (
    <section className={`section ${styles.profile}`}>
      <div className={`container ${styles.grid}`}>
        <Portrait person={person} alt={c.portraitAlt(found.leader.name, label(first.position))} size="lg" />
        <div className={styles.text}>
          <p className={styles.eyebrow}>{c.profileEyebrow}</p>
          <h1 className={styles.name} dir="auto">
            {found.leader.name}
          </h1>
          <h2 className={styles.rolesTitle}>{c.profileRoles}</h2>
          <ul className={styles.roles}>
            {found.roles.map((r) => (
              <li key={`${r.committee.id}-${r.team?.id ?? ''}-${r.position}`} dir="auto">
                {r.committee.board && !r.team
                  ? c.profileRole(label(r.position), c.seniorLeadership)
                  : c.profileRole(
                      label(r.position),
                      r.team
                        ? `${locale === 'ar' ? (r.team.name.ar ?? r.team.name.en) : r.team.name.en} · ${committeeName(r.committee, locale, c)}`
                        : committeeName(r.committee, locale, c),
                    )}
              </li>
            ))}
          </ul>
          <Link href="/leadership" className="btn btn--secondary">
            {c.profileBack}
          </Link>
        </div>
      </div>
    </section>
  )
}
