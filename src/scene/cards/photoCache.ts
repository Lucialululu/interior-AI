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
  private slots = new Map<string, Slot[]>()
  private order = new Map<string, number>()
  private items: GalleryItem[] = []
  private loading = 0
  private center = 0
  private round = false
  private disposed = false

  constructor(
    private source: GallerySource,
    private gl: THREE.WebGLRenderer,
  ) {}

  /** Sharpest version currently in memory, or null. */
  best(id: string) {
    const slots = this.slots.get(id)
    if (slots) for (let l = LEVELS - 1; l >= 0; l--) if (slots[l].texture) return slots[l].texture
    return null
  }

  private distance(id: string) {
    const i = this.order.get(id)
    if (i === undefined) return Infinity
    const d = Math.abs(i - this.center)
    return this.round ? Math.min(d, this.items.length - d) : d
  }

  /** Call once per frame. `round`: the last picture is followed by the first. While moving fast only small versions are fetched. */
  update(items: GalleryItem[], center: number, fast: boolean, round = false) {
    this.round = round
    if (items !== this.items) {
      this.items = items
      this.order = new Map(items.map((it, i) => [it.id, i]))
    }
    this.center = center
    for (const [id, slots] of this.slots) {
      const d = this.distance(id)
      slots.forEach((s, l) => d > KEEP[l] && this.free(s))
      if (d === Infinity && !slots.some((s) => s.loading)) this.slots.delete(id)
    }
    for (let l = 0; l < (fast ? 1 : LEVELS); l++)
      for (let d = 0; d <= WANT[l]; d++)
        for (let side = d === 0 ? 1 : -1; side <= 1; side += 2) {
          if (this.loading >= MAX_LOADING) return
          const at = center + d * side
          const item = items[round ? ((at % items.length) + items.length) % items.length : at]
          if (item) this.load(item, l)
        }
  }

  private load(item: GalleryItem, l: number) {
    let slots = this.slots.get(item.id)
    if (!slots) {
      slots = Array.from({ length: LEVELS }, () => ({ texture: null, loading: false, failedAt: -Infinity }))
      this.slots.set(item.id, slots)
    }
    const s = slots[l]
    if (s.texture || s.loading || performance.now() - s.failedAt < 5000) return
    s.loading = true
    this.loading++
    fetch(this.source.url(item, l))
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status))
        return res.blob()
      })
      .then((blob) => createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none' }))
      .then((bitmap) => {
        if (this.disposed || this.distance(item.id) > KEEP[l]) return bitmap.close()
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
        console.warn('photo failed to load', item.id, e)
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
    this.slots.forEach((slots) => slots.forEach((s) => this.free(s)))
  }
}
