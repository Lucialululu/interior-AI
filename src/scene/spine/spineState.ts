import * as THREE from 'three'
import { config } from '../scene.config'
import { motion } from '../../state/motion'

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
  /** world y of each slot's vertebra */
  y: new Float32Array(SLOTS),
  /** half the visible height at the spine, world units */
  viewHalf: 5,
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

/** Sideways path of the column at world height y: idle undulation plus the bow at speed. Cards follow it too. */
export function spinePathX(y: number, t: number) {
  const m = config.motion
  const w = t * m.waveSpeed
  const wave = m.wave * (Math.sin(y * 0.55 - w * 1.6) + 0.4 * Math.sin(y * 0.23 + w))
  return (wave + motion.flex * m.bend * (y * y * 0.0625 - 0.25)) * motion.amount
}
