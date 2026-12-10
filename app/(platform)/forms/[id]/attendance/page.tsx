import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { AttendanceConfirmation } from '@/components/pages/events/AttendanceConfirmation'
import { PlatformHero } from '@/components/platform/Platform'
import { getRegistrationBaseUrl } from '@/lib/core-api/events.server'
import { formTitle } from '@/lib/core-api/forms'
import { getCoreForm } from '@/lib/core-api/forms.server'
import { localized } from '@/lib/forms/rules'
import { eventManagement } from '@/lib/i18n/dictionaries/pages/event-management'
import { registrationForms } from '@/lib/i18n/dictionaries/pages/registration-forms'
import { getI18n } from '@/lib/i18n/server'
import { getMemberAuthConfig } from '@/lib/member-auth/config.server'
import { routes } from '@/lib/routes'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' }

/**
 * /forms/[id]/attendance: check-in for a registration form without an event (Core ADR 0047), the
 * event check-in page with the form's activity. An event's form checks in on its event's page.
 */
export default async function FormAttendancePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [{ locale }, result] = await Promise.all([getI18n(), getCoreForm(id)])
  if (result.status === 'not-found') notFound()
  if (result.status === 'ok' && result.form.context.kind === 'event') redirect(`${routes.event(result.form.context.eventId)}/attendance`)
  const c = eventManagement[locale]
  return (
    <>
      <PlatformHero eyebrow="ESSQU" title={c.title} lead={<p>{c.forForm.lead}</p>} layout="stack" tone="paper" />
      <section className="container" style={{ paddingBlock: 'var(--space-10)' }}>
        {result.status === 'ok' ? (
          <AttendanceConfirmation
            subject={{
              kind: 'form',
              id: result.form.id,
              title: localized(formTitle(result.form), locale) || registrationForms[locale].metaTitle,
              start: result.form.activity?.startsAt ?? null,
              location: result.form.activity?.location ?? null,
            }}
            authSettings={getMemberAuthConfig()}
            baseUrl={getRegistrationBaseUrl()}
          />
        ) : (
          <p role="alert">{c.unavailable}</p>
        )}
      </section>
    </>
  )
}
