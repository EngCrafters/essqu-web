'use client'

import { Component, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react'
import { REDUCED_MOTION_QUERY } from '@/lib/motion'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { hasWebGL, prefersSaveData } from '@/lib/webgl'
import styles from './SceneMount.module.css'

/*
 * The platform's one rule for 3D: a page's centrepiece is a designed drawing first. The WebGL
 * scene loads only when the frame nears the viewport and the page has settled, renders on
 * demand, pauses offscreen or in a hidden tab, and crossfades over the drawing once its first
 * frame is ready. No WebGL, Save-Data or a failed context leave the drawing in place.
 * Reduced motion keeps the scene but stills it: poses change, nothing travels.
 */

const subscribeNever = () => () => {}

class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

/**
 * How long a page needs after its first paint before WebGL is cheap, in ms. Asked any sooner, the
 * GPU process is still busy with the page itself, and the question alone can stop the main thread
 * for up to half a second; from here on it takes a few milliseconds.
 */
const SETTLED = 700

/** Runs once the page has settled and the main thread is idle. Returns a way to call it off. */
function whenSettled(cb: () => void) {
  let timer = 0
  let idle = 0
  const from = (painted: number) => {
    timer = window.setTimeout(
      () => {
        if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(cb, { timeout: 900 })
        else cb()
      },
      Math.max(0, painted + SETTLED - performance.now()),
    )
  }
  // A page can hydrate before it has painted anything, so the first paint may still be to come.
  const PAINT = 'first-contentful-paint'
  const observer = new PerformanceObserver((list) => {
    const paint = list.getEntriesByName(PAINT)[0]
    if (!paint) return
    observer.disconnect()
    from(paint.startTime)
  })
  const paint = performance.getEntriesByName(PAINT)[0]
  if (paint || !PerformanceObserver.supportedEntryTypes.includes('paint')) from(paint?.startTime ?? performance.now())
  else observer.observe({ type: 'paint', buffered: true })
  return () => {
    observer.disconnect()
    window.clearTimeout(timer)
    if (idle) window.cancelIdleCallback(idle)
  }
}

export interface SceneProps {
  /** Whether the canvas is on screen and the tab is visible; scenes stop requesting frames otherwise. */
  activeRef: RefObject<boolean>
  /** Reduced motion: the scene shows poses without travelling between them. */
  still: boolean
  /** Lighter geometry, no shadows and a lower pixel ratio on phones and tablets. */
  quality: 'high' | 'low'
  onReady: () => void
  onError: () => void
}

export function SceneMount({
  fallback,
  render,
  className,
  quality,
  label,
}: {
  /** The designed drawing shown before, beneath and instead of the live scene. */
  fallback: ReactNode
  render: (props: SceneProps) => ReactNode
  className?: string
  quality: 'high' | 'low'
  /** Accessible description of what the scene shows (the canvas itself is decorative). */
  label?: string
}) {
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const [near, setNear] = useState(false)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  // One failure (a lost context, a chunk that didn't load) earns one fresh attempt before the
  // drawing takes over for good.
  const [attempt, setAttempt] = useState(0)
  const activeRef = useRef(false)
  const still = useMediaQuery(REDUCED_MOTION_QUERY, false)
  const allowed = useSyncExternalStore(subscribeNever, () => !prefersSaveData(), () => true)
  const enabled = allowed && !failed

  useEffect(() => {
    if (!el || !enabled) return
    let callOff: (() => void) | null = null
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        io.disconnect()
        callOff = whenSettled(() => (hasWebGL() ? setNear(true) : setFailed(true)))
      },
      { rootMargin: '320px 0px' },
    )
    io.observe(el)
    return () => {
      io.disconnect()
      callOff?.()
    }
  }, [el, enabled])

  useEffect(() => {
    if (!el) return
    let inView = false
    const update = () => {
      activeRef.current = inView && document.visibilityState === 'visible'
    }
    const io = new IntersectionObserver(([entry]) => {
      inView = Boolean(entry?.isIntersecting)
      update()
    })
    io.observe(el)
    document.addEventListener('visibilitychange', update)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [el])

  const onReady = useCallback(() => setReady(true), [])
  const onError = useCallback(() => {
    setReady(false)
    setAttempt((a) => {
      if (a >= 1) setFailed(true)
      return a + 1
    })
  }, [])
  const state = !enabled ? 'fallback' : ready ? 'live' : 'loading'

  return (
    <div ref={setEl} className={[styles.mount, className].filter(Boolean).join(' ')} data-state={state} role={label ? 'img' : undefined} aria-label={label}>
      <div className={styles.fallback} aria-hidden={label ? true : undefined}>
        {fallback}
      </div>
      {enabled && near && (
        <div key={attempt} className={styles.canvas} aria-hidden="true">
          <SceneBoundary onError={onError}>{render({ activeRef, still, quality, onReady, onError })}</SceneBoundary>
        </div>
      )}
    </div>
  )
}
