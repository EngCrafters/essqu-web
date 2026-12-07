/*
 * The mechanism, drawn with WebGL 2 and nothing else: a dozen small meshes, one studio of light
 * written in the shaders, no textures and no library.
 *
 * Everything is a function of the time since the machine began to build itself:
 *   0 – 1 s      the core lights, the centre lines extend
 *   0.3 – 3 s    light runs along the blueprint's lines and leaves metal behind it
 *   1.5 – 4 s    the glass plates slide into place, turn true and are engraved
 *   3 – 5 s      a pulse leaves the core and travels through every part; the flow begins
 *   from then    the gimbal searches, the gear steps tooth by tooth, and every 17 seconds
 *                everything lines up and the core answers with another pulse
 */

import * as geometry from './geometry'
import {
  attitude,
  CAMERA,
  chain,
  GEAR,
  multiply,
  PINION_AT,
  PINION_REACH,
  pinionAngle,
  PLATES,
  REST,
  rotation,
  stretch,
  TAU,
  translation,
  viewProjection,
  type Mat4,
} from './mechanism'
import * as shaders from './shaders'

export interface Engine {
  resize(width: number, height: number, ratio: number): void
  /** The pointer over the stage, −1 to 1 from its centre. */
  point(x: number, y: number, inside: boolean): void
  /** Draws the machine `time` seconds into its life, `step` seconds after the last frame. */
  draw(time: number, step: number): void
  dispose(): void
}

/** By now, in seconds, the machine is whole and in its calm, continuous motion. */
export const BUILT = 5.6
/** The moment a still picture shows: the gimbal open, the flow in full stream. */
export const STILL = 9.5

const clamp = (x: number) => Math.min(1, Math.max(0, x))
/** The site's two easings (styles/tokens.css), as functions: things arriving, things moving. */
const arrive = (x: number) => 1 - (1 - clamp(x)) ** 5
const move = (x: number) => {
  const k = clamp(x)
  return k < 0.5 ? 8 * k ** 4 : 1 - (2 - 2 * k) ** 4 / 2
}
const stage = (t: number, from: number, length: number) => arrive((t - from) / length)

/** Each plate's entrance: from the main ring outwards. */
const PLATE_FROM = [1.95, 1.55, 1.7, 2.1]
const PLATE_TURN = [1.1, -0.85, 0.85, -1.1]

/** The gimbal starts from its rest pose and searches on two slow, unequal swings. */
const SWING = {
  outer: { reach: (62 * Math.PI) / 180, speed: 0.42 },
  inner: { reach: (74 * Math.PI) / 180, speed: 0.33 },
}
const PHASE = { outer: Math.asin(REST.outer / SWING.outer.reach), inner: Math.asin(REST.inner / SWING.inner.reach) }

const CYCLE = { first: 6, length: 17, gather: 2.6, hold: 1.3, release: 3.4 }

/** How far into lining up the machine is, and the time since the core answered (or −1). */
function cycle(t: number): { order: number; since: number } {
  if (t < CYCLE.first) return { order: 0, since: -1 }
  const u = (t - CYCLE.first) % CYCLE.length
  const { gather, hold, release } = CYCLE
  const order = u < gather ? move(u / gather) : u < gather + hold ? 1 : 1 - move((u - gather - hold) / release)
  return { order, since: u - gather }
}

interface Program {
  handle: WebGLProgram
  /** Its uniforms. One the shader doesn't use has no place here, and WebGL ignores it. */
  at: Record<string, WebGLUniformLocation>
}

interface Body {
  vao: WebGLVertexArrayObject
  count: number
}

