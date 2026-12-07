/*
 * The mechanism's parts as triangle meshes, machined from a few shapes: chamfered rings, gears,
 * rods and blocks. Every vertex carries two extra numbers: when the part's light reaches it while
 * the machine is being built (0 to 1), and the material it is made of (shaders.ts).
 */

import {
  CAGE,
  CORE,
  GEAR,
  GIMBAL_INNER,
  GIMBAL_OUTER,
  LIMB,
  PINION,
  PINION_AT,
  PINION_REACH,
  PLATE_DEPTH,
  RAILS,
  STRUTS,
  TAU,
  type Plate,
  type Ring,
} from './mechanism'

/** `light` is a luminous inlay; `rail` is steel that carries pulses of light
 *  along the axis; `wire` is steel too fine to mirror anything sharply. */
export const MATERIAL = { titanium: 0, dark: 1, brass: 2, steel: 3, dial: 4, light: 5, rail: 6, wire: 7 } as const

type V3 = [number, number, number]

/** x, y, z · nx, ny, nz · order, material */
export const STRIDE = 8

export interface Mesh {
  vertices: Float32Array
  indices: Uint16Array
}

class Builder {
  private v: number[] = []
  private i: number[] = []
  private count = 0

  vertex(p: V3, n: V3, order: number, material: number) {
    this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], order, material)
    return this.count++
  }

  quad(a: number, b: number, c: number, d: number) {
    this.i.push(a, b, c, a, c, d)
  }

  triangle(a: number, b: number, c: number) {
    this.i.push(a, b, c)
  }

  mesh(): Mesh {
    return { vertices: new Float32Array(this.v), indices: new Uint16Array(this.i) }
  }
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

/** A ring's light starts at its top and runs both ways round, to meet at the bottom. */
const around = (angle: number, from = Math.PI / 2) => Math.abs(Math.atan2(Math.sin(angle - from), Math.cos(angle - from))) / Math.PI

/** A ring turned about z from a chamfered rectangle, so its edges catch the light. */
function ring(b: Builder, { inner, outer, depth }: Ring, segments: number, material: number, face = material, chamfer = 0.009, z = 0) {
  const h = depth / 2
  const c = Math.min(chamfer, h * 0.6, (outer - inner) * 0.3)
  // The profile, counter-clockwise in (r, z), one flat face per side.
  const points: [number, number][] = [
    [outer, -h + c],
    [outer, h - c],
    [outer - c, h],
    [inner + c, h],
    [inner, h - c],
    [inner, -h + c],
    [inner + c, -h],
    [outer - c, -h],
  ]
  points.forEach(([r0, z0], k) => {
    const [r1, z1] = points[(k + 1) % points.length]!
    const nr = z1 - z0
    const nz = r0 - r1
    const l = Math.hypot(nr, nz)
    const made = k === 2 || k === 6 ? face : material
    let previous: [number, number] | null = null
    for (let s = 0; s <= segments; s++) {
      const a = (s / segments) * TAU + Math.PI / 2
      const [x, y] = [Math.cos(a), Math.sin(a)]
      const n: V3 = [(x * nr) / l, (y * nr) / l, nz / l]
      const t = around(a)
      const p = b.vertex([x * r0, y * r0, z0 + z], n, t, made)
      const q = b.vertex([x * r1, y * r1, z1 + z], n, t, made)
      if (previous) b.quad(previous[0], p, q, previous[1])
      previous = [p, q]
    }
  })
}

/** A hairline of light let into both faces of a ring. */
const inlay = (b: Builder, r: number, depth: number, segments: number) =>
  ring(b, { inner: r - 0.0022, outer: r + 0.0022, depth: depth + 0.0024 }, segments, MATERIAL.light, MATERIAL.light, 0.0004)

