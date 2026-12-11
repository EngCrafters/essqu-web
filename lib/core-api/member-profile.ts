import { IMAGE_TYPES } from './images'
import { MAX_UPLOAD_BYTES, toReport, uploadProblem, type OptimizationReport } from './image-upload'
import { DISCIPLINES } from '@/content/disciplines'
import { SKILLS, type SkillId } from '@/content/platform/taxonomy'
import type { DisciplineId } from '@/content/disciplines'
import { memberAuthClient, type MemberAuthSettings } from '@/lib/member-auth/client'
import type { SiteFeatures } from '@/lib/site-features'
import type { Text } from '@/lib/forms/rules'
import { isFormId, parseActivity, type FormActivity } from './forms'
import { memberCall, normalizePhone, type MemberResult } from './member-events'
import { OTHER_INSTITUTION, findCategory, type MembershipOptions } from './membership-options'

/**
 * The signed-in member's own profile in Core (ADRs 0023 and 0025). Every call carries the
 * Supabase session; Core decides whose profile it is from that token alone, never from anything
 * the page sends.
 */
export type CorrectionField = 'full_name' | 'university_id'
export type OwnProfile = {
  name: string
  email: string
  signInEmail: string | null
  /** Kept from the earlier SQU-only form; members who joined later have none (Core ADR 0025). */
  universityId: string | null
  /** The membership category and its institution or alma mater, as Core describes them. */
  category: string | null
  categoryLabel: { en: string; ar: string } | null
  institution: { id: string; en: string; ar: string } | null
  institutionName: string | null
  /** An active SQU student verification. Separate from membership: one never implies the other. */
  squVerified: boolean
  academicYear: number | null
  discipline: DisciplineId | null
  interests: SkillId[]
  phone: string | null
  hasPhoto: boolean
  photoVersion: string | null
  status: string
  memberSince: string | null
  updatedAt: string | null
  application: { status: string; submittedAt: string | null; verifiedAt: string | null; decidedAt: string | null; activatedAt: string | null } | null
  changeRequests: { field: CorrectionField; status: 'pending' | 'approved' | 'rejected'; requestedValue: string; requestedAt: string; decidedAt: string | null }[]
  features: { photoUploads: boolean; profileEditing: boolean }
}
export type OwnRegistration = {
  eventId: string
  /** The display title; `titleEn` / `titleAr` (Core ADR 0050) when Core sends them. */
  title: string
  titleEn?: string | null
  titleAr?: string | null
  eventDate: string
  location: string | null
  status: 'confirmed' | 'waitlisted'
  attended: boolean
  checkedInAt: string | null
  registeredAt: string | null
}
/** A registration in a form without an event (Core ADR 0047). */
export type OwnFormRegistration = {
  formId: string
  title: Text
  activity: FormActivity
  status: 'pending' | 'confirmed' | 'waitlisted' | 'rejected'
  attended: boolean
  checkedInAt: string | null
  completedAt: string | null
  registeredAt: string
  /** The form takes attendance now. */
  attendance: boolean
}
/** What is sent: only the details the category collects (Core drops any other, too). */
export type ProfileEdit = {
  phone: string | null
  category: string
  /** A listed institution's id, `other` (then `institutionName` is typed), or empty. */
  institution: string
  institutionName: string
  academicYear: number | null
  /** Core ADR 0037: optional; null clears it. */
  discipline: DisciplineId | null
  interests: SkillId[]
}

export const MAX_INTERESTS = 4
/** A photo straight from a phone; Core optimizes it into a 512 px square WebP (Core ADR 0044). */
export const MAX_PHOTO_BYTES = MAX_UPLOAD_BYTES
export const PHOTO_TYPES = IMAGE_TYPES

const DISCIPLINE_IDS: string[] = DISCIPLINES.map((d) => d.id)
const CONTROL = /[\u0000-\u001f\u007f]/

