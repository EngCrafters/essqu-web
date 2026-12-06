import { PROJECTS } from '@/content/projects'
import { pageState } from '@/content/site'
import { getCoreConfig } from '@/lib/core-api/config.server'
import { getPublishedProjects } from '@/lib/core-api/projects.server'
import { linkFeaturedProjects, type PublishedRecords } from '@/lib/featured-projects'
import { getI18n } from '@/lib/i18n/server'
import { ProjectsBrowser } from './ProjectsBrowser'
import styles from './Projects.module.css'

/** The published records the fixed cards may open (see lib/featured-projects.ts). */
async function publishedRecords(): Promise<PublishedRecords> {
  if (pageState('projects') !== 'enabled' || getCoreConfig().mode !== 'core') return 'off'
  const published = await getPublishedProjects()
  return published && new Set(published.map((p) => p.slug.toLowerCase()))
}

/**
 * The society's featured projects: fixed cards from content/projects.ts, each linked to its full
 * page in the Projects section while its record is published. Core only decides the links; if it
 * can't be reached the cards still render.
 */
export async function Projects() {
  const [{ t }, published] = await Promise.all([getI18n(), publishedRecords()])
  const projects = linkFeaturedProjects(PROJECTS, published)
  const pagesToCome = projects.some((p) => !p.href)
  return (
    <section id="projects" className={`section ${styles.section}`} aria-labelledby="projects-title">
      <div className="container">
        <header className="section-head">
          <h2 id="projects-title" className="section-title" data-reveal="heading">
            {t.projects.title}
          </h2>
          <div className={styles.headAside} data-reveal="rise">
            <p className="section-lead">{t.projects.lead}</p>
            <p className="preview-note">
              <span className="status-dot" aria-hidden="true" />
              <span>
                <strong>{t.projects.noteStrong}</strong> {t.projects.noteBody}
                {pagesToCome && ` ${t.projects.notePagesSoon}`}
              </span>
            </p>
          </div>
        </header>
        <ProjectsBrowser projects={projects} />
      </div>
    </section>
  )
}
