/**
 * Procedural vertebra generator.
 *
 * Models one stylised thoracic/lumbar vertebra as a signed distance field
 * (smooth unions of anatomical parts), polygonises it with surface nets,
 * bakes SDF-based cavity occlusion into vertex colours, and writes
 * assets/vertebra.glb.
 *
 * Axes: +Y up the spine, -Z anterior (body), +Z posterior (spinous process).
 * Vertex colour channels: R = cavity occlusion (1 open, 0 deep crevice),
 *                         G = region (0 body .. 1 processes),
 *                         B = distance from centre, normalised (for per-instance stretch).
 *
 * Run: npm run gen:vertebra
 */
import { Document, NodeIO } from '@gltf-transform/core'
import { simplify, weld } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
import { mkdirSync } from 'node:fs'

type V3 = [number, number, number]

// ---------- noise ----------
function hash(x: number, y: number, z: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h & 0xffffff) / 0xffffff
}
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
function vnoise(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  const xf = x - xi, yf = y - yi, zf = z - zi
  const u = fade(xf), v = fade(yf), w = fade(zf)
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  const c = (dx: number, dy: number, dz: number) => hash(xi + dx, yi + dy, zi + dz)
  return (
    l(
      l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
      l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v),
      w,
    ) * 2 - 1
  )
}
function fbm(x: number, y: number, z: number, oct: number): number {
  let a = 0.5, s = 0, f = 1
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x * f + i * 17.1, y * f - i * 9.3, z * f + i * 3.7)
    f *= 2.07
    a *= 0.5
  }
  return s
}

// ---------- sdf primitives ----------
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
function smin(a: number, b: number, k: number): number {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1)
  return b + (a - b) * h - k * h * (1 - h)
}
function smax(a: number, b: number, k: number): number {
  return -smin(-a, -b, k)
}
/** Round cone (tapered capsule) between a (radius ra) and b (radius rb). */
function sdRoundCone(px: number, py: number, pz: number, a: V3, b: V3, ra: number, rb: number): number {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2]
  const pax = px - a[0], pay = py - a[1], paz = pz - a[2]
  const l2 = bax * bax + bay * bay + baz * baz
  const rr = ra - rb
  const a2 = l2 - rr * rr
  const il2 = 1 / l2
  const y = pax * bax + pay * bay + paz * baz
  const z = y - l2
  const xx = pax * l2 - bax * y, xy = pay * l2 - bay * y, xz = paz * l2 - baz * y
  const x2 = xx * xx + xy * xy + xz * xz
  const y2 = y * y * l2
  const z2 = z * z * l2
  const k = Math.sign(rr) * rr * rr * x2
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - rb
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - ra
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - ra
}
/** Chain of round cones through points with radii. */
function sdChain(px: number, py: number, pz: number, pts: V3[], rs: number[], k: number): number {
  let d = 1e9
  for (let i = 0; i < pts.length - 1; i++) {
    const s = sdRoundCone(px, py, pz, pts[i], pts[i + 1], rs[i], rs[i + 1])
    d = i === 0 ? s : smin(d, s, k)
  }
  return d
}
function sdTorusY(px: number, py: number, pz: number, c: V3, R: number, r: number, ySquash: number): number {
  const x = px - c[0], y = (py - c[1]) / ySquash, z = pz - c[2]
  const q = Math.hypot(x, z) - R
  return (Math.hypot(q, y) - r) * Math.min(1, ySquash)
}
function sdSphere(px: number, py: number, pz: number, c: V3, r: number): number {
  return Math.hypot(px - c[0], py - c[1], pz - c[2]) - r
}

// ---------- the vertebra ----------
const BODY_H = 0.52 // half height
const CANAL: V3 = [0, 0.02, 1.42]

