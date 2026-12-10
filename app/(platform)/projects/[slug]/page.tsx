import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { CSSProperties } from 'react'
import { StateMessage } from '@/components/discovery/Discovery'
import { ScrollReveals } from '@/components/motion/ScrollReveals'
import { MediaViewer } from '@/components/pages/projects/MediaViewer'
import { ProjectCover } from '@/components/pages/projects/ProjectCover'
import { AwardBadge, StagePath } from '@/components/pages/projects/ProjectStatus'
import styles from '@/components/pages/projects/ProjectDetail.module.css'
import sheetStyles from '@/components/pages/projects/Projects.module.css'
import { Breadcrumbs } from '@/components/platform/Breadcrumbs'
import { ComingSoon } from '@/components/platform/ComingSoon'
import { Monogram, SampleNotice, TitleBlock } from '@/components/platform/Platform'
import { DisciplineLink } from '@/components/ui/DisciplineLink'
import { IconArrowRight } from '@/components/ui/icons'
import { gatePage } from '@/lib/page-gate'
import { DISCIPLINE_BY_ID } from '@/content/disciplines'
import { PROJECT_STAGES } from '@/content/platform/projects'
import { DISCIPLINE_COLOR, TECHNOLOGIES } from '@/content/platform/taxonomy'
import { getMembers, getRelatedProjects } from '@/lib/data'
import { getPublishedProject } from '@/lib/core-api/projects.server'
import { formatMoment } from '@/lib/core-api/forms'
import { getCoreProjectForms } from '@/lib/core-api/forms.server'
import { FormText } from '@/components/pages/forms/FormFields'
import formStyles from '@/components/pages/forms/Forms.module.css'
import { registrationForms } from '@/lib/i18n/dictionaries/pages/registration-forms'
import { safeProjectLink } from '@/lib/core-api/projects'
import { getI18n } from '@/lib/i18n/server'
import { routes } from '@/lib/routes'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const { t, l } = await getI18n()
  if (gatePage('projects') === 'coming-soon') return { title: t.platform.comingSoon.metaTitle(t.platform.comingSoon.modules.projects.name) }
  const result = await getPublishedProject(slug)
  if (result.status !== 'ok') return { title: t.platform.projectsPage.metaTitle }
  const { project } = result
  return { title: `${l(project.title)} · ${t.platform.projectsPage.eyebrow}`, description: l(project.summary) }
}

/**
 * A project page built around the questions a student, researcher or partner arrives with:
 * what it is and where it stands (the first screen), the problem and the solution, how it
 * works, how far it has come, what has been measured or won, who built it, and how to help.
 */
