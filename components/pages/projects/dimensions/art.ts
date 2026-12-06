import type { Dimension } from '@/lib/project-dimensions'

/*
 * The artwork of the five dimension layers, drawn on 2D canvases from the project's own record.
 * The same drawings become the WebGL scene's textures and the CSS fallback's panes, so both show
 * the same thing. Nothing here invents project facts: text comes from the record (title, problem,
 * disciplines, type, year, stage, tools, measured results, image); the drafting figure, the system
 * lattice and the analysis field are a discipline's visual vocabulary, never presented as the
 * project's own part or data (no dimensions or values are written on them).
 */

export const ART_W = 1024
export const ART_H = 640

/** The drafting figure on the design sheet, by discipline family. */
export type Figure = 'rotary' | 'circuit' | 'vessel' | 'truss'

export interface LayerArt {
  /** Changes whenever anything drawn changes (project and language). */
  key: string
  dir: 'ltr' | 'rtl'
  seed: number
  /** The discipline's colour. */
  accent: string
  labels: Record<Dimension, { no: string; name: string; caption: string }>
  /** The idea in words: the recorded problem's first sentence, or the title. */
  idea: string
  /** The design sheet's title block. */
  rows: { label: string; value: string }[]
  /** The project's short name, at the centre of its system. */
  center: string
  /** The primary discipline first. */
  disciplines: { name: string; color: string }[]
  tools: string[]
  /** Measured results the team recorded; only these are ever written on the analysis layer. */
  readouts: { measure: string; result: string }[]
  words: { high: string; low: string; measured: string; noImage: string }
  figure: Figure
  /** The record's first photograph or poster, if any. */
  photo: string | null
  /** Floating labels of the 3D scene. */
  callouts: { now: string; design: string; prototype: string; reality: string | null }
}

/* ------------------------------------------------------------------------------------ colours */

const INK = '#f7f8f2'
const MUTED = '#b9c6dc'
const GOLD = '#e2bd4a'
const cyan = (a: number) => `rgba(143, 211, 255, ${a})`
const ink = (a: number) => `rgba(247, 248, 242, ${a})`
const gold = (a: number) => `rgba(226, 189, 74, ${a})`
const navy = (a: number) => `rgba(8, 20, 46, ${a})`

/** A cool-to-warm engineering ramp (blue, cyan, mint, gold, ember) for the analysis field. */
const RAMP: [number, [number, number, number]][] = [
  [0, [11, 42, 107]],
  [0.28, [31, 95, 208]],
  [0.5, [47, 179, 214]],
  [0.7, [159, 227, 196]],
  [0.85, [242, 207, 91]],
  [1, [226, 87, 59]],
]

export function ramp(t: number): [number, number, number] {
  const v = Math.min(1, Math.max(0, t))
  for (let i = 1; i < RAMP.length; i++) {
    const [b, cb] = RAMP[i]!
    const [a, ca] = RAMP[i - 1]!
    if (v <= b) {
      const k = (v - a) / (b - a)
      return [ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, ca[2] + (cb[2] - ca[2]) * k]
    }
  }
  return RAMP[RAMP.length - 1]![1]
}

/* ------------------------------------------------------------------------------- randomness */

