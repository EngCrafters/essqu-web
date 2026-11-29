import features from '@/config/site-features.json' with { type: 'json' }

/**
 * The one developer-controlled switchboard (config/site-features.json): the state of every website
 * page, which the navigation, the footer and the pages themselves follow, and which profile
 * features the website offers. It is static and built in, never read from the dashboard or a
 * database. It never replaces Core's own authorization: Core still checks every request, and
 * refuses profile edits and photo uploads with its own matching switches (MEMBER_PROFILE_EDITING,
 * MEMBER_PHOTO_UPLOADS) when they are off.
 *
 * A page is:
 * - "enabled": open, and listed in the navigation;
 * - "coming-soon": listed with a "Soon" tag, and its address shows the Coming Soon page;
 * - "disabled": left out of the navigation and the footer, and its address shows the Not Found page.
 */
export const PAGE_IDS = [
  'events',
  'activities',
  'projects',
  'disciplines',
  'about',
  'leadership',
  'members',
  'network',
  'certificates',
  'register',
  'profile',
] as const
export type PageId = (typeof PAGE_IDS)[number]
export const PAGE_STATES = ['enabled', 'coming-soon', 'disabled'] as const
export type PageState = (typeof PAGE_STATES)[number]

export type SiteFeatures = {
  pages: Record<PageId, PageState>
  profile: { allowPhotoUpload: boolean; allowProfileEditing: boolean }
}

/** Throws on a typo, so a broken configuration fails the build instead of opening a page. */
export function parseSiteFeatures(value: unknown): SiteFeatures {
  const v = value as { pages?: Record<string, unknown>; profile?: Record<string, unknown> } | null
  if (!v || typeof v !== 'object' || !v.pages || typeof v.pages !== 'object' || !v.profile || typeof v.profile !== 'object')
    throw new Error('config/site-features.json: "pages" and "profile" are required')
  const pages = {} as Record<PageId, PageState>
  for (const id of PAGE_IDS) {
    const state = v.pages[id]
    if (!(PAGE_STATES as readonly unknown[]).includes(state))
      throw new Error(`config/site-features.json: pages.${id} must be "enabled", "coming-soon" or "disabled"`)
    pages[id] = state as PageState
  }
  const unknown = Object.keys(v.pages).filter((k) => !(PAGE_IDS as readonly string[]).includes(k))
  if (unknown.length) throw new Error(`config/site-features.json: unknown pages ${unknown.join(', ')}`)
  for (const key of ['allowPhotoUpload', 'allowProfileEditing'])
    if (typeof v.profile[key] !== 'boolean') throw new Error(`config/site-features.json: profile.${key} must be true or false`)
  return { pages, profile: { allowPhotoUpload: v.profile.allowPhotoUpload as boolean, allowProfileEditing: v.profile.allowProfileEditing as boolean } }
}

export const SITE_FEATURES = parseSiteFeatures(features)