export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  if (gatePage('projects') === 'coming-soon') return <ComingSoon module="projects" />
  const { slug } = await params
  const [{ t, l, locale, intl }, result] = await Promise.all([getI18n(), getPublishedProject(slug)])
  const c = t.platform.projectsPage
  if (result.status === 'not-found') notFound()
  if (result.status === 'unavailable') {
    return (
      <>
        <header className={styles.hero}>
          <div className="container">
            <Breadcrumbs trail={[{ href: routes.projects, label: t.nav.links.projects }]} current={c.eyebrow} />
          </div>
        </header>
        <div className={`container ${styles.body}`}>
          <StateMessage
            kind="error"
            title={t.platform.states.errorTitle}
            body={t.platform.states.errorBody}
            action={
              <a href={routes.project(slug)} className="btn btn--secondary">
                {t.platform.states.retry}
              </a>
            }
          />
        </div>
      </>
    )
  }
  const { project } = result
  // Core ADR 0046: the project's published registration forms (none for a sample project).
  const [related, forms] = await Promise.all([getRelatedProjects(project), project.sample ? Promise.resolve([]) : getCoreProjectForms(project.slug)])
  const formCopy = registrationForms[locale]
  const members = project.sample ? await getMembers() : []
  const team = project.contributors.map((id) => members.find((m) => m.id === id)).filter((m) => m !== undefined)
  const credits = project.teamCredits ?? []
  const teamSize = project.teamCredits ? credits.length : team.length
  const links = (project.links ?? []).filter((link) => safeProjectLink(link.href))
  const overview = l(project.technicalApproach.overview).trim()
  const nextSteps = l(project.nextSteps).trim()
  const seeking = l(project.collaboration.seeking).trim()
  const application = project.collaboration.application ? l(project.collaboration.application).trim() : ''
  const at = PROJECT_STAGES.indexOf(project.stage)
  const award = project.achievements[0]

  return (
    <>
      <header className={styles.hero} style={{ '--key': DISCIPLINE_COLOR[project.discipline] } as CSSProperties}>
        <div className="container">
          <Breadcrumbs trail={[{ href: routes.projects, label: t.nav.links.projects }]} current={l(project.title)} />
          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
              <p className={styles.chips}>
                <DisciplineLink id={project.discipline} className="chip" style={{ borderColor: DISCIPLINE_COLOR[project.discipline] }}>
                  {l(DISCIPLINE_BY_ID[project.discipline].name)}
                </DisciplineLink>
                <span className="chip">{c.types[project.type]}</span>
              </p>
              <h1 className={`${styles.title} intro-item`}>{l(project.title)}</h1>
              <p className={`${styles.summary} intro-item`} style={{ '--i': 1 } as CSSProperties}>
                {l(project.summary)}
              </p>
              <div className={`${styles.status} intro-item`} style={{ '--i': 2 } as CSSProperties}>
                <StagePath stage={project.stage} />
                {award && <AwardBadge award={award} />}
              </div>
              <section aria-labelledby="glance" className={`${styles.glance} intro-item`} style={{ '--i': 3 } as CSSProperties}>
                <h2 id="glance" className={styles.label}>
                  {c.atAGlance}
                </h2>
                <TitleBlock
                  className={styles.block}
                  rows={[
                    {
                      label: c.discipline,
                      value: <DisciplineLink id={project.discipline}>{l(DISCIPLINE_BY_ID[project.discipline].shortName)}</DisciplineLink>,
                    },
                    { label: c.year, value: project.year },
                    {
                      label: c.team,
                      value: (
                        <span className={styles.teamCell}>
                          <span className={styles.faces} aria-hidden="true">
                            {credits.slice(0, 4).map((credit, i) => (
                              <Monogram key={i} name={credit.name} discipline={project.discipline} size={24} />
                            ))}
                            {team.slice(0, 4).map((m) => (
                              <Monogram key={m.id} name={m.name} discipline={m.discipline} size={24} />
                            ))}
                          </span>
                          {c.teamSize(teamSize)}
                        </span>
                      ),
                    },
                    { label: c.recognition, value: award ? `${c.results[award.result]} · ${award.year}` : '—' },
                    { label: c.technologies, value: project.technologies.map((x) => l(TECHNOLOGIES[x])).join(' · ') },
                    {
                      label: c.also,
                      value: project.alsoDisciplines?.length
                        ? project.alsoDisciplines.map((d, i) => (
                            <span key={d}>
                              {i > 0 && ' · '}
                              <DisciplineLink id={d}>{l(DISCIPLINE_BY_ID[d].shortName)}</DisciplineLink>
                            </span>
                          ))
                        : '—',
                    },
                  ]}
                />
              </section>
            </div>
            <MediaViewer project={project} items={project.media} className={styles.media} />
          </div>
        </div>
      </header>

      <div className={`container ${styles.body}`}>
        {/* What it is and why it matters. */}
        <div className={styles.pair}>
          <section aria-labelledby="problem" className={styles.panel}>
            <h2 id="problem" className={styles.label}>
              {c.problem}
            </h2>
            <p className={styles.lead}>{l(project.problem)}</p>
          </section>
          <section aria-labelledby="solution" className={styles.panel}>
            <h2 id="solution" className={styles.label}>
              {c.solution}
            </h2>
            <p className={styles.lead}>{l(project.solution)}</p>
          </section>
        </div>

        {/* How it works: the overview, the decisions behind it, the parts on demand. */}
        <section aria-labelledby="technical" className={styles.technical}>
          <h2 id="technical" className={styles.sectionTitle} data-reveal="heading">
            {c.technical}
          </h2>
          <div className={styles.technicalGrid}>
            <p className={overview ? styles.text : styles.empty}>{overview || c.noTechnical}</p>
            <div>
              <h3 className={styles.label}>{c.decisions}</h3>
              {project.technicalApproach.decisions.length === 0 ? (
                <p className={styles.empty}>{c.noDecisions}</p>
              ) : (
                <ol className={styles.decisions}>
                  {project.technicalApproach.decisions.map((d, i) => (
                    <li key={i}>{l(d)}</li>
                  ))}
                </ol>
              )}
            </div>
          </div>
          <details className={styles.more}>
            <summary>
              {c.components} <span className={styles.count}>{project.parts.length}</span>
            </summary>
            <table className={styles.parts}>
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">{c.parts}</th>
                  <th scope="col">{c.qty}</th>
                </tr>
              </thead>
              <tbody>
                {project.parts.map((p, i) => (
                  <tr key={i}>
                    <td>{String(i + 1).padStart(2, '0')}</td>
                    <td>{l(p.name)}</td>
                    <td>{p.qty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </section>

        {/* How far it has come: completed → now → next. */}
        <section aria-labelledby="journey" className={styles.journey}>
          <h2 id="journey" className={styles.sectionTitle} data-reveal="heading">
            {c.journey}
          </h2>
          <ol className={styles.route} data-reveal="points">
            {PROJECT_STAGES.map((s, i) => (
              <li key={s} className={styles.step} data-state={i < at ? 'done' : i === at ? 'current' : i === at + 1 ? 'next' : 'todo'}>
                <span className={styles.stepRule} data-part="rule" aria-hidden="true" />
                <span className={styles.stepDot} aria-hidden="true" />
                <span className={styles.stepName} data-part="text">
                  {c.stages[s]}
                </span>
                {i === at && <span className={styles.stepTag}>{c.current}</span>}
                {i === at + 1 && <span className={styles.stepTag}>{c.next}</span>}
              </li>
            ))}
          </ol>
          <div className={styles.journeyGrid}>
            <div>
              <h3 className={styles.label}>{c.done}</h3>
              {project.development.length === 0 ? (
                <p className={styles.empty}>{c.noMilestones}</p>
              ) : (
                <ul className={styles.milestones}>
                  {project.development.map((d, i) => (
                    <li key={i}>{l(d)}</li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className={styles.label}>{c.next}</h3>
              <p className={nextSteps ? styles.text : styles.empty}>{nextSteps || c.noNextSteps}</p>
            </div>
          </div>
        </section>

        {/* What has been measured, and what has been won. */}
        <div className={styles.pair}>
          <section aria-labelledby="validation" className={styles.panel}>
            <h2 id="validation" className={styles.label}>
              {c.validation}
            </h2>
            {project.validation.length === 0 ? (
              <p className={styles.empty}>{c.noValidation}</p>
            ) : (
              <dl className={styles.results}>
                {project.validation.map((v, i) => (
                  <div key={i}>
                    <dt>{l(v.measure)}</dt>
                    <dd>{l(v.result)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
          <section aria-labelledby="awards" className={styles.panel}>
            <h2 id="awards" className={styles.label}>
              {c.awards}
            </h2>
            {project.achievements.length === 0 ? (
              <p className={styles.empty}>{c.noAwards}</p>
            ) : (
              <ul className={styles.awards}>
                {project.achievements.map((a, i) => (
                  <li key={i}>
                    <AwardBadge award={a} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Who built it, and how to work with them. */}
        <div className={styles.pair}>
          <section aria-labelledby="team" className={styles.panel}>
            <h2 id="team" className={styles.label}>
              {c.contributors}
            </h2>
            {teamSize === 0 && <p className={styles.empty}>{c.noTeam}</p>}
            <ul className={styles.team}>
              {credits.map((credit, i) => (
                <li key={i}>
                  <div className={styles.member}>
                    <Monogram name={credit.name} discipline={project.discipline} size={36} />
                    <span className={styles.memberText}>
                      {l(credit.name)}
                      <span className={styles.memberMeta}>{l(credit.role)}</span>
                    </span>
                  </div>
                </li>
              ))}
              {team.map((m) => (
                <li key={m.id}>
                  <Link href={routes.member(m.id)} className={styles.member} aria-label={c.viewProfile(l(m.name))}>
                    <Monogram name={m.name} discipline={m.discipline} size={36} />
                    <span className={styles.memberText}>
                      {l(m.name)}
                      <span className={styles.memberMeta}>
                        {l(DISCIPLINE_BY_ID[m.discipline].shortName)} · {t.platform.common.yearN(m.year)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {project.sample && <p className={styles.note}>{c.contributorsNote}</p>}
          </section>
          <section aria-labelledby="collaborate" className={`${styles.panel} ${styles.collaborate}`}>
            <h2 id="collaborate" className={styles.label}>
              {c.collaboration}
            </h2>
            {!seeking && !application && <p className={styles.empty}>{c.noCollaboration}</p>}
            <dl className={styles.collab}>
              {seeking && (
                <div>
                  <dt>{c.seeking}</dt>
                  <dd>{seeking}</dd>
                </div>
              )}
              {application && (
                <div>
                  <dt>{c.application}</dt>
                  <dd>{application}</dd>
                </div>
              )}
            </dl>
            <Link href={routes.leadership} className="btn btn--secondary btn--compact">
              {c.contact}
              <IconArrowRight className="btn__arrow" />
            </Link>
            <p className={styles.note}>{c.contactNote}</p>
            {forms.length > 0 && (
              <section aria-labelledby="project-forms">
                <h3 id="project-forms" className={styles.label}>
                  {formCopy.projectForms}
                </h3>
                <ul className={formStyles.formLinks}>
                  {forms.map((f) => (
                    <li key={f.id} className={formStyles.formLink}>
                      <Link href={routes.form(f.id)} className="btn btn--secondary btn--compact">
                        <FormText text={f.title} lang={locale} />
                        <IconArrowRight className="btn__arrow" />
                      </Link>
                      <span className={styles.note}>
                        {f.open ? formCopy.projectFormOpen : formCopy.projectFormClosed}
                        {f.open && f.closesAt ? ` · ${formCopy.closes}: ${formatMoment(f.closesAt, intl)}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {links.length > 0 && (
              <ul>
                {links.map((link, i) => (
                  <li key={i}>
                    <a href={link.href} className="btn btn--quiet btn--compact" target="_blank" rel="noopener noreferrer nofollow">
                      {l(link.label)}
                      <IconArrowRight className="btn__arrow" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {project.sample && <SampleNotice />}
      </div>

      {related.length > 0 && (
        <section className={styles.related} aria-labelledby="related-projects">
          <div className="container">
            <h2 id="related-projects" className={styles.sectionTitle} data-reveal="heading">
              {c.related}
            </h2>
            <ul className={styles.relatedList}>
              {related.map((p) => (
                <li key={p.slug} className={sheetStyles.sheetCard} style={{ '--key': DISCIPLINE_COLOR[p.discipline] } as CSSProperties}>
                  <div className={sheetStyles.sheetMedia}>
                    <ProjectCover id={`rel-${p.slug}`} project={p} className={sheetStyles.sheetPlate} />
                  </div>
                  <div className={sheetStyles.sheetBody}>
                    <h3 className={sheetStyles.sheetTitle}>
                      <Link href={routes.project(p.slug)} className={sheetStyles.sheetLink}>
                        {l(p.title)}
                      </Link>
                    </h3>
                    <StagePath stage={p.stage} compact />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
      <ScrollReveals />
    </>
  )
}