export type EditField = 'phone' | 'category' | 'institution' | 'institutionName' | 'academicYear' | 'discipline' | 'interests'
export type ProfileDraft = {
  phone: string
  category: string
  /** A listed institution's id, `other` (then `institutionName` is typed), or empty. */
  institution: string
  institutionName: string
  academicYear: string
  discipline: string
  interests: SkillId[]
}

export const draftOf = (p: OwnProfile): ProfileDraft => ({
  phone: p.phone ?? '',
  category: p.category ?? '',
  institution: p.institution?.id ?? (p.institutionName ? OTHER_INSTITUTION : ''),
  institutionName: p.institutionName ?? '',
  academicYear: p.academicYear ? String(p.academicYear) : '',
  discipline: p.discipline ?? '',
  interests: p.interests,
})

/** The same rules Core applies, by category; Core checks again and has the last word. */
export function draftProblems(d: ProfileDraft, options: MembershipOptions | null): Partial<Record<EditField, true>> {
  const e: Partial<Record<EditField, true>> = {}
  const category = findCategory(options, d.category)
  if (d.phone.trim() && !normalizePhone(d.phone)) e.phone = true
  if (!category) e.category = true
  if (category && category.institution !== 'none') {
    if (d.institution === OTHER_INSTITUTION) {
      const name = d.institutionName.trim()
      if (name.length < 2 || name.length > 120 || CONTROL.test(name)) e.institutionName = true
    } else if (d.institution && !options?.institutions.some((i) => i.id === d.institution)) e.institution = true
    else if (!d.institution && category.institution === 'required') e.institution = true
  }
  if (category?.academicYear && !/^[1-5]$/.test(d.academicYear)) e.academicYear = true
  // Optional (Core ADR 0037): empty is fine; anything else must be one of the seven.
  if (d.discipline && !DISCIPLINE_IDS.includes(d.discipline)) e.discipline = true
  if (d.interests.length > MAX_INTERESTS || new Set(d.interests).size !== d.interests.length) e.interests = true
  return e
}

/** The edit to send: details the category does not collect are cleared, never sent stale. */
export function editOf(d: ProfileDraft, options: MembershipOptions | null): ProfileEdit | null {
  const category = findCategory(options, d.category)
  if (!category) return null
  const institution = category.institution === 'none' ? '' : d.institution
  return {
    phone: d.phone.trim() ? normalizePhone(d.phone) : null,
    category: category.id,
    institution,
    institutionName: institution === OTHER_INSTITUTION ? d.institutionName.trim() : '',
    academicYear: category.academicYear ? Number(d.academicYear) : null,
    discipline: d.discipline ? (d.discipline as DisciplineId) : null,
    interests: d.interests,
  }
}

export function correctionProblem(field: CorrectionField, value: string): CorrectionField | null {
  const v = value.trim()
  if (field === 'university_id') return /^[0-9]{6,10}$/.test(v) ? null : field
  return v.length >= 2 && v.length <= 200 && !CONTROL.test(v) ? null : field
}

/** A control shows only when the website's switch (site-features.json) and Core's both allow it. */
export const profileControls = (site: SiteFeatures['profile'], core: OwnProfile['features']) => ({
  canEdit: site.allowProfileEditing && core.profileEditing,
  canUpload: site.allowPhotoUpload && core.photoUploads,
})