/** A stable seed from text (FNV-1a), so a project always draws the same way. */
export function hashSeed(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/* ------------------------------------------------------------------------------- resources */

/** One wait per set of faces: switching language (without a reload) changes them. */
const fontsReady = new Map<string, Promise<void>>()

/** The page's own faces, read from the design tokens (they differ in Arabic). */
function stacks() {
  const css = getComputedStyle(document.documentElement)
  return {
    display: css.getPropertyValue('--font-display').trim() || 'system-ui, sans-serif',
    body: css.getPropertyValue('--font-body').trim() || 'system-ui, sans-serif',
  }
}

/** Waits (at most a moment) for the web fonts, so the canvases never draw in a fallback face. */
function whenFonts(): Promise<void> {
  const { display, body } = stacks()
  const key = `${display}|${body}`
  let ready = fontsReady.get(key)
  if (!ready) {
    const load = (async () => {
      await document.fonts.ready
      await Promise.all(
        [`600 40px ${display}`, `500 20px ${body}`, `600 18px ${body}`].map((spec) => document.fonts.load(spec).catch(() => undefined)),
      )
    })()
    ready = Promise.race([load, new Promise<void>((resolve) => window.setTimeout(resolve, 2500))])
    fontsReady.set(key, ready)
  }
  return ready
}

const images = new Map<string, Promise<HTMLImageElement | null>>()

/** Loads a same-origin image once per page; a failure is forgotten so a later visit can retry. */
export function loadImage(src: string): Promise<HTMLImageElement | null> {
  let pending = images.get(src)
  if (!pending) {
    pending = new Promise((resolve) => {
      const img = new Image()
      img.decoding = 'async'
      img.onload = () => resolve(img)
      img.onerror = () => {
        images.delete(src)
        resolve(null)
      }
      img.src = src
    })
    images.set(src, pending)
  }
  return pending
}

/* ------------------------------------------------------------------------------------- pen */

interface Pen {
  ctx: CanvasRenderingContext2D
  rtl: boolean
  display: string
  body: string
  /** Mirrors an x position for right-to-left layouts. */
  x: (v: number) => number
  /** The left edge of a box that starts at `start` on the reading side. */
  box: (start: number, width: number) => number
  /** Aligns text to the reading start, end or centre. */
  align: (a: 'start' | 'end' | 'center') => void
  font: (weight: number, size: number, face: 'display' | 'body') => void
  /** Uppercase with tracking for Latin labels; Arabic is never uppercased or tracked. */
  caps: (text: string, tracking?: number) => string
}

function pen(ctx: CanvasRenderingContext2D, rtl: boolean): Pen {
  const { display, body } = stacks()
  const spacing = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  return {
    ctx,
    rtl,
    display,
    body,
    x: (v) => (rtl ? ART_W - v : v),
    box: (start, width) => (rtl ? ART_W - start - width : start),
    align: (a) => {
      ctx.textAlign = a === 'center' ? 'center' : (a === 'start') !== rtl ? 'left' : 'right'
    },
    font: (weight, size, face) => {
      ctx.font = `${weight} ${size}px ${face === 'display' ? display : body}`
      if ('letterSpacing' in spacing) spacing.letterSpacing = '0px'
    },
    caps: (text, tracking = 2) => {
      if (rtl) return text
      if ('letterSpacing' in spacing) spacing.letterSpacing = `${tracking}px`
      return text.toUpperCase()
    },
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
}

/** Words into at most `max` lines of `width`, the last one ending in an ellipsis if cut. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''
  let cut = false
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (!current || ctx.measureText(next).width <= width) {
      current = next
      continue
    }
    lines.push(current)
    current = word
    if (lines.length === max) {
      cut = true
      break
    }
  }
  if (!cut && current) lines.push(current)
  // A single word longer than the line is cut too.
  const fitted = lines.map((l) => fit(ctx, l, width))
  if (cut) {
    let last = lines[max - 1] ?? ''
    while (last && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1).trimEnd()
    fitted[max - 1] = `${last}…`
  }
  return fitted
}

/** One line, cut with an ellipsis to fit. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text
  let cut = text
  while (cut && ctx.measureText(`${cut}…`).width > width) cut = cut.slice(0, -1)
  return `${cut.trimEnd()}…`
}

/* ------------------------------------------------------------------------------ pane chrome */

/** The glass, frame, corner marks and ruler every generated layer shares, and its label. */
function chrome(p: Pen, kind: Dimension, art: LayerArt, glass: string) {
  const { ctx } = p
  ctx.save()
  roundRect(ctx, 6, 6, ART_W - 12, ART_H - 12, 26)
  ctx.fillStyle = glass
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = cyan(0.42)
  ctx.stroke()

  // Corner marks, like the registration marks of a drawing sheet.
  ctx.strokeStyle = cyan(0.95)
  ctx.lineWidth = 3
  const m = 20
  const l = 38
  for (const [cx, cy, sx, sy] of [
    [m, m, 1, 1],
    [ART_W - m, m, -1, 1],
    [m, ART_H - m, 1, -1],
    [ART_W - m, ART_H - m, -1, -1],
  ] as const) {
    ctx.beginPath()
    ctx.moveTo(cx, cy + sy * l)
    ctx.lineTo(cx, cy)
    ctx.lineTo(cx + sx * l, cy)
    ctx.stroke()
  }

  // A ruler along the top edge, away from the label.
  ctx.strokeStyle = cyan(0.32)
  ctx.lineWidth = 1.5
  for (let v = 440, k = 0; v <= 968; v += 16, k++) {
    const x = p.x(v)
    line(ctx, x, 22, x, k % 8 === 0 ? 40 : k % 4 === 0 ? 34 : 29)
  }
  ctx.restore()
  label(p, art.labels[kind], 72)
}

function label(p: Pen, l: { no: string; name: string; caption: string }, y: number) {
  const { ctx } = p
  ctx.save()
  p.align('start')
  ctx.textBaseline = 'alphabetic'
  p.font(600, 30, 'display')
  ctx.fillStyle = GOLD
  ctx.fillText(l.no, p.x(54), y)
  const offset = ctx.measureText(l.no).width + 18
  p.font(600, 30, 'display')
  ctx.fillStyle = INK
  ctx.fillText(p.caps(l.name, 3), p.x(54 + offset), y)
  p.font(500, 21, 'body')
  ctx.fillStyle = MUTED
  ctx.fillText(l.caption, p.x(54), y + 34)
  ctx.restore()
}

/* ------------------------------------------------------------------------------- 01 · idea */

function drawIdea(p: Pen, art: LayerArt) {
  chrome(p, 'idea', art, navy(0.36))
  const { ctx } = p
  const r = rng(art.seed ^ 0x1dea)

  // The constellation: scattered thoughts gathering round one spark.
  const points = Array.from({ length: 30 }, () => ({ x: 566 + r() * 398, y: 128 + r() * 462, s: 1.6 + r() * 3.4 }))
  const spark = { x: 772 + (r() - 0.5) * 90, y: 364 + (r() - 0.5) * 80 }
  const X = (v: number) => p.x(v)

  ctx.save()
  ctx.setLineDash([3, 11])
  ctx.lineWidth = 1.6
  ;[72, 128, 190].forEach((radius, i) => {
    ctx.strokeStyle = gold(0.36 - i * 0.1)
    circle(ctx, X(spark.x), spark.y, radius)
    ctx.stroke()
  })
  ctx.restore()

  ctx.save()
  ctx.lineWidth = 1.2
  ctx.strokeStyle = cyan(0.2)
  points.forEach((a, i) => {
    const near = points
      .map((b, j) => ({ j, d: (a.x - b.x) ** 2 + (a.y - b.y) ** 2 }))
      .filter((n) => n.j > i)
      .sort((m, n) => m.d - n.d)
      .slice(0, 2)
    near.forEach(({ j }) => line(ctx, X(a.x), a.y, X(points[j]!.x), points[j]!.y))
  })
  ctx.strokeStyle = gold(0.34)
  points
    .map((b) => ({ b, d: (b.x - spark.x) ** 2 + (b.y - spark.y) ** 2 }))
    .sort((m, n) => m.d - n.d)
    .slice(0, 7)
    .forEach(({ b }) => line(ctx, X(spark.x), spark.y, X(b.x), b.y))
  ctx.restore()

  for (const pt of points) {
    const g = ctx.createRadialGradient(X(pt.x), pt.y, 0, X(pt.x), pt.y, pt.s * 5)
    g.addColorStop(0, cyan(0.6))
    g.addColorStop(1, cyan(0))
    ctx.fillStyle = g
    circle(ctx, X(pt.x), pt.y, pt.s * 5)
    ctx.fill()
    ctx.fillStyle = ink(0.95)
    circle(ctx, X(pt.x), pt.y, pt.s * 0.7)
    ctx.fill()
  }
  const glow = ctx.createRadialGradient(X(spark.x), spark.y, 0, X(spark.x), spark.y, 86)
  glow.addColorStop(0, gold(0.95))
  glow.addColorStop(0.25, gold(0.45))
  glow.addColorStop(1, gold(0))
  ctx.fillStyle = glow
  circle(ctx, X(spark.x), spark.y, 86)
  ctx.fill()
  ctx.fillStyle = ink(1)
  circle(ctx, X(spark.x), spark.y, 7)
  ctx.fill()

  // The idea itself, in words.
  ctx.save()
  ctx.fillStyle = GOLD
  ctx.fillRect(p.box(54, 52), 150, 52, 3)
  p.font(600, 40, 'display')
  p.align('start')
  ctx.fillStyle = INK
  wrap(ctx, art.idea, 450, 6).forEach((text, i) => ctx.fillText(text, p.x(54), 212 + i * 52))
  ctx.restore()
}

/* ----------------------------------------------------------------------------- 02 · design */

function drawFigure(p: Pen, figure: Figure, cx: number, cy: number, r: () => number) {
  const { ctx } = p
  const s = p.rtl ? -1 : 1
  const solid = () => {
    ctx.setLineDash([])
    ctx.strokeStyle = cyan(0.92)
    ctx.lineWidth = 2.4
  }
  const construction = () => {
    ctx.setLineDash([26, 6, 4, 6])
    ctx.strokeStyle = cyan(0.42)
    ctx.lineWidth = 1.4
  }
  const tag = (text: string, x: number, y: number) => {
    ctx.save()
    p.font(600, 19, 'body')
    ctx.textAlign = 'center'
    ctx.fillStyle = cyan(0.95)
    ctx.fillText(text, x, y)
    ctx.restore()
  }
  const arrow = (x: number, y: number, dir: number) => {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x - dir * 12, y - 5)
    ctx.lineTo(x - dir * 12, y + 5)
    ctx.closePath()
    ctx.fillStyle = cyan(0.92)
    ctx.fill()
  }
  const dimension = (x1: number, x2: number, y: number, text: string) => {
    ctx.save()
    ctx.setLineDash([])
    ctx.strokeStyle = cyan(0.7)
    ctx.lineWidth = 1.4
    line(ctx, x1, y, x2, y)
    arrow(Math.min(x1, x2), y, -1)
    arrow(Math.max(x1, x2), y, 1)
    ctx.restore()
    tag(text, (x1 + x2) / 2, y - 10)
  }

  ctx.save()
  if (figure === 'rotary') {
    construction()
    line(ctx, cx - 200, cy, cx + 200, cy)
    line(ctx, cx, cy - 175, cx, cy + 175)
    solid()
    circle(ctx, cx, cy, 150)
    ctx.stroke()
    circle(ctx, cx, cy, 62)
    ctx.stroke()
    // A hatched hub ring, as a section would show it.
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, 84, 0, Math.PI * 2)
    ctx.arc(cx, cy, 62, 0, Math.PI * 2, true)
    ctx.clip()
    ctx.strokeStyle = cyan(0.5)
    ctx.lineWidth = 1.2
    for (let k = -100; k <= 100; k += 9) line(ctx, cx + k - 90, cy + 90, cx + k + 90, cy - 90)
    ctx.restore()
    circle(ctx, cx, cy, 84)
    ctx.stroke()
    construction()
    circle(ctx, cx, cy, 112)
    ctx.stroke()
    solid()
    const holes = 6 + Math.floor(r() * 3) * 2
    for (let k = 0; k < holes; k++) {
      const a = (k / holes) * Math.PI * 2 + Math.PI / holes
      circle(ctx, cx + Math.cos(a) * 112, cy + Math.sin(a) * 112, 11)
      ctx.stroke()
    }
    ctx.strokeRect(cx - 11, cy - 74, 22, 14)
    ctx.beginPath()
    ctx.moveTo(cx - 150, cy + 168)
    ctx.lineTo(cx - 150, cy + 214)
    ctx.moveTo(cx + 150, cy + 168)
    ctx.lineTo(cx + 150, cy + 214)
    ctx.strokeStyle = cyan(0.45)
    ctx.lineWidth = 1.2
    ctx.stroke()
    dimension(cx - 150, cx + 150, cy + 204, 'Ø A')
    ctx.strokeStyle = cyan(0.7)
    ctx.lineWidth = 1.4
    const ax = cx + s * Math.cos(-Math.PI / 4) * 112
    const ay = cy + Math.sin(-Math.PI / 4) * 112
    line(ctx, ax, ay, ax + s * 92, ay - 78)
    line(ctx, ax + s * 92, ay - 78, ax + s * 132, ay - 78)
    tag('B', ax + s * 146, ay - 72)
  } else if (figure === 'circuit') {
    solid()
    ctx.strokeRect(cx - 75, cy - 100, 150, 200)
    ctx.beginPath()
    ctx.arc(cx, cy - 100, 14, 0, Math.PI)
    ctx.stroke()
    tag('U1', cx, cy + 8)
    for (let k = 0; k < 6; k++) {
      const y = cy - 70 + k * 28
      line(ctx, cx - 75, y, cx - 101, y)
      line(ctx, cx + 75, y, cx + 101, y)
      // Traces run out to pads, turning once on the way.
      const out = 190 + r() * 40
      const turn = (r() - 0.5) * 90
      ctx.strokeStyle = cyan(0.7)
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(cx + 101, y)
      ctx.lineTo(cx + 140, y)
      ctx.lineTo(cx + 140 + 30, y + turn * 0.35)
      ctx.lineTo(cx + out, y + turn * 0.35)
      ctx.stroke()
      circle(ctx, cx + out + 10, y + turn * 0.35, 9)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(cx - 101, y)
      ctx.lineTo(cx - 150, y)
      ctx.lineTo(cx - 150 - 26, y - turn * 0.3)
      ctx.lineTo(cx - out + 20, y - turn * 0.3)
      ctx.stroke()
      circle(ctx, cx - out + 10, y - turn * 0.3, 9)
      ctx.stroke()
      solid()
    }
    // A resistor and a capacitor on the supply, to ground.
    const ry = cy + 150
    ctx.beginPath()
    ctx.moveTo(cx - 170, ry)
    for (let k = 0; k <= 6; k++) ctx.lineTo(cx - 140 + k * 14, ry + (k % 2 ? -12 : 12))
    ctx.lineTo(cx - 40, ry)
    ctx.lineTo(cx + 30, ry)
    ctx.stroke()
    line(ctx, cx + 30, ry - 18, cx + 30, ry + 18)
    line(ctx, cx + 44, ry - 18, cx + 44, ry + 18)
    line(ctx, cx + 44, ry, cx + 110, ry)
    line(ctx, cx + 110, ry, cx + 110, ry + 26)
    line(ctx, cx + 92, ry + 26, cx + 128, ry + 26)
    line(ctx, cx + 98, ry + 34, cx + 122, ry + 34)
    line(ctx, cx + 104, ry + 42, cx + 116, ry + 42)
    tag('R1', cx - 98, ry - 22)
    tag('C1', cx + 37, ry - 26)
  } else if (figure === 'vessel') {
    construction()
    line(ctx, cx - 240, cy, cx + 240, cy)
    solid()
    const L = 190
    const R = 76
    ctx.beginPath()
    ctx.moveTo(cx - L + R, cy - R)
    ctx.lineTo(cx + L - R, cy - R)
    ctx.arc(cx + L - R, cy, R, -Math.PI / 2, Math.PI / 2)
    ctx.lineTo(cx - L + R, cy + R)
    ctx.arc(cx - L + R, cy, R, Math.PI / 2, (3 * Math.PI) / 2)
    ctx.closePath()
    ctx.stroke()
    line(ctx, cx - L + R, cy - R, cx - L + R, cy + R)
    line(ctx, cx + L - R, cy - R, cx + L - R, cy + R)
    for (const k of [-0.45 - r() * 0.15, 0.25 + r() * 0.2]) {
      const nx = cx + k * L
      ctx.strokeRect(nx - 15, cy - R - 38, 30, 38)
      line(ctx, nx - 24, cy - R - 38, nx + 24, cy - R - 38)
    }
    for (const k of [-0.55, 0.55]) {
      const sx = cx + k * L
      ctx.beginPath()
      ctx.moveTo(sx - 30, cy + R - 6)
      ctx.lineTo(sx - 42, cy + R + 44)
      ctx.lineTo(sx + 42, cy + R + 44)
      ctx.lineTo(sx + 30, cy + R - 6)
      ctx.stroke()
    }
    dimension(cx - L, cx + L, cy + R + 82, 'L')
    ctx.save()
    ctx.translate(cx + s * (L + 46), cy)
    ctx.rotate(-Math.PI / 2)
    dimension(-R, R, 0, 'D')
    ctx.restore()
  } else {
    const span = 220
    const base = cy + 86
    const top = cy - 74
    const panels = 6
    const step = (2 * span) / panels
    solid()
    line(ctx, cx - span, base, cx + span, base)
    line(ctx, cx - span + step / 2, top, cx + span - step / 2, top)
    for (let k = 0; k < panels; k++) {
      const x0 = cx - span + k * step
      line(ctx, x0, base, x0 + step / 2, top)
      line(ctx, x0 + step / 2, top, x0 + step, base)
    }
    ctx.fillStyle = cyan(0.92)
    for (let k = 0; k <= panels; k++) {
      circle(ctx, cx - span + k * step, base, 5)
      ctx.fill()
    }
    ctx.beginPath()
    ctx.moveTo(cx - span, base)
    ctx.lineTo(cx - span - 20, base + 32)
    ctx.lineTo(cx - span + 20, base + 32)
    ctx.closePath()
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(cx + span, base)
    ctx.lineTo(cx + span - 20, base + 26)
    ctx.lineTo(cx + span + 20, base + 26)
    ctx.closePath()
    ctx.stroke()
    circle(ctx, cx + span - 10, base + 33, 6)
    ctx.stroke()
    circle(ctx, cx + span + 10, base + 33, 6)
    ctx.stroke()
    ctx.strokeStyle = cyan(0.4)
    ctx.lineWidth = 1.2
    for (let k = -30; k <= 30; k += 10) {
      line(ctx, cx - span + k, base + 34, cx - span + k - 10, base + 46)
      line(ctx, cx + span + k, base + 40, cx + span + k - 10, base + 52)
    }
    dimension(cx - span, cx + span, base + 88, 'S')
  }
  ctx.restore()
}

