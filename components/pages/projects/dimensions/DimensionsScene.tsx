'use client'

import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import type { SceneProps } from '@/components/three/SceneMount'
import { Ticker, configureRenderer } from '@/components/three/Studio'
import { DIMENSIONS, type Dimension } from '@/lib/project-dimensions'
import { paintCallout, paintLayer, type LayerArt } from './art'

/*
 * The Projects hero's centrepiece: the featured project as five glass layers over a light
 * projector, one per engineering dimension, fanned in depth from the idea (at the back) to
 * reality (in front) and joined by exploded-view leaders. The layer of the project's current
 * stage is lifted and edged in gold; choosing a dimension brings its layer forward and moves the
 * layers in front of it aside. The pointer tilts the whole object. A new project dissolves the
 * layers front to back, then rebuilds them from the idea up. Reduced motion keeps every pose but
 * nothing travels between them, and the scene draws only when something changes.
 */

export interface PointerState {
  x: number
  y: number
  inside: boolean
}

export interface DimensionsSceneProps extends SceneProps {
  art: LayerArt
  focus: Dimension | null
  current: Dimension
  pointer: RefObject<PointerState>
}

const PANE_W = 2.4
const PANE_H = 1.5
const FLOOR_Y = -1.5

interface Callout {
  pane: number
  texture: THREE.CanvasTexture
  aspect: number
  anchor: [number, number]
  tip: [number, number]
  /** Which end of the label touches the leader (0 = left, 1 = right). */
  side: 0 | 1
  tone: 'gold' | 'cyan'
}

interface TextureSet {
  key: string
  layers: THREE.CanvasTexture[]
  callouts: Callout[]
  /** The project's own dimension, highlighted while this set is on the panes. */
  current: number
}

export default function DimensionsScene(props: DimensionsSceneProps) {
  const { quality, onError, still, activeRef } = props
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, quality === 'high' ? 1.75 : 1.25]}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      camera={{ fov: 30, position: [0, 2, 8], near: 0.1, far: 60 }}
      style={{ touchAction: 'pan-y' }}
      onCreated={({ gl }) => configureRenderer(gl, onError)}
    >
      <Hologram {...props} />
      <Ticker activeRef={activeRef} moving={!still} />
    </Canvas>
  )
}

/* --------------------------------------------------------------------------------- shaders */

const PANE_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

// Premultiplied alpha throughout: light is added to colour, coverage scales both.
const PANE_FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform float uTime;
uniform float uReveal;
uniform float uLift;
uniform float uDim;
uniform float uCurrent;
uniform float uReal;
uniform float uSeed;
uniform vec3 uAccent;
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main() {
  // The layer materialises from its lower edge up, through a fine noise front.
  float n = noise(vUv * vec2(22.0, 14.0) + uSeed) * 0.35 + vUv.y * 0.65;
  float front = uReveal * 1.12 - 0.06;
  if (n > front) discard;
  float edge = 1.0 - smoothstep(0.0, 0.045, front - n);

  vec4 tex = texture2D(uMap, vUv);
  vec3 col = tex.rgb;
  float a = tex.a;

  // Scan lines and a slow band of light across the glass; the real image keeps its own look.
  float scan = 0.95 + 0.05 * sin(vUv.y * 820.0 - uTime * 1.6);
  col *= mix(scan, 1.0, uReal);
  float band = smoothstep(0.1, 0.0, abs(fract(vUv.x * 0.55 + vUv.y * 0.35 - uTime * 0.045) - 0.5) - 0.38);
  col += band * mix(0.07, 0.04, uReal) * a;

  // The rim glows: gold on the current stage, brighter when the layer is lifted.
  vec2 d = min(vUv, 1.0 - vUv) * vec2(${PANE_W.toFixed(2)}, ${PANE_H.toFixed(2)});
  float rim = exp(-min(d.x, d.y) * 26.0);
  vec3 rimColor = mix(vec3(0.56, 0.83, 1.0), vec3(0.89, 0.74, 0.29), uCurrent);
  float pulse = 0.82 + 0.18 * sin(uTime * 2.2);
  col += rimColor * rim * (0.28 + 0.5 * uLift + 0.42 * uCurrent * pulse);

  col += (uAccent * 1.2 + vec3(0.3)) * edge;

  float keep = 1.0 - 0.78 * uDim;
  gl_FragColor = vec4(col * keep, a * keep);
}`

const FLOOR_VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const FLOOR_FRAGMENT = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
float grid(vec2 p, float scale) {
  vec2 q = p / scale;
  vec2 g = abs(fract(q - 0.5) - 0.5) / fwidth(q);
  return 1.0 - min(min(g.x, g.y), 1.0);
}
void main() {
  vec2 p = vWorld.xz + vec2(0.0, uTime * 0.08);
  float fade = 1.0 - smoothstep(1.4, 6.4, length(vWorld.xz));
  float a = (grid(p, 0.25) * 0.07 + grid(p, 1.0) * 0.2) * fade;
  gl_FragColor = vec4(0.58, 0.76, 1.0, a);
}`