/** A rod (or, with few sides, a bar) between two points, with flat caps. */
function rod(b: Builder, from: V3, to: V3, radius: number, sides: number, material: number, order: (along: number) => number, end = radius) {
  const axis = unit(sub(to, from))
  const u = unit(cross(Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], axis))
  const v = cross(axis, u)
  const at = (p: V3, a: number, r: number): V3 => {
    const [c, s] = [Math.cos(a) * r, Math.sin(a) * r]
    return [p[0] + u[0] * c + v[0] * s, p[1] + u[1] * c + v[1] * s, p[2] + u[2] * c + v[2] * s]
  }
  let previous: [number, number] | null = null
  for (let s = 0; s <= sides; s++) {
    const a = (s / sides) * TAU
    const n = at([0, 0, 0], a, 1)
    const p = b.vertex(at(from, a, radius), n, order(0), material)
    const q = b.vertex(at(to, a, end), n, order(1), material)
    if (previous) b.quad(previous[0], p, q, previous[1])
    previous = [p, q]
  }
  for (const [centre, n, r, t] of [
    [from, [-axis[0], -axis[1], -axis[2]] as V3, radius, order(0)],
    [to, axis, end, order(1)],
  ] as const) {
    const c = b.vertex(centre, n, t, material)
    let last = -1
    for (let s = 0; s <= sides; s++) {
      const k = b.vertex(at(centre, (s / sides) * TAU, r), n, t, material)
      if (last >= 0) b.triangle(c, last, k)
      last = k
    }
  }
}

/** A box with its own axes: `out` is the radial direction, `z` the machine's axis. */
function block(b: Builder, centre: V3, angle: number, size: V3, material: number, order: number) {
  const o: V3 = [Math.cos(angle), Math.sin(angle), 0]
  const s: V3 = [-Math.sin(angle), Math.cos(angle), 0]
  const axes: [V3, V3, V3] = [o, s, [0, 0, 1]]
  const half = size.map((x) => x / 2) as V3
  for (let k = 0; k < 3; k++)
    for (const sign of [1, -1]) {
      const n = axes[k]!.map((x) => x * sign) as V3
      const [p, q] = [axes[(k + 1) % 3]!, axes[(k + 2) % 3]!]
      const [hp, hq] = [half[(k + 1) % 3]!, half[(k + 2) % 3]!]
      const corners = [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ].map(([i, j]) =>
        b.vertex(
          [0, 1, 2].map((d) => centre[d]! + n[d]! * half[k]! + p[d]! * hp * i! + q[d]! * hq * j!) as V3,
          n,
          order,
          material,
        ),
      )
      b.quad(corners[0]!, corners[1]!, corners[2]!, corners[3]!)
    }
}

/** A spur gear with trapezoidal teeth, around a bore. */
function gear(b: Builder, { teeth, pitch, tooth, depth }: { teeth: number; pitch: number; tooth: number; depth: number }, bore: number, material: number) {
  const tip = pitch + tooth / 2
  const root = pitch - tooth / 2
  const step = TAU / teeth
  // Each tooth: up the flank, across the tip, down the flank, along the root.
  const outline: { a: number; r: number }[] = []
  for (let k = 0; k < teeth; k++) {
    const c = k * step
    outline.push({ a: c - step * 0.29, r: root }, { a: c - step * 0.16, r: tip }, { a: c + step * 0.16, r: tip }, { a: c + step * 0.29, r: root })
  }
  const h = depth / 2
  const point = (a: number, r: number, z: number): V3 => [Math.cos(a) * r, Math.sin(a) * r, z]
  const n = outline.length
  for (let k = 0; k < n; k++) {
    const p = outline[k]!
    const q = { ...outline[(k + 1) % n]! }
    if (k === n - 1) q.a += TAU
    const [t0, t1] = [around(p.a), around(q.a)]
    // The tooth's wall.
    const wall = unit(cross(sub(point(q.a, q.r, 0), point(p.a, p.r, 0)), [0, 0, 1]))
    const w = [
      b.vertex(point(p.a, p.r, -h), wall, t0, material),
      b.vertex(point(q.a, q.r, -h), wall, t1, material),
      b.vertex(point(q.a, q.r, h), wall, t1, material),
      b.vertex(point(p.a, p.r, h), wall, t0, material),
    ]
    b.quad(w[0]!, w[1]!, w[2]!, w[3]!)
    // Front and back faces, down to the bore, and the bore's wall.
    for (const s of [1, -1]) {
      const f = [
        b.vertex(point(p.a, bore, h * s), [0, 0, s], t0, material),
        b.vertex(point(p.a, p.r, h * s), [0, 0, s], t0, material),
        b.vertex(point(q.a, q.r, h * s), [0, 0, s], t1, material),
        b.vertex(point(q.a, bore, h * s), [0, 0, s], t1, material),
      ]
      b.quad(f[0]!, f[1]!, f[2]!, f[3]!)
    }
    const i = [
      b.vertex(point(p.a, bore, -h), [-Math.cos(p.a), -Math.sin(p.a), 0], t0, material),
      b.vertex(point(p.a, bore, h), [-Math.cos(p.a), -Math.sin(p.a), 0], t0, material),
      b.vertex(point(q.a, bore, h), [-Math.cos(q.a), -Math.sin(q.a), 0], t1, material),
      b.vertex(point(q.a, bore, -h), [-Math.cos(q.a), -Math.sin(q.a), 0], t1, material),
    ]
    b.quad(i[0]!, i[1]!, i[2]!, i[3]!)
  }
}

