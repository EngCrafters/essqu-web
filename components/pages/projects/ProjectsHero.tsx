'use client'

import Link from 'next/link'
import { useMemo, useState, type CSSProperties, type RefObject } from 'react'
import { useI18n } from '@/components/i18n/I18nProvider'
import { IconArrowRight } from '@/components/ui/icons'
import { DISCIPLINE_BY_ID, type DisciplineId } from '@/content/disciplines'
import type { Project, ProjectStage } from '@/content/platform/projects'
import { DISCIPLINE_COLOR, TECHNOLOGIES } from '@/content/platform/taxonomy'
import type { I18n } from '@/lib/i18n'
import { DIMENSIONS, journeyOf, type Dimension } from '@/lib/project-dimensions'
import { routes } from '@/lib/routes'
import { hashSeed, type Figure, type LayerArt } from './dimensions/art'
import { DimensionsStage } from './dimensions/DimensionsStage'
import { AwardBadge } from './ProjectStatus'
import styles from './ProjectsHero.module.css'

/** Each discipline's drafting vocabulary on the design layer. */
const FIGURE: Record<DisciplineId, Figure> = {
  mechanical: 'rotary',
  mechatronics: 'rotary',
  electrical: 'circuit',
  chemical: 'vessel',
  petroleum: 'vessel',
  civil: 'truss',
  industrial: 'truss',
}

const pad = (n: number) => String(n).padStart(2, '0')

/** "HydroGenix – Green Hydrogen…" is known as HydroGenix; a title without a short name stays whole. */
function shortName(title: string) {
  const head = title.split(/\s[–—-]\s|:\s/)[0]?.trim() ?? title
  return head && head.length <= 40 ? head : title
}

function firstSentence(text: string) {
  const match = /^.+?[.!?؟](?=\s|$)/.exec(text)
  return (match ? match[0] : text).trim()
}

/** Everything the five layers draw, from the project's own record. */
function layerArt(project: Project, index: number, { t, l, dir, locale }: I18n): LayerArt {
  const c = t.platform.projectsPage
  const h = c.hero
  const title = l(project.title)
  const problem = l(project.problem).trim()
  const disciplines = [project.discipline, ...(project.alsoDisciplines ?? []).filter((d) => d !== project.discipline)]
  const disciplineNames = disciplines.map((d) => l(DISCIPLINE_BY_ID[d].shortName))
  const tools = project.technologies.map((x) => l(TECHNOLOGIES[x]))
  const award = project.achievements[0]
  return {
    key: `${project.slug}:${locale}`,
    dir,
    seed: hashSeed(project.slug),
    accent: DISCIPLINE_COLOR[project.discipline],
    labels: Object.fromEntries(
      DIMENSIONS.map((d, i) => [d, { no: pad(i + 1), name: h.dimensions[d].name, caption: h.dimensions[d].caption }]),
    ) as LayerArt['labels'],
    idea: problem ? firstSentence(problem) : title,
    rows: [
      { label: c.discipline, value: disciplineNames.join(' × ') },
      { label: c.type, value: c.types[project.type] },
      { label: c.year, value: String(project.year) },
      { label: c.stage, value: c.stages[project.stage] },
      { label: c.sheet, value: `P-${pad(index + 1)}` },
    ],
    center: shortName(title),
    disciplines: disciplines.map((d, i) => ({ name: disciplineNames[i]!, color: DISCIPLINE_COLOR[d] })),
    tools,
    readouts: project.validation.map((v) => ({ measure: l(v.measure), result: l(v.result) })),
    words: { high: h.high, low: h.low, measured: h.measured, noImage: h.noImage },
    figure: FIGURE[project.discipline],
    photo: project.media.find((m) => (m.kind === 'photo' || m.kind === 'render') && m.src)?.src ?? null,
    callouts: {
      now: `${h.now} · ${c.stages[project.stage]}`,
      design: disciplineNames.join(' × '),
      prototype: tools.slice(0, 3).join(' · ') || c.types[project.type],
      reality: award ? `${c.results[award.result]} · ${award.year}` : null,
    },
  }
}

/**
 * The top of /projects: the page's own words, and the featured project seen through the five
 * dimensions of engineering (lib/project-dimensions.ts) as a hologram, with its journey from idea
 * to reality. Choosing a step brings that layer forward; the switcher (and the catalogue's
 * "Bring into focus") changes the project.
 */