/** Any address, personal or institutional: Core follows a confirmed sign-in email (ADR 0025). */
export const isEmail = (value: string) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
const str = (v: unknown): v is string => typeof v === 'string'
const strOrNull = (v: unknown): v is string | null => v === null || typeof v === 'string'
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** Validate Core's answer before rendering it; an unknown discipline or interest is dropped, not shown. */
export function toOwnProfile(v: unknown): OwnProfile | null {
  if (!object(v) || !str(v.name) || !str(v.email) || !strOrNull(v.universityId ?? null) || !strOrNull(v.phone) || !str(v.status)) return null
  const app = object(v.application) ? v.application : null
  const features = object(v.features) ? v.features : {}
  const label = object(v.categoryLabel) ? v.categoryLabel : null
  const institution = object(v.institution) ? v.institution : null
  return {
    name: v.name,
    email: v.email,
    signInEmail: str(v.signInEmail) ? v.signInEmail : null,
    universityId: str(v.universityId) ? v.universityId : null,
    category: str(v.category) ? v.category : null,
    categoryLabel: label && str(label.en) && str(label.ar) ? { en: label.en, ar: label.ar } : null,
    institution: institution && str(institution.id) && str(institution.en) && str(institution.ar) ? { id: institution.id, en: institution.en, ar: institution.ar } : null,
    institutionName: str(v.institutionName) ? v.institutionName : null,
    squVerified: v.squVerified === true,
    academicYear: Number.isInteger(v.academicYear) ? (v.academicYear as number) : null,
    discipline: str(v.discipline) && DISCIPLINE_IDS.includes(v.discipline) ? (v.discipline as DisciplineId) : null,
    interests: Array.isArray(v.interests) ? (v.interests.filter((s) => str(s) && s in SKILLS) as SkillId[]) : [],
    phone: v.phone,
    hasPhoto: v.hasPhoto === true,
    photoVersion: str(v.photoVersion) && v.photoVersion ? v.photoVersion : null,
    status: v.status,
    memberSince: str(v.memberSince) ? v.memberSince : null,
    updatedAt: str(v.updatedAt) ? v.updatedAt : null,
    application: app
      ? {
          status: str(app.status) ? app.status : '',
          submittedAt: str(app.submittedAt) ? app.submittedAt : null,
          verifiedAt: str(app.verifiedAt) ? app.verifiedAt : null,
          decidedAt: str(app.decidedAt) ? app.decidedAt : null,
          activatedAt: str(app.activatedAt) ? app.activatedAt : null,
        }
      : null,
    changeRequests: Array.isArray(v.changeRequests)
      ? v.changeRequests.filter(
          (r): r is OwnProfile['changeRequests'][number] =>
            object(r) && (r.field === 'full_name' || r.field === 'university_id') && ['pending', 'approved', 'rejected'].includes(r.status as string) && str(r.requestedValue) && str(r.requestedAt),
        )
      : [],
    features: { photoUploads: features.photoUploads === true, profileEditing: features.profileEditing === true },
  }
}

/** GET /me/events: each registration checked; a malformed one is dropped. Pure, so it is tested. */
export function toRegistrations(v: unknown): OwnRegistration[] | null {
  if (!object(v) || !Array.isArray(v.registrations)) return null
  const language = (t: unknown) => (typeof t === 'string' && t.trim() ? t.trim() : null)
  return v.registrations
    .filter(
      (r): r is OwnRegistration =>
        object(r) && str(r.eventId) && str(r.title) && str(r.eventDate) && (r.status === 'confirmed' || r.status === 'waitlisted') && typeof r.attended === 'boolean',
    )
    .map((r) => ({ ...r, titleEn: language(r.titleEn), titleAr: language(r.titleAr) }))
}

/** A registered event's title in the page's language, else the other one, else the display title (Core ADR 0050). */
export const registrationTitle = (r: Pick<OwnRegistration, 'title' | 'titleEn' | 'titleAr'>, locale: 'en' | 'ar') =>
  (locale === 'ar' ? (r.titleAr ?? r.titleEn) : (r.titleEn ?? r.titleAr)) ?? r.title

const when = (v: unknown) => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : null)

