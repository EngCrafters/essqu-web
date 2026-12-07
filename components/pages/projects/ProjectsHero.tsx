import Link from 'next/link'
import { Suspense, type CSSProperties } from 'react'
import { IconArrowRight, IconPlus } from '@/components/ui/icons'
import { PROJECT_STAGES, type Project } from '@/content/platform/projects'
import { getPublishedProjects } from '@/lib/core-api/projects.server'
import { getI18n } from '@/lib/i18n/server'
import { routes } from '@/lib/routes'
import { Blueprint } from './mechanism/Blueprint'
import { MechanismStage } from './mechanism/MechanismStage'
import styles from './ProjectsHero.module.css'

const step = (i: number) => ({ '--i': i }) as CSSProperties

/** The project the hero links to: a featured one if there is one, else the one furthest on its way to reality. */
function leading(projects: Project[]) {
  const rank = (p: Project) => [Number(Boolean(p.featured)), PROJECT_STAGES.indexOf(p.stage), p.achievements.length, p.year]
  return [...projects].sort((a, b) => {
    const [x, y] = [rank(a), rank(b)]
    const i = x.findIndex((v, k) => v !== y[k])
    return i < 0 ? 0 : y[i]! - x[i]!
  })[0]
}

/** One real project to walk into. Its place is kept while Core answers, and if there is none to show. */
const nothingYet = <div className={styles.project} data-empty="" aria-hidden="true" />

async function LeadingProject() {
  const [{ t, l }, projects] = await Promise.all([getI18n(), getPublishedProjects()])
  const project = leading(projects ?? [])
  if (!project) return nothingYet
  return (
    <p className={`${styles.project} intro-item`}>
      <span className={styles.projectName} id="hero-project">
        {l(project.title)}
      </span>
      <Link href={routes.project(project.slug)} className={styles.view} id="hero-project-link" aria-labelledby="hero-project-link hero-project">
        {t.platform.projectsPage.hero.view}
        <IconArrowRight className="btn__arrow" />
      </Link>
    </p>
  )
}

/**
 * The top of /projects. What engineering does is told by one machine (mechanism/), without a word
 * on it: scattered strokes drift in, the plates, gimbal and core bring them into line, and they
 * leave as one exact beam. The words beside it only name the page and lead on. The hero and the
 * catalogue below know nothing of each other.
 */
export async function ProjectsHero() {
  const { t } = await getI18n()
  const c = t.platform.projectsPage
  const h = c.hero

  return (
    <section className={styles.hero} aria-labelledby="projects-title">
      <div className={styles.paper} aria-hidden="true" />
      <div className={`container ${styles.layout}`}>
        <div className={styles.copy}>
          <p className={`${styles.eyebrow} intro-item`}>{c.eyebrow}</p>
          <h1 id="projects-title" className={`${styles.title} intro-item`} style={step(1)}>
            {c.title}
          </h1>
          <p className={`${styles.lead} intro-item`} style={step(2)}>
            {c.lead}
          </p>
          <div className={`${styles.actions} intro-item`} style={step(3)}>
            <Link href={`${routes.projectSubmit}#project-editor`} className={`btn btn--on-dark ${styles.submit}`}>
              <span className={styles.plus}>
                <IconPlus />
              </span>
              {h.submit}
            </Link>
            <Link href={`${routes.projectSubmit}#my-projects`} className={`btn ${styles.mine}`}>
              {h.mine}
              <IconArrowRight className="btn__arrow" />
            </Link>
          </div>
          <Suspense fallback={nothingYet}>
            <LeadingProject />
          </Suspense>
        </div>
        <MechanismStage className={styles.stage} drawing={<Blueprint />} label={h.sceneLabel} />
      </div>
    </section>
  )
}