function titleBlock(p: Pen, rows: LayerArt['rows'], x: number, y: number, w: number, h: number) {
  const { ctx } = p
  const rowH = h / Math.max(rows.length, 1)
  const labelW = 132
  ctx.save()
  ctx.fillStyle = navy(0.55)
  ctx.fillRect(x, y, w, h)
  ctx.strokeStyle = cyan(0.7)
  ctx.lineWidth = 2
  ctx.strokeRect(x, y, w, h)
  ctx.lineWidth = 1
  ctx.strokeStyle = cyan(0.38)
  const split = p.rtl ? x + w - labelW : x + labelW
  line(ctx, split, y, split, y + h)
  rows.forEach((row, i) => {
    const top = y + i * rowH
    if (i > 0) line(ctx, x, top, x + w, top)
    ctx.textBaseline = 'middle'
    p.font(600, 14, 'body')
    ctx.fillStyle = MUTED
    const text = p.caps(row.label, 1.5)
    ctx.textAlign = p.rtl ? 'right' : 'left'
    ctx.fillText(text, p.rtl ? x + w - 12 : x + 12, top + rowH / 2)
    p.font(600, 18, 'body')
    ctx.fillStyle = INK
    ctx.fillText(fit(ctx, row.value, w - labelW - 24), p.rtl ? split - 12 : split + 12, top + rowH / 2)
  })
  ctx.restore()
}

