import * as THREE from 'three'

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
  /** how strongly the light takes on `ambientTarget` beyond its usual share */
  tint: 0,
}
export const ENDLESS = 13

/** Size of the spine at world height y: 1, tapering to 0 at the top end. */
export const spineSize = (y: number) => THREE.MathUtils.smoothstep(stage.top - y, 0, 2.6)

/** Category whose pictures float beside the spine on the room list; null = all. */
export const preview = { room: null as string | null }
