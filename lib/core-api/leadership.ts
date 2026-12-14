/**
 * The public leadership tree from Core (`GET /v1/leadership`, Core ADR 0034): current Chiefs and
 * Assistant Chiefs by committee and team, from the appointments Core's dashboard manages. Parsing
 * fails closed: an unexpected field (an email, a note) makes the whole answer unusable, so private
 * data can never reach a page by accident. Committee and team names are Core's, in both languages
 * (Core ADR 0054): the site keeps no list of its own.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const POSITION = /^[a-z][a-z_]{1,39}$/

export type Leader = { memberId: string; name: string; position: string; photo: string | null }
/** A name as the database holds it: English always, Arabic when the committee or team has one. */
export type BilingualName = { en: string; ar: string | null }
export type LeadershipTeam = { id: string; name: BilingualName; leaders: Leader[] }
export type LeadershipCommittee = { id: string; slug: string; name: BilingualName; board: boolean; leaders: Leader[]; teams: LeadershipTeam[] }
export type LeadershipPosition = { id: string; label: { en: string; ar: string } }
export type Leadership = { positions: LeadershipPosition[]; committees: LeadershipCommittee[] }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const exactKeys = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).length === keys.length && keys.every((k) => k in v)
const text = (v: unknown, max = 200): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max
const COMMITTEE_KEYS = ['id', 'slug', 'name', 'board', 'leaders', 'teams']

function leader(v: unknown, positions: Set<string>): Leader | null {
  if (!isObject(v) || !exactKeys(v, ['memberId', 'name', 'position', 'photo'])) return null
  if (typeof v.memberId !== 'string' || !UUID.test(v.memberId) || !text(v.name)) return null
  if (typeof v.position !== 'string' || !positions.has(v.position)) return null
  if (v.photo !== null && (typeof v.photo !== 'string' || !UUID.test(v.photo))) return null
  return { memberId: v.memberId.toLowerCase(), name: v.name, position: v.position, photo: v.photo === null ? null : v.photo.toLowerCase() }
}

function leaders(v: unknown, positions: Set<string>): Leader[] | null {
  if (!Array.isArray(v) || v.length > 50) return null
  const out = v.map((x) => leader(x, positions))
  return out.every((x): x is Leader => x !== null) ? out : null
}

/** A validated tree, or null when Core's answer is not one. */
export function toLeadership(value: unknown): Leadership | null {
  const data = isObject(value) ? value.data : undefined
  if (!isObject(data) || !exactKeys(data, ['code', 'positions', 'committees']) || data.code !== 'SUCCESS') return null
  if (!Array.isArray(data.positions) || !Array.isArray(data.committees) || data.committees.length > 100) return null
  const positions: LeadershipPosition[] = []
  for (const p of data.positions) {
    if (!isObject(p) || !exactKeys(p, ['id', 'label']) || typeof p.id !== 'string' || !POSITION.test(p.id)) return null
    if (!isObject(p.label) || !exactKeys(p.label, ['en', 'ar']) || !text(p.label.en, 80) || !text(p.label.ar, 80)) return null
    positions.push({ id: p.id, label: { en: p.label.en, ar: p.label.ar } })
  }
  const known = new Set(positions.map((p) => p.id))
  const committees: LeadershipCommittee[] = []
  for (const c of data.committees) {
    // Core ADR 0054 adds nameAr, the Arabic name (null without one); an older Core sends English only.
    if (!isObject(c) || !(exactKeys(c, COMMITTEE_KEYS) || exactKeys(c, [...COMMITTEE_KEYS, 'nameAr']))) return null
    if (typeof c.id !== 'string' || !UUID.test(c.id) || typeof c.slug !== 'string' || !SLUG.test(c.slug) || !text(c.name, 120)) return null
    if (c.nameAr !== undefined && c.nameAr !== null && !text(c.nameAr, 120)) return null
    if (typeof c.board !== 'boolean' || !Array.isArray(c.teams) || c.teams.length > 50) return null
    const committeeLeaders = leaders(c.leaders, known)
    if (!committeeLeaders) return null
    const teams: LeadershipTeam[] = []
    for (const t of c.teams) {
      if (!isObject(t) || !exactKeys(t, ['id', 'name', 'leaders']) || typeof t.id !== 'string' || !UUID.test(t.id)) return null
      if (!isObject(t.name) || !exactKeys(t.name, ['en', 'ar']) || !text(t.name.en, 80)) return null
      if (t.name.ar !== null && !text(t.name.ar, 80)) return null
      const teamLeaders = leaders(t.leaders, known)
      if (!teamLeaders) return null
      teams.push({ id: t.id, name: { en: t.name.en, ar: (t.name.ar as string | null) ?? null }, leaders: teamLeaders })
    }
    const name = { en: c.name, ar: typeof c.nameAr === 'string' ? c.nameAr : null }
    committees.push({ id: c.id, slug: c.slug, name, board: c.board, leaders: committeeLeaders, teams })
  }
  if (committees.filter((c) => c.board).length > 1) return null
  return { positions, committees }
}

/** The leader's photo through the website's own media route, or null when they have none. */
export const leaderPhoto = (leader: Pick<Leader, 'memberId' | 'photo'>) =>
  leader.photo ? `/media/leaders/${leader.memberId}?v=${leader.photo}` : null

export type LeaderRole = { position: string; committee: LeadershipCommittee; team: LeadershipTeam | null }

/** One leader and every position they hold, for their public profile; null when they hold none. */
export function findLeader(tree: Leadership, memberId: string) {
  const id = memberId.toLowerCase()
  let person: Leader | null = null
  const roles: LeaderRole[] = []
  for (const committee of tree.committees) {
    for (const l of committee.leaders)
      if (l.memberId === id) {
        person ??= l
        roles.push({ position: l.position, committee, team: null })
      }
    for (const team of committee.teams)
      for (const l of team.leaders)
        if (l.memberId === id) {
          person ??= l
          roles.push({ position: l.position, committee, team })
        }
  }
  return person ? { leader: person, roles } : null
}
