import Link from 'next/link'
import { boardLeadership } from '@/components/pages/leadership/board'
import { IconArrowRight } from '@/components/ui/icons'
import { getLeadership } from '@/lib/core-api/leadership.server'
import { getI18n } from '@/lib/i18n/server'
import { LeadershipTree } from './LeadershipTree'
import styles from './Leadership.module.css'
import { routes } from '@/lib/routes'

/**
 * The Board Administration's current leaders (Core ADR 0039), from the appointment system through
 * `GET /v1/leadership`: appointments, replacements and revocations show within about a minute. With
 * nobody appointed (or Core unavailable) the section says so and names nobody.
 */
export async function Leadership() {
  const { t } = await getI18n()
  const board = boardLeadership(await getLeadership())

  return (
    <section id="leadership" className={`section ${styles.section}`} aria-labelledby="leadership-title">
      <div className="container">
        <header className={styles.head}>
          <h2 id="leadership-title" className="section-title" data-reveal="heading">
            {t.leadership.title}
          </h2>
          {!board && (
            <p className={`preview-note ${styles.note}`} data-reveal="rise">
              <span className="status-dot" aria-hidden="true" />
              <span>
                <strong>{t.leadership.noneStrong}</strong> {t.leadership.noneBody}
              </span>
            </p>
          )}
        </header>

        {board && <LeadershipTree leadership={board} labels={{ root: t.leadership.seniorLeadership, second: t.leadership.seniorLeadership }} />}

        <div className={styles.cta} data-reveal="rise">
          <Link href={routes.leadership} className="btn btn--secondary">
            {t.leadership.viewStructure}
            <IconArrowRight className="btn__arrow" />
          </Link>
        </div>
      </div>
    </section>
  )
}
