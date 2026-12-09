'use client'

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { useI18n } from '@/components/i18n/I18nProvider'
import { IMAGE_TYPES } from '@/lib/core-api/images'
import { cropSquare, describeReport, openImage, type OptimizationReport } from '@/lib/core-api/image-upload'
import { photoProblem } from '@/lib/core-api/member-profile'
import { memberProfileCopy } from '@/lib/i18n/dictionaries/pages/member-profile'
import { initials } from '@/lib/member-auth/initials'
import m from './MemberProfile.module.css'

export type PhotoOutcome = 'saved' | 'removed' | 'invalid' | 'failed'
export type PhotoResult = { outcome: PhotoOutcome; report?: OptimizationReport | null }

/** Sent at most this size; Core keeps a 512 px square (Core ADR 0044), and twice that is plenty to make it from. */
const SENT_SIDE = 1024
const MAX_ZOOM = 4

type Chosen = { bitmap: ImageBitmap; url: string; name: string; bytes: number }
/** The crop's centre, as fractions of the photo's width and height, and how far it is zoomed in. */
type Crop = { x: number; y: number; zoom: number }

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

/** The chosen square in the photo's pixels, kept inside the photo. */
function square({ bitmap }: Chosen, crop: Crop) {
  const side = Math.min(bitmap.width, bitmap.height) / crop.zoom
  const x = clamp(crop.x * bitmap.width - side / 2, 0, bitmap.width - side)
  const y = clamp(crop.y * bitmap.height - side / 2, 0, bitmap.height - side)
  return { x, y, side }
}

/** The photo placed so that the chosen square fills a square frame. */
function placed(chosen: Chosen, crop: Crop): CSSProperties {
  const s = square(chosen, crop)
  return {
    position: 'absolute',
    maxWidth: 'none',
    width: `${(chosen.bitmap.width / s.side) * 100}%`,
    height: `${(chosen.bitmap.height / s.side) * 100}%`,
    left: `${(-s.x / s.side) * 100}%`,
    top: `${(-s.y / s.side) * 100}%`,
  }
}

/**
 * The portrait in the profile's pin shape: the stored photo, or the member's initials. A chosen
 * photo is positioned and zoomed in a square first (dragging, the slider, or the keyboard), shown
 * live in the portrait; only that square is sent on Save, and Core makes and keeps a 512 px WebP.
 */