function drawDesign(p: Pen, art: LayerArt) {
  chrome(p, 'design', art, 'rgba(18, 58, 140, 0.62)')
  const { ctx } = p
  const sheet = { x: 30, y: 128, w: ART_W - 60, h: ART_H - 158 }

  // The drawing sheet: a blueprint grid inside a double border, zoned like a real sheet.
  ctx.save()
  ctx.beginPath()
  ctx.rect(sheet.x, sheet.y, sheet.w, sheet.h)
  ctx.clip()
  for (let v = sheet.x; v <= sheet.x + sheet.w; v += 16) {
    ctx.strokeStyle = cyan((v - sheet.x) % 80 === 0 ? 0.2 : 0.08)
    ctx.lineWidth = 1
    line(ctx, v, sheet.y, v, sheet.y + sheet.h)
  }
  for (let v = sheet.y; v <= sheet.y + sheet.h; v += 16) {
    ctx.strokeStyle = cyan((v - sheet.y) % 80 === 0 ? 0.2 : 0.08)
    line(ctx, sheet.x, v, sheet.x + sheet.w, v)
  }
  ctx.restore()
  ctx.save()
  ctx.strokeStyle = cyan(0.7)
  ctx.lineWidth = 2
  ctx.strokeRect(sheet.x, sheet.y, sheet.w, sheet.h)
  ctx.strokeStyle = cyan(0.32)
  ctx.lineWidth = 1
  ctx.strokeRect(sheet.x + 10, sheet.y + 10, sheet.w - 20, sheet.h - 20)
  p.font(600, 13, 'body')
  ctx.fillStyle = cyan(0.7)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let k = 0; k < 6; k++) ctx.fillText(String(k + 1), p.x(sheet.x + (sheet.w / 6) * (k + 0.5)), sheet.y + 5)
  ;['A', 'B', 'C', 'D'].forEach((z, k) => ctx.fillText(z, p.x(sheet.x + 5), sheet.y + (sheet.h / 4) * (k + 0.5)))
  ctx.restore()

  drawFigure(p, art.figure, p.x(318), 352, rng(art.seed ^ 0xd5))

  const block = { w: 372, h: 204 }
  titleBlock(p, art.rows, p.box(ART_W - 46 - block.w, block.w), ART_H - 46 - block.h, block.w, block.h)
}

