'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import { useI18n } from '@/components/i18n/I18nProvider'
import { SceneMount, type SceneProps } from '@/components/three/SceneMount'
import { DESKTOP_QUERY, FINE_POINTER_QUERY } from '@/lib/motion'
import { useMediaQuery } from '@/lib/useMediaQuery'
import type { Pointer } from './MechanismScene'
import styles from './Mechanism.module.css'

const MechanismScene = dynamic(() => import('./MechanismScene'), { ssr: false })

const clamp = (x: number) => Math.max(-1, Math.min(1, x))

/**
 * The mechanism's place in the hero: its drawing, and the machine built over it. The machine turns
 * a little toward the pointer anywhere in the hero, and opens along its axis when the pointer is
 * over it. Nothing here is text, so the Arabic page simply mirrors it: thought still enters from
 * the side of the words.
 */
export function MechanismStage({ drawing, label, className }: { drawing: ReactNode; label: string; className?: string }) {
  const { dir } = useI18n()
  const desktop = useMediaQuery(DESKTOP_QUERY, true)
  const stage = useRef<HTMLDivElement>(null)
  const pointer = useRef<Pointer>({ x: 0, y: 0, inside: false })

  useEffect(() => {
    const el = stage.current
    const hero = el?.closest('section')
    if (!el || !hero || !window.matchMedia(FINE_POINTER_QUERY).matches) return
    const at = pointer.current
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const r = el.getBoundingClientRect()
      const x = (e.clientX - r.left - r.width / 2) / r.width
      const y = (e.clientY - r.top - r.height / 2) / r.height
      at.x = clamp(x * 1.6) * (dir === 'rtl' ? -1 : 1)
      at.y = clamp(y * -1.8)
      at.inside = Math.hypot(x, y) < 0.4
    }
    const onLeave = () => {
      at.x = 0
      at.y = 0
      at.inside = false
    }
    hero.addEventListener('pointermove', onMove, { passive: true })
    hero.addEventListener('pointerleave', onLeave)
    return () => {
      hero.removeEventListener('pointermove', onMove)
      hero.removeEventListener('pointerleave', onLeave)
      onLeave()
    }
  }, [dir])

  const render = useCallback((scene: SceneProps) => <MechanismScene {...scene} pointer={pointer} />, [])

  return (
    <div ref={stage} className={[styles.stage, className].filter(Boolean).join(' ')}>
      <SceneMount className={styles.mount} quality={desktop ? 'high' : 'low'} label={label} fallback={drawing} render={render} />
    </div>
  )
}
