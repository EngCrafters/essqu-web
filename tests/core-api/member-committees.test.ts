import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { choicesFor, toOwnCommittees, type OwnCommittees } from '@/lib/core-api/member-committees'
import { toEnrollment } from '@/lib/core-api/membership'

// Core ADR 0038: GET and PATCH /me/committees (the member's own committee and team, no approval),
// and the registration's committee choice as the result and status screens read it.
const MEDIA = '11111111-1111-4111-8111-111111111111'
const FORUM = '22222222-2222-4222-8222-222222222222'
const BOARD = '33333333-3333-4333-8333-333333333333'
const PHOTO = '44444444-4444-4444-8444-444444444444'
const VIDEO = '55555555-5555-4555-8555-555555555555'
const DEBATE = '66666666-6666-4666-8666-666666666666'

const answer = {
  code: 'SUCCESS',
  memberships: [
    {
      committeeId: MEDIA,
      committee: { en: 'Media Committee', ar: 'اللجنة الإعلامية' },
      teamId: PHOTO,
      team: { en: 'Photography', ar: null },
      archived: false,
      leadsCommittee: false,
      leadsTeam: false,
    },
    // Malformed: left out, never half-shown.
    { committeeId: 'media', committee: { en: 'Bad' } },
  ],
  committees: [
    {
      id: MEDIA,
      name: { en: 'Media Committee', ar: 'اللجنة الإعلامية' },
      open: true,
      teams: [
        { id: PHOTO, name: { en: 'Photography', ar: null }, open: false },
        { id: VIDEO, name: { en: 'Video', ar: null }, open: true },
      ],
    },
    { id: FORUM, name: { en: 'Forum Committee', ar: null }, open: false, teams: [{ id: DEBATE, name: { en: 'Debate', ar: null }, open: true }] },
    { id: BOARD, name: { en: 'Board Administration', ar: null }, open: false, teams: [] },
  ],
}

describe('own committee and team', () => {
  it('reads Core’s answer, leaving out malformed entries', () => {
    const state = toOwnCommittees(answer)!
    assert.equal(state.memberships.length, 1)
    assert.deepEqual(state.memberships[0], {
      committeeId: MEDIA,
      committee: { en: 'Media Committee', ar: 'اللجنة الإعلامية' },
      teamId: PHOTO,
      team: { en: 'Photography', ar: null },
      archived: false,
      leadsCommittee: false,
      leadsTeam: false,
    })
    assert.equal(state.committees.length, 3)
    assert.equal(toOwnCommittees({ memberships: 'x', committees: [] }), null)
    assert.equal(toOwnCommittees(null), null)
  })

  it('offers what is open now: closed committees only through open teams, never Board Administration', () => {
    const state = toOwnCommittees(answer) as OwnCommittees
    const joining = choicesFor({ ...state, memberships: [] }, null)
    assert.deepEqual(
      joining.map((c) => [c.id, c.open, c.teams.map((t) => t.id)]),
      [
        [MEDIA, true, [VIDEO]],
        // Closed itself: joinable through its open team only.
        [FORUM, false, [DEBATE]],
      ],
    )
  })

  it('keeps a member’s own committee and current team selectable, and leaves out committees they are on', () => {
    const state = toOwnCommittees(answer) as OwnCommittees
    const own = choicesFor(state, state.memberships[0])
    const media = own.find((c) => c.id === MEDIA)!
    assert.equal(media.open, true)
    // The current team stays listed even though it closed since; the open one is offered.
    assert.deepEqual(
      media.teams.map((t) => t.id),
      [PHOTO, VIDEO],
    )
    // Joining a second committee from the profile is not offered: the one they are on is excluded.
    const joining = choicesFor(state, null)
    assert.deepEqual(
      joining.map((c) => c.id),
      [FORUM],
    )
  })

  it('reads the registration’s committee choice in every state Core reports', () => {
    for (const status of ['accepted', 'joined', 'not_on_roster', 'cancelled', 'pending', 'approved', 'declined'])
      assert.equal(toEnrollment({ committee: { en: 'Media Committee', ar: null }, team: null, status })?.status, status)
    assert.equal(toEnrollment({ committee: { en: 'Media Committee' }, status: 'waiting' }), null)
  })
})
