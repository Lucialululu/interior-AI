/**
 * Coral growth. Each template is one colony in vertebra-local space: noisy
 * branches fork outward from an anchor, and every branch end carries lobes,
 * so colonies read as billowing heads on a branching frame. The frame and
 * lobes are covered in small discs of very mixed size, thinning into a halo
 * of loose discs.
 *
 * Output per point:
 *   offset (xyz)           position in vertebra-local space
 *   params.x  size         relative disc size
 *   params.y  tone         0 deep .. 1 light, drives the colour ramp
 *   params.z  free         0 rooted .. 1 free: how much it sways and trails
 *   params.w  drift        0 attached, >0 loose particle (value = phase seed)
 */
export type CoralTemplate = {
  offsets: Float32Array
  params: Float32Array
  /** outward surface normal of the lobe or branch at each point (form shading) */
  normals: Float32Array
}

type V3 = [number, number, number]

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}

/** Anchors in vertebra-local space (see scripts/generate-vertebra.ts), with an outward direction. */
const ANCHORS: { p: V3; d: V3 }[] = [
  { p: [1.5, 0.4, 1.9], d: [1, 0.3, 0.3] }, // right transverse process
  { p: [-1.5, 0.4, 1.9], d: [-1, 0.3, 0.3] }, // left transverse process
  { p: [0, -0.5, 2.9], d: [0.2, 0.1, 1] }, // spinous process
  { p: [1.0, 0, 0.3], d: [1, 0.1, -0.2] }, // right side of body
  { p: [-1.0, 0, 0.3], d: [-1, 0.1, -0.2] }, // left side of body
]

export function growCoralTemplate(seed: number, target: number): CoralTemplate {
  const rnd = mulberry32(seed * 9973 + 17)
  const randDir = (): V3 => {
    const u = rnd() * 2 - 1
    const th = rnd() * Math.PI * 2
    const s = Math.sqrt(1 - u * u)
    return [s * Math.cos(th), u, s * Math.sin(th)]
  }
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(rnd() * Math.PI * 2)

  type Blob = { p: V3; r: number; free: number; tone: number }
  const blobs: Blob[] = []
  const anchor = ANCHORS[(seed - 1) % ANCHORS.length]
  const REACH = 2.6

  const freeAt = (p: V3) =>
    Math.min(1, Math.hypot(p[0] - anchor.p[0], p[1] - anchor.p[1], p[2] - anchor.p[2]) / REACH)

  /** a head: one main lobe with smaller ones budding from its surface */
  function head(p: V3, r: number) {
    const tone = rnd()
    blobs.push({ p, r, free: freeAt(p), tone })
    const buds = 4 + Math.floor(rnd() * 4)
    for (let i = 0; i < buds; i++) {
      const d = randDir()
      const q: V3 = [p[0] + d[0] * r, p[1] + d[1] * r * 0.85, p[2] + d[2] * r]
      blobs.push({ p: q, r: r * (0.35 + rnd() * 0.35), free: freeAt(q), tone: tone + (rnd() - 0.5) * 0.5 })
    }
  }

  function grow(p: V3, d: V3, len: number, r: number, depth: number) {
    const stepLen = 0.09
    const steps = Math.max(3, Math.round(len / stepLen))
    let pos = p
    let dir = d
    const phase = rnd() * 10
    for (let i = 0; i < steps; i++) {
      const w = randDir()
      const bend = Math.sin(phase + i * 0.55) * 0.12
      dir = norm([dir[0] + w[0] * 0.2 + bend, dir[1] + w[1] * 0.2 + 0.03, dir[2] + w[2] * 0.2 - bend])
      pos = [pos[0] + dir[0] * stepLen, pos[1] + dir[1] * stepLen, pos[2] + dir[2] * stepLen]
      blobs.push({ p: pos, r: r * (1 - (0.4 * i) / steps), free: freeAt(pos), tone: 0.15 + rnd() * 0.3 })
      if (depth < 2 && i > 1 && rnd() < 0.2) {
        const s = randDir()
        grow(pos, norm([dir[0] + s[0], dir[1] + s[1], dir[2] + s[2]]), len * (0.45 + rnd() * 0.3), r * 0.8, depth + 1)
      }
    }
    head(pos, (0.2 + rnd() * 0.22) * (depth === 0 ? 1.3 : 1))
  }

  const trunks = 4 + Math.floor(rnd() * 3)
  for (let i = 0; i < trunks; i++) {
    const j = randDir()
    const d = norm([anchor.d[0] + j[0] * 0.75, anchor.d[1] + j[1] * 0.85, anchor.d[2] + j[2] * 0.75])
    grow([anchor.p[0] + j[0] * 0.12, anchor.p[1] + j[1] * 0.12, anchor.p[2] + j[2] * 0.12], d, 1.0 + rnd() * 1.1, 0.12 + rnd() * 0.05, 0)
  }

  const offsets = new Float32Array(target * 3)
  const params = new Float32Array(target * 4)
  const normals = new Float32Array(target * 3)

  // pick blobs in proportion to surface area
  const cumulative = new Float64Array(blobs.length)
  let total = 0
  for (let i = 0; i < blobs.length; i++) cumulative[i] = total += blobs[i].r * blobs[i].r
  const pick = () => {
    const x = rnd() * total
    let lo = 0
    let hi = blobs.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (cumulative[mid] < x) lo = mid + 1
      else hi = mid
    }
    return blobs[lo]
  }

  for (let n = 0; n < target; n++) {
    const b = pick()
    const d = randDir()
    const kind = rnd()
    // mostly a rough shell; some float just off it; a few drift away
    const halo = kind > 0.76
    const loose = kind > 0.955
    const rr = b.r * (0.8 + 0.2 * rnd() + 0.07 * gauss()) + (halo ? Math.pow(rnd(), 2.6) * 1.05 : 0)
    offsets[n * 3] = b.p[0] + d[0] * rr
    offsets[n * 3 + 1] = b.p[1] + d[1] * rr
    offsets[n * 3 + 2] = b.p[2] + d[2] * rr
    normals.set(d, n * 3)
    // few large discs, many small
    params[n * 4] = (0.42 + 1.25 * Math.pow(rnd(), 3.2)) * (halo ? 0.75 : 1)
    params[n * 4 + 1] = Math.min(1, Math.max(0, b.tone + (rnd() - 0.5) * 0.7))
    params[n * 4 + 2] = Math.min(1, b.free + (halo ? 0.25 : 0))
    params[n * 4 + 3] = loose ? 0.05 + rnd() : 0
  }
  return { offsets, params, normals }
}
