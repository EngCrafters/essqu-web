import 'server-only'
import { cache } from 'react'
import { getRegistrationBaseUrl } from './events.server'
import { toLeadership, type Leadership } from './leadership'

/**
 * Core's current leadership tree, read once per request (the page and its metadata share it).
 * Never cached by the website itself: Core's answer is shared at the edge for 30 seconds, so a new
 * appointment or a revocation shows within about a minute. `null` means unavailable.
 */
export const getLeadership = cache(async (): Promise<Leadership | null> => {
  const base = getRegistrationBaseUrl()
  if (!base) return null
  try {
    const response = await fetch(`${base}/leadership`, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6000) })
    if (!response.ok) return null
    return toLeadership(await response.json())
  } catch {
    return null
  }
})
