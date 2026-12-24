import { config } from '../scene/scene.config'

/**
 * Virtual scroll, in units of "cards". Mutable and read inside frame loops;
 * never stored in React state.
 */
export const scroll = {
  target: 0,
  current: 0,
  velocity: 0, // cards per second
  lastInput: -Infinity, // performance.now() seconds of last input
  /** card we last came to rest on; settling is decided relative to this */
  rest: 0,
  /** true while a finger or mouse button holds the spine */
  held: false,
  min: -Infinity,
  max: Infinity,
}

const clampTarget = (v: number) => Math.min(scroll.max, Math.max(scroll.min, v))

export function jumpTo(v: number) {
  scroll.target = scroll.current = v
  scroll.rest = Math.round(v)
  scroll.velocity = 0
  settled = true
}

let settled = true

/** Sets the first and last card. */
export function setBounds(min: number, max: number) {
  scroll.min = min
  scroll.max = max
  scroll.target = clampTarget(scroll.target)
  scroll.rest = clampTarget(scroll.rest)
}

/** How far past the first or last card a push can stretch before it springs back. */
const STRETCH = 0.35

export function nudge(delta: number) {
  const next = scroll.target + delta
  const inside = clampTarget(next)
  const over = next - inside
  scroll.target = over === 0 ? next : inside + Math.sign(over) * Math.min(STRETCH, Math.abs(over) * 0.6)
  settled = false
  // the long tail of trackpad inertia should not hold off settling
  if (Math.abs(delta) > 0.004) scroll.lastInput = performance.now() / 1000
}

/** Glide to a card. */
export function goTo(index: number) {
  scroll.target = scroll.rest = clampTarget(index)
  settled = true
}

/** Whole-card step from the keyboard: always lands on a card. */
export function stepCard(dir: number) {
  scroll.target = scroll.rest = clampTarget(Math.round(scroll.target) + dir)
  settled = true
}

/**
 * Critically damped spring toward the target, so motion eases in as well as
 * out, then a soft settle. A small push commits to the next card instead of
 * being pulled back.
 */
export function stepScroll(dt: number) {
  if (dt <= 0) return
  const c = config.scroll
  if (!settled && !scroll.held && performance.now() / 1000 - scroll.lastInput > c.snapDelay) {
    const moved = scroll.target - scroll.rest
    const cards = Math.floor(Math.abs(moved) + 1 - c.commit)
    scroll.rest = clampTarget(scroll.rest + Math.sign(moved) * cards)
    scroll.target = scroll.rest
    settled = true
  }
  // exact critically damped step: stable and identical at any frame rate
  const w = 2 / c.smoothTime
  const x = scroll.current - scroll.target
  const e = Math.exp(-w * dt)
  const k = (scroll.velocity + w * x) * dt
  scroll.current = scroll.target + (x + k) * e
  scroll.velocity = (scroll.velocity - w * k) * e
}
