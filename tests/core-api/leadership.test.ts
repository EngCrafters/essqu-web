import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { findLeader, leaderPhoto, toLeadership } from '@/lib/core-api/leadership'

const BOARD = '11111111-1111-4111-8111-111111111111'
const MEDIA = '22222222-2222-4222-8222-222222222222'
const TEAM = '33333333-3333-4333-8333-333333333333'
const PRESIDENT = '44444444-4444-4444-8444-444444444444'
const CHIEF = '55555555-5555-4555-8555-555555555555'
const PHOTO = '66666666-6666-4666-8666-666666666666'

const leader = (memberId: string, name: string, position: string, photo: string | null = null) => ({ memberId, name, position, photo })
function response(overrides: Record<string, unknown> = {}) {
  return {
    data: {
      code: 'SUCCESS',
      positions: [
        { id: 'chief', label: { en: 'Chief', ar: 'رئيس' } },
        { id: 'assistant_chief', label: { en: 'Assistant Chief', ar: 'مساعد الرئيس' } },
      ],
      committees: [
        { id: BOARD, slug: 'board-administration', name: 'Board Administration', board: true, leaders: [leader(PRESIDENT, 'Amal', 'chief', PHOTO)], teams: [] },
        {
          id: MEDIA,
          slug: 'media',
          name: 'Media Committee',
          board: false,
          leaders: [leader(CHIEF, 'Salim', 'chief')],
          teams: [{ id: TEAM, name: { en: 'Photography Team', ar: 'فريق التصوير' }, leaders: [leader(PRESIDENT, 'Amal', 'assistant_chief', PHOTO)] }],
        },
      ],
      ...overrides,
    },
  }
}

describe('the leadership tree from Core', () => {
  it('reads the current committees, teams and leaders', () => {
    const tree = toLeadership(response())
    assert.ok(tree)
    assert.deepEqual(
      tree.positions.map((p) => p.id),
      ['chief', 'assistant_chief'],
    )
    assert.equal(tree.committees[0]!.board, true)
    // A Core from before ADR 0054 sends the English name only.
    assert.deepEqual(tree.committees[1]!.name, { en: 'Media Committee', ar: null })
    assert.equal(tree.committees[1]!.teams[0]!.name.ar, 'فريق التصوير')
    assert.equal(tree.committees[1]!.leaders[0]!.name, 'Salim')
  })

  it('names committees as Core’s database does, Arabic included (Core ADR 0054)', () => {
    const named = response()
    ;(named.data.committees[1] as Record<string, unknown>).nameAr = 'لجنة الدعم والاسناد'
    ;(named.data.committees[0] as Record<string, unknown>).nameAr = null
    const tree = toLeadership(named)
    assert.ok(tree)
    assert.deepEqual(tree.committees[1]!.name, { en: 'Media Committee', ar: 'لجنة الدعم والاسناد' })
    assert.deepEqual(tree.committees[0]!.name, { en: 'Board Administration', ar: null })
    for (const bad of [7, '', ' ', 'x'.repeat(121), { ar: 'x' }]) {
      const malformed = response()
      ;(malformed.data.committees[1] as Record<string, unknown>).nameAr = bad
      assert.equal(toLeadership(malformed), null, JSON.stringify(bad))
    }
  })

  it('fails closed on anything unexpected, so no private field can reach a page', () => {
    const withEmail = response()
    ;(withEmail.data.committees[1] as { leaders: object[] }).leaders = [{ ...leader(CHIEF, 'Salim', 'chief'), email: 'salim@example.test' }]
    assert.equal(toLeadership(withEmail), null)
    const unknownPosition = response()
    ;(unknownPosition.data.committees[1] as { leaders: object[] }).leaders = [leader(CHIEF, 'Salim', 'president')]
    assert.equal(toLeadership(unknownPosition), null)
    const badId = response()
    ;(badId.data.committees[1] as { leaders: object[] }).leaders = [leader('not-a-uuid', 'Salim', 'chief')]
    assert.equal(toLeadership(badId), null)
    const badPhoto = response()
    ;(badPhoto.data.committees[1] as { leaders: object[] }).leaders = [leader(CHIEF, 'Salim', 'chief', 'member-photos/x.jpg')]
    assert.equal(toLeadership(badPhoto), null)
    const extraKey = response()
    ;(extraKey.data.committees[1] as Record<string, unknown>).description = 'Private note'
    assert.equal(toLeadership(extraKey), null)
    const twoBoards = response()
    ;(twoBoards.data.committees[1] as { board: boolean }).board = true
    assert.equal(toLeadership(twoBoards), null)
    assert.equal(toLeadership(response({ code: 'FORBIDDEN' })), null)
    assert.equal(toLeadership(response({ extra: true })), null)
    assert.equal(toLeadership(null), null)
    assert.equal(toLeadership({ data: [] }), null)
  })

  it('accepts an empty tree, with every seat vacant', () => {
    const tree = toLeadership(response({ committees: [] }))
    assert.deepEqual(tree?.committees, [])
  })

  it('links photos through the website, versioned, and only when there is one', () => {
    assert.equal(leaderPhoto({ memberId: PRESIDENT, photo: PHOTO }), `/media/leaders/${PRESIDENT}?v=${PHOTO}`)
    assert.equal(leaderPhoto({ memberId: CHIEF, photo: null }), null)
  })

  it('finds a leader and every position they hold, for their profile', () => {
    const tree = toLeadership(response())!
    const found = findLeader(tree, PRESIDENT.toUpperCase())
    assert.ok(found)
    assert.equal(found.leader.name, 'Amal')
    assert.deepEqual(
      found.roles.map((r) => [r.position, r.committee.slug, r.team?.id ?? null]),
      [
        ['chief', 'board-administration', null],
        ['assistant_chief', 'media', TEAM],
      ],
    )
    assert.equal(findLeader(tree, '77777777-7777-4777-8777-777777777777'), null)
  })
})
