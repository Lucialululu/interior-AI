import { lights, palette } from './palette'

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
    base: '#22323e',
    cornerA: palette.slate, // top right
    cornerB: '#4b2f37', // bottom left: maroon, lifted so it reads as light
    cornerC: palette.pine, // top left
    cornerStrength: 1.25,
    cornerSize: 0.6,
    drift: 0.04,
  },
  fog: { color: '#1a2731', density: 0.035 },
  spine: {
    spacing: 1.42, // vertebra-local units between vertebrae (body height + disc)
    scale: 0.72,
    pivotZ: 0.7, // spine axis sits between body and canal
    cardStep: 1.4, // world y per card: spine moves with the spiral
    narrowStep: 2.9, // on tall screens, where cards follow one another down instead of round
    cardAngle: 60, // degrees per card: spine rotates with the spiral
    twistPerVertebra: 0.24, // radians of gradual axial twist per segment
    tilt: 0.045, // random tilt per vertebra
    sway: 0.16, // fixed anatomical S-curve
    variation: 0.14, // random process-length stretch
    discColor: lights.teal,
    discOpacity: 0.16,
    color: '#f3f7f7', // tint of light passing through the glass
    transmission: 1.0, // 0 = solid bone, 1 = clear glass
    ior: 1.38,
    thickness: 0.9, // how strongly it bends what is behind it
    dispersion: 0, // colour split in the refraction; pretty but about 10% of the frame on Retina
    absorb: '#b9d2d2', // colour the glass takes on where it is deep
    absorbDistance: 5.0,
    surface: 0.2, // how much film and glitter sits on the glass
    roughness: 0.1,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    iridescence: 0.12,
    iridescenceIOR: 1.6,
    filmMin: 520, // nm, thin-film thickness range
    filmMax: 780,
    filmNoise: 1.1,
    envIntensity: 0.9,
    rimColorA: lights.teal,
    rimColorB: palette.pink,
    rimPower: 4.5,
    rimStrength: 0.9,
    cavity: 0.85, // how much the baked cavity occlusion darkens
    bump: 0.05, // fine bone pitting (shader only)
    patchCool: '#4f9c9b', // soft light patches on upward faces
    patchWarm: palette.pink, // and on downward faces
    patchStrength: 1.25,
    glitter: 1.0, // granular sparkle on the vertebral bodies
    bodyTint: palette.maroon, // faint warm sheen on the vertebral body
  },
  lights: {
    key: lights.slate,
    keyIntensity: 0.9,
    rimA: lights.teal,
    rimAIntensity: 1.0,
    rimB: palette.pink,
    rimBIntensity: 2.2,
    fill: palette.slate,
    fillIntensity: 0.4,
    envNeutral: 0.35, // 0 = coloured light strips, 1 = white strips (thin film does all the colour)
  },
  coral: {
    count: 220000, // total coral discs across templates (applies on reload)
    clusterEvery: 1.3, // a coral cluster on every Nth vertebra (on average)
    pointSize: 0.033,
    // colour follows height in the scene: cool above, warm below
    coolDeep: palette.pine,
    coolLight: '#6db3b1',
    warmDeep: '#6b2f3f',
    warmLight: '#e8879f',
    fleck: '#f6c3ce', // scattered pale pink discs
    brightness: 1.6,
    sway: 0.16,
    swaySpeed: 0.32,
    drag: 0.55, // radians the free ends trail behind a fast turn,
    driftCount: 2600,
    mousePush: 0.4,
  },
  cards: {
    radius: 3.2,
    area: 9.2, // square world units of the small cards, in the photo's own shape
    wide: 1.6, // width / height of every card in the spiral; opening one shows the whole photo
    wideArea: 15,
    spread: 5.1, // the spiral is an oval this wide (radius is its depth), so wide cards clear the front one
    narrowSpread: 4.4,
    sideTurn: 0.4, // radians the cards beside the front one turn back toward the viewer
    lift: 0.25, // raises the front card a little to leave room for its title
    faceFront: 0.4, // how much a card turns to the viewer near the front
    cornerRadius: 0.17,
    thickness: 0.11,
    bevel: 0.045,
    clearZone: 0.1, // cards from the front within which the photo is untouched
    paintBy: 0.85, // fully painted by this distance
    dabSize: 0.34, // brush dab size, world units
    warp: 0.3, // watery drift of the photo
    seeThrough: 0.92, // how much of the spine shows through away from the front
    refract: 0.09,
    edgeGlow: 0.95,
    dim: 0.9, // brightness of cards away from the front
    duotone: 0.5, // how far painted cards shift into the palette
    tilt: 0.16, // radians a hovered card leans toward the pointer
    hoverLift: 0.16, // and how far it comes forward
    bend: 0.07, // bow at speed
    textWidth: 3.1,
    wideText: 3.9, // titles under the wide cards
    textLift: 0.32, // how far the title floats in front of the card
    narrowScale: 1.16, // phones
  },
  coil: {
    // the same cards, small and close round the spine, on the room list
    radius: 2.85,
    scale: 0.6,
    angle: 0.8, // radians between cards
    step: 0.5, // world y per card
    paint: 0.22, // how far cards at the side still turn painterly
    turn: 0.26, // cards per second it winds by itself
    // on tall screens, where the list takes the lower half
    narrowScale: 0.74,
    narrowStep: 0.72,
    narrowLift: 2.7,
  },
  post: {
    saturation: 0.95, // of the scene; never touches the front photo
    msaa: 4, // at 1x pixel density (applies on reload)
    msaaRetina: 2, // on high-density screens, where pixels are already fine
    refractionScale: 0.5, // resolution of the buffer the glass looks through
    bloomIntensity: 0.55,
    bloomThreshold: 1.0,
    bloomSmoothing: 0.1,
    bloomRadius: 0.72,
    vignetteOffset: 0.28,
    vignetteDarkness: 0.72,
    grain: 0.16,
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
  fluid: {
    radius: 0.085, // size of the pointer's wake, in screen heights
    drag: 1.5, // how quickly the water calms
    fade: 1.6, // how quickly the light trail fades
    ripple: 0.06, // displacement of painted cards
    rippleFront: 0.012, // of the front photo: just enough to feel wet, always readable
    coral: 0.4, // how far the coral is carried
    trail: 0.3, // brightness of the light trail
  },
  cursor: {
    size: 30,
    openSize: 74,
    stiffness: 210,
    damping: 21,
    magnet: 0.32, // how far buttons lean toward the pointer
    magnetReach: 26, // px beyond a button's edge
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
    // corner light eases toward the front photo's own colour
    intensity: 0.22, // 0 = fixed corner colours, 1 = entirely the photo's
    ease: 1.1, // per second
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