export function ProjectsHero({
  projects,
  project,
  onSelect,
  sectionRef,
}: {
  projects: Project[]
  project: Project | undefined
  onSelect: (slug: string) => void
  sectionRef: RefObject<HTMLElement | null>
}) {
  const i18n = useI18n()
  const { t, l } = i18n
  const c = t.platform.projectsPage
  const h = c.hero
  const [pinned, setPinned] = useState<Dimension | null>(null)
  const [hovered, setHovered] = useState<Dimension | null>(null)
  const focus = hovered ?? pinned

  const index = project ? projects.findIndex((p) => p.slug === project.slug) : -1
  const art = useMemo(() => (project ? layerArt(project, index, i18n) : null), [project, index, i18n])
  const go = (step: number) => {
    const next = projects[(index + step + projects.length) % projects.length]
    if (next) onSelect(next.slug)
  }

  const title = project ? l(project.title) : ''
  const award = project?.achievements[0]
  const journey = project ? journeyOf(project.stage) : null

  return (
    <section ref={sectionRef} className={styles.hero} aria-labelledby="projects-title">
      <div className={styles.backdrop} aria-hidden="true" />
      <div className={`container ${styles.grid}`} data-empty={project ? undefined : ''}>
        <div className={styles.copy}>
          <p className={`${styles.eyebrow} intro-item`}>{c.eyebrow}</p>
          <h1 id="projects-title" className={`${styles.title} intro-item`} style={{ '--i': 1 } as CSSProperties}>
            {c.title}
          </h1>
          <p className={`${styles.lead} intro-item`} style={{ '--i': 2 } as CSSProperties}>
            {c.lead}
          </p>
          <Link href={routes.projectSubmit} className={`btn btn--outline-dark ${styles.submit} intro-item`} style={{ '--i': 3 } as CSSProperties}>
            {l({ en: 'Submit a project · My projects', ar: 'قدّم مشروعًا · مشاريعي' })}
            <IconArrowRight className="btn__arrow" />
          </Link>
        </div>

        {project && art && journey && (
          <>
            <DimensionsStage className={`${styles.stage} intro-item`} art={art} focus={focus} current={journey.current} label={h.sceneLabel(title)} />

            <article
              className={`${styles.panel} intro-item`}
              style={{ '--i': 4, '--key': DISCIPLINE_COLOR[project.discipline] } as CSSProperties}
              aria-labelledby="featured-project-title"
            >
              <div className={styles.panelHead}>
                <p className={styles.kicker}>
                  <span className={styles.kickerMark} aria-hidden="true" />
                  {h.kicker}
                </p>
                {projects.length > 1 && (
                  <div className={styles.switcher} role="group" aria-label={h.switcher}>
                    <button type="button" className={styles.switch} onClick={() => go(-1)} aria-label={h.previous}>
                      <IconArrowRight className={styles.back} />
                    </button>
                    <span className={styles.count} aria-hidden="true">
                      <span className={styles.countNow}>{pad(index + 1)}</span>
                      <span className={styles.countOf}> / {pad(projects.length)}</span>
                    </span>
                    <button type="button" className={styles.switch} onClick={() => go(1)} aria-label={h.next}>
                      <IconArrowRight />
                    </button>
                  </div>
                )}
              </div>

              {/* Re-keyed per project, so its details arrive with the new layers. */}
              <div key={project.slug} className={styles.panelBody}>
                <h2 id="featured-project-title" className={styles.projectTitle}>
                  {title}
                </h2>
                <p className={styles.summary}>{l(project.summary)}</p>
                <Journey stage={project.stage} focus={focus} pinned={pinned} onHover={setHovered} onPin={setPinned} />
                <p className={styles.meta}>
                  <span>{l(DISCIPLINE_BY_ID[project.discipline].shortName)}</span>
                  <span aria-hidden="true">·</span>
                  <span dir="ltr">{project.year}</span>
                  <span aria-hidden="true">·</span>
                  <span>{c.types[project.type]}</span>
                </p>
                {award && <AwardBadge award={award} tone="dark" />}
                <Link href={routes.project(project.slug)} className={`btn btn--on-dark ${styles.open}`}>
                  {c.openProject}
                  <IconArrowRight className="btn__arrow" />
                </Link>
              </div>
            </article>
          </>
        )}
      </div>
      <p className="visually-hidden" aria-live="polite">
        {project && projects.length > 1 ? h.showing(index + 1, projects.length, title) : ''}
      </p>
    </section>
  )
}

/**
 * The engineering journey: five steps from idea to reality, the ones behind the project done and
 * its own marked. Each step also selects its layer on the stage, for a look (hover, focus) or
 * until chosen again (click).
 */
function Journey({
  stage,
  focus,
  pinned,
  onHover,
  onPin,
}: {
  stage: ProjectStage
  focus: Dimension | null
  pinned: Dimension | null
  onHover: (d: Dimension | null) => void
  onPin: (d: Dimension | null) => void
}) {
  const { t } = useI18n()
  const c = t.platform.projectsPage
  const h = c.hero
  const j = journeyOf(stage)
  const shown = focus ?? j.current
  return (
    <div className={styles.journey}>
      <div className={styles.journeyHead}>
        <p className={styles.journeyLabel}>{h.journey}</p>
        <p className={styles.stageNow}>
          <span className={styles.stageDot} aria-hidden="true" />
          <span className="visually-hidden">{c.stage}: </span>
          {c.stages[stage]}
        </p>
      </div>
      <ol className={styles.rail} style={{ '--at': j.step - 1 } as CSSProperties} onPointerLeave={() => onHover(null)}>
        {DIMENSIONS.map((d, i) => (
          <li key={d} className={styles.step} data-state={j.states[i]} aria-current={j.states[i] === 'current' ? 'step' : undefined}>
            <button
              type="button"
              className={styles.stepButton}
              aria-pressed={pinned === d}
              data-focus={focus === d || undefined}
              onClick={() => onPin(pinned === d ? null : d)}
              // A mouse previews; a tap only pins, so nothing stays highlighted after it.
              onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(d)}
              onFocus={() => onHover(d)}
              onBlur={() => onHover(null)}
            >
              <span className={styles.node} aria-hidden="true" />
              <span className={styles.stepName}>{h.dimensions[d].name}</span>
              {j.states[i] === 'current' && <span className="visually-hidden"> ({h.current})</span>}
            </button>
          </li>
        ))}
      </ol>
      <p className={styles.note}>
        <span className={styles.noteName}>{h.dimensions[shown].name}.</span> {h.dimensions[shown].note}
      </p>
    </div>
  )
}
