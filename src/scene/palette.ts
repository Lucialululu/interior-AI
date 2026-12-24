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
  const linear = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return `vec3(${linear.map((v) => (v * gain).toFixed(4)).join(', ')})`
}
