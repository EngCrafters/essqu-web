import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isComingSoon, isDisabled, isOpen, pageState, siteNavigation, upcomingAt } from '@/content/site'
import { platformAr } from '@/lib/i18n/dictionaries/platform-ar'
import { platformEn } from '@/lib/i18n/dictionaries/platform-en'
import { gatePage } from '@/lib/page-gate'
import { PAGE_IDS, type PageId, type PageState } from '@/lib/site-features'

const all = (state: PageState) => Object.fromEntries(PAGE_IDS.map((id) => [id, state])) as Record<PageId, PageState>

describe('page states from config/site-features.json', () => {
  it('keeps Disciplines enabled and Members and Network coming soon', () => {
    assert.equal(pageState('disciplines'), 'enabled')
    assert.equal(isComingSoon('disciplines'), false)
    assert.equal(upcomingAt('/disciplines'), undefined)
    for (const id of ['members', 'network'] as const) {
      assert.equal(pageState(id), 'coming-soon')
      assert.equal(isComingSoon(id), true)
      assert.equal(upcomingAt(`/${id}`), id)
    }
    for (const id of ['events', 'activities', 'projects', 'about', 'leadership', 'certificates', 'register', 'profile'] as const) {
      assert.equal(isOpen(id), true, id)
      assert.equal(isDisabled(id), false, id)
    }
  })

  it('leaves disabled pages out of the bar, the Community menu and the footer, and keeps Coming Soon ones', () => {
    const pages = { ...all('enabled'), disciplines: 'coming-soon', leadership: 'disabled', about: 'disabled', network: 'disabled' } as Record<PageId, PageState>
    const nav = siteNavigation(pages)
    assert.deepEqual(
      nav.primary.map((p) => p.id),
      ['events', 'activities', 'projects', 'disciplines'],
    )
    assert.deepEqual(
      nav.community.map((p) => p.id),
      ['members', 'certificates'],
    )
    const footer = nav.footer.flatMap((g) => g.links.map((l) => l.label))
    for (const gone of ['leadership', 'about', 'network']) assert.equal(footer.includes(gone as never), false, gone)
    assert.equal(footer.includes('disciplines'), true)
  })

  it('drops a footer group with nothing left in it', () => {
    const pages = { ...all('enabled'), about: 'disabled', leadership: 'disabled', disciplines: 'disabled' } as Record<PageId, PageState>
    assert.deepEqual(
      siteNavigation(pages).footer.map((g) => g.id),
      ['explore', 'community'],
    )
    assert.deepEqual(
      siteNavigation(all('enabled')).footer.map((g) => g.id),
      ['society', 'explore', 'community'],
    )
  })

  it('answers a disabled page with Not Found, and lets the others through', () => {
    assert.throws(() => gatePage('leadership', 'disabled'), (error: Error & { digest?: string }) => error.digest === 'NEXT_HTTP_ERROR_FALLBACK;404')
    assert.equal(gatePage('leadership', 'enabled'), 'enabled')
    assert.equal(gatePage('disciplines'), 'enabled')
  })

  it('has Coming Soon copy for every page, in both languages', () => {
    for (const id of PAGE_IDS) {
      for (const copy of [platformEn, platformAr]) {
        const m = copy.comingSoon.modules[id]
        assert.ok(m && m.name.trim() && m.note.trim(), `${id} copy`)
      }
    }
  })
})