/* -------------------------------------------------------------------------- 03 · prototype */

function drawSystem(p: Pen, art: LayerArt) {
  chrome(p, 'prototype', art, navy(0.46))
  const { ctx } = p

  // An isometric lattice: the structure the system is built on.
  ctx.save()
  roundRect(ctx, 8, 8, ART_W - 16, ART_H - 16, 24)
  ctx.clip()
  ctx.lineWidth = 1
  ctx.strokeStyle = cyan(0.07)
  const t = Math.tan(Math.PI / 6)
  for (let k = -ART_H; k < ART_W + ART_H; k += 42) {
    line(ctx, k, 0, k + ART_H / t, ART_H)
    line(ctx, k, 0, k - ART_H / t, ART_H)
  }
  ctx.strokeStyle = cyan(0.045)
  for (let k = 0; k < ART_W; k += 72.7) line(ctx, k, 0, k, ART_H)
  ctx.restore()

  const c = { x: ART_W / 2, y: 378 }
  const disciplines = art.disciplines.slice(0, 4)
  const tools = art.tools.slice(0, 6)
  const r = rng(art.seed ^ 0x5157)
  const around = (count: number, i: number, centre: number, spread: number) => ((centre + (i - (count - 1) / 2) * spread) * Math.PI) / 180
  const dNodes = disciplines.map((d, i) => {
    const a = around(disciplines.length, i, 270, 46)
    return { ...d, x: c.x + Math.cos(a) * 250 * (p.rtl ? -1 : 1), y: c.y + Math.sin(a) * 132 }
  })
  const tNodes = tools.map((name, i) => {
    const a = around(tools.length, i, 90, 30)
    return { name, x: c.x + Math.cos(a) * 340 * (p.rtl ? -1 : 1), y: c.y + Math.sin(a) * 188 }
  })

  ctx.save()
  ctx.setLineDash([7, 9])
  ctx.lineWidth = 1.6
  ctx.strokeStyle = cyan(0.4)
  tNodes.forEach((n) => line(ctx, c.x, c.y, n.x, n.y))
  ctx.setLineDash([])
  ctx.lineWidth = 2.4
  dNodes.forEach((n) => {
    const g = ctx.createLinearGradient(c.x, c.y, n.x, n.y)
    g.addColorStop(0, cyan(0.8))
    g.addColorStop(1, n.color)
    ctx.strokeStyle = g
    line(ctx, c.x, c.y, n.x, n.y)
  })
  // Signals travelling the links.
  ctx.fillStyle = ink(0.9)
  ;[...dNodes, ...tNodes].forEach((n) => {
    const k = 0.3 + r() * 0.45
    circle(ctx, c.x + (n.x - c.x) * k, c.y + (n.y - c.y) * k, 3.2)
    ctx.fill()
  })
  ctx.restore()

  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  dNodes.forEach((n, i) => {
    const glow = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, 44)
    glow.addColorStop(0, n.color)
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.globalAlpha = 0.55
    ctx.fillStyle = glow
    circle(ctx, n.x, n.y, 44)
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.fillStyle = n.color
    circle(ctx, n.x, n.y, i === 0 ? 15 : 12)
    ctx.fill()
    ctx.lineWidth = 2.5
    ctx.strokeStyle = ink(0.9)
    ctx.stroke()
    p.font(600, 20, 'body')
    ctx.fillStyle = INK
    ctx.fillText(fit(ctx, n.name, 220), n.x, n.y - 36)
  })
  tNodes.forEach((n) => {
    p.font(600, 17, 'body')
    const text = fit(ctx, n.name, 170)
    const w = ctx.measureText(text).width + 30
    roundRect(ctx, n.x - w / 2, n.y - 19, w, 38, 19)
    ctx.fillStyle = navy(0.85)
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = cyan(0.6)
    ctx.stroke()
    ctx.fillStyle = INK
    ctx.fillText(text, n.x, n.y + 1)
  })

  // The project at the centre of its system.
  const box = { w: 336, h: 104 }
  roundRect(ctx, c.x - box.w / 2, c.y - box.h / 2, box.w, box.h, 16)
  ctx.fillStyle = navy(0.92)
  ctx.fill()
  ctx.lineWidth = 2.5
  ctx.strokeStyle = gold(0.95)
  ctx.stroke()
  p.font(600, 24, 'display')
  ctx.fillStyle = INK
  const lines = wrap(ctx, art.center, box.w - 36, 2)
  lines.forEach((text, i) => ctx.fillText(text, c.x, c.y + (i - (lines.length - 1) / 2) * 30))
  ctx.restore()
}

