import { config } from '../scene/scene.config'

/**
 * Virtual scroll, in units of "cards". Mutable and read inside frame loops;
 * never stored in React state.
 */
export const scroll = {
  target: 0,
  current: 0,
  velocity: 0, // cards per second (smoothed)
  lastInput: 0, // performance.now() seconds of last input
  min: -Infinity,
  max: Infinity,
}

export function nudge(delta: number) {
  scroll.target = Math.min(scroll.max, Math.max(scroll.min, scroll.target + delta))
  scroll.lastInput = performance.now() / 1000
}

/** Frame-rate independent damping toward target, then settle on nearest integer. */
export function stepScroll(dt: number) {
  const now = performance.now() / 1000
  if (now - scroll.lastInput > config.scroll.snapDelay) {
    scroll.target += (Math.round(scroll.target) - scroll.target) * (1 - Math.exp(-4 * dt))
  }
  const prev = scroll.current
  scroll.current += (scroll.target - scroll.current) * (1 - Math.exp(-config.scroll.damping * dt))
  const v = dt > 0 ? (scroll.current - prev) / dt : 0
  scroll.velocity += (v - scroll.velocity) * (1 - Math.exp(-10 * dt))
}
