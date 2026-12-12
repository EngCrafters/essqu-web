import type { Metadata } from 'next'
import { ComingSoon } from '@/components/platform/ComingSoon'
import { gatePage } from '@/lib/page-gate'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { CSSProperties } from 'react'
import { StateMessage } from '@/components/discovery/Discovery'
import { ScrollReveals } from '@/components/motion/ScrollReveals'
import { RegistrationPanel } from '@/components/pages/events/RegistrationPanel'
import { getMemberAuthConfig } from '@/lib/member-auth/config.server'
import { FormProse } from '@/components/pages/forms/FormFields'
import { RegistrationForm } from '@/components/pages/forms/RegistrationForm'
import formStyles from '@/components/pages/forms/Forms.module.css'
import { formHeading } from '@/lib/core-api/forms'
import { getCoreForm } from '@/lib/core-api/forms.server'
import { registrationForms } from '@/lib/i18n/dictionaries/pages/registration-forms'
import styles from '@/components/pages/events/Events.module.css'
import { Breadcrumbs } from '@/components/platform/Breadcrumbs'
import { SampleNotice } from '@/components/platform/Platform'
import { RegistrationOutcomeProvider } from '@/components/platform/RegistrationOutcome'
import { DisciplineLink } from '@/components/ui/DisciplineLink'
import { ItemMedia } from '@/components/ui/Plate'
import { WrittenLine, WrittenText } from '@/components/ui/WrittenText'
import { ACTIVITIES } from '@/content/activities'
import { DISCIPLINE_BY_ID } from '@/content/disciplines'
import { DISCIPLINE_COLOR } from '@/content/platform/taxonomy'
import { getCurrentMember, getEventPage } from '@/lib/data'
import { textLanguage } from '@/lib/event-description'
import { eventDateParts, eventTimesIsolated } from '@/lib/format'
import { getI18n } from '@/lib/i18n/server'
import { routes } from '@/lib/routes'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  // Memoised per request: the page below reuses this same read.
  const [{ t, l }, page] = await Promise.all([getI18n(), getEventPage(slug)])
  if (page.status !== 'ok') return { title: t.platform.eventsPage.metaTitle }
  return { title: `${l(page.event.title)} · ${t.platform.eventsPage.eyebrow}`, description: l(page.event.summary) }
}

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  // Developer switch (config/site-features.json): the preserved Coming Soon page stands in.
  if (gatePage('events') === 'coming-soon') return <ComingSoon module="events" />
  const { slug } = await params
  const [{ t, l, intl, locale }, page] = await Promise.all([getI18n(), getEventPage(slug)])
  if (page.status === 'not-found') notFound()
  const c = t.platform.eventsPage

  // Core couldn't be reached: the page says so honestly and offers a retry; the site around it stands.
  if (page.status === 'unavailable') {
    return (
      <>
        <header className={styles.detailHero}>
          <div className="container">
            <Breadcrumbs trail={[{ href: routes.events, label: t.nav.links.events }]} current={c.eyebrow} />
          </div>
        </header>
        <div className={`container ${styles.detailBody}`}>
          <StateMessage
            kind="error"
            title={t.platform.states.errorTitle}
            body={t.platform.states.errorBody}
            action={
              <a href={routes.event(slug)} className="btn btn--secondary">
                {t.platform.states.retry}
              </a>
            }
          />
        </div>
      </>
    )
  }

  const { event, related, registration, now } = page
  // Core ADR 0046: an event whose form asks more than name, email and phone shows the form here,
  // unless it registers elsewhere or not at all (Core ADR 0053).
  const onSite = !event.registerBy || event.registerBy.method === 'internal'
  const custom = onSite && event.registrationForm?.custom ? await getCoreForm(event.registrationForm.id) : null
  const form = custom?.status === 'ok' ? custom.form : null
  const formCopy = registrationForms[locale]
  // The sample member's registrations exist only for sample events, which public pages no longer
  // receive; nobody is signed in to Core.
  const held = event.sample ? (await getCurrentMember()).attendance.filter((a) => a.status === 'registered').map((a) => a.event.slug) : []
  const d = eventDateParts(event.start, intl)
  // The description in this page's language, otherwise in the other one (Core ADR 0050), as written.
  const about = event.description ? event.description[locale] : { text: event.about.map((p) => l(p)).join('\n\n'), language: locale }
  const summary = l(event.summary)
  const writtenIn = summary ? textLanguage(summary, locale) : locale
  const activity = ACTIVITIES.find((a) => a.id === event.activity)
  const hasDetails = event.disciplines.length > 0 || Boolean(activity)
  const hasMain = Boolean(about?.text) || event.schedule.length > 0 || hasDetails || event.sample

  return (
    <>
      <header className={styles.detailHero}>
        <div className="container">
          <Breadcrumbs trail={[{ href: routes.events, label: t.nav.links.events }]} current={l(event.title)} />
          <div className={styles.detailGrid}>
            <div>
              {event.type && <span className="chip">{t.platform.eventTypes[event.type]}</span>}
              <h1 className={`${styles.detailTitle} intro-item`}>
                <WrittenLine text={l(event.title)} language={locale} />
              </h1>
              {summary && (
                <div className={`${styles.detailSummary} intro-item`} style={{ '--i': 1 } as CSSProperties}>
                  <WrittenText text={summary} language={locale} />
                </div>
              )}
              <dl className={`${styles.facts} intro-item`} style={{ '--i': 2 } as CSSProperties}>
                <div>
                  <dt>{c.date}</dt>
                  <dd>{d.long}</dd>
                </div>
                <div>
                  <dt>{c.time}</dt>
                  <dd>
                    {eventTimesIsolated(event.start, event.end, intl)}
                    <br />
                    <span className={styles.factNote}>{c.timezone}</span>
                  </dd>
                </div>
                {event.location && (
                  <div>
                    <dt>{c.location}</dt>
                    <dd>
                      <WrittenLine text={l(event.location)} language={locale} />
                    </dd>
                  </div>
                )}
              </dl>
            </div>
            <ItemMedia
              id={`detail-${event.slug}`}
              drawing={event.drawing}
              image={event.image ? { src: event.image.src, alt: l(event.image.alt), focus: event.image.focus } : undefined}
              tone="ivory"
              sizes="(min-width: 64rem) 40vw, 92vw"
              className={styles.detailMedia}
            />
          </div>
        </div>
      </header>

      <RegistrationOutcomeProvider>
        <div className={`container ${styles.detailBody}`} data-alone={hasMain ? undefined : ''}>
          {/* First in the page, so a phone shows how to register before a long description. */}
          <aside id="register" className={styles.aside} aria-label={c.registration}>
            <RegistrationPanel event={event} held={held} now={now} registration={registration} authSettings={getMemberAuthConfig()} formOnPage={Boolean(form)} />
          </aside>

          {hasMain && (
            <div className={styles.main}>
              {about?.text && (
                <section aria-labelledby="about-event">
                  <h2 id="about-event" className={styles.blockTitle}>
                    {c.about}
                  </h2>
                  {writtenIn !== locale && <p className={styles.languageNote}>{c.onlyIn[writtenIn]}</p>}
                  <div className={styles.prose} data-reveal="stagger">
                    <WrittenText text={about.text} language={about.language} />
                  </div>
                </section>
              )}

              {event.schedule.length > 0 && (
                <section aria-labelledby="programme">
                  <h2 id="programme" className={styles.blockTitle}>
                    {c.programme}
                  </h2>
                  <ol className={styles.programme} data-reveal="stagger">
                    {event.schedule.map((s) => (
                      <li key={s.time} className={styles.slot}>
                        <span className={styles.slotTime}>{s.time}</span>
                        <span className={styles.slotTitle}>{l(s.title)}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {hasDetails && (
                <section aria-labelledby="event-details">
                  <h2 id="event-details" className={styles.blockTitle}>
                    {c.details}
                  </h2>
                  <dl className={styles.meta}>
                    {event.disciplines.length > 0 && (
                      <div>
                        <dt>{c.disciplines}</dt>
                        <dd>
                          {event.disciplines.map((k) => (
                            <DisciplineLink
                              key={k}
                              id={k}
                              className="chip"
                              style={{ '--key': DISCIPLINE_COLOR[k], borderColor: DISCIPLINE_COLOR[k] } as CSSProperties}
                            >
                              {l(DISCIPLINE_BY_ID[k].shortName)}
                            </DisciplineLink>
                          ))}
                        </dd>
                      </div>
                    )}
                    {activity && (
                      <div>
                        <dt>{c.activity}</dt>
                        <dd>
                          <Link href={routes.activity(activity.id)} className="chip chip--brand">
                            {locale === 'ar' ? activity.nameAr : activity.nameEn}
                          </Link>
                        </dd>
                      </div>
                    )}
                  </dl>
                </section>
              )}
              {event.sample && <SampleNotice />}
            </div>
          )}
        </div>

        {form && (
          <div className={`container ${styles.formBand}`}>
            <RegistrationForm
              form={form}
              baseUrl={registration.kind === 'core' ? registration.baseUrl : null}
              authSettings={getMemberAuthConfig()}
              section={{
                id: 'registration-form',
                title: formHeading(form, locale) || formCopy.eyebrow,
                intro: (
                  <>
                    <FormProse text={form.description} lang={locale} className={formStyles.intro} />
                    {(form.acceptance === 'manual' || form.participation !== 'individual') && (
                      <ul className={formStyles.introFacts}>
                        {form.participation !== 'individual' && form.teamMin && form.teamMax && <li>{formCopy.teamForm(form.teamMin, form.teamMax)}</li>}
                        {form.acceptance === 'manual' && <li>{formCopy.manualReview}</li>}
                      </ul>
                    )}
                  </>
                ),
                returnTo: routes.event(event.slug),
              }}
            />
          </div>
        )}
      </RegistrationOutcomeProvider>

      {related.length > 0 && (
        <section className={styles.related} aria-labelledby="related-title">
          <div className="container">
            <h2 id="related-title" className="section-title" data-reveal="heading" style={{ marginBottom: 'var(--space-7)' }}>
              {c.related}
            </h2>
            <ul className={styles.relatedList} data-reveal="stagger">
              {related.map((r) => {
                const rd = eventDateParts(r.start, intl)
                return (
                  <li key={r.slug}>
                    <Link href={routes.event(r.slug)} className={styles.mini}>
                      <ItemMedia
                        id={`rel-${r.slug}`}
                        drawing={r.drawing}
                        image={r.image ? { src: r.image.src, alt: '', focus: r.image.focus } : undefined}
                        sizes="(min-width: 48rem) 30vw, 92vw"
                        className={styles.miniMedia}
                      />
                      <span className={styles.miniDate}>
                        {rd.day} {rd.month} {rd.year}
                      </span>
                      <span className={styles.cardTitle}>
                        <WrittenLine text={l(r.title)} language={locale} />
                      </span>
                      {/* Sample events are labelled by type; Core events (which have none) by their place. */}
                      {(r.type || r.location) && <span className={styles.cardMeta}>{r.type ? t.platform.eventTypes[r.type] : l(r.location!)}</span>}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>
      )}
      <ScrollReveals />
    </>
  )
}
