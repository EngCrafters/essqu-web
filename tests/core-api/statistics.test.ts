import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { boardLeadership } from '@/components/pages/leadership/board'
import { toLeadership } from '@/lib/core-api/leadership'
import { recordYears, statsFor, toPublicStatistics } from '@/lib/core-api/statistics'

// Core ADR 0039: the published statistics (GET /v1/statistics) as the home and About pages show
// them, and the Board Administration's appointed leaders for both pages' leadership sections.
const answer = {
  data: {
    publishedAt: '2026-12-01T08:00:00Z',
    pages: {
      home: {
        enabled: true,
        items: [
          { key: 'members', label: { en: null, ar: null }, value: 1200 },
          { key: 'events', label: { en: 'Events held', ar: null }, value: 140 },
          { key: 'events', label: { en: null, ar: null }, value: 1 },
          { key: 'downloads', label: { en: null, ar: null }, value: 5 },
          { key: 'projects', label: { en: null, ar: null }, value: -2 },
        ],
      },
      about: { enabled: false, items: [{ key: 'leaders', label: { en: null, ar: null }, value: 9 }] },
    },
    chart: {
      foundationYear: 2000,
      years: [
        { year: 2001, events: 'unknown', projects: null },
        { year: 2000, events: 12, projects: 3 },
        { year: 2026, events: 40, projects: 'soon' },
      ],
    },
  },
}

describe('public statistics', () => {
  it('keeps each published figure once, in order, and drops anything malformed', () => {
    const stats = toPublicStatistics(answer)!
    assert.deepEqual(
      stats.pages.home.map((i) => [i.key, i.value]),
      [
        ['members', 1200],
        ['events', 140],
      ],
    )
    // A section Core switched off shows nothing, whatever it lists.
    assert.deepEqual(stats.pages.about, [])
    assert.equal(toPublicStatistics(null), null)
    assert.equal(toPublicStatistics({ data: { pages: 'x' } }), null)
  })

  it('uses the dashboard’s label when set, and the website’s wording otherwise', () => {
    const stats = statsFor(toPublicStatistics(answer)!.pages.home, {
      members: 'Society members',
      visitors: 'Website visitors',
      projects: 'Society projects',
      events: 'Society events',
      leaders: 'Leadership members',
    })
    assert.deepEqual(stats[0], {
      id: 'members',
      icon: 'members',
      stat: { kind: 'count', value: 1200 },
      label: { en: 'Society members', ar: 'Society members' },
      reportingPeriod: null,
      source: 'Core statistics (GET /v1/statistics)',
    })
    assert.equal(stats[1]!.label.en, 'Events held')
    assert.equal(stats.some((s) => s.demo), false)
  })

  it('keeps unknown years as unknown and hidden figures as not shown, never zero', () => {
    const chart = toPublicStatistics(answer)!.chart!
    // A year with a malformed figure is left out; the rest are oldest first.
    assert.deepEqual(
      chart.years.map((y) => y.year),
      [2000, 2001],
    )
    assert.deepEqual(recordYears(chart, 2001), [
      { year: 2000, activities: 12, projects: 3, founded: true, toDate: undefined },
      { year: 2001, activities: 'unknown', projects: null, founded: undefined, toDate: true },
    ])
    assert.equal(toPublicStatistics({ data: { pages: {}, chart: null } })!.chart, null)
  })
})

describe('Board Administration leadership', () => {
  const tree = (boardLeaders: unknown[], boardTeams: unknown[] = []) =>
    toLeadership({
      data: {
        code: 'SUCCESS',
        positions: [
          { id: 'chief', label: { en: 'Chief', ar: 'رئيس' } },
          { id: 'assistant_chief', label: { en: 'Assistant Chief', ar: 'مساعد الرئيس' } },
        ],
        committees: [
          { id: '11111111-1111-4111-8111-111111111111', slug: 'board-administration', name: 'Board Administration', board: true, leaders: boardLeaders, teams: boardTeams },
          { id: '22222222-2222-4222-8222-222222222222', slug: 'media', name: 'Media Committee', board: false, leaders: [], teams: [] },
        ],
      },
    })
  const leader = (n: number, position: string, photo: string | null = null) => ({
    memberId: `${n}${n}${n}${n}${n}${n}${n}${n}-${n}${n}${n}${n}-4${n}${n}${n}-8${n}${n}${n}-${String(n).repeat(12)}`,
    name: `Leader ${n}`,
    position,
    photo,
  })

  it('puts the Chief first and every other Board and Board-team leader below, titled', () => {
    const board = boardLeadership(
      tree(
        [leader(2, 'assistant_chief'), leader(1, 'chief', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')],
        [{ id: '33333333-3333-4333-8333-333333333333', name: { en: 'Finance', ar: 'المالية' }, leaders: [leader(3, 'chief')] }],
      ),
    )!
    assert.equal(board.president.holder?.name.en, 'Leader 1')
    assert.match(board.president.holder?.portrait?.src ?? '', /^\/media\/leaders\/1{8}-/)
    assert.deepEqual(
      board.vicePresidents.map((p) => [p.holder?.name.en, p.title.en, p.title.ar]),
      [
        ['Leader 2', 'Assistant Chief', 'مساعد الرئيس'],
        ['Leader 3', 'Chief · Finance', 'رئيس · المالية'],
      ],
    )
    // Only appointed people: nobody is invented.
    assert.equal(board.vicePresidents.some((p) => p.holder === null), false)
  })

  it('names nobody when no one is appointed, or Core is unavailable', () => {
    assert.equal(boardLeadership(tree([])), null)
    assert.equal(boardLeadership(null), null)
  })
})
