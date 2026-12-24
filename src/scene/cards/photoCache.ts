import * as THREE from 'three'
import { PHOTO_SIZES, type GalleryItem, type GallerySource } from '../../gallery/source'

const LEVELS = PHOTO_SIZES.length
/** Cards from the front within which each size is wanted, and beyond which it is dropped. */
const WANT = [7, 2, 0]
const KEEP = [10, 3, 1]
const MAX_LOADING = 3

type Slot = { texture: THREE.Texture | null; loading: boolean; failedAt: number }

/**
 * Keeps photo textures for the cards near the front: small versions first,
 * nearest first, sharper ones as a card approaches, and frees the far ones.
 */
export class PhotoCache {
  private slots: Slot[]
  private loading = 0
  private center = 0
  private disposed = false

  constructor(
    private items: GalleryItem[],
    private source: GallerySource,
    private gl: THREE.WebGLRenderer,
  ) {
    this.slots = Array.from({ length: items.length * LEVELS }, () => ({ texture: null, loading: false, failedAt: -Infinity }))
  }

  /** Sharpest version currently in memory, or null. */
  best(index: number) {
    for (let l = LEVELS - 1; l >= 0; l--) {
      const t = this.slots[index * LEVELS + l].texture
      if (t) return t
    }
    return null
  }

  /** Call once per frame. While moving fast only small versions are fetched. */
  update(center: number, fast: boolean) {
    this.center = center
    for (let i = 0; i < this.items.length; i++) {
      const d = Math.abs(i - center)
      for (let l = 0; l < LEVELS; l++) {
        const s = this.slots[i * LEVELS + l]
        if (s.texture && d > KEEP[l]) this.free(s)
      }
    }
    for (let l = 0; l < (fast ? 1 : LEVELS); l++)
      for (let d = 0; d <= WANT[l]; d++)
        for (let side = d === 0 ? 1 : -1; side <= 1; side += 2) {
          if (this.loading >= MAX_LOADING) return
          const i = center + d * side
          if (i >= 0 && i < this.items.length) this.load(i, l)
        }
  }

  private load(i: number, l: number) {
    const s = this.slots[i * LEVELS + l]
    if (s.texture || s.loading || performance.now() - s.failedAt < 5000) return
    s.loading = true
    this.loading++
    this.source
      .photo(this.items[i], l)
      .then((blob) => createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none' }))
      .then((bitmap) => {
        if (this.disposed || Math.abs(i - this.center) > KEEP[l]) return bitmap.close()
        const t = new THREE.Texture(bitmap)
        t.flipY = false
        t.colorSpace = THREE.SRGBColorSpace
        t.anisotropy = 8
        t.needsUpdate = true
        this.gl.initTexture(t)
        s.texture = t
      })
      .catch((e) => {
        s.failedAt = performance.now()
        console.warn('photo failed to load', this.items[i].id, e)
      })
      .finally(() => {
        s.loading = false
        this.loading--
      })
  }

  private free(s: Slot) {
    if (!s.texture) return
    ;(s.texture.image as ImageBitmap).close()
    s.texture.dispose()
    s.texture = null
  }

  /** Pairs with dispose, so a remount (React StrictMode) can load again. */
  open() {
    this.disposed = false
  }

  dispose() {
    this.disposed = true
    this.slots.forEach((s) => this.free(s))
  }
}
