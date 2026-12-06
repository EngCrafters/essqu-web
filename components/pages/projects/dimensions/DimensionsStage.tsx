'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, type CSSProperties, type PointerEvent } from 'react'
import { SceneMount } from '@/components/three/SceneMount'
import { DESKTOP_QUERY, FINE_POINTER_QUERY, REDUCED_MOTION_QUERY } from '@/lib/motion'
import { DIMENSIONS, type Dimension } from '@/lib/project-dimensions'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { ART_H, ART_W, paintLayer, type LayerArt } from './art'
import type { PointerState } from './DimensionsScene'
import styles from './Dimensions.module.css'

const DimensionsScene = dynamic(() => import('./DimensionsScene'), { ssr: false })

/**
 * The hologram stage. The same five layer drawings appear first as a CSS 3D stack (and stay
 * that way without WebGL, with Save-Data or after a failed context); the WebGL scene then
 * crossfades over them. Both follow the pointer on fine-pointer screens and hold still for
 * reduced motion.
 */
export function DimensionsStage({
  art,
  focus,
  current,
  label,
  className,
}: {
  art: LayerArt
  focus: Dimension | null
  current: Dimension
  /** What the stage shows, in words (the drawing itself is decorative). */
  label: string
  className?: string
}) {
  const desktop = useMediaQuery(DESKTOP_QUERY, true)
  const fine = useMediaQuery(FINE_POINTER_QUERY, false)
  const still = useMediaQuery(REDUCED_MOTION_QUERY, false)
  const root = useRef<HTMLDivElement>(null)
  const pointer = useRef<PointerState>({ x: 0, y: 0, inside: false })
  const frame = useRef(0)

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const follow = () => {
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      root.current?.style.setProperty('--px', pointer.current.x.toFixed(3))
      root.current?.style.setProperty('--py', pointer.current.y.toFixed(3))
    })
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!fine || still || e.pointerType !== 'mouse') return
    const r = e.currentTarget.getBoundingClientRect()
    pointer.current = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1, inside: true }
    follow()
  }
  const onLeave = () => {
    pointer.current = { x: 0, y: 0, inside: false }
    follow()
  }

  const focusIndex = focus ? DIMENSIONS.indexOf(focus) : -1
  const currentIndex = DIMENSIONS.indexOf(current)
  const width = desktop ? ART_W : 768

  return (
    <div ref={root} className={[styles.stage, className].filter(Boolean).join(' ')} data-dir={art.dir} onPointerMove={onMove} onPointerLeave={onLeave}>
      <SceneMount
        className={styles.mount}
        quality={desktop ? 'high' : 'low'}
        label={label}
        fallback={
          <div className={styles.fallback}>
            <div className={styles.beam} />
            <div className={styles.base}>
              <span className={styles.ring} />
            </div>
            {/* Re-keyed per project, so the layers build up again. */}
            <div key={art.key} className={styles.stack}>
              {DIMENSIONS.map((d, i) => (
                <div
                  key={d}
                  className={styles.pane}
                  data-current={i === currentIndex || undefined}
                  style={
                    {
                      '--i': i,
                      '--lift': i === focusIndex ? 1 : focusIndex < 0 && i === currentIndex ? 0.5 : 0,
                      '--away': focusIndex >= 0 && i > focusIndex ? 1 : 0,
                    } as CSSProperties
                  }
                >
                  <LayerCanvas kind={d} art={art} width={width} />
                </div>
              ))}
            </div>
            <div className={styles.motes}>
              {Array.from({ length: 12 }, (_, i) => (
                <span key={i} style={{ '--m': i } as CSSProperties} />
              ))}
            </div>
          </div>
        }
        render={(props) => <DimensionsScene {...props} art={art} focus={focus} current={current} pointer={pointer} />}
      />
    </div>
  )
}

function LayerCanvas({ kind, art, width }: { kind: Dimension; art: LayerArt; width: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let live = true
    void paintLayer(canvas, kind, art, width, () => live)
    return () => {
      live = false
    }
  }, [kind, art, width])
  return <canvas ref={ref} className={styles.canvas} width={width} height={Math.round((width * ART_H) / ART_W)} />
}
