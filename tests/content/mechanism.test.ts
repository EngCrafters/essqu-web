import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  attitude,
  CAGE,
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
  pinionAngle,
  PLATE_DEPTH,
  PLATES,
  STRUTS,
  TAU,
  viewProjection,
} from '@/components/pages/projects/mechanism/mechanism'
import { BLUEPRINT, circle, land } from '@/components/pages/projects/mechanism/projection'

// The Projects hero draws one machine twice, as a blueprint and as a WebGL scene built over it. Both
// read mechanism.ts, so these checks keep the drawing exact and the machine buildable.

const machine = multiply(viewProjection(FRAME.width / FRAME.height), attitude())

describe('the mechanism at the top of /projects', () => {
  it('a ring lands on the sheet as the exact ellipse of its projected points', () => {
    for (const [r, z, x, y] of [
      [LIMB.outer, 0.05, 0, 0],
      [PLATES[0].radius, PLATES[0].z, 0, 0],
      [0.1, PLATES[3].z, 0.17, -0.05],
    ] as const) {
      const e = circle(machine, r, z, x, y)
      const turn = (e.turn * Math.PI) / 180
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU
        const [px, py] = land(machine, x + Math.cos(a) * r, y + Math.sin(a) * r, z)
        const [dx, dy] = [px - e.cx, py - e.cy]
        const [u, v] = [dx * Math.cos(turn) + dy * Math.sin(turn), -dx * Math.sin(turn) + dy * Math.cos(turn)]
        assert.ok(Math.abs((u / e.rx) ** 2 + (v / e.ry) ** 2 - 1) < 1e-9, `point ${i} of the ring r=${r} is off its ellipse`)
      }
    }
  })

  it('the whole machine fits inside its frame', () => {
    const { back, main, front } = BLUEPRINT
    for (const { cx, cy, rx } of [...back.rings, ...main.rings, main.gear.at, ...main.pinions.map((p) => p.at), ...front.rings]) {
      assert.ok(cx - rx > 0 && cx + rx < FRAME.width && cy - rx > 0 && cy + rx < FRAME.height)
    }
  })

  it('the pinions mesh with the index gear, tooth into gap, as it turns', () => {
    const pitch = (TAU * GEAR.pitch) / GEAR.teeth
    assert.ok(Math.abs(pitch - (TAU * PINION.pitch) / PINION.teeth) < 1e-12, 'both gears share one tooth pitch')
    assert.ok(Math.abs(PINION_REACH - GEAR.pitch - PINION.pitch) < 1e-12, 'their pitch circles touch')
    for (const at of PINION_AT)
      for (const turn of [0, 0.013, 0.4, 2.7]) {
        // Where each gear's teeth pass the point of contact, measured along the pitch line.
        const tooth = GEAR.pitch * (turn - at)
        const other = -PINION.pitch * (pinionAngle(turn, at) - at - Math.PI)
        const apart = (((other - tooth) / pitch) % 1 + 1) % 1
        assert.ok(Math.abs(apart - 0.5) < 1e-9, `teeth ${apart.toFixed(3)} of a pitch apart`)
      }
  })

  it('every part can move without touching another', () => {
    const sweep = (r: number, depth: number) => Math.hypot(r, depth / 2)
    assert.ok(sweep(GIMBAL_OUTER.outer, GIMBAL_OUTER.depth) < LIMB.inner, 'the outer gimbal turns inside the main ring')
    assert.ok(sweep(GIMBAL_INNER.outer, GIMBAL_INNER.depth) < GIMBAL_OUTER.inner, 'the inner gimbal turns inside the outer')
    assert.ok(CAGE < GIMBAL_INNER.inner && CORE < CAGE)
    for (const p of PLATES) {
      // The point of the plate nearest the centre: the rim of its hole, or its middle.
      const nearest = Math.hypot(Math.abs(p.z) - PLATE_DEPTH / 2, p.hole)
      assert.ok(nearest > sweep(GIMBAL_OUTER.outer, GIMBAL_OUTER.depth), `the gimbal clears the plate at ${p.z}`)
      assert.ok(p.radius < p.bezel && p.bezel < p.arm, `the plate at ${p.z} sits inside the arms that hold it`)
    }
    assert.ok(PLATES[3].z < STRUTS.to.z, 'the struts reach past the last lens')
  })
})
