import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { toMemberPass } from '@/lib/core-api/member-events'

// GET /me/attendance-pass (Core ADR 0032): the member's own check-in pass, as the page checks it
// before rendering. Synthetic content only.
const pass = {
  code: 'SUCCESS',
  name: 'Synthetic Member',
  token: `ESSQU-P1.11111111-1111-4111-8111-111111111111.${'ab'.repeat(16)}`,
  qr: 'data:image/png;base64,iVBORw0KGgo=',
  refreshAt: '2026-11-24T10:01:00Z',
  validMinutes: 3,
}

describe('toMemberPass (the check-in pass)', () => {
  it('keeps the fields the page shows', () => {
    assert.deepEqual(toMemberPass(pass), {
      name: 'Synthetic Member',
      token: pass.token,
      qr: pass.qr,
      refreshAt: pass.refreshAt,
      validMinutes: 3,
    })
  })
  it('refuses anything but an inline PNG and a well-formed pass', () => {
    for (const bad of [
      null,
      'pass',
      { ...pass, qr: 'https://evil.test/qr.png' },
      { ...pass, qr: 'data:image/svg+xml;base64,PHN2Zz4=' },
      { ...pass, qr: 'data:image/png;base64,"><script>' },
      { ...pass, token: 'not-a-pass' },
      { ...pass, refreshAt: 'soon' },
      { ...pass, name: 7 },
    ])
      assert.equal(toMemberPass(bad), null)
  })
})
