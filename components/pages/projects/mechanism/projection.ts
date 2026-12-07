/*
 * The mechanism as a line drawing: every edge of it projected onto the sheet with the same camera
 * the WebGL scene uses, at the pose the machine starts from. In perspective a circle is still an
 * ellipse, so each ring is one exact SVG ellipse. Runs on the server; the page ships only its shapes.
 */

import { geodesic } from './geometry'
import {
  attitude,
  CAGE,
  chain,
  CORE,
  FRAME,
  GEAR,
  GIMBAL_INNER,
  GIMBAL_OUTER,
  LIMB,
  multiply,
  PINION,
  PINION_AT,
  PINION_REACH,
  PLATES,
  RAILS,
  REST,
  rotation,
  STRUTS,
  TAU,
  translation,
  viewProjection,
  type Mat4,
} from './mechanism'

export interface Ellipse {
  cx: number
  cy: number
  rx: number
  ry: number
  /** Degrees, clockwise as SVG turns. */
  turn: number
}

const round = (x: number) => Math.round(x * 10) / 10

/** Where a point of a body lands on the sheet. */
export function land(m: Mat4, x: number, y: number, z = 0): [number, number] {
  const [px, py, , pw] = [0, 1, 2, 3].map((r) => m[r]! * x + m[4 + r]! * y + m[8 + r]! * z + m[12 + r]!) as [number, number, number, number]
  return [(0.5 + px / pw / 2) * FRAME.width, (0.5 - py / pw / 2) * FRAME.height]
}

/**
 * The circle of radius r around (x, y) in a body's plane at height z, as it lands on the sheet.
 * The projection carries the circle's dual conic with it; its centre and axes are read back from that.
 */
export function circle(m: Mat4, r: number, z = 0, x = 0, y = 0): Ellipse {
  const column = (u: number, v: number, w: number, one: number) => {
    const at = (k: number) => m[k]! * u + m[4 + k]! * v + m[8 + k]! * w + m[12 + k]! * one
    return [((at(0) + at(3)) * FRAME.width) / 2, ((at(3) - at(1)) * FRAME.height) / 2, at(3)] as const
  }
  const [a, b, c] = [column(1, 0, 0, 0), column(0, 1, 0, 0), column(x, y, z, 1)]
  const dual = (i: number, j: number) => r * r * (a[i]! * a[j]! + b[i]! * b[j]!) - c[i]! * c[j]!
  const scale = -1 / dual(2, 2)
  const [cx, cy] = [-dual(0, 2) * scale, -dual(1, 2) * scale]
  const [xx, yy, xy] = [dual(0, 0) * scale + cx * cx, dual(1, 1) * scale + cy * cy, dual(0, 1) * scale + cx * cy]
  const [mean, spread] = [(xx + yy) / 2, Math.hypot((xx - yy) / 2, xy)]
  return {
    cx,
    cy,
    rx: Math.sqrt(mean + spread),
    ry: Math.sqrt(Math.max(mean - spread, 0)),
    turn: (Math.atan2(2 * xy, xx - yy) * 90) / Math.PI,
  }
}

const trim = (e: Ellipse): Ellipse => ({ cx: round(e.cx), cy: round(e.cy), rx: round(e.rx), ry: round(e.ry), turn: round(e.turn) })

/** Strokes between points of a body, as one path. */
const path = (m: Mat4, strokes: (readonly [number, number, number?])[][]) =>
  strokes
    .map((points) =>
      points
        .map(([x, y, z = 0], i) => {
          const [a, b] = land(m, x, y, z)
          return `${i ? 'L' : 'M'}${round(a)} ${round(b)}`
        })
        .join(''),
    )
    .join('')

const polar = (r: number, a: number, z = 0) => [Math.cos(a) * r, Math.sin(a) * r, z] as const
const turns = (n: number) => Array.from({ length: n }, (_, i) => (i / n) * TAU)

/** The braced lattice of the second plate, cut to its hexagon. */
function lattice(radius: number) {
  const [spacing, apothem] = [0.18, 0.81]
  const normals = [0, 1, 2].map((i) => (i * TAU) / 6)
  const strokes: [number, number][][] = []
  for (const a of normals)
    for (let k = -4; k <= 4; k++) {
      const [nx, ny] = [Math.cos(a), Math.sin(a)]
      let [from, to] = [-2, 2]
      for (const b of normals) {
        if (b === a) continue
        // Along the line p = n·k·s + t·s⊥, keep |p · nb| within the hexagon.
        const base = (nx * Math.cos(b) + ny * Math.sin(b)) * k * spacing
        const rate = -ny * Math.cos(b) + nx * Math.sin(b)
        const ends = [(-apothem - base) / rate, (apothem - base) / rate].sort((p, q) => p - q)
        from = Math.max(from, ends[0]!)
        to = Math.min(to, ends[1]!)
      }
      if (to > from) strokes.push([from, to].map((t) => [(nx * k * spacing - ny * t) * radius, (ny * k * spacing + nx * t) * radius] as [number, number]))
    }
  const corners = [0, 1, 2, 3, 4, 5, 6].map((i) => polar((apothem / Math.cos(TAU / 12)) * radius, (i * TAU) / 6 + TAU / 12))
  return [...strokes, corners]
}

