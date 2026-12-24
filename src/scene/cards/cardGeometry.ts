import * as THREE from 'three'

/**
 * A rounded, bevelled slab whose size is decided in the shader, so one
 * geometry serves every aspect ratio with the same corner radius.
 *
 *   aSide  (xy) which side or corner, -1..1, times (half size - radius)
 *   aOut   (xy) outward direction of the outline at this point
 *   aRing  x: scale toward the centre, y: bevel extent 0..1, z: depth -1..1, w: normal z
 */
export function createCardGeometry() {
  const CORNER = 8
  const SIDE = 10
  const side: number[][] = []
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]]
  corners.forEach(([cx, cy], q) => {
    for (let i = 0; i <= CORNER; i++) {
      const a = (q + i / CORNER) * (Math.PI / 2)
      side.push([cx, cy, Math.cos(a), Math.sin(a)])
    }
    // straight run to the next corner, subdivided so the card can bend
    const [nx, ny] = corners[(q + 1) % 4]
    const a = (q + 1) * (Math.PI / 2)
    for (let i = 1; i < SIDE; i++) {
      const t = i / SIDE
      side.push([cx + (nx - cx) * t, cy + (ny - cy) * t, Math.cos(a), Math.sin(a)])
    }
  })
  const rings: number[][] = []
  const FACE = 8
  const BEVEL = 6
  for (let i = 0; i <= FACE; i++) rings.push([i / FACE, 0, 1, 1])
  for (let i = 1; i <= BEVEL; i++) {
    const a = (i / BEVEL) * (Math.PI / 2)
    rings.push([1, Math.sin(a), Math.cos(a), Math.cos(a)])
  }
  for (let i = rings.length - 1; i >= 0; i--) rings.push([rings[i][0], rings[i][1], -rings[i][2], -rings[i][3]])

  const n = side.length
  const aSide = new Float32Array(rings.length * n * 2)
  const aOut = new Float32Array(rings.length * n * 2)
  const aRing = new Float32Array(rings.length * n * 4)
  const index: number[] = []
  rings.forEach((r, j) => {
    side.forEach((s, i) => {
      const v = j * n + i
      aSide.set([s[0], s[1]], v * 2)
      aOut.set([s[2], s[3]], v * 2)
      aRing.set(r, v * 4)
      if (j < rings.length - 1) {
        const a = v
        const b = j * n + ((i + 1) % n)
        index.push(a, a + n, b, b, a + n, b + n)
      }
    })
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rings.length * n * 3), 3))
  g.setAttribute('aSide', new THREE.BufferAttribute(aSide, 2))
  g.setAttribute('aOut', new THREE.BufferAttribute(aOut, 2))
  g.setAttribute('aRing', new THREE.BufferAttribute(aRing, 4))
  g.setIndex(index)
  return g
}
