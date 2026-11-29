import { memberCall, memberFailure, type MemberResult } from '@/lib/core-api/member-events'
import { memberAuthClient, type MemberAuthSettings } from '@/lib/member-auth/client'

// Certificates from Core (Core ADR 0033): the member's own library and PDFs, public verification by
// number, and an external recipient's download link. The parsers are pure, so they are tested.

export const CERTIFICATE_NUMBER = /^[A-Z][A-Z0-9]{0,9}-\d{2}-\d{3,8}-[A-Z2-9]{5}$/

export type OwnCertificate = {
  id: string
  number: string
  status: 'processing' | 'issued' | 'revoked'
  title: string
  certificateType: string
  category: string
  role: string
  activityName: string | null
  activityDate: string | null
  committee: string
  kind: 'event' | 'project' | 'individual' | 'bulk' | 'automatic'
  issuedAt: string | null
  createdAt: string
  revokedAt: string | null
  replacedBy: string | null
}
export type Verification = {
  number: string
  status: 'valid' | 'revoked' | 'replaced'
  recipientName: string
  title: string
  certificateType: string | null
  activityName: string | null
  activityDate: string | null
  issuer: string
  issuedAt: string
  revokedAt: string | null
  replacedBy: string | null
}

const str = (v: unknown) => typeof v === 'string'
const optional = (v: unknown) => v === null || v === undefined || typeof v === 'string'

export function toOwnCertificates(value: unknown): OwnCertificate[] | null {
  if (!value || typeof value !== 'object' || !Array.isArray((value as { certificates?: unknown }).certificates)) return null
  const out: OwnCertificate[] = []
  for (const raw of (value as { certificates: unknown[] }).certificates) {
    if (!raw || typeof raw !== 'object') return null
    const c = raw as Record<string, unknown>
    if (
      !str(c.id) ||
      !str(c.number) ||
      !['processing', 'issued', 'revoked'].includes(c.status as string) ||
      !str(c.title) ||
      !str(c.committee) ||
      !str(c.createdAt) ||
      !optional(c.activityName) ||
      !optional(c.issuedAt) ||
      !optional(c.revokedAt)
    )
      return null
    out.push({
      id: c.id as string,
      number: c.number as string,
      status: c.status as OwnCertificate['status'],
      title: c.title as string,
      certificateType: str(c.certificateType) ? (c.certificateType as string) : '',
      category: str(c.category) ? (c.category as string) : 'other',
      role: str(c.role) ? (c.role as string) : 'recipient',
      activityName: (c.activityName as string | null) ?? null,
      activityDate: str(c.activityDate) ? (c.activityDate as string) : null,
      committee: c.committee as string,
      kind: (['event', 'project', 'individual', 'bulk', 'automatic'].includes(c.kind as string) ? c.kind : 'individual') as OwnCertificate['kind'],
      issuedAt: (c.issuedAt as string | null) ?? null,
      createdAt: c.createdAt as string,
      revokedAt: (c.revokedAt as string | null) ?? null,
      replacedBy: str(c.replacedBy) ? (c.replacedBy as string) : null,
    })
  }
  return out
}

export function toVerification(value: unknown): Verification | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  if (
    v.code !== 'SUCCESS' ||
    !str(v.number) ||
    !['valid', 'revoked', 'replaced'].includes(v.status as string) ||
    !str(v.recipientName) ||
    !str(v.issuer) ||
    !str(v.issuedAt) ||
    !str(v.title)
  )
    return null
  return {
    number: v.number as string,
    status: v.status as Verification['status'],
    recipientName: v.recipientName as string,
    title: v.title as string,
    certificateType: str(v.certificateType) ? (v.certificateType as string) : null,
    activityName: str(v.activityName) ? (v.activityName as string) : null,
    activityDate: str(v.activityDate) ? (v.activityDate as string) : null,
    issuer: v.issuer as string,
    issuedAt: v.issuedAt as string,
    revokedAt: str(v.revokedAt) ? (v.revokedAt as string) : null,
    replacedBy: str(v.replacedBy) ? (v.replacedBy as string) : null,
  }
}