function sdBody(px: number, py: number, pz: number): number {
  // Kidney-shaped cylinder: wider laterally, waisted in the middle, flared rims.
  const t = clamp(py / BODY_H, -1, 1)
  const waist = 0.76 + 0.24 * Math.pow(Math.abs(t), 2.6)
  const sx = 1.16
  const qx = px / sx, qz = pz
  // flatten the posterior face so the canal sits snug behind it
  const kidney = 0.18 * Math.exp(-((px * px) / 0.35)) * clamp((pz + 0.2) / 1.2, 0, 1)
  const r = 1.0 * waist - kidney
  const dxz = Math.hypot(qx, qz) - r
  const dy = Math.abs(py) - BODY_H
  const outside = Math.hypot(Math.max(dxz, 0), Math.max(dy, 0))
  const inside = Math.min(Math.max(dxz, dy), 0)
  let d = (outside + inside) * 0.92 - 0.06
  // endplate lips (raised ring) and slightly cupped endplates
  const lipT = sdTorusY(px / sx, Math.abs(py), pz, [0, BODY_H - 0.02, 0], 0.94, 0.055, 1)
  d = smin(d, lipT, 0.05)
  const cup = sdSphere(px / sx, Math.abs(py), pz, [0, BODY_H + 2.2, 0.0], 2.27)
  d = smax(d, -cup, 0.08)
  return d
}

function sdVertebra(px: number, py: number, pz: number): number {
  // gentle large-scale organic warp, so nothing reads as a perfect primitive
  const wx = px + 0.05 * vnoise(px * 0.9 + 3.1, py * 0.9, pz * 0.9)
  const wy = py + 0.05 * vnoise(px * 0.9, py * 0.9 + 7.7, pz * 0.9)
  const wz = pz + 0.05 * vnoise(px * 0.9, py * 0.9, pz * 0.9 + 1.3)
  px = wx; py = wy; pz = wz

  let d = sdBody(px, py, pz)

  // Neural arch: a tall elliptical ring around the canal (pedicles + laminae)
  const arch = sdTorusY(px, py, pz, CANAL, 0.64, 0.2, 1.7)
  d = smin(d, arch, 0.22)

  const ax = Math.abs(px) // bilateral symmetry for paired processes

  // Pedicles (thicken the arch where it meets the body)
  const ped = sdRoundCone(ax, py * 0.85, pz, [0.55, 0.05, 0.62], [0.64, 0.05, 1.22], 0.3, 0.25)
  d = smin(d, ped, 0.18)

  // Transverse processes: sweep out, back and slightly up, with a club tip
  const fy = 1.9 // flatten vertically: blade-like cross-section
  const tp = sdChain(
    ax, py * fy, pz,
    [[0.6, 0.1 * fy, 1.4], [1.05, 0.2 * fy, 1.62], [1.48, 0.38 * fy, 1.92], [1.8, 0.66 * fy, 2.16]],
    [0.46, 0.4, 0.33, 0.2],
    0.14,
  ) / fy
  d = smin(d, tp, 0.22)

  // Superior articular processes (up) with a flattened facet cap
  // plate-like: thin in x, broad in z, with the facet face looking inward-back
  const sap = sdRoundCone(ax * 1.9, py, pz * 0.8, [0.6 * 1.9, 0.2, 1.62 * 0.8], [0.62 * 1.9, 0.7, 1.74 * 0.8], 0.28, 0.24) / 1.9
  d = smin(d, sap, 0.14)
  // Inferior articular processes (down and back)
  const iap = sdRoundCone(ax * 1.9, py, pz * 0.8, [0.46 * 1.9, -0.1, 1.98 * 0.8], [0.42 * 1.9, -0.7, 2.22 * 0.8], 0.26, 0.2) / 1.9
  d = smin(d, iap, 0.14)

  // Spinous process: a long, laterally compressed blade angled down and back
  const bxk = 2.9
  const bx = px * bxk // compress in x -> blade
  const sp = sdChain(
    bx, py, pz,
    [[0, 0.14, 1.95], [0, -0.04, 2.4], [0, -0.32, 2.82], [0, -0.78, 3.12]],
    [0.52, 0.42, 0.34, 0.24],
    0.14,
  ) / bxk
  const spTip = sdSphere(bx, py, pz, [0, -0.84, 3.14], 0.25) / bxk
  d = smin(d, smin(sp, spTip, 0.1), 0.18)

  // Ridges where the laminae meet the spinous process
  const ridge = sdRoundCone(ax, py, pz, [0.5, 0.42, 1.75], [0.12, 0.28, 2.05], 0.09, 0.08)
  d = smin(d, ridge, 0.1)

  // Spinal canal (vertical bore), carved out smoothly
  const canal = Math.hypot(px - CANAL[0], pz - CANAL[2]) - 0.44
  d = smax(d, -canal, 0.1)

  // Foramina on the body for a little bone character (nutrient holes)
  const hole = sdSphere(ax, py, pz, [0.32, 0.0, -0.98], 0.07)
  d = smax(d, -hole, 0.05)

  // Bone surface: low-frequency lumps + fine pitted texture
  d += 0.035 * fbm(px * 1.9, py * 1.9, pz * 1.9, 3)
  return d
}

