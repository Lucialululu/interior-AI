import { config } from '../scene/scene.config'
import { scroll } from './scroll'

/**
 * Secondary motion derived from the scroll: everything that lags, overshoots
 * or breathes. Stepped once per frame, then read by spine, coral and camera.
 */
export const motion = {
  /** 1 normally, 0 with prefers-reduced-motion */
  amount: 1,
  /** underdamped follower of scroll velocity, about -1..1; overshoots as you stop */
  flex: 0,
  flexVelocity: 0,
  /** eased pointer, -1..1 */
  pointerX: 0,
  pointerY: 0,
}

const media = window.matchMedia('(prefers-reduced-motion: reduce)')
const syncMedia = () => (motion.amount = media.matches ? 0 : 1)
syncMedia()
media.addEventListener('change', syncMedia)

// ring buffer of recent scroll positions, so parts of the spine can trail behind
const N = 256
const times = new Float64Array(N).fill(-1)
const values = new Float64Array(N)
let head = 0
let clock = 0

export function stepMotion(dt: number, px: number, py: number) {
  if (dt <= 0) return
  clock += dt
  head = (head + 1) % N
  times[head] = clock
  values[head] = scroll.current

  const m = config.motion
  const speed = Math.tanh(scroll.velocity / config.scroll.velocityForEffects)
  // small fixed substeps keep the spring stable on slow frames
  const steps = Math.max(1, Math.ceil(dt / 0.008))
  const h = dt / steps
  for (let i = 0; i < steps; i++) {
    motion.flexVelocity += ((speed - motion.flex) * m.flexStiffness - motion.flexVelocity * m.flexDamping) * h
    motion.flex += motion.flexVelocity * h
  }

  const k = 1 - Math.exp(-m.pointerEase * dt)
  motion.pointerX += (px - motion.pointerX) * k
  motion.pointerY += (py - motion.pointerY) * k
}

/** Scroll position as it was the given number of seconds ago. */
export function scrollAgo(seconds: number) {
  const t = clock - seconds
  let newer = head
  for (let i = 1; i < N; i++) {
    const j = (head - i + N) % N
    if (times[j] < 0) return values[newer]
    if (times[j] <= t) {
      const span = times[newer] - times[j]
      const f = span > 0 ? Math.min(1, (t - times[j]) / span) : 1
      return values[j] + (values[newer] - values[j]) * f
    }
    newer = j
  }
  return values[newer]
}

/** Extra turn, in radians, of whatever sits at world height y: the ends of the spine trail behind its centre. */
export function trailingTurn(y: number, cardAngle: number) {
  const m = config.motion
  const behind = (scroll.current - scrollAgo(Math.abs(y) * m.lag)) * cardAngle * motion.amount
  return Math.tanh(behind / m.maxTwist) * m.maxTwist
}
