import Link from 'next/link'
import type { Position } from '@/content/structure'
import { LeadershipTree } from '@/components/sections/LeadershipTree'
import { Portrait } from '@/components/ui/Portrait'
import { leaderPhoto, type Leader, type Leadership, type LeadershipCommittee, type LeadershipPosition } from '@/lib/core-api/leadership'
import type { LeadershipCopy } from '@/lib/i18n/dictionaries/pages/about'
import styles from './Leadership.module.css'

type Locale = 'en' | 'ar'

const profileHref = (leader: Leader) => `/leadership/${leader.memberId}`

/** A leader as the shared portrait and tree components expect them. */
function person(leader: Leader, position: LeadershipPosition) {
  const src = leaderPhoto(leader)
  return {
    name: { en: leader.name, ar: leader.name },
    portrait: src
      ? { src, width: 512, height: 512, alt: { en: `${leader.name}, ${position.label.en}`, ar: `${leader.name}، ${position.label.ar}` } }
      : null,
    portraitFocus: '50% 40%',
  }
}

export const committeeName = (committee: LeadershipCommittee, locale: Locale, c: LeadershipCopy) =>
  (locale === 'ar' ? c.committeeNames[committee.slug] : undefined) ?? committee.name

/**
 * The Board Administration's leaders as the first two rows: the first position's holder above,
 * everyone else below, without the committee's name. Vacant seats stay visible.
 */
function boardRows(board: LeadershipCommittee | undefined, positions: LeadershipPosition[]) {
  const [first, ...rest] = positions
  if (!first) return null
  const leaders = board?.leaders ?? []
  const top = leaders.filter((l) => l.position === first.id)
  const seat = (p: LeadershipPosition, l: Leader | null, id: string): Position => ({
    id,
    title: p.label,
    holder: l ? person(l, p) : null,
    href: l ? profileHref(l) : undefined,
  })
  const below = [
    ...top.slice(1).map((l) => seat(first, l, l.memberId)),
    ...rest.flatMap((p) => {
      const holders = leaders.filter((l) => l.position === p.id)
      return holders.length ? holders.map((l) => seat(p, l, l.memberId)) : [seat(p, null, `vacant-${p.id}`)]
    }),
  ]
  return { term: null, president: seat(first, top[0] ?? null, top[0]?.memberId ?? `vacant-${first.id}`), vicePresidents: below }
}

/** Every position of a committee or team: its holders, or one vacant seat. */
function Seats({ leaders, positions, locale, c }: { leaders: Leader[]; positions: LeadershipPosition[]; locale: Locale; c: LeadershipCopy }) {
  return (
    <ul className={styles.seats}>
      {positions.flatMap((p) => {
        const label = p.label[locale]
        const holders = leaders.filter((l) => l.position === p.id)
        if (!holders.length)
          return [
            <li key={`vacant-${p.id}`} className={styles.seat} data-vacant="">
              <Portrait person={null} size="sm" className={styles.seatPortrait} />
              <span className={styles.seatText}>
                <span className={styles.seatRole}>{label}</span>
                <span className={styles.seatName} aria-label={c.vacantSeat(label)}>
                  {c.vacant}
                </span>
              </span>
            </li>,
          ]
        return holders.map((l) => (
          <li key={l.memberId} className={styles.seat}>
            <Link href={profileHref(l)} className={styles.seatLink} aria-label={c.openProfile(l.name)}>
              <Portrait person={person(l, p)} alt={c.portraitAlt(l.name, label)} size="sm" className={styles.seatPortrait} />
              <span className={styles.seatText}>
                <span className={styles.seatRole}>{label}</span>
                <span className={styles.seatName} dir="auto">
                  {l.name}
                </span>
              </span>
            </Link>
          </li>
        ))
      })}
    </ul>
  )
}

/**
 * The society's leadership tree (Core ADR 0034): the Board Administration's leaders first, then
 * each committee with its leaders and its teams' leaders, joined by the tree's connectors. Every
 * name comes from Core's current appointments.
 */
export function LeadershipChart({ tree, locale, c }: { tree: Leadership; locale: Locale; c: LeadershipCopy }) {
  const board = tree.committees.find((cm) => cm.board)
  const committees = tree.committees.filter((cm) => !cm.board)
  const senior = boardRows(board, tree.positions)
  const boardTeams = board?.teams ?? []
  return (
    <section className={styles.chart} aria-label={c.treeLabel}>
      <div className="container">
        {senior && (
          <div className={styles.board}>
            <h2 className="visually-hidden">{c.seniorLeadership}</h2>
            <LeadershipTree leadership={senior} labels={{ root: c.seniorLeadership, second: c.seniorLeadership }} />
          </div>
        )}
        {(committees.length > 0 || boardTeams.length > 0) && (
          <>
            <span className={styles.trunk} aria-hidden="true" />
            <h2 className="visually-hidden">{c.committeesTitle}</h2>
            <ul className={styles.committees} aria-label={c.committeesLabel}>
              {[...(boardTeams.length && board ? [{ ...board, leaders: [] as Leader[], senior: true }] : []), ...committees].map((cm) => (
                <li key={cm.id} className={styles.committee}>
                  <article className={styles.card}>
                    {!('senior' in cm) && (
                      <h3 className={styles.committeeName} dir="auto">
                        {committeeName(cm, locale, c)}
                      </h3>
                    )}
                    {!('senior' in cm) && <Seats leaders={cm.leaders} positions={tree.positions} locale={locale} c={c} />}
                    {cm.teams.length > 0 && (
                      <ul className={styles.teams} aria-label={c.teams(cm.teams.length)}>
                        {cm.teams.map((team) => (
                          <li key={team.id} className={styles.team}>
                            <h4 className={styles.teamName} dir="auto">
                              {locale === 'ar' ? (team.name.ar ?? team.name.en) : team.name.en}
                            </h4>
                            <Seats leaders={team.leaders} positions={tree.positions} locale={locale} c={c} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  )
}
