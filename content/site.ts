import type { Localized } from '@/lib/i18n'
import { routes } from '@/lib/routes'
import { PAGE_IDS, SITE_FEATURES, type PageId, type PageState } from '@/lib/site-features'

/**
 * Site-wide wiring. Anything marked `null` has no verified destination yet; components hide or
 * downgrade the related UI instead of rendering a broken link. The society's name, tagline and
 * description are interface copy and live in lib/i18n/dictionaries.
 */

/**
 * One navigation for every page, the homepage included. The primary pages sit in the bar, in
 * the homepage's section order (labels: `t.nav.links[id]`); the community pages share one
 * grouped menu (labels: `t.platform.nav[id]`). The brand mark is Home.
 */
const PRIMARY = [
  { href: routes.events, id: 'events' },
  { href: routes.activities, id: 'activities' },
  { href: routes.projects, id: 'projects' },
  { href: routes.disciplines, id: 'disciplines' },
  { href: routes.about, id: 'about' },
] as const

const COMMUNITY = [
  { href: routes.members, id: 'members' },
  { href: routes.leadership, id: 'leadership' },
  { href: routes.network, id: 'network' },
  { href: routes.certificates, id: 'certificates' },
] as const
// "My profile" is not a Community page: the navbar offers it from the signed-in account menu,
// and a Join invitation in its place while signed out (components/layout/AccountMenu.tsx).

/** The footer's map of the site, in three groups (labels: `t.footer.groups[id]`). */
const FOOTER = [
  {
    id: 'society',
    links: [
      { href: routes.about, label: 'about' },
      { href: routes.leadership, label: 'leadership' },
      { href: routes.disciplines, label: 'disciplines' },
    ],
  },
  {
    id: 'explore',
    links: [
      { href: routes.activities, label: 'activities' },
      { href: routes.events, label: 'events' },
      { href: routes.projects, label: 'projects' },
    ],
  },
  {
    id: 'community',
    links: [
      { href: routes.members, label: 'members' },
      { href: routes.network, label: 'network' },
      { href: routes.certificates, label: 'certificates' },
      { href: routes.register, label: 'register' },
    ],
  },
] as const
/**
 * The navigation for a set of page states: disabled pages leave the bar, the Community menu and the
 * footer (and a footer group with nothing left goes too); Coming Soon pages stay, tagged "Soon".
 */
export function siteNavigation(pages: Record<PageId, PageState>) {
  const listed = (id: PageId) => pages[id] !== 'disabled'
  return {
    primary: PRIMARY.filter((page) => listed(page.id)),
    community: COMMUNITY.filter((page) => listed(page.id)),
    footer: FOOTER.map((group) => ({ ...group, links: group.links.filter((link) => listed(link.label)) })).filter((group) => group.links.length > 0),
  }
}

const NAVIGATION = siteNavigation(SITE_FEATURES.pages)
export const PRIMARY_PAGES = NAVIGATION.primary
export const COMMUNITY_PAGES = NAVIGATION.community
export const FOOTER_GROUPS = NAVIGATION.footer

/**
 * Developer-controlled page states, read from config/site-features.json (`pages`). A page set to
 * "coming-soon" shows the Coming Soon design and keeps the full page in place; a "disabled" one is
 * left out of the navigation and shows the Not Found page (lib/page-gate.ts). No database, dashboard or runtime
 * API decides it.
 */
export type UpcomingModule = PageId

export const pageState = (id: PageId): PageState => SITE_FEATURES.pages[id]

export const COMING_SOON: readonly UpcomingModule[] = PAGE_IDS.filter((id) => pageState(id) === 'coming-soon')

export const isComingSoon = (module: UpcomingModule) => COMING_SOON.includes(module)

/** Open: shown and usable. Coming Soon and disabled pages are not. */
export const isOpen = (id: PageId) => pageState(id) === 'enabled'

export const isDisabled = (id: PageId) => pageState(id) === 'disabled'

/** The module behind a navigation address, if that address is one of the upcoming modules. */
export const upcomingAt = (href: string) => COMING_SOON.find((m) => href === `/${m}`)

export const SITE = {
  /** No sign-in destination exists yet, so the navbar omits sign-in. */
  signInUrl: null as string | null,

  /**
   * Draft 1 used an invented email address. Only add entries here once the society
   * confirms them; the footer renders nothing otherwise.
   */
  contact: [] as { label: Localized; href: string }[],
} as const
