import type { GalleryItem, GallerySource, Listing, Room } from './source'
import { PHOTO_SIZES } from './source'

/**
 * Lettered panes of dark glass for `?demo`: no server and no private photos
 * needed. Also what the pictures in the README show.
 */
type Look = { deep: string; mid: string; a: string; b: string; light: string }
type Pane = [lines: string[], room: string, look: Look]

const W = 1600
const H = 1000

const teal: Look = { deep: '#071217', mid: '#17404b', a: '#376e6f', b: '#7fc4c1', light: '#d3f3ee' }
const rose: Look = { deep: '#140a11', mid: '#4b2f3f', a: '#8e4458', b: '#da7b93', light: '#f8cfd8' }
const slate: Look = { deep: '#090e17', mid: '#26384c', a: '#4d6484', b: '#a98bb4', light: '#dfe0fa' }
const ember: Look = { deep: '#130c0b', mid: '#46312d', a: '#8b5548', b: '#d99a78', light: '#fbe0c6' }

const PANES: Pane[] = [
  [['Evening', 'light'], 'living-room', teal],
  [['Slow', 'morning'], 'bedroom', rose],
  [['Curated', 'clutter'], 'shelves', slate],
  [['Long', 'table'], 'dining-room', ember],
  [['Copper', 'and steam'], 'kitchen', teal],
  [['Soft', 'landing'], 'bedroom', slate],
  [['Paper', 'and oak'], 'shelves', rose],
  [['Quiet', 'hours'], 'office', teal],
  [['Low', 'horizon'], 'living-room', ember],
  [['Still', 'water'], 'bathroom', slate],
  [['Found', 'objects'], 'shelves', teal],
  [['Second', 'helping'], 'dining-room', rose],
]

const ROOMS: Room[] = [
  ['living-room', 'Living room'],
  ['bedroom', 'Bedroom'],
  ['dining-room', 'Dining room'],
  ['kitchen', 'Kitchen'],
  ['shelves', 'Shelves'],
  ['office', 'Office'],
  ['bathroom', 'Bathroom'],
].map(([id, name]) => ({ id, name, count: PANES.filter((p) => p[1] === id).length }))
const nameOf = (room: string) => ROOMS.find((r) => r.id === room)!.name

/** Repeatable random numbers, so a pane looks the same at every size. */
const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

function paint(index: number, width: number) {
  const [lines, room, c] = PANES[index]
  const r = dice(index * 977 + 5)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = Math.round((width * H) / W)
  const g = canvas.getContext('2d')!
  g.scale(width / W, width / W)

  const base = g.createLinearGradient(0, 0, W, H)
  base.addColorStop(0, c.deep)
  base.addColorStop(1, c.mid)
  g.fillStyle = base
  g.fillRect(0, 0, W, H)

  // what stands behind the glass, seen soft: a column of light and drifts of colour
  g.globalCompositeOperation = 'screen'
  const smear = (x: number, y: number, w: number, h: number, turn: number, colour: string, alpha: number) => {
    g.save()
    g.translate(x, y)
    g.rotate(turn)
    g.scale(w, h)
    const l = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    l.addColorStop(0, colour)
    l.addColorStop(0.45, `color-mix(in srgb, ${colour} 45%, transparent)`)
    l.addColorStop(1, 'transparent')
    g.globalAlpha = alpha
    g.fillStyle = l
    g.fillRect(-1, -1, 2, 2)
    g.restore()
  }
  const centre = W * (0.42 + r() * 0.16)
  for (let i = 0; i < 9; i++) smear(centre + (r() - 0.5) * 240, (i / 8) * H, 190 + r() * 170, 60 + r() * 70, (r() - 0.5) * 0.9, i % 3 ? c.a : c.b, 0.55)
  for (let i = 0; i < 5; i++) smear(r() < 0.5 ? r() * 420 : W - r() * 420, r() * H, 200 + r() * 260, 160 + r() * 170, r() * 3, i % 2 ? c.b : c.a, 0.4)
  // brush strokes caught in it
  for (let i = 0; i < 130; i++) {
    const a = r() * Math.PI * 2
    const far = r() * 470
    const x = centre + Math.cos(a) * far
    const y = H * 0.5 + Math.sin(a) * far * 0.95
    smear(x, y, 16 + r() * 62, 3 + r() * 11, 1.2 + (r() - 0.5) * 1.5, r() < 0.25 ? c.light : r() < 0.6 ? c.b : c.a, 0.12 + r() * 0.3)
  }
  g.globalAlpha = 1

  g.globalCompositeOperation = 'source-over'
  // a quiet centre for the lettering, dark toward the rim
  smear(W / 2, H / 2, 700, 330, 0, c.deep, 0.42)
  const rim = g.createRadialGradient(W / 2, H / 2, 380, W / 2, H / 2, 1000)
  rim.addColorStop(0, 'transparent')
  rim.addColorStop(1, c.deep)
  g.fillStyle = rim
  g.fillRect(0, 0, W, H)

  g.textAlign = 'center'
  const write = (text: string, size: number, y: number, spacing: number) => {
    g.font = `400 ${size}px "Interior Mono", monospace`
    g.letterSpacing = `${spacing * (width / W)}px`
    g.fillText(text.toUpperCase(), W / 2 + spacing / 2, y)
  }
  g.fillStyle = `color-mix(in srgb, ${c.light} 35%, #eef0fb)`
  g.shadowColor = `color-mix(in srgb, ${c.b} 55%, transparent)`
  g.shadowBlur = 22 * (width / W)
  write(nameOf(room), 38, 318, 9)
  lines.forEach((line, i) => write(line, 176, 530 + i * 196, 2))
  return canvas.toDataURL('image/webp', 0.92)
}

export class DemoSource implements GallerySource {
  private made = new Map<string, string>()
  async list(): Promise<Listing> {
    await document.fonts.load('400 80px "Interior Mono"').catch(() => {})
    const items = PANES.map(
      ([, room, look], i): GalleryItem => ({
        id: String(i),
        title: `Sample ${String(i + 1).padStart(2, '0')}`,
        category: nameOf(room),
        roomId: room,
        sorted: true,
        tags: { style: ['calm', 'layered'], materials: ['glass', 'light'], objects: ['a sample, not a photo'] },
        colours: [look.deep, look.mid, look.a, look.b, look.light],
        added: '2026-01-01T00:00:00Z',
        width: W,
        height: H,
        accent: look.a,
      }),
    )
    return { items, rooms: ROOMS, unsorted: 0, failed: [], problem: null, trashed: 0 }
  }
  url(item: GalleryItem, level: number) {
    const key = `${item.id}/${level}`
    let url = this.made.get(key)
    if (!url) this.made.set(key, (url = paint(Number(item.id), PHOTO_SIZES[level])))
    return url
  }
  watch() {
    return () => {}
  }
}