export function PhotoControl({
  name,
  email,
  hasPhoto,
  photoUrl,
  canUpload,
  send,
}: {
  name: string
  email: string
  /** Core's answer; the image itself may still be downloading. */
  hasPhoto: boolean
  photoUrl: string | null
  canUpload: boolean
  send: (file: File | null) => Promise<PhotoResult>
}) {
  const { locale } = useI18n()
  const c = memberProfileCopy[locale].profile.photo
  const inputRef = useRef<HTMLInputElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ pointer: number; x: number; y: number; crop: Crop } | null>(null)
  const inputId = useId()
  const helpId = useId()
  const [chosen, setChosen] = useState<Chosen | null>(null)
  const [crop, setCrop] = useState<Crop>({ x: 0.5, y: 0.5, zoom: 1 })
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<PhotoOutcome | 'unreadable' | null>(null)
  const [report, setReport] = useState<OptimizationReport | null>(null)

  useEffect(
    () => () => {
      if (!chosen) return
      URL.revokeObjectURL(chosen.url)
      chosen.bitmap.close()
    },
    [chosen],
  )

  const choose = async (file: File | undefined) => {
    if (!file) return
    setReport(null)
    if (photoProblem(file)) return setOutcome('invalid')
    const bitmap = await openImage(file)
    if (!bitmap) return setOutcome('unreadable')
    setOutcome(null)
    setCrop({ x: 0.5, y: 0.5, zoom: 1 })
    setChosen({ bitmap, url: URL.createObjectURL(file), name: file.name, bytes: file.size })
  }

  const run = async (file: File | null, source?: OptimizationReport['source']) => {
    setBusy(true)
    setOutcome(null)
    const result = await send(file)
    setBusy(false)
    setOutcome(result.outcome)
    // Before: the photo as the member chose it. After: what Core keeps.
    setReport(result.report && source ? { source, stored: result.report.stored } : null)
    if (result.outcome === 'saved' || result.outcome === 'removed') setChosen(null)
  }

  const save = async () => {
    if (!chosen) return
    setBusy(true)
    const file = await cropSquare(chosen.bitmap, chosen.name, square(chosen, crop), SENT_SIDE)
    if (!file) {
      setBusy(false)
      return setOutcome('failed')
    }
    await run(file, { width: chosen.bitmap.width, height: chosen.bitmap.height, bytes: chosen.bytes })
  }

  /** Moves the square by a fraction of its own side. */
  const nudge = (dx: number, dy: number) =>
    chosen &&
    setCrop((now) => {
      const s = square(chosen, now)
      const x = clamp(s.x + s.side / 2 + dx * s.side, s.side / 2, chosen.bitmap.width - s.side / 2)
      const y = clamp(s.y + s.side / 2 + dy * s.side, s.side / 2, chosen.bitmap.height - s.side / 2)
      return { ...now, x: x / chosen.bitmap.width, y: y / chosen.bitmap.height }
    })
  const zoomTo = (zoom: number) => setCrop((now) => ({ ...now, zoom: clamp(zoom, 1, MAX_ZOOM) }))

  const onKey = (event: KeyboardEvent) => {
    const step = event.shiftKey ? 0.2 : 0.05
    const keys: Record<string, () => void> = {
      ArrowLeft: () => nudge(-step, 0),
      ArrowRight: () => nudge(step, 0),
      ArrowUp: () => nudge(0, -step),
      ArrowDown: () => nudge(0, step),
      '+': () => zoomTo(crop.zoom + 0.25),
      '=': () => zoomTo(crop.zoom + 0.25),
      '-': () => zoomTo(crop.zoom - 0.25),
    }
    const act = keys[event.key]
    if (!act) return
    event.preventDefault()
    act()
  }
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, crop }
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current
    if (!chosen || !start || start.pointer !== event.pointerId) return
    // Dragging moves the photo with the finger, so the square moves the other way.
    const width = event.currentTarget.getBoundingClientRect().width || 1
    const s = square(chosen, start.crop)
    const dx = (-(event.clientX - start.x) / width) * s.side
    const dy = (-(event.clientY - start.y) / width) * s.side
    const x = clamp(s.x + s.side / 2 + dx, s.side / 2, chosen.bitmap.width - s.side / 2)
    const y = clamp(s.y + s.side / 2 + dy, s.side / 2, chosen.bitmap.height - s.side / 2)
    setCrop({ ...start.crop, x: x / chosen.bitmap.width, y: y / chosen.bitmap.height })
  }
  const endDrag = () => (drag.current = null)

  const message =
    outcome &&
    (outcome === 'saved' && report
      ? `${c.optimized} · ${describeReport(report)}`
      : { saved: c.saved, removed: c.removed, invalid: c.invalid, failed: c.failed, unreadable: c.unreadable }[outcome])
  const problem = outcome === 'invalid' || outcome === 'failed' || outcome === 'unreadable'

  return (
    <div className={m.portraitCol}>
      <span className={m.portrait} data-busy={busy || undefined} data-preview={chosen ? '' : undefined}>
        {chosen ? (
          // The square as it will be kept, live.
          <span className={m.portraitCrop} aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={chosen.url} alt="" style={placed(chosen, crop)} draggable={false} />
          </span>
        ) : photoUrl ? (
          // A private blob URL: next/image cannot optimize it.
          // eslint-disable-next-line @next/next/no-img-element
          <img className={m.portraitImg} src={photoUrl} alt={c.alt(name)} />
        ) : (
          <span className={m.portraitInitials} dir="auto" aria-hidden="true">
            {initials(name, email)}
          </span>
        )}
      </span>
      {canUpload && (
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={IMAGE_TYPES.join(',')}
          className={m.fileInput}
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            void choose(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      )}
      {chosen && (
        <div className={m.cropper}>
          <div
            ref={frameRef}
            className={m.cropFrame}
            role="group"
            tabIndex={0}
            aria-label={c.position}
            aria-describedby={helpId}
            onKeyDown={onKey}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={chosen.url} alt="" style={placed(chosen, crop)} draggable={false} />
            <span className={m.cropGuide} aria-hidden="true" />
          </div>
          <p id={helpId} className={m.photoHint}>
            {c.cropHelp}
          </p>
          <label className={m.zoom}>
            <span>{c.zoom}</span>
            <input
              type="range"
              min={1}
              max={MAX_ZOOM}
              step={0.01}
              value={crop.zoom}
              onChange={(e) => zoomTo(Number(e.target.value))}
            />
          </label>
        </div>
      )}
      <div className={m.photoTools}>
        {chosen ? (
          <>
            <button type="button" className="btn btn--primary btn--compact" onClick={() => void save()} disabled={busy}>
              {busy ? c.uploading : c.save}
            </button>
            <button type="button" className="btn btn--secondary btn--compact" onClick={() => setChosen(null)} disabled={busy}>
              {c.cancel}
            </button>
          </>
        ) : (
          <>
            {canUpload && (
              <button type="button" className="btn btn--secondary btn--compact" onClick={() => inputRef.current?.click()} disabled={busy}>
                {hasPhoto ? c.change : c.add}
              </button>
            )}
            {hasPhoto && (
              <button type="button" className="btn btn--quiet btn--compact" onClick={() => void run(null)} disabled={busy}>
                {c.remove}
              </button>
            )}
          </>
        )}
      </div>
      {canUpload && <p className={m.photoHint}>{chosen ? c.preview : c.hint}</p>}
      <p role="status" className={problem ? m.problem : m.photoHint}>
        {message}
      </p>
    </div>
  )
}
