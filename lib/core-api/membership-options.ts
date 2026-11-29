/*
 * The membership form's choices, as Core publishes them (Core ADR 0025):
 *
 *   GET {CORE_API_BASE_URL}/membership-options   (public, no key, no cookie)
 *
 * Categories and institutions live in Core's database with stable ids and English and Arabic
 * labels. Each category says whether it asks for an institution (required for students,
 * optional for graduates' alma mater, none otherwise) and whether it asks for an academic year.
 * The form shows only the fields a category collects, and sends only those.
 *
 * `approval` (Core ADR 0029) says whether a valid registration becomes a membership at once
 * ('automatic') or waits for the society's review ('review'). It only chooses the page's wording;
 * Core decides at submission and reports the outcome. A Core that doesn't send it means 'review'.
 * `accountActivation` (Core ADR 0030), likewise for wording: 'immediate' means no confirmation
 * email; anything else means the usual email confirmation.
 *
 * `committees` (Core ADR 0036): every live committee and its active teams, with English and Arabic
 * names and descriptions and whether each accepts registrants. A closed committee can still have
 * open teams. Core reads all of this fresh, so the page always shows the settings in force.
 */

export type Localized = { en: string; ar: string }
export type CategoryOption = { id: string; label: Localized; institution: 'required' | 'optional' | 'none'; academicYear: boolean }
export type InstitutionOption = { id: string; name: Localized; country: string }
export type MembershipApproval = 'automatic' | 'review'
export type AccountActivation = 'email_confirmation' | 'immediate'
/** Text an administrator may have written in one language only. */
export type OptionalText = { en: string | null; ar: string | null }
export type RegistrationTeam = { id: string; name: { en: string; ar: string | null }; description: OptionalText; open: boolean }
export type RegistrationCommittee = {
  id: string
  slug: string
  name: { en: string; ar: string | null }
  description: OptionalText
  /** Open for a request to join the committee itself; each team decides for itself. */
  open: boolean
  teams: RegistrationTeam[]
}
export type MembershipOptions = {
  categories: CategoryOption[]
  institutions: InstitutionOption[]
  consentVersion: string
  approval: MembershipApproval
  accountActivation: AccountActivation
  committees: RegistrationCommittee[]
}

/** The form's value for "my university is not listed"; the name is then typed. */
export const OTHER_INSTITUTION = 'other'

const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown, max = 200): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max
const localized = (v: unknown): v is Localized => object(v) && text(v.en) && text(v.ar)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const maybe = (v: unknown, max: number) => (text(v, max) ? v.trim() : null)
const named = (v: unknown) => (object(v) && text(v.en, 120) ? { en: v.en.trim(), ar: maybe(v.ar, 120) } : null)
const described = (v: unknown): OptionalText => (object(v) ? { en: maybe(v.en, 1000), ar: maybe(v.ar, 1000) } : { en: null, ar: null })

/** Core's committees → the form's, dropping anything malformed (never a half-read committee). */
export function toRegistrationCommittees(value: unknown): RegistrationCommittee[] {
  if (!Array.isArray(value)) return []
  const committees: RegistrationCommittee[] = []
  for (const c of value) {
    const name = object(c) ? named(c.name) : null
    if (!object(c) || !name || typeof c.id !== 'string' || !UUID.test(c.id) || typeof c.slug !== 'string' || typeof c.open !== 'boolean') continue
    const teams: RegistrationTeam[] = []
    for (const t of Array.isArray(c.teams) ? c.teams : []) {
      const teamName = object(t) ? named(t.name) : null
      if (!object(t) || !teamName || typeof t.id !== 'string' || !UUID.test(t.id) || typeof t.open !== 'boolean') continue
      teams.push({ id: t.id, name: teamName, description: described(t.description), open: t.open })
    }
    committees.push({ id: c.id, slug: c.slug, name, description: described(c.description), open: c.open, teams })
  }
  return committees
}

/** Whether a committee can be chosen at all: itself, or through one of its open teams. */
export const acceptsRegistrants = (c: RegistrationCommittee) => c.open || c.teams.some((t) => t.open)

/** Core's answer → options, or null when it is not what Core publishes. Pure, so it is tested. */
export function toMembershipOptions(body: unknown): MembershipOptions | null {
  const data = object(body) && object(body.data) ? body.data : null
  if (!data || !Array.isArray(data.categories) || !Array.isArray(data.institutions) || typeof data.consentVersion !== 'string') return null
  if (!/^[a-z0-9.-]{1,40}$/.test(data.consentVersion)) return null
  const categories = data.categories.filter(
    (c): c is CategoryOption =>
      object(c) &&
      typeof c.id === 'string' &&
      /^[a-z][a-z_]{1,39}$/.test(c.id) &&
      localized(c.label) &&
      (c.institution === 'required' || c.institution === 'optional' || c.institution === 'none') &&
      typeof c.academicYear === 'boolean',
  )
  const institutions = data.institutions.filter(
    (i): i is InstitutionOption =>
      object(i) && typeof i.id === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(i.id) && i.id !== OTHER_INSTITUTION && localized(i.name) && typeof i.country === 'string',
  )
  if (categories.length === 0) return null
  return {
    categories: categories.map(({ id, label, institution, academicYear }) => ({ id, label: { en: label.en, ar: label.ar }, institution, academicYear })),
    institutions: institutions.map(({ id, name, country }) => ({ id, name: { en: name.en, ar: name.ar }, country })),
    consentVersion: data.consentVersion,
    approval: data.approval === 'automatic' ? 'automatic' : 'review',
    accountActivation: data.accountActivation === 'immediate' ? 'immediate' : 'email_confirmation',
    committees: toRegistrationCommittees(data.committees),
  }
}

export const findCategory = (options: MembershipOptions | null, id: string) => options?.categories.find((c) => c.id === id) ?? null

/**
 * The same options read again from the applicant's browser, for the form's "Try again" after the
 * server could not load them. Public data: no key, no cookie; Core allows the site's origin. Null
 * on any failure, so the form keeps saying it could not load rather than showing a partial form.
 */
export async function fetchMembershipOptions(base: string, fetchImpl: typeof fetch = fetch): Promise<MembershipOptions | null> {
  try {
    const response = await fetchImpl(`${base}/membership-options`, {
      headers: { Accept: 'application/json' },
      credentials: 'omit',
      cache: 'no-store',
      mode: 'cors',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) return null
    return toMembershipOptions(await response.json())
  } catch {
    return null
  }
}