/** The icosahedron's vertices and faces, on a sphere of radius r. */
export function icosahedron(r: number) {
  const g = (1 + Math.sqrt(5)) / 2
  const raw: V3[] = [
    [-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0],
    [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g],
    [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1],
  ]
  const faces: V3[] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ]
  return { vertices: raw.map((p) => unit(p).map((x) => x * r) as V3), faces }
}

/** A geodesic frame: every edge of the icosahedron split once, pushed out to the sphere. */
export function geodesic(r: number) {
  const base = icosahedron(r)
  const vertices = [...base.vertices]
  const middles = new Map<string, number>()
  const middle = (a: number, b: number) => {
    const key = a < b ? `${a}-${b}` : `${b}-${a}`
    const known = middles.get(key)
    if (known !== undefined) return known
    const [p, q] = [vertices[a]!, vertices[b]!]
    vertices.push(unit([p[0] + q[0], p[1] + q[1], p[2] + q[2]]).map((x) => x * r) as V3)
    middles.set(key, vertices.length - 1)
    return vertices.length - 1
  }
  const edges = new Map<string, [number, number]>()
  const edge = (a: number, b: number) => edges.set(a < b ? `${a}-${b}` : `${b}-${a}`, [a, b])
  for (const [a, b, c] of base.faces) {
    const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)]
    for (const [p, q] of [[a, ab], [ab, b], [b, bc], [bc, c], [c, ca], [ca, a], [ab, bc], [bc, ca], [ca, ab]] as const) edge(p, q)
  }
  return { vertices, edges: [...edges.values()] }
}

// ---------------------------------------------------------------- the machine's bodies

const { titanium, dark, brass, steel, dial, rail, wire } = MATERIAL

/** When the light running round the main ring has reached a rail's clamp. */
const reached = (a: number) => around(a) + 0.03

/** The rails and struts. A body of their own, so they can lengthen when the plates draw apart. */
export function arms(): Mesh {
  const b = new Builder()
  for (const a of RAILS.angles) {
    const at = (r: number, z: number): V3 => [Math.cos(a) * r, Math.sin(a) * r, z]
    const grow = (k: number) => reached(a) + (0.98 - reached(a)) * k
    rod(b, at(RAILS.radius, 0), at(RAILS.radius, RAILS.back), RAILS.rod, 10, rail, grow)
    rod(b, at(RAILS.radius, RAILS.back + 0.004), at(RAILS.radius, RAILS.back - 0.03), RAILS.rod * 1.7, 14, brass, () => 0.98, RAILS.rod * 1.2)
    rod(b, at(STRUTS.from.r, STRUTS.from.z), at(STRUTS.to.r, STRUTS.to.z), STRUTS.rod, 10, rail, grow)
    rod(b, at(STRUTS.to.r + 0.0015, STRUTS.to.z - 0.004), at(STRUTS.to.r - 0.011, STRUTS.to.z + 0.03), STRUTS.rod * 1.8, 14, brass, () => 0.98, STRUTS.rod * 1.2)
  }
  return b.mesh()
}