const DISC_VERTEX = /* glsl */ `
varying vec2 vP;
void main() {
  vP = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const DISC_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uPulse;
varying vec2 vP;
void main() {
  float r = length(vP);
  float ang = atan(vP.y, vP.x) / 6.2831853;
  float ring = exp(-pow((r - 1.6) * 24.0, 2.0));
  float outer = exp(-pow((r - 2.05) * 46.0, 2.0)) * (0.35 + 0.65 * step(0.45, fract(ang * 24.0 + uTime * 0.04)));
  float ticks = step(0.86, fract(ang * 72.0)) * smoothstep(1.84, 1.88, r) * (1.0 - smoothstep(1.95, 1.99, r));
  float core = exp(-r * r * 1.3) * (0.2 + 0.25 * uPulse);
  vec3 col = vec3(0.56, 0.83, 1.0) * (ring + outer * 0.8 + core) + vec3(0.89, 0.74, 0.29) * ticks;
  float a = clamp(ring * 0.9 + outer * 0.6 + ticks * 0.75 + core, 0.0, 1.0);
  gl_FragColor = vec4(col, a);
}`

const BEAM_VERTEX = /* glsl */ `
varying vec2 vUv;
varying float vRim;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vec3 n = normalize(mat3(modelMatrix) * normal);
  vRim = 1.0 - abs(dot(n, normalize(cameraPosition - w.xyz)));
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const BEAM_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uPulse;
varying vec2 vUv;
varying float vRim;
void main() {
  float h = vUv.y;
  float fall = pow(1.0 - h, 1.7);
  float streak = 0.55 + 0.45 * sin(vUv.x * 113.1 + sin(vUv.x * 50.0) * 0.8);
  float flow = 0.65 + 0.35 * sin(h * 10.0 - uTime * 1.1 + vUv.x * 25.0);
  float a = fall * streak * flow * pow(vRim, 1.4) * (0.07 + 0.16 * uPulse);
  gl_FragColor = vec4(0.56, 0.8, 1.0, a);
}`