export async function createEngine(canvas: HTMLCanvasElement, quality: 'high' | 'low'): Promise<Engine | null> {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    depth: true,
    stencil: false,
    powerPreference: 'low-power',
    // Without a real GPU the blueprint is the better picture.
    failIfMajorPerformanceCaveat: true,
  })
  if (!gl) return null

  const program = (vertex: string, fragment: string): Program => {
    const handle = gl.createProgram()
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(handle, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(handle)
    return { handle, at: {} }
  }
  const programs = {
    metal: program(shaders.METAL_VERTEX, shaders.metalFragment(quality === 'high' ? 3 : 1)),
    glass: program(shaders.GLASS_VERTEX, shaders.GLASS_FRAGMENT),
    core: program(shaders.CORE_VERTEX, shaders.CORE_FRAGMENT),
    glow: program(shaders.GLOW_VERTEX, shaders.GLOW_FRAGMENT),
    flow: program(shaders.FLOW_VERTEX, shaders.FLOW_FRAGMENT),
    axes: program(shaders.AXES_VERTEX, shaders.AXES_FRAGMENT),
  }

  const upload = (mesh: geometry.Mesh): Body => {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW)
    const stride = geometry.STRIDE * 4
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12)
    gl.enableVertexAttribArray(2)
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 24)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW)
    return { vao, count: mesh.indices.length }
  }
  /** Quads whose corners come from the vertex shader; each attribute advances once per quad. */
  const instances = (data: Float32Array, sizes: number[]): Body => {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    const width = sizes.reduce((a, b) => a + b, 0)
    let offset = 0
    sizes.forEach((size, i) => {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, width * 4, offset * 4)
      gl.vertexAttribDivisor(i, 1)
      offset += size
    })
    return { vao, count: data.length / width }
  }

  const detail = quality === 'high' ? 1 : 0.62
  const body = {
    frame: upload(geometry.frame(detail)),
    arms: upload(geometry.arms()),
    gear: upload(geometry.indexGear()),
    pinion: upload(geometry.pinion()),
    outer: upload(geometry.gimbalOuter(detail)),
    inner: upload(geometry.gimbalInner(detail)),
    cage: upload(geometry.cage(detail)),
    bezels: PLATES.map((p) => upload(geometry.bezel(p, detail))),
    core: upload(geometry.core()),
    glass: PLATES.map((p) => upload(geometry.glass(p, detail))),
    flow: instances(flowSeeds(quality === 'high' ? 888 : 407), [4, 2]),
    axes: instances(new Float32Array([0, 0, -2, 0, 0, 2, -1.5, 0, 0, 1.5, 0, 0, 0, -1.4, 0, 0, 1.4, 0]), [3, 3]),
    none: gl.createVertexArray(),
  }
  gl.bindVertexArray(null)

  // The driver compiles on threads of its own where it can. Asking for the result any sooner would
  // stop the page until it is done.
  const parallel = gl.getExtension('KHR_parallel_shader_compile')
  const all = Object.values(programs)
  while (parallel && !all.every((p) => gl.getProgramParameter(p.handle, parallel.COMPLETION_STATUS_KHR)))
    await new Promise((resolve) => setTimeout(resolve, 24))
  for (const p of all) {
    if (!gl.getProgramParameter(p.handle, gl.LINK_STATUS)) {
      const log = (gl.getAttachedShaders(p.handle) ?? []).map((s) => gl.getShaderInfoLog(s)).join('\n')
      if (!gl.isContextLost()) console.error('mechanism:', gl.getProgramInfoLog(p.handle), log)
      return null
    }
    const n = gl.getProgramParameter(p.handle, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < n; i++) {
      const { name } = gl.getActiveUniform(p.handle, i)!
      p.at[name] = gl.getUniformLocation(p.handle, name)!
    }
  }

  let size = { width: 1, height: 1, ratio: 1 }
  let view: Mat4 = viewProjection(1)
  const target = { x: 0, y: 0, inside: 0 }
  const eased = { x: 0, y: 0, inside: 0 }
  // The index gear moves tooth by tooth; the pointer quickens it.
  let ticks = 0

  const bind = (p: Program, vao: WebGLVertexArrayObject | null) => {
    gl.useProgram(p.handle)
    gl.bindVertexArray(vao)
  }

  return {
    resize(width, height, ratio) {
      size = { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)), ratio }
      canvas.width = size.width
      canvas.height = size.height
      view = viewProjection(size.width / size.height)
    },

    point(x, y, inside) {
      target.x = x
      target.y = y
      target.inside = inside ? 1 : 0
    },

    draw(time, step) {
      const follow = 1 - Math.exp(-step * 3.4)
      eased.x += (target.x - eased.x) * follow
      eased.y += (target.y - eased.y) * follow
      eased.inside += (target.inside - eased.inside) * follow
      const near = eased.inside

      // Motion starts from rest and takes a moment to reach its pace.
      const since = Math.max(0, time - 2.6)
      const t = since < 2.4 ? (since * since) / 4.8 : since - 1.2
      const { order, since: answered } = cycle(t)
      const free = 1 - order

      const ignite = stage(time, 0.05, 1.1)
      const flare = Math.exp(-(((time - 0.42) / 0.3) ** 2)) * 0.9
      const answer = answered >= 0 ? Math.exp(-(((answered - 0.35) / 0.55) ** 2)) : 0
      const glow = ignite * (0.9 + 0.06 * Math.sin(t * 1.3) + 0.22 * near + 0.75 * answer) + flare

      // The pulse: once when the machine is whole, then each time it lines up.
      const first = time - 3.05
      const pulse = first >= 0 && first < 2 ? first : answered
      const wave = pulse >= 0 && pulse < 2 ? [pulse * 1.75, 1.25 * (1 - move(pulse / 1.9))] : [-9, 0]

      const machine = chain(
        translation(0, 0.022 * Math.sin(t * 0.55), 0),
        attitude(0.055 * Math.sin(t * 0.21) + eased.x * 0.15, 0.03 * Math.sin(t * 0.27) - eased.y * 0.1),
      )
      const core = [machine[12]!, machine[13]!, machine[14]!] as const
      const outer = SWING.outer.reach * Math.sin(SWING.outer.speed * t + PHASE.outer) * free
      const inner = SWING.inner.reach * Math.sin(SWING.inner.speed * t + PHASE.inner) * free
      const apart = 0.13 * near

      if (time > 3.4) ticks += step / (1.7 - 0.8 * near)
      const tooth = Math.floor(ticks) + arrive((ticks % 1) / 0.26)
      const index = (tooth * TAU) / GEAR.teeth

      gl.viewport(0, 0, size.width, size.height)
      gl.clearColor(0, 0, 0, 0)
      // Clearing depth needs depth writes, which the last frame left off.
      gl.depthMask(true)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.enable(gl.DEPTH_TEST)
      gl.depthFunc(gl.LEQUAL)
      gl.disable(gl.BLEND)

      const lit = (p: Program) => {
        gl.uniformMatrix4fv(p.at.uView!, false, view)
        gl.uniform3f(p.at.uEye!, CAMERA.x, CAMERA.y, CAMERA.distance)
        gl.uniform3f(p.at.uCore!, ...core)
        gl.uniform3f(p.at.uAxis!, machine[8]!, machine[9]!, machine[10]!)
        const l = Math.hypot(eased.x * 0.95, eased.y * 0.75 + 0.3, 0.75)
        gl.uniform3f(p.at.uPointer!, (eased.x * 0.95) / l, (eased.y * 0.75 + 0.3) / l, 0.75 / l)
        gl.uniform2f(p.at.uWave!, wave[0]!, wave[1]!)
        gl.uniform1f(p.at.uGlow!, glow)
        gl.uniform1f(p.at.uTime!, t)
      }

      // ---- metal
      const { metal } = programs
      bind(metal, null)
      lit(metal)
      gl.uniform2f(metal.at.uGroove!, (-time * 0.085) % 1, stage(time, 1.7, 1.6) * (0.8 + 0.5 * near + 0.7 * order))
      const part = ({ vao, count }: Body, model: Mat4, from: number, length: number) => {
        const built = stage(time, from, length) * 1.4
        if (built <= 0) return
        gl.bindVertexArray(vao)
        gl.uniformMatrix4fv(metal.at.uModel!, false, model)
        gl.uniform1f(metal.at.uBuilt!, built)
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0)
      }
      const swung = chain(machine, rotation('x', outer))
      const turned = chain(swung, rotation('y', inner))
      const spun = chain(turned, rotation('x', REST.cage + t * 0.2))
      part(body.cage, spun, 0.3, 1.5)
      part(body.inner, turned, 0.5, 1.7)
      part(body.outer, swung, 0.7, 1.8)
      part(body.frame, machine, 0.95, 2.4)
      part(body.arms, chain(machine, stretch(1 + apart)), 0.95, 2.4)
      const raised = chain(machine, translation(0, 0, apart * 0.4))
      part(body.gear, chain(raised, rotation('z', index)), 1.3, 2)
      for (const at of PINION_AT)
        part(body.pinion, chain(raised, translation(Math.cos(at) * PINION_REACH, Math.sin(at) * PINION_REACH, 0), rotation('z', pinionAngle(index, at))), 1.9, 1.3)

      const plates = PLATES.map(({ z }, i) => {
        const slid = stage(time, PLATE_FROM[i]!, 1.5)
        const away = (1 - slid) * 0.36 * Math.sign(z)
        return chain(machine, translation(0, 0, z * (1 + apart) + away), rotation('z', PLATE_TURN[i]! * (1 - slid)))
      })
      plates.forEach((model, i) => part(body.bezels[i]!, model, PLATE_FROM[i]!, 1.5))

      // ---- the core
      bind(programs.core, body.core.vao)
      lit(programs.core)
      gl.uniformMatrix4fv(programs.core.at.uModel!, false, multiply(turned, rotation('y', t * 0.16)))
      gl.drawElements(gl.TRIANGLES, body.core.count, gl.UNSIGNED_SHORT, 0)

      // ---- glass, back to front, then light: nothing from here on hides what is behind it
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.depthMask(false)
      const { glass } = programs
      bind(glass, null)
      lit(glass)
      gl.uniform1f(glass.at.uOrder!, order)
      plates.forEach((model, i) => {
        const from = PLATE_FROM[i]!
        if (time < from + 0.4) return
        gl.bindVertexArray(body.glass[i]!.vao)
        gl.uniformMatrix4fv(glass.at.uModel!, false, model)
        gl.uniform1i(glass.at.uPlate!, i)
        gl.uniform1f(glass.at.uRadius!, PLATES[i]!.radius)
        gl.uniform1f(glass.at.uClear!, stage(time, from + 0.4, 1.4))
        gl.uniform1f(glass.at.uDrawn!, move((time - from - 0.5) / 1.5))
        gl.drawElements(gl.TRIANGLES, body.glass[i]!.count, gl.UNSIGNED_SHORT, 0)
      })

      const screen = (p: Program) => {
        gl.uniformMatrix4fv(p.at.uView!, false, view)
        gl.uniformMatrix4fv(p.at.uModel!, false, machine)
        gl.uniform2f(p.at.uScreen!, size.width, size.height)
        gl.uniform1f(p.at.uPixel!, size.ratio)
      }
      bind(programs.axes, body.axes.vao)
      screen(programs.axes)
      gl.uniform1f(programs.axes.at.uBuilt!, stage(time, 0, 1.6))
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, body.axes.count)

      const flow = move((time - 2.5) / 2.2)
      if (flow > 0) {
        bind(programs.flow, body.flow.vao)
        screen(programs.flow)
        gl.uniform1f(programs.flow.at.uTime!, time)
        gl.uniform1f(programs.flow.at.uFlow!, flow * (0.8 + 0.2 * near + 0.35 * order))
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, body.flow.count)
      }

      gl.disable(gl.DEPTH_TEST)
      bind(programs.glow, body.none)
      gl.uniformMatrix4fv(programs.glow.at.uView!, false, view)
      gl.uniform3f(programs.glow.at.uCore!, ...core)
      gl.uniform1f(programs.glow.at.uSize!, 1.5)
      gl.uniform1f(programs.glow.at.uGlow!, glow)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      gl.bindVertexArray(null)
    },

    dispose() {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}

/** Seeds for the streaks, and the lattice slot each one is drawn to: 37 places in a hexagonal pack. */
function flowSeeds(count: number) {
  const slots: [number, number][] = [[0, 0]]
  for (let k = 1; k <= 3; k++)
    for (let side = 0; side < 6; side++)
      for (let j = 0; j < k; j++) {
        const [a, b] = [(side * TAU) / 6, ((side + 1) * TAU) / 6]
        const f = j / k
        slots.push([0.082 * k * (Math.cos(a) * (1 - f) + Math.cos(b) * f), 0.082 * k * (Math.sin(a) * (1 - f) + Math.sin(b) * f)])
      }
  // Low-discrepancy sequences: scattered, with no clumps and no gaps.
  const spread = (i: number, g: number) => (0.5 + i * g) % 1
  const data = new Float32Array(count * 6)
  for (let i = 0; i < count; i++) {
    const [x, y] = slots[i % slots.length]!
    data.set([spread(i, 0.7548776662), spread(i, 0.5698402910), spread(i, 0.6180339887), spread(i, 0.8191725134), x, y], i * 6)
  }
  return data
}