// region weight: 0 on the body, 1 out on the processes
function region(px: number, _py: number, pz: number): number {
  const body = Math.hypot(px / 1.16, pz) < 1.05 ? 0 : 1
  return body * clamp((Math.hypot(px, pz - 0.6) - 0.9) / 1.4, 0, 1) + (1 - body) * 0
}

// ---------- surface nets ----------
const H = Number(process.env.VERTEBRA_H ?? 0.024)
const MIN: V3 = [-2.7, -1.45, -1.25]
const MAX: V3 = [2.7, 1.15, 4.1]
const nx = Math.ceil((MAX[0] - MIN[0]) / H) + 1
const ny = Math.ceil((MAX[1] - MIN[1]) / H) + 1
const nz = Math.ceil((MAX[2] - MIN[2]) / H) + 1
console.log(`grid ${nx}x${ny}x${nz} = ${(nx * ny * nz / 1e6).toFixed(1)}M samples, h=${H}`)

const t0 = performance.now()
const field = new Float32Array(nx * ny * nz)
const idx = (i: number, j: number, k: number) => i + nx * (j + ny * k)
for (let k = 0; k < nz; k++) {
  const z = MIN[2] + k * H
  for (let j = 0; j < ny; j++) {
    const y = MIN[1] + j * H
    for (let i = 0; i < nx; i++) {
      field[idx(i, j, k)] = sdVertebra(MIN[0] + i * H, y, z)
    }
  }
}
console.log(`sampled in ${((performance.now() - t0) / 1000).toFixed(1)}s`)

const cellVert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1)
const cidx = (i: number, j: number, k: number) => i + (nx - 1) * (j + (ny - 1) * k)
const pos: number[] = []
const corners: V3[] = [
  [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
]
const edges: [number, number][] = [
  [0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7],
]
const cv = new Float32Array(8)
for (let k = 0; k < nz - 1; k++)
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      let mask = 0
      for (let c = 0; c < 8; c++) {
        const [di, dj, dk] = corners[c]
        cv[c] = field[idx(i + di, j + dj, k + dk)]
        if (cv[c] < 0) mask |= 1 << c
      }
      if (mask === 0 || mask === 255) continue
      let sx = 0, sy = 0, sz = 0, n = 0
      for (const [a, b] of edges) {
        const va = cv[a], vb = cv[b]
        if (va < 0 === vb < 0) continue
        const t = va / (va - vb)
        const A = corners[a], B = corners[b]
        sx += A[0] + (B[0] - A[0]) * t
        sy += A[1] + (B[1] - A[1]) * t
        sz += A[2] + (B[2] - A[2]) * t
        n++
      }
      cellVert[cidx(i, j, k)] = pos.length / 3
      pos.push(MIN[0] + (i + sx / n) * H, MIN[1] + (j + sy / n) * H, MIN[2] + (k + sz / n) * H)
    }

const tris: number[] = []
function quad(a: number, b: number, c: number, d: number, flip: boolean) {
  if (a < 0 || b < 0 || c < 0 || d < 0) return
  if (flip) tris.push(a, d, c, a, c, b)
  else tris.push(a, b, c, a, c, d)
}
for (let k = 1; k < nz - 1; k++)
  for (let j = 1; j < ny - 1; j++)
    for (let i = 1; i < nx - 1; i++) {
      const v0 = field[idx(i, j, k)]
      const in0 = v0 < 0
      // x edge
      if (i < nx - 1 && in0 !== field[idx(i + 1, j, k)] < 0)
        quad(cellVert[cidx(i, j - 1, k - 1)], cellVert[cidx(i, j, k - 1)], cellVert[cidx(i, j, k)], cellVert[cidx(i, j - 1, k)], !in0)
      // y edge
      if (j < ny - 1 && in0 !== field[idx(i, j + 1, k)] < 0)
        quad(cellVert[cidx(i - 1, j, k - 1)], cellVert[cidx(i - 1, j, k)], cellVert[cidx(i, j, k)], cellVert[cidx(i, j, k - 1)], !in0)
      // z edge
      if (k < nz - 1 && in0 !== field[idx(i, j, k + 1)] < 0)
        quad(cellVert[cidx(i - 1, j - 1, k)], cellVert[cidx(i, j - 1, k)], cellVert[cidx(i, j, k)], cellVert[cidx(i - 1, j, k)], !in0)
    }

