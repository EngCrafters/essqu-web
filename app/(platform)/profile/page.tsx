import type { Metadata } from 'next'
import { MemberProfile } from '@/components/pages/profile/MemberProfile'
import { ComingSoon } from '@/components/platform/ComingSoon'
import { gatePage } from '@/lib/page-gate'
import { getRegistrationBaseUrl } from '@/lib/core-api/events.server'
import { getMembershipOptions } from '@/lib/core-api/membership-options.server'
import { memberProfileCopy } from '@/lib/i18n/dictionaries/pages/member-profile'
import { getI18n } from '@/lib/i18n/server'
import { getMemberAuthConfig } from '@/lib/member-auth/config.server'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getI18n()
  return { title: `${memberProfileCopy[locale].profile.metaTitle} · ${t.site.name}`, robots: { index: false, follow: false }, referrer: 'no-referrer' }
}

/** The signed-in member's own profile. Its content is private, so it is read in the browser with the member's session. */
export default async function ProfilePage() {
  if (gatePage('profile') === 'coming-soon') return <ComingSoon module="profile" />
  // Public reference data (categories, institutions) for editing the category details.
  const options = await getMembershipOptions()
  return <MemberProfile authSettings={getMemberAuthConfig()} coreBase={getRegistrationBaseUrl()} options={options} />
}
