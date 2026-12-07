/*
 * The mechanism at the top of /projects: its dimensions, its resting pose and the view of it.
 *
 * One machine, drawn twice from these numbers, so the two line up on screen: the blueprint
 * (Blueprint.tsx, an SVG from the server) and the machine itself (engine.ts, WebGL), which is
 * built over that blueprint.
 *
 * Lengths are in radii of the main ring. The machine's axis is z: thought enters at −z, the
 * gimbal and its core sit at 0, and what has been resolved leaves at +z.
 */

export const TAU = Math.PI * 2
const deg = (d: number) => (d * Math.PI) / 180

export interface Ring {
  inner: number
  outer: number
  depth: number
}

/** The main ring: it carries the rails, the gimbal and the gear train. */
export const LIMB: Ring = { inner: 0.885, outer: 1, depth: 0.1 }

/** The index gear around the main ring, and the two pinions it drives (same tooth pitch). */
export const GEAR = { teeth: 120, inner: 1.024, pitch: 1.08, tooth: 0.034, depth: 0.058 }
export const PINION = { teeth: 18, bore: 0.05, pitch: (GEAR.pitch * 18) / GEAR.teeth, tooth: 0.034, depth: 0.05 }
/** Where the pinions sit around the gear, each on the bracket of a rail. */
export const PINION_AT = [deg(210), deg(330)]
export const PINION_REACH = GEAR.pitch + PINION.pitch

/** Behind the main ring, three straight rails. In front, three struts that converge on the last lens. */
export const RAILS = { angles: [deg(90), deg(210), deg(330)], radius: 0.852, rod: 0.0115, back: -1.2 }
export const STRUTS = { from: { r: 0.852, z: 0.05 }, to: { r: 0.392, z: 1.27 }, rod: 0.0105 }
const strutAt = (z: number) => STRUTS.from.r + ((STRUTS.to.r - STRUTS.from.r) * (z - STRUTS.from.z)) / (STRUTS.to.z - STRUTS.from.z)

/**
 * The glass plates, from the first loose sketch to exact geometry: two wide ones that gather, one
 * open in the middle, and the small lens the work leaves through. `arm` is the rail or strut that
 * holds the plate, at its own radius.
 */
export const PLATES = [
  { z: -1.1, radius: 0.772, bezel: 0.806, hole: 0, arm: RAILS.radius },
  { z: -0.79, radius: 0.772, bezel: 0.806, hole: 0, arm: RAILS.radius },
  { z: 0.76, radius: 0.514, bezel: 0.544, hole: 0.3, arm: strutAt(0.76) },
  { z: 1.2, radius: 0.35, bezel: 0.378, hole: 0, arm: strutAt(1.2) },
] as const
export type Plate = (typeof PLATES)[number]
export const PLATE_DEPTH = 0.03

/** The gimbal: the outer ring turns about x, the inner one about y, the cage spins about x. */
export const GIMBAL_OUTER: Ring = { inner: 0.68, outer: 0.73, depth: 0.052 }
export const GIMBAL_INNER: Ring = { inner: 0.566, outer: 0.606, depth: 0.044 }
export const CAGE = 0.4
export const CORE = 0.165

/** How the gimbal stands before it starts to move, and the machine's attitude in the frame. */
export const REST = { outer: deg(38), inner: deg(-50), cage: deg(18) }
export const ATTITUDE = { yaw: deg(37), pitch: deg(-13), roll: deg(-7) }

/** The drawing's frame. Both drawings scale it to fit and centre it (SVG's `xMidYMid meet`). */
export const FRAME = { width: 1180, height: 1000 }
export const CAMERA = { fov: deg(25), distance: 6.7, x: -0.03, y: 0.0 }

/** Turns a pinion so its gaps meet the gear's teeth, for the gear at `gear` and the pinion at `at`. */
export const pinionAngle = (gear: number, at: number) =>
  at + Math.PI - (GEAR.teeth / PINION.teeth) * (gear - at) - Math.PI / PINION.teeth

// ---------------------------------------------------------------- matrices (column-major)

export type Mat4 = number[]

export function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Array<number>(16)
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      out[c * 4 + r] = a[r]! * b[c * 4]! + a[4 + r]! * b[c * 4 + 1]! + a[8 + r]! * b[c * 4 + 2]! + a[12 + r]! * b[c * 4 + 3]!
  return out
}

export const translation = (x: number, y: number, z: number): Mat4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]

/** Lengthens along the machine's axis. */
export const stretch = (z: number): Mat4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]

export function rotation(axis: 'x' | 'y' | 'z', angle: number): Mat4 {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  if (axis === 'x') return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]
  if (axis === 'y') return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
}

export const chain = (...m: Mat4[]): Mat4 => m.reduce(multiply)

/** The camera for a viewport of this aspect: the frame always fits, and is never enlarged past it. */
export function viewProjection(aspect: number): Mat4 {
  const zoom = Math.min(1, aspect / (FRAME.width / FRAME.height))
  const f = zoom / Math.tan(CAMERA.fov / 2)
  const near = 1
  const far = 16
  const projection: Mat4 = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]
  return multiply(projection, translation(-CAMERA.x, -CAMERA.y, -CAMERA.distance))
}

/** The machine's frame in the world, tilted by small offsets (pointer, drift). */
export const attitude = (yaw = 0, pitch = 0, roll = 0): Mat4 =>
  chain(rotation('y', ATTITUDE.yaw + yaw), rotation('x', ATTITUDE.pitch + pitch), rotation('z', ATTITUDE.roll + roll))