/** The traces of the third plate, stepping from ring to ring. */
const traces = (radius: number) =>
  turns(30).map((_, id) => {
    const a = ((id + 0.5) / 30 - 1 / 72) * TAU
    const side = (((id * 7) % 3) - 1) * 0.055
    return [polar(0.635 * radius, a), polar(0.74 * radius, a), polar(0.815 * radius, a + side), polar(0.882 * radius, a + side)]
  })

function draw() {
  const machine = multiply(viewProjection(FRAME.width / FRAME.height), attitude())
  const at = (z: number) => multiply(machine, translation(0, 0, z))
  const swung = multiply(machine, rotation('x', REST.outer))
  const turned = multiply(swung, rotation('y', REST.inner))
  const spun = multiply(turned, rotation('x', REST.cage))
  const plates = PLATES.map((p) => ({ ...p, m: at(p.z) }))
  const [thought, structure, system, resolved] = plates as [(typeof plates)[0], (typeof plates)[0], (typeof plates)[0], (typeof plates)[0]]
  const { vertices, edges } = geodesic(CAGE)
  const rings = (m: Mat4, radii: number[], z = 0) => radii.map((r) => trim(circle(m, r, z)))

  return {
    /** Centre lines: the machine's axis, and the main ring's two diameters. */
    axes: path(machine, [
      [[0, 0, -2], [0, 0, 2]],
      [[-1.5, 0], [1.5, 0]],
      [[0, -1.4], [0, 1.4]],
    ]),
    /** Behind the main ring: the rails and the two wide plates. */
    back: {
      rings: [thought, structure].flatMap((p) => rings(p.m, [p.bezel, p.radius])),
      lines: path(machine, RAILS.angles.map((a) => [polar(RAILS.radius, a, RAILS.back), polar(RAILS.radius, a)])),
      // Open arcs: the first, loose idea of the thing.
      arcs: [0, 1, 2, 3, 4].map((k) => trim(circle(thought.m, (0.2 + 0.1 * k) * thought.radius, 0, 0.27 * Math.sin(k * 2.4 + 0.3) * thought.radius, 0.27 * Math.cos(k * 1.7) * thought.radius))),
      lattice: path(structure.m, lattice(structure.radius)),
    },
    /** The main ring, its graduations, the gear around it and the pinions. */
    main: {
      rings: [...rings(machine, [LIMB.outer, LIMB.inner], LIMB.depth / 2), ...rings(machine, [LIMB.outer], -LIMB.depth / 2)],
      groove: trim(circle(machine, 0.9115, LIMB.depth / 2)),
      marks: path(machine, turns(72).map((a, i) => [polar(i % 2 ? 0.948 : 0.934, a, LIMB.depth / 2), polar(0.978, a, LIMB.depth / 2)])),
      gear: { teeth: GEAR.teeth, at: trim(circle(machine, GEAR.pitch, GEAR.depth / 2)), root: trim(circle(machine, GEAR.pitch - GEAR.tooth / 2, GEAR.depth / 2)) },
      pinions: PINION_AT.map((a) => {
        const m = chain(machine, translation(Math.cos(a) * PINION_REACH, Math.sin(a) * PINION_REACH, PINION.depth / 2))
        return { teeth: PINION.teeth, at: trim(circle(m, PINION.pitch)), root: trim(circle(m, PINION.pitch - PINION.tooth / 2)), hub: trim(circle(m, PINION.bore)) }
      }),
    },
    /** The gimbal, the cage and the core. */
    heart: {
      outer: rings(swung, [GIMBAL_OUTER.outer, GIMBAL_OUTER.inner], GIMBAL_OUTER.depth / 2),
      inner: rings(turned, [GIMBAL_INNER.outer, GIMBAL_INNER.inner], GIMBAL_INNER.depth / 2),
      shafts:
        path(swung, [1, -1].map((s) => [[s * GIMBAL_OUTER.outer, 0], [s * LIMB.inner, 0]])) +
        path(turned, [1, -1].map((s) => [[0, s * GIMBAL_INNER.outer], [0, s * GIMBAL_OUTER.inner]])),
      cage: path(spun, edges.map(([i, j]) => [vertices[i]!, vertices[j]!])),
      core: trim(circle(machine, CORE)),
    },
    /** In front: the struts, the open plate and the lens the work leaves through. */
    front: {
      rings: [...rings(system.m, [system.bezel, system.radius, system.hole]), ...rings(resolved.m, [resolved.bezel, resolved.radius])],
      lines: path(machine, RAILS.angles.map((a) => [polar(STRUTS.from.r, a, STRUTS.from.z), polar(STRUTS.to.r, a, STRUTS.to.z)])),
      traces: path(system.m, traces(system.radius)),
      rosette: turns(12).map((a) => trim(circle(resolved.m, 0.29 * resolved.radius, 0, Math.cos(a) * 0.5 * resolved.radius, Math.sin(a) * 0.5 * resolved.radius))),
      marks: path(resolved.m, turns(36).map((a) => [polar(0.86 * resolved.radius, a), polar(0.93 * resolved.radius, a)])),
    },
  }
}

export const BLUEPRINT = draw()