/** The main ring with everything fixed to it: the rails' clamps, the pinions' brackets and the gimbal's bearings. */
export function frame(detail: number): Mesh {
  const b = new Builder()
  ring(b, LIMB, Math.round(200 * detail), titanium, dial, 0.011)
  for (const a of RAILS.angles) {
    const at = (r: number, z: number): V3 => [Math.cos(a) * r, Math.sin(a) * r, z]
    const start = reached(a)
    // A clamp, a collar behind it and a joint in front.
    rod(b, at(STRUTS.from.r, 0), at(STRUTS.from.r, STRUTS.from.z), RAILS.rod, 10, steel, () => start)
    block(b, at(0.874, 0), a, [0.05, 0.085, 0.118], dark, start)
    rod(b, at(RAILS.radius, -0.058), at(RAILS.radius, -0.1), RAILS.rod * 2.2, 16, brass, () => start)
    rod(b, at(STRUTS.from.r, 0.05), at(STRUTS.from.r - 0.012, 0.085), RAILS.rod * 2.3, 16, brass, () => start, RAILS.rod * 1.5)
  }
  // The pinions' brackets reach out from behind the ring, each with its axle.
  for (const a of PINION_AT) {
    const reach = PINION_REACH
    block(b, [Math.cos(a) * 1.08, Math.sin(a) * 1.08, -0.068], a, [0.34, 0.07, 0.016], dark, 0.7)
    const [x, y] = [Math.cos(a) * reach, Math.sin(a) * reach]
    rod(b, [x, y, -0.076], [x, y, -0.06], 0.052, 24, dark, () => 0.74)
    rod(b, [x, y, -0.07], [x, y, 0.05], 0.018, 14, brass, (k) => 0.74 + k * 0.1)
  }
  // Bearings for the gimbal, on the ring's inner wall.
  for (const s of [1, -1]) {
    rod(b, [s * 0.905, 0, 0], [s * 0.862, 0, 0], 0.036, 24, dark, () => 0.5)
    rod(b, [s * 0.87, 0, 0], [s * 0.846, 0, 0], 0.026, 20, brass, () => 0.52)
  }
  return b.mesh()
}

/** The index gear, with a bead of steel around its inner edge. */
export function indexGear(): Mesh {
  const b = new Builder()
  gear(b, GEAR, GEAR.inner + 0.014, titanium)
  ring(b, { inner: GEAR.inner, outer: GEAR.inner + 0.016, depth: GEAR.depth + 0.014 }, 160, steel, steel, 0.004)
  inlay(b, 1.0475, GEAR.depth, 160)
  return b.mesh()
}

export function pinion(): Mesh {
  const b = new Builder()
  gear(b, PINION, PINION.bore, titanium)
  ring(b, { inner: PINION.bore - 0.026, outer: PINION.bore + 0.012, depth: PINION.depth + 0.024 }, 40, brass, brass, 0.005)
  inlay(b, 0.112, PINION.depth, 56)
  return b.mesh()
}

/** The gimbal's outer ring, with its trunnions into the main ring and the bearings of the inner one. */
export function gimbalOuter(detail: number): Mesh {
  const b = new Builder()
  ring(b, GIMBAL_OUTER, Math.round(150 * detail), steel, steel, 0.008)
  inlay(b, 0.705, GIMBAL_OUTER.depth, Math.round(150 * detail))
  for (const s of [1, -1]) {
    rod(b, [s * 0.72, 0, 0], [s * 0.87, 0, 0], 0.013, 16, brass, () => 0.5)
    rod(b, [s * 0.726, 0, 0], [s * 0.752, 0, 0], 0.03, 20, dark, () => 0.5)
    rod(b, [0, s * 0.69, 0], [0, s * 0.65, 0], 0.028, 20, dark, () => (s > 0 ? 0.02 : 0.98))
  }
  return b.mesh()
}

