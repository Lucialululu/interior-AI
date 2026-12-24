import * as THREE from 'three'

const SIZE = 64
let shared: THREE.Data3DTexture | null = null

/** Tiling 64^3 random lattice for glslNoiseTextured. Shared for the app's lifetime. */
export function noiseTexture() {
  if (shared) return shared
  const data = new Uint8Array(SIZE ** 3)
  let a = 0x2f6e2b1
  for (let i = 0; i < data.length; i++) {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    data[i] = (t ^ (t >>> 14)) & 255
  }
  const tex = new THREE.Data3DTexture(data, SIZE, SIZE, SIZE)
  tex.format = THREE.RedFormat
  tex.minFilter = tex.magFilter = THREE.LinearFilter
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping
  tex.unpackAlignment = 1
  tex.needsUpdate = true
  return (shared = tex)
}
