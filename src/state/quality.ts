import { create } from 'zustand'

/**
 * How much the scene draws. Starts high and steps down only if the frame rate
 * calls for it: particles first, then resolution, then the glass, then glow.
 */
export const LEVELS = [
  { particles: 1, dpr: 2, refraction: 0.5, glass: true, bloom: true },
  { particles: 0.45, dpr: 2, refraction: 0.35, glass: true, bloom: true },
  { particles: 0.45, dpr: 1.35, refraction: 0.3, glass: true, bloom: true },
  { particles: 0.3, dpr: 1.35, refraction: 0.3, glass: false, bloom: true },
  { particles: 0.25, dpr: 1, refraction: 0.3, glass: false, bloom: false },
] as const

const touch = window.matchMedia('(pointer: coarse)').matches
// ?quality=0..4 holds one level, for comparing
const fixed = new URLSearchParams(location.search).get('quality')
const first = fixed ? Math.min(LEVELS.length - 1, Math.max(0, Number(fixed) || 0)) : touch ? 1 : 0

export const useQuality = create<{ level: number }>(() => ({ level: first }))
export const quality = () => LEVELS[useQuality.getState().level]

const WANTED = touch ? 36 : 48 // frames per second
const WINDOW = 2 // seconds per measurement
const SETTLE = 4 // seconds to ignore after a start or a change

let time = 0
let frames = 0
let ignore = SETTLE
let slow = 0
let before = 0 // fps before the first step down
let done = fixed !== null

/** Call once per frame with the real time since the last one. */
export function watchFrameRate(dt: number) {
  if (done) return
  // a hidden tab or a pause says nothing about speed
  if (dt > 0.4) {
    ignore = Math.max(ignore, 1)
    return
  }
  if (ignore > 0) {
    ignore -= dt
    time = frames = 0
    return
  }
  time += dt
  frames++
  if (time < WINDOW) return
  const fps = frames / time
  time = frames = 0
  const { level } = useQuality.getState()
  // fewer particles and a lower resolution made no difference: something else sets
  // the pace (a 30 Hz limit, say), so give the detail back and stop
  if (before && level >= first + 2 && fps < before * 1.1) {
    done = true
    return useQuality.setState({ level: first })
  }
  slow = fps < WANTED ? slow + 1 : 0
  if (slow < 2 || level === LEVELS.length - 1) return
  slow = 0
  before ||= fps
  ignore = SETTLE
  useQuality.setState({ level: level + 1 })
}
