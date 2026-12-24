import * as THREE from 'three'

/**
 * Per-frame spine layout, written by <Spine> and read by coral and (later)
 * cards. Plain mutable data: no React state in the frame loop.
 */
export const SLOTS = 20
export const spineState = {
  /** world transform of each slot's vertebra (already includes group transform) */
  matrices: Array.from({ length: SLOTS }, () => new THREE.Matrix4()),
  /** which vertebra index k occupies each slot */
  index: new Int32Array(SLOTS).fill(-99999),
  /** rotation of the whole spine around Y, radians */
  rotation: 0,
  /** world y offset of the whole spine */
  shift: 0,
}

/** Deterministic per-vertebra random in [0,1). */
export function rand(k: number, salt: number) {
  let h = Math.imul(k ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 0x632be5ab, 0xc2b2ae35)
  h ^= h >>> 15
  h = Math.imul(h, 0x27d4eb2f)
  h ^= h >>> 13
  return (h >>> 0) / 4294967296
}
