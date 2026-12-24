import * as THREE from 'three'

/** The five colours everything in the scene is mixed from. Photos keep their own. */
export const palette = {
  slate: '#2f4454',
  maroon: '#2e151b',
  pink: '#da7b93',
  teal: '#376e6f',
  pine: '#1c3334',
}

/** Lighter versions of the same hues, for light sources and highlights. */
export const lights = {
  pink: '#f0a3b5',
  teal: '#6fb5b3',
  slate: '#a9bfce',
}

/** A palette colour as a GLSL vec3 literal, in the linear space shaders work in. */
export function glslColor(hex: string, gain = 1) {
  const c = new THREE.Color(hex)
  return `vec3(${[c.r, c.g, c.b].map((v) => (v * gain).toFixed(4)).join(', ')})`
}
