import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { CERTIFICATE_NUMBER, toOwnCertificates, toVerification } from '@/lib/core-api/certificates'

// Core's certificate answers (Core ADR 0033) as the pages check them before rendering. Synthetic
// content only.
const own = {
  code: 'SUCCESS',
  certificates: [
    {
      id: '11111111-1111-4111-8111-111111111111',
      number: 'ES-26-0142-K7QDX',
      status: 'issued',
      title: 'Certificate of Attendance',
      certificateType: 'Certificate of Attendance',
      category: 'attendance',
      role: 'attendee',
      activityName: 'Renewable Energy Workshop',
      activityDate: '2026-11-24',
      committee: 'Technical Committee',
      kind: 'automatic',
      issuedAt: '2026-11-24T10:00:00Z',
      createdAt: '2026-11-24T09:59:00Z',
      revokedAt: null,
      replacedBy: null,
    },
  ],
}
const verification = {
  code: 'SUCCESS',
  number: 'ES-26-0142-K7QDX',
  status: 'replaced',
  recipientName: 'Synthetic Member',
  title: 'Certificate of Attendance',
  certificateType: 'Certificate of Attendance',
  activityName: 'Workshop',
  activityDate: '2026-11-24',
  issuer: 'Technical Committee',
  issuedAt: '2026-11-24T10:00:00Z',
  revokedAt: '2026-11-25T10:00:00Z',
  replacedBy: 'ES-26-0143-ABCDE',
}

describe('certificates from Core', () => {
  it('reads the member library and refuses malformed answers', () => {
    const list = toOwnCertificates(own)!
    assert.equal(list.length, 1)
    assert.equal(list[0].kind, 'automatic')
    assert.equal(list[0].number, 'ES-26-0142-K7QDX')
    assert.equal(toOwnCertificates({ certificates: [{ ...own.certificates[0], status: 'hacked' }] }), null)
    assert.equal(toOwnCertificates({ certificates: [{ ...own.certificates[0], id: 7 }] }), null)
    assert.equal(toOwnCertificates(null), null)
  })
  it('reads a verification, with the replacement, and nothing else', () => {
    const v = toVerification(verification)!
    assert.equal(v.status, 'replaced')
    assert.equal(v.replacedBy, 'ES-26-0143-ABCDE')
    assert.equal('email' in v, false)
    assert.equal(toVerification({ ...verification, status: 'maybe' }), null)
    assert.equal(toVerification({ ...verification, code: 'NOT_FOUND' }), null)
  })
  it('recognizes certificate numbers', () => {
    for (const n of ['ES-26-0142-K7QDX', 'ESSQU-27-00000001-ABC23']) assert.ok(CERTIFICATE_NUMBER.test(n), n)
    for (const n of ['ES-26-0142', 'es-26-0142-k7qdx', 'ES-26-0142-K7QD1', '<script>']) assert.equal(CERTIFICATE_NUMBER.test(n), false, n)
  })
})
