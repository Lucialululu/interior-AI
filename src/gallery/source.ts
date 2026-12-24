/** One picture in the gallery. */
export type GalleryItem = {
  id: string
  title: string
  theme: string
  width: number
  height: number
  /** a representative colour, used for glass tint and ambient light */
  accent: string
}

/** The versions of a photo, by longest edge in pixels. */
export const PHOTO_SIZES = [320, 1024, 2048] as const

/** Where pictures come from. The server version replaces this in Phase 4. */
export interface GallerySource {
  list(): Promise<GalleryItem[]>
  /** level is an index into PHOTO_SIZES */
  photo(item: GalleryItem, level: number): Promise<Blob>
}

/** Local sample photos made by `npm run samples` (private, gitignored). */
class SampleSource implements GallerySource {
  async list() {
    const res = await fetch('/data/samples/manifest.json')
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) throw new Error('no samples')
    return ((await res.json()) as { items: GalleryItem[] }).items
  }
  async photo(item: GalleryItem, level: number) {
    const res = await fetch(`/data/samples/${encodeURIComponent(item.id)}-${PHOTO_SIZES[level]}.webp`)
    if (!res.ok) throw new Error(`photo ${item.id}: ${res.status}`)
    return res.blob()
  }
}

/** Drawn stand-ins, so a fresh clone without photos still has a gallery. */
class PlaceholderSource implements GallerySource {
  async list() {
    return Array.from({ length: 12 }, (_, i) => ({
      id: String(i),
      title: `Sample ${i + 1}`,
      theme: 'Unsorted',
      width: i % 3 === 2 ? 1440 : 900,
      height: i % 3 === 2 ? 960 : 1200,
      accent: `#${['8a5a44', '4f6b73', '7d7a5b', '6c5376'][i % 4]}`,
    }))
  }
  async photo(item: GalleryItem, level: number) {
    const k = PHOTO_SIZES[level] / Math.max(item.width, item.height)
    const c = document.createElement('canvas')
    c.width = item.width * k
    c.height = item.height * k
    const g = c.getContext('2d')!
    const wall = g.createLinearGradient(0, 0, c.width, c.height)
    wall.addColorStop(0, '#d8d0c4')
    wall.addColorStop(1, item.accent)
    g.fillStyle = wall
    g.fillRect(0, 0, c.width, c.height)
    g.fillStyle = '#3a332e'
    g.fillRect(0, c.height * 0.78, c.width, c.height * 0.22)
    g.fillStyle = item.accent
    g.fillRect(c.width * 0.2, c.height * 0.55, c.width * 0.6, c.height * 0.27)
    return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('no blob')))))
  }
}

export async function openGallery(): Promise<{ source: GallerySource; items: GalleryItem[] }> {
  const samples = new SampleSource()
  try {
    const items = await samples.list()
    if (items.length) return { source: samples, items }
  } catch {
    // no local samples: fall through
  }
  const source = new PlaceholderSource()
  return { source, items: await source.list() }
}
