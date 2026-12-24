/**
 * Every visual constant lives here. The dev-only Leva panel mutates this
 * object in place (no React re-renders); frame loops read from it directly.
 */
export const config = {
  camera: {
    fov: 45,
    position: [0, 0.25, 9.6] as [number, number, number],
    lookAt: [0, 0, 0] as [number, number, number],
  },
  background: {
    base: '#030308',
    cornerA: '#3a7480', // top right, teal
    cornerB: '#57398a', // bottom left, violet
    cornerC: '#0e1f3c', // top left, deep blue
    cornerStrength: 0.62,
    cornerSize: 0.6,
    drift: 0.04,
  },
  fog: { color: '#05060c', density: 0.035 },
  spine: {
    spacing: 1.42, // vertebra-local units between vertebrae (body height + disc)
    scale: 0.72,
    pivotZ: 0.7, // spine axis sits between body and canal
    cardStep: 1.4, // world y per card: spine moves with the spiral
    cardAngle: 60, // degrees per card: spine rotates with the spiral
    twistPerVertebra: 0.24, // radians of gradual axial twist per segment
    tilt: 0.045, // random tilt per vertebra
    sway: 0.16, // fixed anatomical S-curve
    variation: 0.14, // random process-length stretch
    discColor: '#1a0f24',
    color: '#07070c',
    roughness: 0.34,
    metalness: 0.72,
    clearcoat: 0.5,
    clearcoatRoughness: 0.22,
    iridescence: 1.0,
    iridescenceIOR: 1.6,
    filmMin: 520, // nm, thin-film thickness range -> teal / violet / magenta
    filmMax: 780,
    filmNoise: 1.1,
    envIntensity: 0.55,
    rimColorA: '#2fc9d0',
    rimColorB: '#d14bd8',
    rimPower: 4.5,
    rimStrength: 0.9,
    cavity: 0.85, // how much the baked cavity occlusion darkens
    bump: 0.05, // fine bone pitting (shader only)
    patchCool: '#35b4ff', // soft light patches on upward faces
    patchWarm: '#ff4fae', // and on downward faces
    patchStrength: 1.25,
    glitter: 1.0, // granular sparkle on the vertebral bodies
    bodyTint: '#3a1d3e', // faint warm sheen on the vertebral body
  },
  lights: {
    key: '#8fa6ff',
    keyIntensity: 0.9,
    rimA: '#28d8c8',
    rimAIntensity: 1.0,
    rimB: '#e040c0',
    rimBIntensity: 2.2,
    fill: '#3b2b6a',
    fillIntensity: 0.4,
    envNeutral: 0.35, // 0 = coloured light strips, 1 = white strips (thin film does all the colour)
  },
  coral: {
    count: 220000, // total coral discs across templates (applies on reload)
    clusterEvery: 1.3, // a coral cluster on every Nth vertebra (on average)
    pointSize: 0.033,
    // colour follows height in the scene: cool above, warm below
    coolDeep: '#3b2a9c',
    coolLight: '#7f8cff',
    warmDeep: '#8e1f86',
    warmLight: '#ff5fb4',
    fleck: '#ffc27a', // scattered gold discs
    brightness: 1.25,
    sway: 0.16,
    swaySpeed: 0.32,
    drag: 0.55, // radians the free ends trail behind a fast turn,
    driftCount: 2600,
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
    smoothTime: 0.42, // seconds; larger = heavier, softer
    commit: 0.18, // fraction of a card that commits to the next one
    throwTime: 0.22, // seconds of release speed carried after a drag
    wheelSpeed: 0.0022,
    dragSpeed: 0.006,
    snapDelay: 0.14, // seconds after input stops before settling
    velocityForEffects: 5.0, // cards/second that counts as "full speed"
  },
  motion: {
    lag: 0.055, // seconds of delay per world unit away from the centre: twists the spine
    maxTwist: 0.8, // radians, soft limit of that twist
    bend: 0.42, // how far the ends bow when moving fast
    wave: 0.17, // idle undulation, world units
    waveSpeed: 0.42,
    idleTurn: 0.1, // radians of slow back-and-forth turn
    flexStiffness: 24,
    flexDamping: 2.6, // below 2*sqrt(stiffness), so it overshoots a little
    parallaxX: 0.7,
    parallaxY: 0.4,
    pointerEase: 2.6,
    drift: 0.14, // hand-held camera drift
    dolly: 0.7, // camera eases back at speed
    roll: 0.03,
  },
  ambient: {
    tint: '#6a4fb8', // later: eased towards the front photo's dominant colour
    intensity: 0.25,
  },
}

export type SceneConfig = typeof config

/** Bumped by the dev panel whenever a value changes, so materials re-sync only then. */
export const configMeta = { version: 0 }

/**
 * Dev only: ?cfg=spine.filmMin:480,coral.sway:0.1 overrides values at load,
 * so variants can be compared side by side in screenshots.
 */
if (import.meta.env.DEV) {
  const raw = new URLSearchParams(location.search).get('cfg')
  if (raw) {
    for (const pair of raw.split(',')) {
      const [path, value] = pair.split(':')
      const [section, key] = path.split('.')
      const sec = (config as unknown as Record<string, Record<string, unknown>>)[section]
      if (sec && key in sec) sec[key] = typeof sec[key] === 'number' ? Number(value) : value.startsWith('#') ? value : '#' + value
    }
  }
}
