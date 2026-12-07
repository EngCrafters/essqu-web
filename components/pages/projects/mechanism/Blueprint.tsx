import type { CSSProperties, SVGProps } from 'react'
import { BLUEPRINT, type Ellipse } from './projection'
import { FRAME } from './mechanism'
import styles from './Mechanism.module.css'

/** Every stroke is one unit long, so each can be drawn by the same animation. */
const Ring = ({ e, ...rest }: { e: Ellipse } & SVGProps<SVGEllipseElement>) => (
  <ellipse cx={e.cx} cy={e.cy} rx={e.rx} ry={e.ry} transform={`rotate(${e.turn} ${e.cx} ${e.cy})`} pathLength={1} {...rest} />
)

/** A gear at drawing scale: its root circle, and its teeth as a dashed stroke around the pitch circle. */
const Gear = ({ teeth, at, root, width }: { teeth: number; at: Ellipse; root: Ellipse; width: number }) => (
  <>
    <Ring e={root} />
    <Ring e={at} className={styles.teeth} pathLength={teeth * 2} strokeWidth={width} />
  </>
)

const percent = (x: number, of: number) => `${((x / of) * 100).toFixed(2)}%`
const order = (i: number) => ({ '--step': i }) as CSSProperties

/**
 * The mechanism before it is built: a working drawing that arrives with the page and draws itself.
 * The machine is then made over it, line for line. Where there is no WebGL (or data is being
 * saved), the drawing stays, with a lit core and a glint running round its main ring.
 */
export function Blueprint() {
  const { axes, back, main, heart, front } = BLUEPRINT
  const { groove } = main
  return (
    <div className={styles.fit}>
      <span className={styles.ember} style={{ left: percent(heart.core.cx, FRAME.width), top: percent(heart.core.cy, FRAME.height) }} />
      <svg className={styles.sheet} viewBox={`0 0 ${FRAME.width} ${FRAME.height}`} aria-hidden="true" focusable="false">
        <path className={styles.axes} d={axes} />
        <g className={styles.back} style={order(3)}>
          {back.rings.map((e, i) => (
            <Ring key={i} e={e} />
          ))}
          {back.arcs.map((e, i) => (
            <Ring key={i} e={e} className={styles.arc} />
          ))}
          <path pathLength={1} d={back.lines} />
          <path pathLength={1} d={back.lattice} className={styles.fine} />
        </g>
        <g className={styles.main} style={order(1)}>
          {main.rings.map((e, i) => (
            <Ring key={i} e={e} />
          ))}
          <path pathLength={1} d={main.marks} className={styles.fine} />
          <Gear {...main.gear} width={9} />
          {main.pinions.map(({ hub, ...pinion }, i) => (
            <g key={i}>
              <Gear {...pinion} width={8} />
              <Ring e={hub} />
            </g>
          ))}
        </g>
        <g className={styles.heart} style={order(2)}>
          {[...heart.outer, ...heart.inner].map((e, i) => (
            <Ring key={i} e={e} />
          ))}
          <path pathLength={1} d={heart.shafts} />
          <path pathLength={1} d={heart.cage} className={styles.fine} />
        </g>
        <g className={styles.front} style={order(4)}>
          {front.rings.map((e, i) => (
            <Ring key={i} e={e} />
          ))}
          <path pathLength={1} d={front.lines} />
          <path pathLength={1} d={front.traces} className={styles.fine} />
          <g className={styles.resolved}>
            {front.rosette.map((e, i) => (
              <Ring key={i} e={e} />
            ))}
            <path pathLength={1} d={front.marks} />
          </g>
        </g>
      </svg>
      {/* The glint turns inside a circle laid down as the main ring lies: only transforms move. */}
      <span
        className={styles.orbit}
        style={{
          left: percent(groove.cx, FRAME.width),
          top: percent(groove.cy, FRAME.height),
          width: percent(groove.rx * 2, FRAME.width),
          transform: `translate(-50%, -50%) rotate(${groove.turn}deg) scaleY(${(groove.ry / groove.rx).toFixed(4)})`,
        }}
      >
        <span className={styles.glint} />
      </span>
    </div>
  )
}
