import type { MemberAuthSettings } from '@/lib/member-auth/client'
import { memberCall, type MemberResult } from './member-events'

/**
 * The member's own committee and team (Core ADR 0038): `GET` and `PATCH /me/committees`. No
 * approval: Core re-checks the choice, refuses while the member leads there, and answers with the
 * new state. Belonging gives no position or dashboard access.
 */
export type Named = { en: string; ar: string | null }
export type CommitteePlace = {
  committeeId: string
  committee: Named
  teamId: string | null
  team: Named | null
  archived: boolean
  /** A Chief or Assistant Chief appointment in the committee or one of its teams. */
  leadsCommittee: boolean
  /** One in this place's team. */
  leadsTeam: boolean
}
export type CommitteeOption = { id: string; name: Named; open: boolean; teams: { id: string; name: Named; open: boolean }[] }
export type OwnCommittees = { memberships: CommitteePlace[]; committees: CommitteeOption[] }
/** `from` null joins; `committee` = `from` changes the team (null leaves it); another moves; null leaves. */
export type CommitteeChange = { from: string | null; committee: string | null; team: string | null }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const id = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)
const named = (v: unknown): Named | null =>
  isRecord(v) && typeof v.en === 'string' && v.en.trim() ? { en: v.en, ar: typeof v.ar === 'string' && v.ar.trim() ? v.ar : null } : null

/** Core's answer → the card's; a malformed entry is left out, a malformed answer is null. Pure. */
export function toOwnCommittees(value: unknown): OwnCommittees | null {
  if (!isRecord(value) || !Array.isArray(value.memberships) || !Array.isArray(value.committees)) return null
  const memberships: CommitteePlace[] = []
  for (const p of value.memberships) {
    const committee = isRecord(p) ? named(p.committee) : null
    if (!isRecord(p) || !id(p.committeeId) || !committee) continue
    const team = p.teamId === null ? null : id(p.teamId) ? named(p.team) : undefined
    if (team === undefined) continue
    memberships.push({
      committeeId: p.committeeId,
      committee,
      teamId: team ? (p.teamId as string) : null,
      team,
      archived: p.archived === true,
      leadsCommittee: p.leadsCommittee === true,
      leadsTeam: p.leadsTeam === true,
    })
  }
  const committees: CommitteeOption[] = []
  for (const c of value.committees) {
    const name = isRecord(c) ? named(c.name) : null
    if (!isRecord(c) || !id(c.id) || !name) continue
    const teams = Array.isArray(c.teams)
      ? c.teams.flatMap((t) => {
          const teamName = isRecord(t) ? named(t.name) : null
          return isRecord(t) && id(t.id) && teamName ? [{ id: t.id, name: teamName, open: t.open === true }] : []
        })
      : []
    committees.push({ id: c.id, name, open: c.open === true, teams })
  }
  return { memberships, committees }
}

/**
 * What a member may choose now for one place (`from`, or null to join): committees that accept
 * members (themselves, or through an open team), except those they are already on; for their own
 * committee, its open teams and the team they are in. Pure, so it is tested.
 */
export function choicesFor(state: OwnCommittees, from: CommitteePlace | null): CommitteeOption[] {
  const elsewhere = new Set(state.memberships.filter((p) => p.committeeId !== from?.committeeId).map((p) => p.committeeId))
  return state.committees.flatMap((c) => {
    if (elsewhere.has(c.id)) return []
    const own = c.id === from?.committeeId
    const teams = c.teams.filter((t) => t.open || (own && t.id === from?.teamId))
    if (!own && !c.open && teams.length === 0) return []
    // Staying in one's own committee is always possible; elsewhere "no team" needs the committee open.
    return [{ ...c, open: own || c.open, teams }]
  })
}

const mapped = (result: MemberResult<unknown>): MemberResult<OwnCommittees> => {
  if (!result.ok) return result
  const data = toOwnCommittees(result.data)
  return data ? { ok: true, data } : { ok: false, code: 'UNAVAILABLE', status: 503 }
}

export async function fetchOwnCommittees(settings: MemberAuthSettings, base: string) {
  return mapped(await memberCall(settings, base, '/me/committees'))
}

export async function changeOwnCommittee(settings: MemberAuthSettings, base: string, change: CommitteeChange) {
  return mapped(await memberCall(settings, base, '/me/committees', 'PATCH', change))
}
