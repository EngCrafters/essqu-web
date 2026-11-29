import type { Metadata } from 'next'
import { MemberCardFlip } from '@/components/pages/register/MemberCardFlip'
import { RegisterForm } from '@/components/pages/register/RegisterForm'
import { RegistrationNote, RegistrationProvider } from '@/components/pages/register/RegistrationNote'
import styles from '@/components/pages/register/Register.module.css'
import { PlatformHero } from '@/components/platform/Platform'
import { ComingSoon } from '@/components/platform/ComingSoon'
import { gatePage } from '@/lib/page-gate'
import { getRegistrationBaseUrl } from '@/lib/core-api/events.server'
import { getFreshMembershipOptions } from '@/lib/core-api/membership-options.server'
import { getMemberAuthConfig } from '@/lib/member-auth/config.server'
import { getI18n } from '@/lib/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  if (gatePage('register') === 'coming-soon') return { title: t.platform.comingSoon.metaTitle(t.platform.comingSoon.modules.register.name), description: t.platform.comingSoon.modules.register.note }
  return { title: t.platform.registerPage.metaTitle, description: t.platform.registerPage.metaDescription }
}

export default async function RegisterPage() {
  const { t } = await getI18n()
  // Not open yet: the member card turns to show it. The form below stays ready.
  if (gatePage('register') === 'coming-soon') {
    const s = t.platform.comingSoon.register
    return <ComingSoon module="register" eyebrow={s.eyebrow} title={s.title} lead={s.lead} visual={<MemberCardFlip />} />
  }
  const c = t.platform.registerPage
  // Core's public address (not a secret): the applicant's browser sends the application there.
  // Null when Core isn't configured; the form then says applications can't be sent right now.
  const applyBaseUrl = getRegistrationBaseUrl()
  // The categories and institutions live in Core's database (Core ADR 0025). Without them the
  // form cannot know which details to ask for, so it says applications can't be sent right now.
  // Read fresh: the approval and activation settings and the committees can change at any time
  // (Core ADRs 0029, 0030, 0036), and the page must describe the ones in force.
  const options = await getFreshMembershipOptions()
  const authSettings = getMemberAuthConfig()
  return (
    <RegistrationProvider>
      <PlatformHero eyebrow={c.eyebrow} title={c.title} lead={<p>{c.lead}</p>} layout="stack" tone="paper">
        <RegistrationNote options={options} signIn={Boolean(authSettings)} />
      </PlatformHero>
      <section className={styles.section} aria-label={c.formLabel}>
        <div className="container">
          <RegisterForm applyBaseUrl={applyBaseUrl} authSettings={authSettings} options={options} />
        </div>
      </section>
    </RegistrationProvider>
  )
}
