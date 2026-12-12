import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { StateMessage } from '@/components/discovery/Discovery'
import { FormProse, FormText } from '@/components/pages/forms/FormFields'
import { RegistrationForm } from '@/components/pages/forms/RegistrationForm'
import styles from '@/components/pages/forms/Forms.module.css'
import { Breadcrumbs } from '@/components/platform/Breadcrumbs'
import { IconArrowRight } from '@/components/ui/icons'
import { formatMoment, formTitle } from '@/lib/core-api/forms'
import { getCoreForm } from '@/lib/core-api/forms.server'
import { getRegistrationBaseUrl } from '@/lib/core-api/events.server'
import { localized } from '@/lib/forms/rules'
import { registrationForms } from '@/lib/i18n/dictionaries/pages/registration-forms'
import { getI18n } from '@/lib/i18n/server'
import { getMemberAuthConfig } from '@/lib/member-auth/config.server'
import { routes } from '@/lib/routes'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const [{ locale }, result] = await Promise.all([getI18n(), getCoreForm(id)])
  const copy = registrationForms[locale]
  if (result.status !== 'ok') return { title: copy.metaTitle }
  const title = localized(formTitle(result.form), locale)
  const description = localized(result.form.description, locale)
  return { title: `${title || copy.metaTitle} · ${copy.eyebrow}`, ...(description ? { description: description.slice(0, 160) } : {}) }
}

/**
 * /forms/[id]: a published registration form from Core (ADR 0046), whether it belongs to an
 * event, a project or nothing else. The form itself renders and sends in the visitor's browser.
 */
export default async function FormPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [{ t, locale, intl }, result] = await Promise.all([getI18n(), getCoreForm(id)])
  if (result.status === 'not-found') notFound()
  const copy = registrationForms[locale]

  if (result.status === 'unavailable') {
    return (
      <>
        <header className={styles.hero}>
          <div className="container">
            <Breadcrumbs trail={[]} current={copy.eyebrow} />
          </div>
        </header>
        <div className={`container ${styles.body}`}>
          <StateMessage
            kind="error"
            title={copy.loadError}
            body={t.platform.states.errorBody}
            action={
              <a href={routes.form(encodeURIComponent(id))} className="btn btn--secondary">
                {t.platform.states.retry}
              </a>
            }
          />
        </div>
      </>
    )
  }

  const { form } = result
  const context = form.context
  const title = formTitle(form)
  const contextTitle = context.kind === 'standalone' ? '' : localized(context.title, locale)
  // Core ADR 0053: an event that registers elsewhere keeps this form, unused; its dates and rules say nothing now.
  const inUse = form.state.reason !== 'method'
  const trail =
    context.kind === 'event'
      ? [
          { href: routes.events, label: t.nav.links.events },
          { href: routes.event(context.eventId), label: contextTitle || copy.viewEvent },
        ]
      : context.kind === 'project' && context.projectId
        ? [
            { href: routes.projects, label: t.nav.links.projects },
            { href: routes.project(context.projectId), label: contextTitle || copy.viewProject },
          ]
        : []

  return (
    <>
      <header className={styles.hero}>
        <div className="container">
          <Breadcrumbs trail={trail} current={copy.eyebrow} />
          <span className="chip">{context.kind === 'event' ? copy.forEvent : context.kind === 'project' ? copy.forProject : copy.eyebrow}</span>
          <FormText text={title} lang={locale} as="h1" className={styles.title} />
          <FormProse text={form.description} lang={locale} className={styles.lead} />
          <dl className={styles.facts}>
            {context.kind !== 'event' && form.activity?.startsAt && (
              <div>
                <dt>{copy.activityStarts}</dt>
                <dd>{formatMoment(form.activity.startsAt, intl)}</dd>
              </div>
            )}
            {context.kind !== 'event' && form.activity?.endsAt && (
              <div>
                <dt>{copy.activityEnds}</dt>
                <dd>{formatMoment(form.activity.endsAt, intl)}</dd>
              </div>
            )}
            {context.kind !== 'event' && form.activity?.location && (
              <div>
                <dt>{copy.activityLocation}</dt>
                <dd dir="auto">{form.activity.location}</dd>
              </div>
            )}
            {inUse && form.state.opensAt && (
              <div>
                <dt>{copy.opens}</dt>
                <dd>{formatMoment(form.state.opensAt, intl)}</dd>
              </div>
            )}
            {inUse && form.state.closesAt && (
              <div>
                <dt>{copy.closes}</dt>
                <dd>{formatMoment(form.state.closesAt, intl)}</dd>
              </div>
            )}
          </dl>
          {inUse && (form.acceptance === 'manual' || form.participation !== 'individual') && (
            <p className={styles.note}>
              {form.acceptance === 'manual' ? copy.manualReview : ''}{' '}
              {form.participation !== 'individual' && form.teamMin && form.teamMax ? copy.teamForm(form.teamMin, form.teamMax) : ''}
            </p>
          )}
          {context.kind === 'event' && (
            <p className={styles.context}>
              <Link href={routes.event(context.eventId)} className="btn btn--quiet btn--compact">
                {copy.viewEvent}
                <IconArrowRight className="btn__arrow" />
              </Link>
            </p>
          )}
          {context.kind !== 'event' && form.attendance && (
            <p className={styles.context}>
              <Link href={routes.formAttendance(form.id)} className="btn btn--quiet btn--compact">
                {copy.attendance}
                <IconArrowRight className="btn__arrow" />
              </Link>
            </p>
          )}
          {context.kind === 'project' && context.projectId && (
            <p className={styles.context}>
              <Link href={routes.project(context.projectId)} className="btn btn--quiet btn--compact">
                {copy.viewProject}
                <IconArrowRight className="btn__arrow" />
              </Link>
            </p>
          )}
        </div>
      </header>
      <div className={`container ${styles.body}`}>
        <RegistrationForm form={form} baseUrl={getRegistrationBaseUrl()} authSettings={getMemberAuthConfig()} />
      </div>
    </>
  )
}
