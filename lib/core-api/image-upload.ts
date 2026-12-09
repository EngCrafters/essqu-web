/*
 * Choosing an image to send to Core (Core ADR 0044), in the browser. Photos straight from a phone,
 * up to 10 MB, may be chosen; a request to Core carries at most 4 MB, so a larger photo is drawn
 * smaller here first, and a profile photo is cropped to the square the member chose. None of this
 * decides anything: Core checks the bytes again, optimizes them and keeps only what it makes. What
 * the member chose is remembered for the "before → after" report.
 */

import { IMAGE_TYPES } from './images'

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
/** Sent as it is up to this size; larger photos are drawn smaller first. */
export const SEND_LIMIT = 3.5 * 1024 * 1024

export type ImageFacts = { width: number; height: number; bytes: number }
export type OptimizationReport = { source: ImageFacts; stored: ImageFacts }

/** A JPEG, PNG or WebP within the limit; Core checks the bytes themselves again. */
export const uploadProblem = (file: { type: string; size: number }): 'invalid' | null =>
  (IMAGE_TYPES as readonly string[]).includes(file.type) && file.size > 0 && file.size <= MAX_UPLOAD_BYTES ? null : 'invalid'

/** The photo as it is seen (its EXIF orientation applied), or null if this browser cannot open it. */
export async function openImage(file: File): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    return null
  }
}

/**
 * The file to send for an image stored at most `longest` pixels on its longest side: the file itself
 * when it is small enough, otherwise a smaller copy. Null when it is too large and cannot be opened.
 */
export async function prepareUpload(file: File, longest: number): Promise<{ file: File; source: ImageFacts | null } | null> {
  const bitmap = await openImage(file)
  if (!bitmap) return file.size <= SEND_LIMIT ? { file, source: null } : null
  const source = { width: bitmap.width, height: bitmap.height, bytes: file.size }
  try {
    if (file.size <= SEND_LIMIT) return { file, source }
    const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height))
    const smaller = await render(bitmap, file.name, { x: 0, y: 0, width: bitmap.width, height: bitmap.height }, scale)
    return smaller ? { file: smaller, source } : null
  } finally {
    bitmap.close()
  }
}

/** The square the member chose, in the photo's pixels, at most `size` pixels wide when sent. */
export async function cropSquare(bitmap: ImageBitmap, name: string, square: { x: number; y: number; side: number }, size: number) {
  return render(bitmap, name, { x: square.x, y: square.y, width: square.side, height: square.side }, Math.min(1, size / square.side))
}

async function render(bitmap: ImageBitmap, name: string, area: { x: number; y: number; width: number; height: number }, scale: number) {
  const alpha = hasTransparency(bitmap)
  for (let attempt = 0; attempt < 4; attempt++) {
    const width = Math.max(1, Math.round(area.width * scale))
    const height = Math.max(1, Math.round(area.height * scale))
    const blob = await encode(draw(bitmap, area, width, height), alpha)
    if (blob && blob.size <= SEND_LIMIT) {
      const type = blob.type || (alpha ? 'image/png' : 'image/jpeg')
      return new File([blob], `${name.replace(/\.[^.]*$/, '') || 'image'}.${type.split('/')[1]}`, { type })
    }
    scale *= 0.8
  }
  return null
}

/** Halving first, so a large reduction stays smooth instead of grainy. */
function draw(bitmap: ImageBitmap, area: { x: number; y: number; width: number; height: number }, width: number, height: number) {
  let source: CanvasImageSource = bitmap
  let box = area
  while (box.width / 2 >= width * 1.5) {
    const half = canvas(Math.round(box.width / 2), Math.round(box.height / 2))
    half.getContext('2d')!.drawImage(source, box.x, box.y, box.width, box.height, 0, 0, half.width, half.height)
    source = half
    box = { x: 0, y: 0, width: half.width, height: half.height }
  }
  const out = canvas(width, height)
  out.getContext('2d')!.drawImage(source, box.x, box.y, box.width, box.height, 0, 0, width, height)
  return out
}

function canvas(width: number, height: number) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const context = c.getContext('2d')!
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  return c
}

const encode = (c: HTMLCanvasElement, alpha: boolean) =>
  new Promise<Blob | null>((resolve) => c.toBlob(resolve, alpha ? 'image/png' : 'image/jpeg', 0.92))

/** Whether any pixel is see-through, judged from a small copy. */
function hasTransparency(bitmap: ImageBitmap) {
  const small = canvas(48, 48)
  const context = small.getContext('2d')!
  context.drawImage(bitmap, 0, 0, 48, 48)
  const data = context.getImageData(0, 0, 48, 48).data
  for (let i = 3; i < data.length; i += 4) if (data[i]! < 255) return true
  return false
}

/** Core's answer about an upload, checked; anything unexpected reads as no report. */
export function toReport(value: unknown): OptimizationReport | null {
  const facts = (v: unknown): v is ImageFacts =>
    !!v &&
    typeof v === 'object' &&
    ['width', 'height', 'bytes'].every((k) => Number.isInteger((v as Record<string, unknown>)[k]) && Number((v as Record<string, number>)[k]) > 0)
  const r = value as { source?: unknown; stored?: unknown } | null
  return r && facts(r.source) && facts(r.stored) ? { source: r.source, stored: r.stored } : null
}

const size = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

/** "4032 × 3024 → 1920 × 1440 · 6.8 MB → 742 KB", in Latin figures in both languages. */
export const describeReport = ({ source, stored }: OptimizationReport) =>
  `${source.width} × ${source.height} → ${stored.width} × ${stored.height} · ${size(source.bytes)} → ${size(stored.bytes)}`
