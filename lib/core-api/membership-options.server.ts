import 'server-only'
import { cache } from 'react'
import { getCoreConfig } from './config.server'
import { toMembershipOptions, type MembershipOptions } from './membership-options'

/**
 * The categories and institutions change only with a Core migration, so pages that need only
 * those (the profile) keep a copy for five minutes. The registration page reads them fresh
 * instead (`getFreshMembershipOptions`): it also shows the approval and account activation
 * settings and the committees, which an administrator can change at any time (Core ADRs 0029,
 * 0030, 0036). A stale copy once told registrants the opposite of what the submission did.
 */
export const MEMBERSHIP_OPTIONS_REVALIDATE_SECONDS = 300

/**
 * The membership categories and institutions from Core, read on the server for /register and
 * /profile. Public data: no key is sent. `null` means unavailable (Core not configured, down, or
 * answering something unexpected); the pages then say applications can't be sent right now.
 */
async function readMembershipOptions(fresh: boolean): Promise<MembershipOptions | null> {
  const config = getCoreConfig()
  if (config.mode !== 'core') return null
  try {
    const response = await fetch(`${config.baseUrl}/membership-options`, {
      headers: { Accept: 'application/json' },
      ...(fresh ? { cache: 'no-store' as const } : { next: { revalidate: MEMBERSHIP_OPTIONS_REVALIDATE_SECONDS } }),
      redirect: 'error',
      signal: AbortSignal.timeout(config.timeoutMs),
    })
    if (!response.ok) return null
    return toMembershipOptions(await response.json())
  } catch {
    return null
  }
}

export const getMembershipOptions = cache(() => readMembershipOptions(false))

/** For /register: the settings and committees as they are now, never a cached copy. */
export const getFreshMembershipOptions = cache(() => readMembershipOptions(true))
