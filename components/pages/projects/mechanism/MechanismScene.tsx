'use client'

import { useEffect, useRef, type RefObject } from 'react'
import type { SceneProps } from '@/components/three/SceneMount'
import { BUILT, createEngine, STILL, type Engine } from './engine'
import styles from './Mechanism.module.css'

export interface Pointer {
  x: number
  y: number
  inside: boolean
}

/**
 * Pixels drawn per CSS pixel, best first; a device that can't keep up steps down. Plain desktop
 * screens get more than they show: the cage's fine wires need it to stay smooth as they turn.
 */
const ratios = {
  high: (screen: number) => [Math.min(Math.max(screen, 1.4), 1.7), 1, 0.8],
  low: (screen: number) => [Math.min(screen, 1.5), 1.1, 0.8],
}

/** The most pixels drawn in a frame, whatever the size of the screen. */
const BUDGET = 2.2e6

/** The least time between frames, in ms: about 60 a second, and 30 on phones once the machine is built. */
const PACE = { full: 12, calm: 30 }

/** A frame this much later than its pace, in ms, is late. Browsers saving power draw 30 a second: that is on time. */
const LATE = 30

/**
 * Runs the mechanism's engine (engine.ts): draws only while it is on screen in a visible tab, one
 * still frame under reduced motion, and at a lower resolution, then not at all, where frames come
 * slowly. Loaded on its own after the page is idle.
 */
export default function MechanismScene({ activeRef, still, quality, pointer, onReady, onError }: SceneProps & { pointer: RefObject<Pointer> }) {
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const box = host.current
    if (!box) return
    // A canvas for each run: once released, a context stays lost for its canvas.
    const canvas = document.createElement('canvas')
    box.append(canvas)
    let engine: Engine | null = null
    let gone = false
    let frame = 0
    let lost = 0
    let time = still ? STILL : 0
    let last = 0
    let level = 0
    let resting = still
    let seen = 0
    let slow = 0

    const fit = () => {
      if (!engine) return
      const { clientWidth: width, clientHeight: height } = box
      const ratio = Math.min(ratios[quality](window.devicePixelRatio || 1)[level]!, Math.sqrt(BUDGET / Math.max(width * height, 1)))
      engine.resize(width, height, ratio)
      engine.draw(time, 0)
    }

    /** Most of the last 48 frames came late: draw fewer pixels, or at last hold the picture. */
    const watch = (gap: number, pace: number) => {
      seen++
      if (gap > pace + LATE) slow++
      if (seen < 48) return
      if (slow > 30) {
        if (level < 2) {
          level++
          fit()
        } else if (time > BUILT) resting = true
      }
      seen = 0
      slow = 0
    }

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      if (!engine || resting || !activeRef.current) {
        last = 0
        return
      }
      const gap = last ? now - last : 0
      const pace = quality === 'low' && time > BUILT ? PACE.calm : PACE.full
      if (last && gap < pace) return
      if (last) watch(gap, pace)
      last = now
      const step = Math.min(gap || 16, 64) / 1000
      time += step
      engine.point(pointer.current.x, pointer.current.y, pointer.current.inside)
      engine.draw(time, step)
    }

    const begin = async () => {
      const made = await createEngine(canvas, quality)
      if (gone) {
        made?.dispose()
        return
      }
      if (!made) {
        onError()
        return
      }
      engine = made
      fit()
      onReady()
    }

    // Phones take contexts away under memory pressure and usually hand them back a moment later.
    const onLost = (e: Event) => {
      e.preventDefault()
      engine = null
      window.clearTimeout(lost)
      if (!gone) lost = window.setTimeout(onError, 2500)
    }
    const onRestored = () => {
      window.clearTimeout(lost)
      void begin()
    }
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)
    const observer = new ResizeObserver(fit)
    observer.observe(box)
    void begin()
    if (!still) frame = requestAnimationFrame(tick)

    return () => {
      gone = true
      cancelAnimationFrame(frame)
      window.clearTimeout(lost)
      observer.disconnect()
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      engine?.dispose()
      canvas.remove()
    }
  }, [activeRef, still, quality, pointer, onReady, onError])

  return <div ref={host} className={styles.scene} />
}
