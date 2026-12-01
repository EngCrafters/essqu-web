import type { Position } from '@/content/structure'
import { leaderPhoto, type Leader, type Leadership, type LeadershipPosition } from '@/lib/core-api/leadership'
import type { Localized } from '@/lib/i18n'

export const profileHref = (leader: Leader) => `/leadership/${leader.memberId}`

/** A leader as the shared portrait and tree components expect them. */
export function person(leader: Leader, position: LeadershipPosition) {
  const src = leaderPhoto(leader)
  return {
    name: { en: leader.name, ar: leader.name },
    portrait: src
      ? { src, width: 512, height: 512, alt: { en: `${leader.name}, ${position.label.en}`, ar: `${leader.name}، ${position.label.ar}` } }
      : null,
    portraitFocus: '50% 40%',
  }
}

export type BoardLeadership = { term: null; president: Position; vicePresidents: Position[] }

/**
 * The Board Administration's appointed leaders for the home and About pages (Core ADR 0039), from
 * the appointment system: the highest-ranked leader of the committee itself first, then every other
 * leader of the committee and of its teams, each titled with their position (and team). Only people
 * who hold an appointment: null when there are none, so nobody is named before they are appointed.
 * The layout follows however many there are.
 */
export function boardLeadership(tree: Leadership | null): BoardLeadership | null {
  const board = tree?.committees.find((c) => c.board)
  if (!tree || !board) return null
  const rank = new Map(tree.positions.map((p, i) => [p.id, i]))
  const byRank = (a: Leader, b: Leader) => (rank.get(a.position) ?? 99) - (rank.get(b.position) ?? 99)
  const position = (l: Leader) => tree.positions.find((p) => p.id === l.position)
  const seats: { leader: Leader; position: LeadershipPosition; title: Localized }[] = []
  for (const l of [...board.leaders].sort(byRank)) {
    const p = position(l)
    if (p) seats.push({ leader: l, position: p, title: p.label })
  }
  for (const team of board.teams)
    for (const l of [...team.leaders].sort(byRank)) {
      const p = position(l)
      if (p)
        seats.push({
          leader: l,
          position: p,
          title: { en: `${p.label.en} · ${team.name.en}`, ar: `${p.label.ar} · ${team.name.ar ?? team.name.en}` },
        })
    }
  if (!seats.length) return null
  const seat = (s: (typeof seats)[number], i: number): Position => ({
    // One person may hold two seats (the committee's and a team's): each seat has its own key.
    id: `${s.leader.memberId}-${i}`,
    title: s.title,
    holder: person(s.leader, s.position),
    href: profileHref(s.leader),
  })
  const [top, ...rest] = seats.map(seat)
  return { term: null, president: top!, vicePresidents: rest }
}