/* --------------------------------------------------------------------------- 04 · analysis */

interface Field {
  w: number
  h: number
  values: Float32Array
}

const fields = new Map<number, Field>()

/** A smooth scalar field, like a stress or temperature plot: a few hot spots over a gentle wave. */
function fieldFor(seed: number): Field {
  const cached = fields.get(seed)
  if (cached) return cached
  const w = 120
  const h = 68
  const r = rng(seed ^ 0xa1a1)
  const aspect = w / h
  const spots = Array.from({ length: 5 }, () => ({
    x: 0.12 + r() * 0.76,
    y: 0.14 + r() * 0.72,
    s: 0.1 + r() * 0.16,
    a: (r() < 0.72 ? 1 : -0.55) * (0.6 + r() * 0.6),
  }))
  const k1 = 1.5 + r() * 2.5
  const k2 = 1.2 + r() * 2
  const phase = r() * Math.PI * 2
  const values = new Float32Array(w * h)
  let min = Infinity
  let max = -Infinity
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const u = i / (w - 1)
      const v = j / (h - 1)
      let f = 0.16 * Math.sin(u * k1 * Math.PI + phase) * Math.cos(v * k2 * Math.PI)
      for (const s of spots) f += s.a * Math.exp(-(((u - s.x) * aspect) ** 2 + (v - s.y) ** 2) / (2 * (s.s * aspect) ** 2))
      values[j * w + i] = f
      min = Math.min(min, f)
      max = Math.max(max, f)
    }
  }
  for (let k = 0; k < values.length; k++) values[k] = (values[k]! - min) / (max - min || 1)
  const field = { w, h, values }
  fields.set(seed, field)
  return field
}

/** Marching squares: the iso-line of `level`, cell by cell. */
function contour(f: Field, level: number, segment: (x1: number, y1: number, x2: number, y2: number) => void) {
  const at = (i: number, j: number) => f.values[j * f.w + i]!
  for (let j = 0; j < f.h - 1; j++) {
    for (let i = 0; i < f.w - 1; i++) {
      const a = at(i, j)
      const b = at(i + 1, j)
      const c = at(i + 1, j + 1)
      const d = at(i, j + 1)
      const index = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (c > level ? 2 : 0) | (d > level ? 1 : 0)
      if (index === 0 || index === 15) continue
      const k = (p: number, q: number) => (level - p) / (q - p)
      const top: [number, number] = [i + k(a, b), j]
      const right: [number, number] = [i + 1, j + k(b, c)]
      const bottom: [number, number] = [i + k(d, c), j + 1]
      const left: [number, number] = [i, j + k(a, d)]
      const seg = (m: [number, number], n: [number, number]) => segment(m[0], m[1], n[0], n[1])
      switch (index) {
        case 1:
        case 14:
          seg(left, bottom)
          break
        case 2:
        case 13:
          seg(bottom, right)
          break
        case 3:
        case 12:
          seg(left, right)
          break
        case 4:
        case 11:
          seg(top, right)
          break
        case 5:
          seg(left, top)
          seg(bottom, right)
          break
        case 6:
        case 9:
          seg(top, bottom)
          break
        case 7:
        case 8:
          seg(left, top)
          break
        case 10:
          seg(left, bottom)
          seg(top, right)
          break
      }
    }
  }
}

