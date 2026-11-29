import { notFound } from 'next/navigation'
import { pageState } from '@/content/site'
import type { PageId, PageState } from '@/lib/site-features'

/**
 * A page's state from config/site-features.json, for the page itself and its metadata: a disabled
 * page shows the Not Found page (notFound()); otherwise the page shows itself ("enabled") or its
 * Coming Soon design.
 */
export function gatePage(id: PageId, state: PageState = pageState(id)): 'enabled' | 'coming-soon' {
  if (state === 'disabled') notFound()
  return state
}
