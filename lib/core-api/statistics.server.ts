import 'server-only'
import { cache } from 'react'
import { getRegistrationBaseUrl } from './events.server'
import { toPublicStatistics, type PublicStatistics } from './statistics'

/**
 * Core's published statistics, read once per request. Never cached by the website itself: Core's
 * answer is shared at the edge for 30 seconds, so a publish in the dashboard or a new record shows
 * within about a minute, with no redeployment. `null` means unavailable: the sections are then left
 * out rather than shown with invented figures.
 */
export const getPublicStatistics = cache(async (): Promise<PublicStatistics | null> => {
  const base = getRegistrationBaseUrl()
  if (!base) return null
  try {
    const response = await fetch(`${base}/statistics`, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6000) })
    if (!response.ok) return null
    return toPublicStatistics(await response.json())
  } catch {
    return null
  }
})
