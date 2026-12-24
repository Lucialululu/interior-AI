/**
 * Every visual constant lives here. The dev-only Leva panel mutates this
 * object in place (no React re-renders); frame loops read from it directly.
 */
export const config = {
  camera: {
    fov: 32,
    position: [0, 0.6, 15] as [number, number, number],
    lookAt: [0, 0, 0] as [number, number, number],
  },
  background: {
    base: '#030308',
    cornerA: '#1d5a5c', // top right, teal
    cornerB: '#3a1f63', // bottom left, violet
    cornerC: '#0e1f3c', // top left, deep blue
    cornerStrength: 0.3,
    cornerSize: 0.62,
    drift: 0.04,
  },
  fog: { color: '#05060c', density: 0.035 },
  spine: {
    spacing: 1.32, // vertical distance between vertebrae (body height + disc)
    scale: 1.0,
    count: 18, // instances kept alive; recycled as you scroll
    twistPerVertebra: 0.06, // radians of gradual axial twist per segment
    tilt: 0.05, // random tilt per vertebra
    variation: 0.12, // random process-length stretch
    color: '#07070c',
    roughness: 0.16,
    metalness: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    iridescence: 1.0,
    iridescenceIOR: 1.6,
    filmMin: 520, // nm, thin-film thickness range -> teal / violet / magenta
    filmMax: 780,
    filmNoise: 1.1,
    envIntensity: 1.35,
    rimColorA: '#38e0d4',
    rimColorB: '#d14bd8',
    rimPower: 3.2,
    rimStrength: 1.4,
    cavity: 0.85, // how much the baked cavity occlusion darkens
    bump: 0.045, // fine bone pitting (shader only)
    bodyTint: '#3a1d3e', // faint warm sheen on the vertebral body
  },
  lights: {
    key: '#8fa6ff',
    keyIntensity: 2.0,
    rimA: '#28d8c8',
    rimAIntensity: 4.5,
    rimB: '#e040c0',
    rimBIntensity: 4.0,
    fill: '#3b2b6a',
    fillIntensity: 0.4,
  },
  coral: {
    count: 60000,
    clusterEvery: 2, // a coral cluster on every Nth vertebra (on average)
    pointSize: 0.032,
    colorBase: '#4b2fa8',
    colorMid: '#3f6fe0',
    colorHot: '#e0539e',
    colorTip: '#ffcf7a',
    brightness: 1.15,
    sway: 0.06,
    swaySpeed: 0.35,
    driftCount: 2500,
    mousePush: 0.55,
  },
  post: {
    bloomIntensity: 0.55,
    bloomThreshold: 0.72,
    bloomSmoothing: 0.25,
    bloomRadius: 0.72,
    vignetteOffset: 0.28,
    vignetteDarkness: 0.72,
    grain: 0.07,
    chromaticMax: 0.0035, // at full scroll speed
    exposure: 1.0,
  },
  scroll: {
    damping: 6.0, // frame-rate independent smoothing (per second)
    wheelSpeed: 0.0022,
    dragSpeed: 0.006,
    snapDelay: 0.18, // seconds after input stops before settling
    velocityForEffects: 6.0, // vertebrae/second that counts as "full speed"
  },
  ambient: {
    tint: '#6a4fb8', // later: eased towards the front photo's dominant colour
    intensity: 0.25,
  },
}

export type SceneConfig = typeof config

/** Bumped by the dev panel whenever a value changes, so materials re-sync only then. */
export const configMeta = { version: 0 }