export function gimbalInner(detail: number): Mesh {
  const b = new Builder()
  ring(b, GIMBAL_INNER, Math.round(140 * detail), brass, brass, 0.007)
  for (const s of [1, -1]) {
    rod(b, [0, s * 0.6, 0], [0, s * 0.672, 0], 0.011, 14, steel, () => (s > 0 ? 0.02 : 0.98))
    rod(b, [s * 0.574, 0, 0], [s * 0.54, 0, 0], 0.024, 18, dark, () => 0.5)
  }
  return b.mesh()
}

/** The core's cage: a geodesic frame on a spindle. */
export function cage(detail: number): Mesh {
  const b = new Builder()
  const { vertices, edges } = geodesic(CAGE)
  const order = (p: V3) => 0.5 + (p[0] / CAGE) * 0.5
  const sides = detail < 1 ? 4 : 5
  for (const [i, j] of edges) {
    const [p, q] = [vertices[i]!, vertices[j]!]
    rod(b, p, q, 0.0048, sides, wire, (k) => order(p) + (order(q) - order(p)) * k)
  }
  // A joint at every node.
  for (const p of vertices) {
    const n = unit(p)
    const lift = (k: number): V3 => [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k]
    rod(b, lift(-0.007), lift(0.009), 0.012, 8, brass, () => order(p), 0.008)
  }
  for (const s of [1, -1]) rod(b, [s * (CAGE - 0.012), 0, 0], [s * 0.56, 0, 0], 0.009, 14, brass, () => (s > 0 ? 1 : 0))
  return b.mesh()
}

/** A plate's bezel, with the three lugs that clamp it to its rails or struts. */
export function bezel({ radius, bezel: outer, arm }: Plate, detail: number): Mesh {
  const b = new Builder()
  const segments = Math.round((60 + 90 * outer) * detail)
  ring(b, { inner: radius - 0.004, outer, depth: PLATE_DEPTH }, segments, steel, titanium, 0.006)
  inlay(b, radius + 0.011, PLATE_DEPTH, segments)
  for (const a of RAILS.angles) {
    const t = around(a)
    const at = (r: number, z: number): V3 => [Math.cos(a) * r, Math.sin(a) * r, z]
    block(b, at((outer + arm) / 2 - 0.004, 0), a, [arm - outer + 0.016, 0.046, 0.02], dark, t)
    rod(b, at(arm, -0.03), at(arm, 0.03), 0.0235, 18, dark, () => t)
    rod(b, at(arm, 0.027), at(arm, 0.038), 0.0185, 18, brass, () => t)
  }
  return b.mesh()
}

/** The glass inside a bezel: a flat annulus, or a disc where there is no hole. */
export function glass({ radius, hole }: Plate, detail: number): Mesh {
  const b = new Builder()
  const segments = Math.round(96 * detail)
  let previous: [number, number] | null = null
  for (let s = 0; s <= segments; s++) {
    const a = (s / segments) * TAU
    const [x, y] = [Math.cos(a), Math.sin(a)]
    const p = b.vertex([x * hole, y * hole, 0], [0, 0, 1], 0, 0)
    const q = b.vertex([x * radius, y * radius, 0], [0, 0, 1], 0, 0)
    if (previous) b.quad(previous[0], previous[1], q, p)
    previous = [p, q]
  }
  return b.mesh()
}

/** The core: a solid icosahedron, lit from within (its facets come from the shader). */
export function core(): Mesh {
  const b = new Builder()
  const { vertices, faces } = icosahedron(CORE)
  for (const f of faces) {
    const [p, q, r] = f.map((i) => vertices[i]!) as [V3, V3, V3]
    const n = unit(cross(sub(q, p), sub(r, p)))
    b.triangle(b.vertex(p, n, 0, 0), b.vertex(q, n, 0, 0), b.vertex(r, n, 0, 0))
  }
  return b.mesh()
}
