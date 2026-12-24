import { palette } from '../scene/palette'

/**
 * Where the scene is between screens. GSAP moves these (see director.ts) and
 * the frame loops read them; never React state.
 */
export const stage = {
  /** world height above which there is no spine; ENDLESS when it runs off screen */
  top: -9,
  /** camera offset sideways, world units: makes room for text beside the spine */
  pan: 0,
  /** camera distance multiplier */
  distance: 1,
  /** 0 = cards scattered and gone, 1 = spiral assembled */
  cards: 0,
  /** 0 = the full spiral, 1 = a small endless coil close round the spine (room list) */
  coil: 1,
  /** 0 = in the spiral, 1 = the open photo fills its place */
  open: 0,
  /** opacity of the open photo */
  photo: 1,
  openId: '',
  /** where the open photo belongs, in window pixels; measured from the page */
  rect: { x: 0, y: 0, w: 1, h: 1 },
  /** particles gather round this point (-1..1, y up) */
  pullX: 0,
  pullY: 0,
  pull: 0,
  /** how strongly the light takes on `light` beyond its usual share */
  tint: 0,
  /** colour the light eases toward: the front photo's, or a choice being pointed at */
  light: palette.slate,
}
export const ENDLESS = 13

/** Size of the spine at world height y: 1, tapering to 0 at the top end. */
export function spineSize(y: number) {
  const t = Math.min(1, Math.max(0, (stage.top - y) / 2.6))
  return t * t * (3 - 2 * t)
}
