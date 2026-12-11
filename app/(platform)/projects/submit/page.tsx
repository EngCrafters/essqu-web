import type { Metadata } from 'next'
import { Breadcrumbs } from '@/components/platform/Breadcrumbs'
import { ProjectSubmission } from '@/components/pages/projects/ProjectSubmission'
import { ComingSoon } from '@/components/platform/ComingSoon'
import { gatePage } from '@/lib/page-gate'
import { getRegistrationBaseUrl } from '@/lib/core-api/events.server'
import { getMemberAuthConfig } from '@/lib/member-auth/config.server'
import { getI18n } from '@/lib/i18n/server'
import { routes } from '@/lib/routes'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' }

/** The workspace draws its own opening, so the sign-in panel and the editor sit in one section with it. */
export default async function SubmitProjectPage() {
  if (gatePage('projects') === 'coming-soon') return <ComingSoon module="projects" />
  const { t, l } = await getI18n()
  return (
    <ProjectSubmission
      authSettings={getMemberAuthConfig()}
      baseUrl={getRegistrationBaseUrl()}
      trail={<Breadcrumbs trail={[{ href: routes.projects, label: t.nav.links.projects }]} current={l({ en: 'Submit a project', ar: 'تقديم مشروع' })} />}
    />
  )
}