const PARTICLE_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uSize;
uniform float uPixelRatio;
attribute vec4 aData;
varying float vFade;
varying float vWarm;
void main() {
  float y = mod(aData.z + uTime * aData.w, 1.0);
  vec3 p = vec3(cos(aData.x) * aData.y, ${FLOOR_Y.toFixed(2)} + y * 3.2, sin(aData.x) * aData.y);
  p.x += sin(uTime * 0.6 + aData.z * 12.0) * 0.05;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uPixelRatio * (0.6 + 0.4 * fract(aData.z * 7.0)) / -mv.z;
  vFade = smoothstep(0.0, 0.15, y) * (1.0 - smoothstep(0.7, 1.0, y));
  vWarm = step(0.82, fract(aData.z * 13.0));
}`

const PARTICLE_FRAGMENT = /* glsl */ `
varying float vFade;
varying float vWarm;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  vec3 col = mix(vec3(0.62, 0.85, 1.0), vec3(1.0, 0.82, 0.4), vWarm);
  gl_FragColor = vec4(col, a * a * vFade * 0.85);
}`

/* --------------------------------------------------------------------------------- helpers */

function canvasTexture(canvas: HTMLCanvasElement, anisotropy: number, premultiply: boolean) {
  const texture = new THREE.CanvasTexture(canvas)
  texture.anisotropy = anisotropy
  texture.premultiplyAlpha = premultiply
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

function disposeSet(set: TextureSet) {
  set.layers.forEach((t) => t.dispose())
  set.callouts.forEach((c) => c.texture.dispose())
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const easeOut = (k: number) => 1 - (1 - k) ** 3
const easeIn = (k: number) => k * k * k

/** Builds one project's layer textures and floating labels; resolves null if superseded. */
async function buildSet(
  art: LayerArt,
  current: number,
  width: number,
  anisotropy: number,
  rich: boolean,
  isCurrent: () => boolean,
  onLate: () => void,
): Promise<TextureSet | null> {
  const canvases = DIMENSIONS.map(() => document.createElement('canvas'))
  // A slow image arrives after the set is shown: its texture is refreshed then.
  let reality: THREE.CanvasTexture | null = null
  const late = () => {
    if (!reality) return
    reality.needsUpdate = true
    onLate()
  }
  const painted = await Promise.all(DIMENSIONS.map((d, i) => paintLayer(canvases[i]!, d, art, width, isCurrent, late)))
  if (!isCurrent() || painted.some((ok) => !ok)) return null

  // Floating labels, mirrored for right-to-left: the stage now, and (on larger screens) the
  // disciplines, the tools and the recognition, each on the layer it belongs to. Each rises
  // from a corner and reads back over its layer, so it never leaves the stage.
  const s = art.dir === 'rtl' ? -1 : 1
  const hw = PANE_W / 2
  const hh = PANE_H / 2
  const specs: { pane: number; text: string | null; tone: 'gold' | 'cyan'; anchor: [number, number]; tip: [number, number] }[] = [
    { pane: current, text: art.callouts.now, tone: 'gold', anchor: [hw * s, hh], tip: [(hw - 0.04) * s, hh + 0.34] },
  ]
  if (rich) {
    specs.push(
      { pane: 1, text: art.callouts.design, tone: 'cyan', anchor: [-hw * s, hh], tip: [(-hw + 0.04) * s, hh + 0.3] },
      { pane: 2, text: art.callouts.prototype, tone: 'cyan', anchor: [-hw * s, -hh], tip: [(-hw + 0.04) * s, -hh - 0.28] },
      { pane: 4, text: art.callouts.reality, tone: 'gold', anchor: [hw * s, -hh], tip: [(hw - 0.04) * s, -hh - 0.3] },
    )
  }
  const callouts: Callout[] = []
  for (const spec of specs) {
    if (!spec.text) continue
    const canvas = await paintCallout(spec.text, spec.tone, art.dir)
    if (!isCurrent()) {
      callouts.forEach((c) => c.texture.dispose())
      return null
    }
    const texture = canvasTexture(canvas, 1, false)
    texture.generateMipmaps = false
    texture.minFilter = THREE.LinearFilter
    callouts.push({
      pane: spec.pane,
      texture,
      aspect: canvas.width / canvas.height,
      anchor: spec.anchor,
      tip: spec.tip,
      side: spec.tip[0] > 0 ? 1 : 0,
      tone: spec.tone,
    })
  }
  const layers = canvases.map((c) => canvasTexture(c, anisotropy, true))
  reality = layers[DIMENSIONS.indexOf('reality')] ?? null
  return { key: art.key, layers, callouts, current }
}

/* ------------------------------------------------------------------------------- the scene */

/** A material's uniforms, reached through the object that holds it (never through a hook value). */
function uniformsOf(object: THREE.Mesh | THREE.Points | null): Record<string, THREE.IUniform> | null {
  return object ? (object.material as THREE.ShaderMaterial).uniforms : null
}

/** A deterministic sequence, so the particles are the same on every render. */
function sequence(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0
    return a / 4294967296
  }
}

function Hologram({ art, focus, current, pointer, still, quality, onReady }: DimensionsSceneProps) {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  const setDpr = useThree((s) => s.setDpr)
  const [lean, setLean] = useState(false)
  const rich = quality === 'high'
  const width = rich ? 1024 : 768
  const anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
  const sign = art.dir === 'rtl' ? -1 : 1
  const currentIndex = DIMENSIONS.indexOf(current)

  const sets = useRef(new Map<string, TextureSet>())
  const [ready, setReady] = useState<string | null>(null)
  const [shown, setShown] = useState<TextureSet | null>(null)
  const phase = useRef<{ kind: 'in' | 'out' | 'idle'; start: number }>({ kind: 'idle', start: 0 })
  const reveal = useRef(DIMENSIONS.map(() => 0))
  const fade = useRef(DIMENSIONS.map(() => 0))
  const signalled = useRef(false)

  const object = useRef<THREE.Group>(null)
  const panes = useRef<(THREE.Group | null)[]>([])
  const paneMeshes = useRef<(THREE.Mesh | null)[]>([])
  const floor = useRef<THREE.Mesh>(null)
  const disc = useRef<THREE.Mesh>(null)
  const beam = useRef<THREE.Mesh>(null)
  const particles = useRef<THREE.Points>(null)
  const leaders = useRef<THREE.LineSegments>(null)
  const motion = useRef(DIMENSIONS.map(() => ({ lift: 0, away: 0, now: 0, pos: new THREE.Vector3() })))

  // Prepare the textures of the project in view.
  useEffect(() => {
    let live = true
    if (sets.current.has(art.key)) {
      setReady(art.key)
      return
    }
    void buildSet(art, currentIndex, width, anisotropy, rich, () => live, invalidate).then((set) => {
      if (!set) return
      if (!live) {
        disposeSet(set)
        return
      }
      sets.current.set(set.key, set)
      setReady(set.key)
    })
    return () => {
      live = false
    }
  }, [art, currentIndex, width, anisotropy, rich, invalidate])

  // A newly prepared project replaces the one on the panes: at once the first time and with
  // reduced motion, otherwise after the old layers have dissolved.
  useEffect(() => {
    if (!ready || shown?.key === ready) return
    const set = sets.current.get(ready)
    if (!set) return
    if (!shown || still) {
      setShown(set)
      phase.current = { kind: still ? 'idle' : 'in', start: performance.now() / 1000 }
    } else if (phase.current.kind !== 'out') {
      phase.current = { kind: 'out', start: performance.now() / 1000 }
    }
    invalidate()
  }, [ready, shown, still, invalidate])

  // Textures neither shown nor about to be are released.
  useEffect(() => {
    for (const [key, set] of sets.current) {
      if (key === shown?.key || key === ready) continue
      disposeSet(set)
      sets.current.delete(key)
    }
  }, [shown, ready])
  useEffect(() => {
    const all = sets.current
    return () => {
      all.forEach(disposeSet)
      all.clear()
    }
  }, [])

  // The shown project's drawings and colour on the panes.
  useEffect(() => {
    paneMeshes.current.forEach((mesh, i) => {
      const u = uniformsOf(mesh)
      if (!u) return
      u.uMap!.value = shown?.layers[i] ?? null
      ;(u.uAccent!.value as THREE.Color).set(art.accent)
    })
    invalidate()
  }, [shown, art.accent, invalidate])

  // The first drawn frame lets the mount crossfade from the drawing to the scene.
  useEffect(() => {
    if (!shown || signalled.current) return
    signalled.current = true
    invalidate()
    requestAnimationFrame(() => {
      invalidate()
      requestAnimationFrame(() => onReady())
    })
  }, [shown, invalidate, onReady])

  useEffect(() => invalidate(), [focus, current, lean, invalidate])

  // Keep the whole object in frame at any stage shape.
  useEffect(() => {
    const aspect = size.width / Math.max(size.height, 1)
    const d = Math.max(7.2, 9.9 / aspect)
    camera.position.set(0, d * 0.27, d)
    camera.lookAt(0, -0.12, 0)
    invalidate()
  }, [camera, size.width, size.height, invalidate])

  const paneUniforms = useMemo(
    () =>
      DIMENSIONS.map((d, i) => ({
        uMap: { value: null as THREE.Texture | null },
        uTime: { value: 0 },
        uReveal: { value: 0 },
        uLift: { value: 0 },
        uDim: { value: 0 },
        uCurrent: { value: 0 },
        uReal: { value: d === 'reality' ? 1 : 0 },
        uSeed: { value: i * 7.13 },
        uAccent: { value: new THREE.Color('#8fd3ff') },
      })),
    [],
  )
  const floorUniforms = useMemo(() => ({ uTime: { value: 0 } }), [])
  const discUniforms = useMemo(() => ({ uTime: { value: 0 }, uPulse: { value: 0 } }), [])
  const beamUniforms = useMemo(() => ({ uTime: { value: 0 }, uPulse: { value: 0 } }), [])
  const particleUniforms = useMemo(() => ({ uTime: { value: 0 }, uSize: { value: 30 }, uPixelRatio: { value: 1 } }), [])
  const particleCount = rich ? 150 : 64
  const particleData = useMemo(() => {
    const next = sequence(0x5eed + particleCount)
    const data = new Float32Array(particleCount * 4)
    for (let k = 0; k < particleCount; k++) {
      data[k * 4] = next() * Math.PI * 2
      data[k * 4 + 1] = 0.25 + Math.sqrt(next()) * 1.55
      data[k * 4 + 2] = next()
      data[k * 4 + 3] = 0.035 + next() * 0.06
    }
    return { data, positions: new Float32Array(particleCount * 3) }
  }, [particleCount])
  // Each corner of a layer joined to the same corner of the next: an exploded view.
  const leaderPositions = useMemo(() => new Float32Array(4 * 4 * 2 * 3), [])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = still ? 0 : state.clock.elapsedTime
    const now = performance.now() / 1000
    const ph = phase.current

    // Reveal and dissolve.
    let pulse = 0
    if (still || !shown) {
      reveal.current = reveal.current.map(() => (shown ? 1 : 0))
    } else if (ph.kind === 'in') {
      reveal.current = reveal.current.map((_, i) => easeOut(clamp01((now - ph.start - i * 0.14) / 0.85)))
      pulse = 1 - clamp01((now - ph.start) / 1.6)
      if (now - ph.start > 0.14 * 4 + 0.9) phase.current = { kind: 'idle', start: now }
    } else if (ph.kind === 'out') {
      reveal.current = reveal.current.map((_, i) => 1 - easeIn(clamp01((now - ph.start - (4 - i) * 0.05) / 0.36)))
      if (reveal.current.every((v) => v <= 0) && ready && ready !== shown.key) {
        const next = sets.current.get(ready)
        if (next) {
          // Swap on this very frame; React catches up with `shown` on its next commit.
          paneMeshes.current.forEach((mesh, i) => {
            const u = uniformsOf(mesh)
            if (u) u.uMap!.value = next.layers[i] ?? null
          })
          setShown(next)
          phase.current = { kind: 'in', start: now }
        }
      }
    } else {
      reveal.current = reveal.current.map(() => 1)
    }

    // Where each layer wants to be. The highlight belongs to the project on the panes, so it
    // moves with the drawings, not ahead of them.
    const focusIndex = focus ? DIMENSIONS.indexOf(focus) : -1
    const highlight = shown ? shown.current : currentIndex
    const gap = still ? 1 : 1 + 0.045 * Math.sin(t * 0.6)
    const k = still ? 1 : 1 - Math.exp(-dt * 6)
    motion.current.forEach((m, i) => {
      const lift = i === focusIndex ? 1 : focusIndex < 0 && i === highlight ? 0.5 : 0
      const away = focusIndex >= 0 && i > focusIndex ? 1 : 0
      m.lift += (lift - m.lift) * k
      m.away += (away - m.away) * k
      m.now += ((i === highlight ? 1 : 0) - m.now) * k
      m.pos.set(
        ((i - 2) * 0.47 * gap + m.away * 0.42) * sign,
        (2 - i) * 0.19 * gap + m.lift * 0.36 - m.away * 0.58,
        (i - 2) * 0.68 * gap + m.lift * 0.24,
      )
      panes.current[i]?.position.copy(m.pos)
      const u = uniformsOf(paneMeshes.current[i] ?? null)
      if (u) {
        u.uTime!.value = t
        u.uReveal!.value = reveal.current[i]!
        u.uLift!.value = m.lift
        u.uDim!.value = m.away
        u.uCurrent!.value = m.now
      }
      fade.current[i] = clamp01(reveal.current[i]! * 1.4 - 0.4) * (1 - 0.85 * m.away)
    })

    const lines = leaders.current
    if (lines) {
      const position = lines.geometry.getAttribute('position') as THREE.BufferAttribute
      let v = 0
      for (let i = 0; i < DIMENSIONS.length - 1; i++) {
        const a = motion.current[i]!.pos
        const b = motion.current[i + 1]!.pos
        for (const [cx, cy] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ] as const) {
          position.setXYZ(v++, a.x + (cx * PANE_W) / 2, a.y + (cy * PANE_H) / 2, a.z)
          position.setXYZ(v++, b.x + (cx * PANE_W) / 2, b.y + (cy * PANE_H) / 2, b.z)
        }
      }
      position.needsUpdate = true
      lines.computeLineDistances()
      ;(lines.material as THREE.LineDashedMaterial).opacity = 0.34 * Math.min(...reveal.current)
    }

    // The pointer turns the object a little; at rest it sways.
    const p = pointer.current
    const yaw = still ? 0 : p?.inside ? p.x * 0.22 : Math.sin(t * 0.21) * 0.07
    const pitch = still ? 0 : p?.inside ? -p.y * 0.08 : Math.sin(t * 0.17) * 0.02
    const turn = still ? 1 : 1 - Math.exp(-dt * 3)
    if (object.current) {
      object.current.rotation.y += (yaw - object.current.rotation.y) * turn
      object.current.rotation.x += (pitch - object.current.rotation.x) * turn
    }

    const floorU = uniformsOf(floor.current)
    if (floorU) floorU.uTime!.value = t
    for (const light of [uniformsOf(disc.current), uniformsOf(beam.current)]) {
      if (!light) continue
      light.uTime!.value = t
      light.uPulse!.value = pulse
    }
    const particleU = uniformsOf(particles.current)
    if (particleU) {
      particleU.uTime!.value = t
      particleU.uPixelRatio!.value = state.gl.getPixelRatio()
    }
  })

  return (
    <>
      <PerformanceMonitor
        onDecline={() => {
          setDpr(1)
          setLean(true)
        }}
      />
      <mesh ref={floor} rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y - 0.01, 0]} renderOrder={0}>
        <planeGeometry args={[14, 14]} />
        <shaderMaterial vertexShader={FLOOR_VERTEX} fragmentShader={FLOOR_FRAGMENT} uniforms={floorUniforms} transparent depthWrite={false} />
      </mesh>
      <group ref={object}>
        <mesh ref={disc} rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y, 0]} renderOrder={1}>
          <circleGeometry args={[2.3, 96]} />
          <shaderMaterial
            vertexShader={DISC_VERTEX}
            fragmentShader={DISC_FRAGMENT}
            uniforms={discUniforms}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
        {!lean && (
          <mesh ref={beam} position={[0, FLOOR_Y + 1.45, 0]} renderOrder={2}>
            <cylinderGeometry args={[2.05, 1.55, 2.9, 64, 1, true]} />
            <shaderMaterial
              vertexShader={BEAM_VERTEX}
              fragmentShader={BEAM_FRAGMENT}
              uniforms={beamUniforms}
              transparent
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              side={THREE.DoubleSide}
            />
          </mesh>
        )}
        {/* The front layer is nearest and draws largest, so the fan starts a little toward the reading start. */}
        <group rotation={[0.07, 0.46 * sign, 0]} position={[-0.22 * sign, 0.1, 0]}>
          <lineSegments ref={leaders} renderOrder={3}>
            <bufferGeometry>
              <bufferAttribute attach="attributes-position" args={[leaderPositions, 3]} />
            </bufferGeometry>
            <lineDashedMaterial color="#8fd3ff" dashSize={0.06} gapSize={0.05} transparent opacity={0} depthWrite={false} />
          </lineSegments>
          {DIMENSIONS.map((d, i) => (
            <group
              key={d}
              ref={(el) => {
                panes.current[i] = el
              }}
            >
              <mesh
                ref={(el) => {
                  paneMeshes.current[i] = el
                }}
                renderOrder={10 + i}
              >
                <planeGeometry args={[PANE_W, PANE_H]} />
                <shaderMaterial
                  vertexShader={PANE_VERTEX}
                  fragmentShader={PANE_FRAGMENT}
                  uniforms={paneUniforms[i]}
                  transparent
                  premultipliedAlpha
                  depthWrite={d === 'reality'}
                  side={THREE.DoubleSide}
                />
              </mesh>
            </group>
          ))}
        </group>
        {!lean && (
          <points ref={particles} renderOrder={20} frustumCulled={false}>
            <bufferGeometry>
              <bufferAttribute attach="attributes-position" args={[particleData.positions, 3]} />
              <bufferAttribute attach="attributes-aData" args={[particleData.data, 4]} />
            </bufferGeometry>
            <shaderMaterial
              vertexShader={PARTICLE_VERTEX}
              fragmentShader={PARTICLE_FRAGMENT}
              uniforms={particleUniforms}
              transparent
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </points>
        )}
      </group>
      {shown && <Callouts set={shown} panes={panes} fade={fade} />}
    </>
  )
}

/**
 * The floating labels: a leader from a layer's corner to a camera-facing tag, attached to that
 * layer so they travel with it, and faded with it.
 */
function Callouts({ set, panes, fade }: { set: TextureSet; panes: RefObject<(THREE.Group | null)[]>; fade: RefObject<number[]> }) {
  const invalidate = useThree((s) => s.invalidate)
  // Each label fades with its layer through its own small setter.
  const items = useRef<{ pane: number; show: (opacity: number) => void }[]>([])

  useEffect(() => {
    const attached: { parent: THREE.Group; children: THREE.Object3D[] }[] = []
    const disposables: { dispose: () => void }[] = []
    const created = set.callouts.map((c) => {
      const color = c.tone === 'gold' ? '#e2bd4a' : '#8fd3ff'
      const sprite = new THREE.SpriteMaterial({ map: c.texture, transparent: true, opacity: 0, depthTest: false, depthWrite: false })
      const tag = new THREE.Sprite(sprite)
      const height = 0.17
      tag.scale.set(height * c.aspect, height, 1)
      tag.center.set(c.side, 0.5)
      tag.position.set(c.tip[0], c.tip[1], 0.02)
      tag.renderOrder = 40
      const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(c.anchor[0], c.anchor[1], 0.01), new THREE.Vector3(c.tip[0], c.tip[1], 0.01)])
      const line = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0, depthTest: false, depthWrite: false })
      const leader = new THREE.Line(geometry, line)
      leader.renderOrder = 39
      const dotGeometry = new THREE.CircleGeometry(0.022, 16)
      const dot = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthTest: false })
      const mark = new THREE.Mesh(dotGeometry, dot)
      mark.position.set(c.anchor[0], c.anchor[1], 0.012)
      mark.renderOrder = 39
      disposables.push(sprite, geometry, line, dotGeometry, dot)
      const parent = panes.current?.[c.pane]
      if (parent) {
        parent.add(leader, mark, tag)
        attached.push({ parent, children: [leader, mark, tag] })
      }
      return {
        pane: c.pane,
        show: (opacity: number) => {
          sprite.opacity = opacity
          line.opacity = opacity * 0.7
          dot.opacity = opacity
        },
      }
    })
    items.current = created
    invalidate()
    return () => {
      items.current = []
      attached.forEach(({ parent, children }) => parent.remove(...children))
      disposables.forEach((d) => d.dispose())
    }
  }, [set, panes, invalidate])

  useFrame(() => {
    for (const item of items.current) {
      item.show(fade.current?.[item.pane] ?? 0)
    }
  })
  return null
}
