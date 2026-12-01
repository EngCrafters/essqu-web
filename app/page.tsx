import { Hero } from '@/components/hero/Hero'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { InViewMarker } from '@/components/motion/InViewMarker'
import { ScrollReveals } from '@/components/motion/ScrollReveals'
import { Activities } from '@/components/sections/Activities'
import { Disciplines } from '@/components/sections/Disciplines'
import { Events } from '@/components/sections/Events'
import { JoinInvitation } from '@/components/sections/JoinInvitation'
import { Leadership } from '@/components/sections/Leadership'
import { Overview } from '@/components/sections/Overview'
import { Projects } from '@/components/sections/Projects'
import { StatsStrip } from '@/components/sections/StatsStrip'
import { statsFor } from '@/lib/core-api/statistics'
import { getPublicStatistics } from '@/lib/core-api/statistics.server'
import { getI18n } from '@/lib/i18n/server'

export default async function HomePage() {
  const { t } = await getI18n()
  // Core ADR 0039: the published figures; none (section off, or Core unavailable) leaves no strip.
  const statistics = await getPublicStatistics()
  const stats = statistics ? statsFor(statistics.pages.home, t.stats.labels) : []
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1}>
        <Hero />
        {stats.length > 0 && <StatsStrip stats={stats} />}
        <Overview />
        <Events />
        <Activities />
        <Projects />
        <Disciplines />
        <Leadership />
        <JoinInvitation />
      </main>
      <SiteFooter />
      <ScrollReveals />
      <InViewMarker selector="[data-symbol-row], [data-activity]" />
    </>
  )
}