/** GET /me/forms: each registration checked; a malformed one is dropped. Pure, so it is tested. */
export function toFormRegistrations(v: unknown): OwnFormRegistration[] | null {
  if (!object(v) || !Array.isArray(v.registrations)) return null
  return v.registrations.flatMap((r): OwnFormRegistration[] => {
    const registeredAt = object(r) ? when(r.registeredAt) : null
    if (
      !object(r) ||
      typeof r.formId !== 'string' ||
      !isFormId(r.formId) ||
      !object(r.title) ||
      !registeredAt ||
      (r.status !== 'pending' && r.status !== 'confirmed' && r.status !== 'waitlisted' && r.status !== 'rejected')
    )
      return []
    const { en, ar } = r.title
    return [
      {
        formId: r.formId.toLowerCase(),
        title: { ...(typeof en === 'string' ? { en } : {}), ...(typeof ar === 'string' ? { ar } : {}) },
        activity: parseActivity(r.activity) ?? { startsAt: null, endsAt: null, location: null },
        status: r.status,
        attended: r.attended === true,
        checkedInAt: when(r.checkedInAt),
        completedAt: when(r.completedAt),
        registeredAt,
        attendance: r.attendance === true,
      },
    ]
  })
}

/** Core's answer checked and shaped; anything unexpected reads as unavailable, never half-shown. */
export const mapped = <T>(result: MemberResult<unknown>, to: (v: unknown) => T | null): MemberResult<T> => {
  if (!result.ok) return result
  const value = to(result.data)
  return value ? { ok: true, data: value } : { ok: false, code: 'UNAVAILABLE', status: 503 }
}

export async function fetchOwnProfile(settings: MemberAuthSettings, base: string) {
  return mapped(await memberCall(settings, base, '/me/profile'), toOwnProfile)
}

/** Core keeps its own copy of the feature switches; it answers with the whole saved profile. */
export async function saveOwnProfile(settings: MemberAuthSettings, base: string, edit: ProfileEdit) {
  return mapped(await memberCall(settings, base, '/me/profile', 'PATCH', edit), toOwnProfile)
}

export async function requestCorrection(settings: MemberAuthSettings, base: string, field: CorrectionField, value: string) {
  return mapped(await memberCall(settings, base, '/me/profile/changes', 'POST', { field, value }), toOwnProfile)
}

export async function fetchOwnRegistrations(settings: MemberAuthSettings, base: string) {
  return mapped(await memberCall(settings, base, '/me/events'), toRegistrations)
}

/** The member's registrations in forms without an event; a Core before ADR 0047 has none. */
export async function fetchOwnFormRegistrations(settings: MemberAuthSettings, base: string): Promise<MemberResult<OwnFormRegistration[]>> {
  const result = await memberCall<unknown>(settings, base, '/me/forms')
  return !result.ok && result.status === 404 ? { ok: true, data: [] } : mapped(result, toFormRegistrations)
}

/** A JPEG, PNG or WebP within the size limit; Core checks it again and optimizes it. */
export const photoProblem = uploadProblem

/**
 * The square the member chose (image-upload.ts): Core reads the type, strips metadata and makes the
 * stored photo, and says what it became.
 */
export async function sendPhoto(
  settings: MemberAuthSettings,
  base: string,
  file: Blob | null,
): Promise<MemberResult<{ code: string; report: OptimizationReport | null }>> {
  try {
    const { data, error } = await memberAuthClient(settings).auth.getSession()
    if (error || !data.session) return { ok: false, code: 'SIGNED_OUT', status: 401 }
    const response = await fetch(`${base}/me/profile/photo`, {
      method: file ? 'PUT' : 'DELETE',
      headers: { Authorization: `Bearer ${data.session.access_token}`, Accept: 'application/json', ...(file ? { 'Content-Type': file.type } : {}) },
      ...(file ? { body: file } : {}),
      credentials: 'omit',
      cache: 'no-store',
      mode: 'cors',
      signal: AbortSignal.timeout(30_000),
    })
    const json = await response.json().catch(() => null)
    if (!response.ok) return { ok: false, status: response.status, code: json?.errors?.[0]?.code ?? json?.reason ?? 'UNAVAILABLE' }
    return { ok: true, data: { code: 'SUCCESS', report: toReport(json?.data?.image) } }
  } catch {
    return { ok: false, code: 'UNAVAILABLE', status: 503 }
  }
}