const vCount = pos.length / 3
console.log(`${vCount} vertices, ${tris.length / 3} triangles`)

// Taubin smoothing (shrink-free) to remove surface-nets stair-stepping on flat areas
{
  const nbr: number[][] = Array.from({ length: vCount }, () => [])
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t], b = tris[t + 1], c = tris[t + 2]
    nbr[a].push(b, c); nbr[b].push(a, c); nbr[c].push(a, b)
  }
  const tmp = new Float64Array(pos.length)
  const pass = (lambda: number) => {
    for (let v = 0; v < vCount; v++) {
      const n = nbr[v]
      if (!n.length) { tmp[v * 3] = pos[v * 3]; tmp[v * 3 + 1] = pos[v * 3 + 1]; tmp[v * 3 + 2] = pos[v * 3 + 2]; continue }
      let sx = 0, sy = 0, sz = 0
      for (const u of n) { sx += pos[u * 3]; sy += pos[u * 3 + 1]; sz += pos[u * 3 + 2] }
      const inv = 1 / n.length
      for (let a = 0; a < 3; a++) {
        const avg = a === 0 ? sx * inv : a === 1 ? sy * inv : sz * inv
        tmp[v * 3 + a] = pos[v * 3 + a] + lambda * (avg - pos[v * 3 + a])
      }
    }
    for (let i = 0; i < pos.length; i++) pos[i] = tmp[i]
  }
  for (let it = 0; it < 3; it++) { pass(0.5); pass(-0.53) }
}

// Normals from SDF gradient; cavity occlusion from SDF probes along the normal.
const normals = new Float32Array(vCount * 3)
const colors = new Float32Array(vCount * 4)
const e = H * 0.5
for (let v = 0; v < vCount; v++) {
  const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]
  let gx = sdVertebra(x + e, y, z) - sdVertebra(x - e, y, z)
  let gy = sdVertebra(x, y + e, z) - sdVertebra(x, y - e, z)
  let gz = sdVertebra(x, y, z + e) - sdVertebra(x, y, z - e)
  const gl = Math.hypot(gx, gy, gz) || 1
  gx /= gl; gy /= gl; gz /= gl
  normals.set([gx, gy, gz], v * 3)
  let occ = 0, w = 1, wsum = 0
  for (let s = 1; s <= 5; s++) {
    const dist = 0.045 * s
    const dd = sdVertebra(x + gx * dist, y + gy * dist, z + gz * dist)
    occ += w * clamp(dd / dist, 0, 1)
    wsum += w
    w *= 0.7
  }
  const ao = Math.pow(clamp(occ / wsum, 0, 1), 1.6)
  const reg = region(x, y, z)
  const rad = clamp(Math.hypot(x, z - 0.8) / 3.0, 0, 1)
  colors.set([ao, reg, rad, 1], v * 4)
}

// ---------- write glb ----------
const doc = new Document()
const buffer = doc.createBuffer()
const prim = doc
  .createPrimitive()
  .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buffer))
  .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(normals).setBuffer(buffer))
  .setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(colors).setBuffer(buffer))
  .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(tris)).setBuffer(buffer))
const mesh = doc.createMesh('vertebra').addPrimitive(prim)
const node = doc.createNode('vertebra').setMesh(mesh)
doc.createScene('scene').addChild(node)
doc.getRoot().getAsset().generator = 'interior-gallery procedural vertebra (scripts/generate-vertebra.ts)'

mkdirSync('assets', { recursive: true })
// Simplify: the spine shows ~18 at once, and fine detail lives in the shader.
await MeshoptSimplifier.ready
const ratio = Number(process.env.VERTEBRA_RATIO ?? 0.3)
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.0015 }))
const outTris = (doc.getRoot().listMeshes()[0].listPrimitives()[0].getIndices()!.getCount() / 3) | 0
console.log(`simplified to ${outTris} triangles`)

const out = process.env.VERTEBRA_OUT ?? 'assets/vertebra.glb'
await new NodeIO().write(out, doc)
console.log(`wrote ${out} in ${((performance.now() - t0) / 1000).toFixed(1)}s`)
