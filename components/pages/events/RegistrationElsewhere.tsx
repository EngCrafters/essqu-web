'use client'

import { useI18n } from '@/components/i18n/I18nProvider'
import { StatusBadge } from '@/components/platform/Platform'
import { STATUS_TONE, eventStatus, type EventStatus } from '@/components/platform/registration'
import { CopyButton } from '@/components/ui/CopyButton'
import { IconExternal, IconMail } from '@/components/ui/icons'
import { WrittenLine } from '@/components/ui/WrittenText'
import type { EventView } from '@/content/platform/events'
import { mailtoHref, registrationSite } from '@/lib/core-api/event-registration'
import { eventDateParts, eventTimesIsolated } from '@/lib/format'
import styles from './Events.module.css'

/** When registration opens or closes, when Core says so; nothing about a closing that is the event's own start. */
export function RegistrationDates({ event, status }: { event: EventView; status: EventStatus }) {
  const { t, intl } = useI18n()
  const c = t.platform.eventsPage.registerBy
  const { opensAt, closesAt } = event.registerBy ?? {}
  const when = (iso: string) => `${eventDateParts(iso, intl).long}${t.common.comma}${eventTimesIsolated(iso, undefined, intl)}`
  if (status === 'not_open') return <p className={styles.panelNote}>{opensAt ? c.opens(when(opensAt)) : c.notOpen}</p>
  if ((status === 'open' || status === 'waitlist') && closesAt && Date.parse(closesAt) < Date.parse(event.start))
    return <p className={styles.panelNote}>{c.closes(when(closesAt))}</p>
  return null
}

/**
 * The registration card of an event that doesn't register on this site (Core ADR 0053): a link to
 * another platform, an email address, or no registration at all. Nothing is recorded here, so the
 * card never says that anyone is registered.
 */
export function RegistrationElsewhere({ event, now }: { event: EventView; now?: string }) {
  const { t, l, locale } = useI18n()
  const c = t.platform.eventsPage
  const status = eventStatus(event, undefined, now)
  const { url, email } = event.registerBy ?? {}
  return (
    <div className={styles.panel}>
      <div className={styles.panelHead}>
        <StatusBadge tone={STATUS_TONE[status]}>{t.platform.status[status]}</StatusBadge>
      </div>
      <div className={styles.panelActions}>
        {status === 'none' && <p className={styles.panelNote}>{c.registerBy.none}</p>}
        {status === 'open' && url && (
          <>
            <p className={styles.panelNote}>
              <WrittenLine text={c.registerBy.site(registrationSite(url))} language={locale} />
            </p>
            <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn--primary">
              {c.registerBy.now}
              <IconExternal className="btn__arrow" />
              <span className="visually-hidden"> ({c.registerBy.newTab})</span>
            </a>
          </>
        )}
        {status === 'open' && email && (
          <>
            <p className={styles.panelNote}>{c.registerBy.emailNote}</p>
            <p className={styles.panelEmail}>
              <bdi dir="ltr">{email}</bdi>
            </p>
            <a href={mailtoHref(email, c.registerBy.subject(l(event.title)))} className="btn btn--primary">
              <IconMail className="btn__icon" />
              {c.registerBy.email}
            </a>
            <CopyButton text={email} label={c.registerBy.copyEmail} copied={c.registerBy.emailCopied} failed={c.registerBy.copyFailed} />
          </>
        )}
        <RegistrationDates event={event} status={status} />
        {status === 'full' && <p className={styles.panelNote}>{c.registerBy.full}</p>}
        {status === 'closed' && <p className={styles.panelNote}>{c.closedNote}</p>}
        {status === 'completed' && <p className={styles.panelNote}>{c.completedNoteCore}</p>}
      </div>
    </div>
  )
}
