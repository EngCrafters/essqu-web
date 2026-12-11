'use client'

import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Link from 'next/link'
import { useRef, type CSSProperties } from 'react'
import { LEADERSHIP, type Position } from '@/content/structure'
import { useI18n } from '@/components/i18n/I18nProvider'
import { Portrait } from '@/components/ui/Portrait'
import { DESKTOP_TREE_QUERY, MOTION } from '@/lib/motion'
import styles from './LeadershipTree.module.css'

gsap.registerPlugin(ScrollTrigger, useGSAP)

/** The most leaders a row holds beneath the President. */
const ROW = 4

function Profile({ position, size, bilingual }: { position: Position; size: 'lg' | 'md'; bilingual: boolean }) {
  const { t, l, locale } = useI18n()
  const holder = position.holder
  const body = (
    <>
      <Portrait
        person={holder}
        alt={holder?.portrait ? l(holder.portrait.alt) : ''}
        size={size}
        className={styles.portrait}
      />
      <div className={styles.text}>
        <p className={styles.role}>
          {l(position.title)}
          {/* The English About page also gives each role's Arabic title. */}
          {bilingual && locale === 'en' && (
            <span className={styles.roleAr} lang="ar" dir="rtl">
              {position.title.ar}
            </span>
          )}
        </p>
        <p className={styles.name}>{holder ? l(holder.name) : t.leadership.nameToBeAnnounced}</p>
        {position.responsibility && <p className={styles.responsibility}>{l(position.responsibility)}</p>}
      </div>
    </>
  )
  // A holder with a public profile links to it (the leadership tree); elsewhere the profile is plain.
  return position.href && holder ? (
    <Link href={position.href} className={styles.profile} data-portrait-host="" data-profile-link="">
      {body}
    </Link>
  ) : (
    <div className={styles.profile} data-portrait-host="" data-vacant={!holder || undefined}>
      {body}
    </div>
  )
}

/**
 * One leader above, the others beneath, joined by fine connectors. A nested list, so the hierarchy
 * is real structure; the lines are decoration and draw in order on arrival. The second row takes as
 * many columns as it has leaders (up to four a row; more fill further rows, each hanging from its own
 * bar, the last centred), and with none it is not drawn. `compact` is
 * the same tree, smaller in proportion, for a narrower column such as the About page's.
 */
export function LeadershipTree({
  leadership = LEADERSHIP,
  bilingual = false,
  labels,
  size = 'default',
}: {
  leadership?: typeof LEADERSHIP
  bilingual?: boolean
  /** Accessible names of the two rows, when they are not the President and Vice Presidents. */
  labels?: { root: string; second: string }
  size?: 'default' | 'compact'
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const { t, dir } = useI18n()
  // More than four beneath the President: rows of four, the last row centred under them. Each row
  // hangs from its own bar, and a spine through the full rows' centre gap joins the bars.
  const others = leadership.vicePresidents
  const rows = Math.ceil(others.length / ROW)
  const lastRow = others.length - (rows - 1) * ROW

  useGSAP(
    () => {
      const root = rootRef.current
      if (!root) return
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (root.getBoundingClientRect().top < window.innerHeight * 0.8) return
        const wide = window.matchMedia(DESKTOP_TREE_QUERY).matches
        const tl = gsap.timeline({
          defaults: { ease: MOTION.ease },
          scrollTrigger: { trigger: root, start: 'top 78%', once: true },
        })
        tl.from('[data-part="president"]', { opacity: 0, y: 18, duration: 0.6, clearProps: 'opacity,transform' })
          .from('[data-part="stem"]', { scaleY: 0, transformOrigin: 'top center', duration: 0.35, clearProps: 'transform' }, '-=0.15')
          .from(
            '[data-part="bar"]',
            wide
              ? { scaleX: 0, transformOrigin: 'center center', duration: 0.5, clearProps: 'transform' }
              : { scaleY: 0, transformOrigin: 'top center', duration: 0.6, clearProps: 'transform' },
          )
          .from(
            '[data-part="drop"]',
            wide
              ? { scaleY: 0, transformOrigin: 'top center', duration: 0.3, stagger: 0.06, clearProps: 'transform' }
              : {
                  scaleX: 0,
                  transformOrigin: dir === 'rtl' ? 'right center' : 'left center',
                  duration: 0.3,
                  stagger: 0.1,
                  clearProps: 'transform',
                },
            '-=0.15',
          )
          .from('[data-part="vp"]', { opacity: 0, y: 16, duration: 0.55, stagger: 0.1, clearProps: 'opacity,transform' }, '-=0.2')
      })
      return () => mm.revert()
    },
    { scope: rootRef, dependencies: [dir], revertOnUpdate: true },
  )

  return (
    <div ref={rootRef} className={styles.tree} data-size={size === 'compact' ? size : undefined}>
      <ul className={styles.root} aria-label={labels?.root ?? t.leadership.seniorLeadership}>
        <li className={styles.top}>
          <div className={styles.president} data-part="president">
            <Profile position={leadership.president} size="lg" bilingual={bilingual} />
          </div>
          {others.length > 0 && (
            <>
              <span className={styles.stem} data-part="stem" aria-hidden="true" />
              <div
                className={styles.branch}
                data-rows={rows > 1 ? rows : undefined}
                style={{ '--cols': Math.min(others.length, ROW) } as CSSProperties}
              >
                <span className={styles.bar} data-part="bar" aria-hidden="true" />
                <ul className={styles.vps} aria-label={labels?.second ?? t.leadership.vicePresidents}>
                  {others.map((vp, i) => {
                    const row = Math.floor(i / ROW)
                    const place = i % ROW
                    const size = row === rows - 1 ? lastRow : ROW
                    // The first row hangs from the bar above; later rows draw their own, leader to leader.
                    const link = row > 0 && place < size - 1
                    const spine = rows > 1 && row < rows - 1 && place === ROW / 2 - 1
                    const indent = rows > 1 && row === rows - 1 && place === 0 && size < ROW
                    return (
                      <li
                        key={vp.id}
                        className={styles.vp}
                        style={indent ? ({ gridColumnStart: 1 + ROW - size } as CSSProperties) : undefined}
                      >
                        <span className={styles.drop} data-part="drop" aria-hidden="true" />
                        {link && <span className={styles.link} data-part="bar" aria-hidden="true" />}
                        {spine && <span className={styles.spine} data-part="stem" aria-hidden="true" />}
                        <div data-part="vp">
                          <Profile position={vp} size="md" bilingual={bilingual} />
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </>
          )}
        </li>
      </ul>
    </div>
  )
}