function drawAnalysis(p: Pen, art: LayerArt) {
  chrome(p, 'analysis', art, navy(0.5))
  const { ctx } = p
  const f = fieldFor(art.seed)
  const plot = { x: p.box(48, 806), y: 128, w: 806, h: 456 }

  // The field, coloured on the ramp.
  const small = document.createElement('canvas')
  small.width = f.w
  small.height = f.h
  const sctx = small.getContext('2d')
  if (sctx) {
    const image = sctx.createImageData(f.w, f.h)
    for (let k = 0; k < f.values.length; k++) {
      const [cr, cg, cb] = ramp(f.values[k]!)
      image.data[k * 4] = cr
      image.data[k * 4 + 1] = cg
      image.data[k * 4 + 2] = cb
      image.data[k * 4 + 3] = 255
    }
    sctx.putImageData(image, 0, 0)
  }
  const sx = plot.w / (f.w - 1)
  const sy = plot.h / (f.h - 1)
  ctx.save()
  roundRect(ctx, plot.x, plot.y, plot.w, plot.h, 14)
  ctx.clip()
  ctx.globalAlpha = 0.88
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(small, plot.x, plot.y, plot.w, plot.h)
  ctx.globalAlpha = 1

  // Iso-lines, as a solver draws them.
  ctx.lineWidth = 1.4
  for (let level = 0.15; level < 0.9; level += 0.1) {
    ctx.strokeStyle = ink(level > 0.75 ? 0.5 : 0.3)
    ctx.beginPath()
    contour(f, level, (x1, y1, x2, y2) => {
      ctx.moveTo(plot.x + x1 * sx, plot.y + y1 * sy)
      ctx.lineTo(plot.x + x2 * sx, plot.y + y2 * sy)
    })
    ctx.stroke()
  }

  // Flow along the iso-lines.
  ctx.strokeStyle = ink(0.42)
  ctx.fillStyle = ink(0.42)
  ctx.lineWidth = 1.5
  const at = (i: number, j: number) => f.values[Math.min(f.h - 1, Math.max(0, j)) * f.w + Math.min(f.w - 1, Math.max(0, i))]!
  let peak = { i: 0, j: 0, v: -1 }
  for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) if (at(i, j) > peak.v) peak = { i, j, v: at(i, j) }
  for (let gj = 0; gj < 8; gj++) {
    for (let gi = 0; gi < 15; gi++) {
      const i = Math.round(((gi + 0.5) / 15) * (f.w - 1))
      const j = Math.round(((gj + 0.5) / 8) * (f.h - 1))
      const gx = at(i + 1, j) - at(i - 1, j)
      const gy = at(i, j + 1) - at(i, j - 1)
      const m = Math.hypot(gx, gy)
      if (m < 0.004) continue
      const len = Math.min(22, 6 + m * 900)
      const dx = (-gy / m) * len
      const dy = (gx / m) * len
      const x = plot.x + i * sx
      const y = plot.y + j * sy
      line(ctx, x - dx / 2, y - dy / 2, x + dx / 2, y + dy / 2)
      const a = Math.atan2(dy, dx)
      ctx.beginPath()
      ctx.moveTo(x + dx / 2, y + dy / 2)
      ctx.lineTo(x + dx / 2 - Math.cos(a - 0.5) * 7, y + dy / 2 - Math.sin(a - 0.5) * 7)
      ctx.lineTo(x + dx / 2 - Math.cos(a + 0.5) * 7, y + dy / 2 - Math.sin(a + 0.5) * 7)
      ctx.closePath()
      ctx.fill()
    }
  }

  // The probe sits on the peak.
  const px = plot.x + peak.i * sx
  const py = plot.y + peak.j * sy
  ctx.strokeStyle = gold(0.95)
  ctx.lineWidth = 2
  circle(ctx, px, py, 15)
  ctx.stroke()
  line(ctx, px - 30, py, px - 18, py)
  line(ctx, px + 18, py, px + 30, py)
  line(ctx, px, py - 30, px, py - 18)
  line(ctx, px, py + 18, px, py + 30)
  ctx.restore()

  ctx.save()
  ctx.strokeStyle = cyan(0.5)
  ctx.lineWidth = 2
  roundRect(ctx, plot.x, plot.y, plot.w, plot.h, 14)
  ctx.stroke()

  // The colour scale, labelled in words only.
  const bar = { x: p.box(ART_W - 120, 22), y: 152, w: 22, h: 408 }
  const g = ctx.createLinearGradient(0, bar.y + bar.h, 0, bar.y)
  for (let k = 0; k <= 10; k++) {
    const [cr, cg, cb] = ramp(k / 10)
    g.addColorStop(k / 10, `rgb(${cr | 0}, ${cg | 0}, ${cb | 0})`)
  }
  ctx.fillStyle = g
  roundRect(ctx, bar.x, bar.y, bar.w, bar.h, 6)
  ctx.fill()
  ctx.strokeStyle = cyan(0.55)
  ctx.lineWidth = 1.5
  ctx.stroke()
  p.font(600, 16, 'body')
  ctx.fillStyle = MUTED
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillText(p.caps(art.words.high, 1), bar.x + bar.w / 2, bar.y - 20)
  ctx.fillText(p.caps(art.words.low, 1), bar.x + bar.w / 2, bar.y + bar.h + 22)

  // Only results the team measured and recorded are ever written here.
  const readouts = art.readouts.slice(0, 3)
  if (readouts.length) {
    const box = { w: 420, h: 52 + readouts.length * 36 }
    const bx = p.box(48 + 20, box.w)
    const by = plot.y + plot.h - box.h - 20
    roundRect(ctx, bx, by, box.w, box.h, 12)
    ctx.fillStyle = navy(0.86)
    ctx.fill()
    ctx.strokeStyle = gold(0.8)
    ctx.stroke()
    p.align('start')
    p.font(600, 15, 'body')
    ctx.fillStyle = GOLD
    ctx.fillText(p.caps(art.words.measured, 1.5), p.rtl ? bx + box.w - 18 : bx + 18, by + 28)
    readouts.forEach((row, i) => {
      const y = by + 62 + i * 36
      p.font(500, 17, 'body')
      ctx.fillStyle = MUTED
      p.align('start')
      ctx.fillText(fit(ctx, row.measure, 220), p.rtl ? bx + box.w - 18 : bx + 18, y)
      p.font(700, 18, 'body')
      ctx.fillStyle = INK
      p.align('end')
      ctx.fillText(fit(ctx, row.result, 160), p.rtl ? bx + 18 : bx + box.w - 18, y)
    })
  }
  ctx.restore()
}

/* ---------------------------------------------------------------------------- 05 · reality */