export async function fetchOwnCertificates(settings: MemberAuthSettings, base: string): Promise<MemberResult<OwnCertificate[]>> {
  const result = await memberCall<unknown>(settings, base, '/me/certificates')
  if (!result.ok) return result
  const list = toOwnCertificates(result.data)
  return list ? { ok: true, data: list } : { ok: false, code: 'UNAVAILABLE', status: 503 }
}

/** Saves a PDF in the browser (an object URL on a temporary link). */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

async function pdfResponse(response: Response, number: string): Promise<MemberResult<{ blob: Blob; filename: string }>> {
  if (!response.ok) return memberFailure(response.status, response.headers, await response.json().catch(() => null))
  const blob = await response.blob()
  if (blob.type !== 'application/pdf' || blob.size < 100) return { ok: false, code: 'UNAVAILABLE', status: 503 }
  return { ok: true, data: { blob, filename: `certificate-${number}.pdf` } }
}

/** The member's own certificate PDF, with their session (never a cookie or a URL token). */
export async function downloadOwnCertificate(settings: MemberAuthSettings, base: string, certificate: { id: string; number: string }) {
  try {
    const { data, error } = await memberAuthClient(settings).auth.getSession()
    if (error || !data.session) return { ok: false, code: 'SIGNED_OUT', status: 401 } as const
    const response = await fetch(`${base}/me/certificates/${certificate.id}/pdf`, {
      headers: { Authorization: `Bearer ${data.session.access_token}` },
      credentials: 'omit',
      cache: 'no-store',
      mode: 'cors',
      signal: AbortSignal.timeout(30_000),
    })
    return pdfResponse(response, certificate.number)
  } catch {
    return { ok: false, code: 'UNAVAILABLE', status: 503 } as const
  }
}

/** Public verification, from the visitor's browser (Core limits look-ups per address). */
export async function verifyCertificate(base: string, number: string): Promise<MemberResult<Verification>> {
  try {
    const response = await fetch(`${base}/certificates/verify/${encodeURIComponent(number)}`, {
      credentials: 'omit',
      cache: 'no-store',
      mode: 'cors',
      signal: AbortSignal.timeout(15_000),
    })
    const json = await response.json().catch(() => null)
    if (!response.ok) return memberFailure(response.status, response.headers, json)
    const verification = toVerification(json?.data)
    return verification ? { ok: true, data: verification } : { ok: false, code: 'UNAVAILABLE', status: 503 }
  } catch {
    return { ok: false, code: 'UNAVAILABLE', status: 503 }
  }
}

export type LinkCheck = { number: string; title: string; recipientName: string; expiresAt: string }
/** An external recipient's link: check it, then download the PDF. The token stays in request bodies. */
export async function checkCertificateLink(base: string, token: string): Promise<MemberResult<LinkCheck>> {
  try {
    const response = await fetch(`${base}/certificates/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, check: true }),
      credentials: 'omit',
      cache: 'no-store',
      mode: 'cors',
      signal: AbortSignal.timeout(15_000),
    })
    const json = await response.json().catch(() => null)
    if (!response.ok) return memberFailure(response.status, response.headers, json)
    const d = json?.data
    if (!d || !str(d.number) || !str(d.title) || !str(d.recipientName) || !str(d.expiresAt)) return { ok: false, code: 'UNAVAILABLE', status: 503 }
    return { ok: true, data: { number: d.number, title: d.title, recipientName: d.recipientName, expiresAt: d.expiresAt } }
  } catch {
    return { ok: false, code: 'UNAVAILABLE', status: 503 }
  }
}
export async function downloadWithLink(base: string, token: string, number: string) {
  try {
    const response = await fetch(`${base}/certificates/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
      credentials: 'omit',
      cache: 'no-store',
      mode: 'cors',
      signal: AbortSignal.timeout(30_000),
    })
    return pdfResponse(response, number)
  } catch {
    return { ok: false, code: 'UNAVAILABLE', status: 503 } as const
  }
}
