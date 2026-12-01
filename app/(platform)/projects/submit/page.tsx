import type { Metadata } from 'next'
import Link from 'next/link'
import { PlatformHero } from '@/components/platform/Platform'
import { ProjectSubmission } from '@/components/pages/projects/ProjectSubmission'
import { ComingSoon } from '@/components/platform/ComingSoon'
import { gatePage } from '@/lib/page-gate'
import { getRegistrationBaseUrl } from '@/lib/core-api/events.server'
import { getMemberAuthConfig } from '@/lib/member-auth/config.server'
import { getI18n } from '@/lib/i18n/server'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' }

export default async function SubmitProjectPage() {
  if (gatePage('projects') === 'coming-soon') return <ComingSoon module="projects" />
  const { l } = await getI18n()
  return (
    <>
      <PlatformHero
        eyebrow={l({ en: 'The Engineering Society · Project workspace', ar: 'الجماعة الهندسية · مساحة المشاريع' })}
        title={l({
          en: 'Your project’s value begins the moment you share it.',
          ar: 'قيمة مشروعك تبدأ لحظة مشاركته.',
        })}
        lead={
          <p>
            {l({
              en: 'Great projects aren’t born complete. Open a window onto your team’s journey: the passion of trying, the work behind the scenes, and the moment you arrive.',
              ar: 'المشاريع العظيمة لا تُولد مكتملة؛ افتح نافذة لفريقك يرى من خلالها الجميع شغف المحاولة، وكواليس التطوير، ولحظة الوصول.',
            })}
          </p>
        }
        layout="stack"
        tone="paper"
        trail={<Link href="/projects">{l({ en: '← Projects', ar: 'المشاريع ←' })}</Link>}
      />
      <ProjectSubmission authSettings={getMemberAuthConfig()} baseUrl={getRegistrationBaseUrl()} />
    </>
  )
}