/** The record's own image; while it is still on its way (`pending`), a quiet plate in its place. */
function drawReality(p: Pen, art: LayerArt, image: HTMLImageElement | null, pending: boolean) {
  const { ctx } = p
  ctx.save()
  roundRect(ctx, 6, 6, ART_W - 12, ART_H - 12, 26)
  ctx.clip()
  if (image) {
    const scale = Math.max(ART_W / image.naturalWidth, ART_H / image.naturalHeight)
    const w = image.naturalWidth * scale
    const h = image.naturalHeight * scale
    ctx.drawImage(image, (ART_W - w) / 2, (ART_H - h) / 2, w, h)
  } else {
    // No image yet: the project's name on a quiet plate, lit in its discipline's colour.
    const g = ctx.createLinearGradient(0, 0, ART_W, ART_H)
    g.addColorStop(0, '#13305f')
    g.addColorStop(1, '#081a3a')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, ART_W, ART_H)
    const glow = ctx.createRadialGradient(ART_W / 2, ART_H / 2, 0, ART_W / 2, ART_H / 2, ART_W * 0.45)
    glow.addColorStop(0, art.accent)
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.globalAlpha = 0.35
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, ART_W, ART_H)
    ctx.globalAlpha = 1
    p.font(600, 30, 'display')
    ctx.fillStyle = ink(0.92)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    wrap(ctx, art.center, 620, 2).forEach((text, i, all) => ctx.fillText(text, ART_W / 2, ART_H / 2 - 30 + (i - (all.length - 1) / 2) * 40))
    if (!pending) {
      p.font(500, 21, 'body')
      ctx.fillStyle = ink(0.75)
      ctx.fillText(art.words.noImage, ART_W / 2, ART_H / 2 + 46)
    }
  }
  const vignette = ctx.createRadialGradient(ART_W / 2, ART_H / 2, ART_H * 0.35, ART_W / 2, ART_H / 2, ART_W * 0.62)
  vignette.addColorStop(0, navy(0))
  vignette.addColorStop(1, navy(0.42))
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, ART_W, ART_H)
  const band = ctx.createLinearGradient(0, ART_H - 170, 0, ART_H)
  band.addColorStop(0, navy(0))
  band.addColorStop(1, navy(0.86))
  ctx.fillStyle = band
  ctx.fillRect(0, ART_H - 170, ART_W, 170)
  ctx.restore()

  ctx.save()
  roundRect(ctx, 6, 6, ART_W - 12, ART_H - 12, 26)
  ctx.lineWidth = 3
  ctx.strokeStyle = ink(0.6)
  ctx.stroke()
  ctx.strokeStyle = gold(0.95)
  ctx.lineWidth = 3.5
  const m = 20
  const l = 40
  for (const [cx, cy, sx, sy] of [
    [m, m, 1, 1],
    [ART_W - m, m, -1, 1],
    [m, ART_H - m, 1, -1],
    [ART_W - m, ART_H - m, -1, -1],
  ] as const) {
    ctx.beginPath()
    ctx.moveTo(cx, cy + sy * l)
    ctx.lineTo(cx, cy)
    ctx.lineTo(cx + sx * l, cy)
    ctx.stroke()
  }
  ctx.restore()
  label(p, art.labels.reality, ART_H - 70)
}

/* ------------------------------------------------------------------------------------ paint */

/**
 * Draws one dimension of a project onto `canvas` at `width` pixels (the height follows the 16:10
 * pane). Resolves `false` when `isCurrent` says the drawing is no longer wanted. The reality
 * layer waits only a moment for its image: if it is slower, the layer is drawn without it and
 * redrawn in place when it arrives, and `onLate` is called so a texture can follow.
 */
export async function paintLayer(
  canvas: HTMLCanvasElement,
  kind: Dimension,
  art: LayerArt,
  width: number = ART_W,
  isCurrent: () => boolean = () => true,
  onLate?: () => void,
): Promise<boolean> {
  await whenFonts()
  let image: HTMLImageElement | null = null
  let late: Promise<HTMLImageElement | null> | null = null
  if (kind === 'reality' && art.photo) {
    const loading = loadImage(art.photo)
    const first = await Promise.race([loading, new Promise<'late'>((resolve) => window.setTimeout(() => resolve('late'), 700))])
    if (first === 'late') late = loading
    else image = first
  }
  if (!isCurrent()) return false

  const draw = (img: HTMLImageElement | null, pending: boolean) => {
    const height = Math.round((width * ART_H) / ART_W)
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return false
    canvas.dir = art.dir
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, width, height)
    ctx.setTransform(width / ART_W, 0, 0, width / ART_W, 0, 0)
    const withDirection = ctx as CanvasRenderingContext2D & { direction?: CanvasDirection }
    if ('direction' in withDirection) withDirection.direction = art.dir
    const p = pen(ctx, art.dir === 'rtl')
    if (kind === 'idea') drawIdea(p, art)
    else if (kind === 'design') drawDesign(p, art)
    else if (kind === 'prototype') drawSystem(p, art)
    else if (kind === 'analysis') drawAnalysis(p, art)
    else drawReality(p, art, img, pending)
    return true
  }

  if (!draw(image, late !== null)) return false
  if (late) {
    void late.then((img) => {
      if (!isCurrent()) return
      draw(img, false)
      onLate?.()
    })
  }
  return true
}

/** A floating label for the 3D scene: a pill of text with a coloured mark. */
export async function paintCallout(text: string, tone: 'gold' | 'cyan', dir: 'ltr' | 'rtl'): Promise<HTMLCanvasElement> {
  await whenFonts()
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const { body } = stacks()
  const font = `600 30px ${body}`
  ctx.font = font
  const width = Math.min(760, Math.ceil(ctx.measureText(text).width) + 88)
  canvas.width = width
  canvas.height = 64
  canvas.dir = dir
  ctx.font = font
  const withDirection = ctx as CanvasRenderingContext2D & { direction?: CanvasDirection }
  if ('direction' in withDirection) withDirection.direction = dir
  roundRect(ctx, 2, 2, width - 4, 60, 30)
  ctx.fillStyle = navy(0.86)
  ctx.fill()
  ctx.lineWidth = 2.5
  ctx.strokeStyle = tone === 'gold' ? gold(0.95) : cyan(0.75)
  ctx.stroke()
  const rtl = dir === 'rtl'
  ctx.fillStyle = tone === 'gold' ? GOLD : cyan(1)
  circle(ctx, rtl ? width - 34 : 34, 32, 8)
  ctx.fill()
  ctx.fillStyle = INK
  ctx.textBaseline = 'middle'
  ctx.textAlign = rtl ? 'right' : 'left'
  ctx.fillText(fit(ctx, text, width - 88), rtl ? width - 56 : 56, 33)
  return canvas
}
