import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { PROJECTS } from '@/content/projects'
import { UUID } from '@/lib/core-api/projects'
import { linkFeaturedProjects } from '@/lib/featured-projects'

// Each fixed homepage card and the published record it opens on /projects (matched by title, year
// and discipline against Core's published catalogue).
const EXPECTED: Record<string, string> = {
  'pla-ha-bone-scaffolds': 'd0c7f448-aa56-4601-8276-61e5da2b9625',
  hydrogenix: '97d54200-5584-4025-a8d2-b82afb681899',
  tamra: '6624491c-1363-40b7-8f53-174bdf8bbba5',
  'compressor-packing-leakage': '5878ee32-2862-43e9-a4cf-8335b5761ccb',
}
const ALL = new Set(Object.values(EXPECTED))

describe('the homepage featured projects', () => {
  it('stay fixed: the same cards in the same order, each with its own record', () => {
    assert.deepEqual(
      PROJECTS.map((p) => p.id),
      Object.keys(EXPECTED),
    )
    for (const p of PROJECTS) {
      assert.match(p.record ?? '', UUID, p.id)
      assert.equal(p.record, EXPECTED[p.id], p.id)
    }
    assert.equal(new Set(PROJECTS.map((p) => p.record)).size, PROJECTS.length)
  })

  it('link each card to its own project page and change nothing else on it', () => {
    const linked = linkFeaturedProjects(PROJECTS, ALL)
    linked.forEach(({ href, ...card }, i) => {
      assert.equal(href, `/projects/${EXPECTED[card.id]}`)
      assert.deepEqual(card, PROJECTS[i])
    })
  })

  it('leave a card unlinked while its record is not published', () => {
    const published = new Set([...ALL].filter((id) => id !== EXPECTED.tamra))
    const linked = linkFeaturedProjects(PROJECTS, published)
    assert.deepEqual(
      linked.map((p) => [p.id, p.href]),
      PROJECTS.map((p) => [p.id, p.id === 'tamra' ? null : `/projects/${p.record}`]),
    )
    assert.deepEqual(
      linkFeaturedProjects(PROJECTS, new Set()).map((p) => p.href),
      PROJECTS.map(() => null),
    )
  })

  it('keep the links while Core cannot be read (the project page has its own retry)', () => {
    assert.deepEqual(
      linkFeaturedProjects(PROJECTS, null).map((p) => p.href),
      PROJECTS.map((p) => `/projects/${p.record}`),
    )
  })

  it('have no links when the Projects section is not open or Core is not configured', () => {
    assert.deepEqual(
      linkFeaturedProjects(PROJECTS, 'off').map((p) => p.href),
      PROJECTS.map(() => null),
    )
  })

  it('never link a card without a record', () => {
    const [first] = PROJECTS
    assert.equal(linkFeaturedProjects([{ ...first!, record: null }], null)[0]!.href, null)
  })
})
