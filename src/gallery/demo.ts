import type { GalleryItem, GallerySource, Listing, Room } from './source'
import { PHOTO_SIZES } from './source'

/**
 * Drawn rooms for `?demo`: no server and no private photos needed. Also what
 * the pictures in the README show.
 */
type G = CanvasRenderingContext2D
type Look = { wall: string; floor: string; a: string; b: string; light: string }
type Scene = [title: string, room: string, tags: string[], draw: (g: G, c: Look) => void, look: Look]

const W = 100
const H = 130
const FLOOR = 96

const box = (g: G, x: number, y: number, w: number, h: number, c: string, r = 1) => {
  g.fillStyle = c
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.fill()
}
const dot = (g: G, x: number, y: number, r: number, c: string, ry = r) => {
  g.fillStyle = c
  g.beginPath()
  g.ellipse(x, y, r, ry, 0, 0, 7)
  g.fill()
}
const line = (g: G, c: string, w: number, ...p: number[]) => {
  g.strokeStyle = c
  g.lineWidth = w
  g.lineCap = g.lineJoin = 'round'
  g.beginPath()
  g.moveTo(p[0], p[1])
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1])
  g.stroke()
}
const curve = (g: G, c: string, w: number, p: number[]) => {
  g.strokeStyle = c
  g.lineWidth = w
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(p[0], p[1])
  g.bezierCurveTo(p[2], p[3], p[4], p[5], p[6], p[7])
  g.stroke()
}
/** a pool of light */
const glow = (g: G, x: number, y: number, r: number, c: string, a = 0.55) => {
  const l = g.createRadialGradient(x, y, 0, x, y, r)
  l.addColorStop(0, c)
  l.addColorStop(1, 'transparent')
  g.save()
  g.globalCompositeOperation = 'screen'
  g.globalAlpha = a
  g.fillStyle = l
  g.fillRect(x - r, y - r, r * 2, r * 2)
  g.restore()
}
const shadow = (g: G, x: number, y: number, w: number) => {
  const s = g.createRadialGradient(0, 0, 0, 0, 0, w)
  s.addColorStop(0, 'rgba(20,12,12,0.5)')
  s.addColorStop(1, 'transparent')
  g.save()
  g.translate(x, y)
  g.scale(1, 0.13)
  g.fillStyle = s
  g.fillRect(-w, -w, w * 2, w * 2)
  g.restore()
}
const plant = (g: G, x: number, y: number, s: number, pot: string) => {
  for (let i = 0; i < 11; i++) {
    const a = -Math.PI / 2 + (i - 5) * 0.27
    const l = s * (0.8 + 0.35 * Math.sin(i * 2.4))
    const ex = x + Math.cos(a) * l
    const ey = y + Math.sin(a) * l
    curve(g, i % 2 ? '#4c6b4d' : '#37553f', s * 0.1, [x, y, x, y - l * 0.5, ex, ey - l * 0.1, ex, ey])
  }
  box(g, x - s * 0.24, y - 1, s * 0.48, s * 0.46, pot, s * 0.08)
}
const art = (g: G, x: number, y: number, w: number, h: number, c: Look, k: number) => {
  box(g, x - 0.7, y - 0.7, w + 1.4, h + 1.4, '#221c1a', 0.4)
  box(g, x, y, w, h, '#efe6d8', 0)
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  if (k % 3 === 0) {
    dot(g, x + w * 0.5, y + h * 0.42, w * 0.3, c.a)
    box(g, x, y + h * 0.62, w, h * 0.4, c.b, 0)
  } else if (k % 3 === 1) for (let i = 0; i < 5; i++) dot(g, x + w * 0.5, y + h, w * (0.95 - i * 0.18), i % 2 ? c.a : c.b)
  else for (let i = 0; i < 4; i++) curve(g, i % 2 ? c.a : c.b, w * 0.11, [x + w * 0.1, y + h * (0.2 + i * 0.2), x + w * 0.5, y + h * (i * 0.2), x + w * 0.5, y + h * (0.45 + i * 0.2), x + w * 0.95, y + h * (0.2 + i * 0.2)])
  g.restore()
}
/** reach: how far the shade hangs from the foot, to the right or (negative) the left */
const arcLamp = (g: G, x: number, reach: number, c: Look) => {
  const head = x + reach
  curve(g, '#d8d4cc', 0.9, [x, FLOOR + 6, x + reach * 0.03, 25, x + reach * 0.6, 15, head, 38])
  dot(g, x, FLOOR + 6, 6, '#c9c4ba', 1.4)
  glow(g, head, 50, 44, c.light, 0.6)
  g.fillStyle = '#dedad1'
  g.beginPath()
  g.arc(head, 43, 6.5, Math.PI, 0)
  g.fill()
  dot(g, head, 43, 6.5, '#fff1d0', 1.2)
}
const books = (g: G, x: number, y: number, w: number, h: number, c: Look, seed: number) => {
  const tones = [c.a, '#e8ddcb', c.b, '#3a4550', '#c7a27c', '#8c9a8c']
  let at = x
  for (let i = 0; at < x + w - 1.6; i++) {
    const t = 1.4 + ((i * 7 + seed * 3) % 5) * 0.35
    const l = h * (0.68 + ((i * 5 + seed) % 6) * 0.055)
    box(g, at, y - l, t, l, tones[(i * 3 + seed) % tones.length], 0.2)
    at += t + 0.15
  }
}
const windowed = (g: G, x: number, y: number, w: number, h: number, c: Look) => {
  const s = g.createLinearGradient(0, y, 0, y + h)
  s.addColorStop(0, '#a9c4cf')
  s.addColorStop(1, '#f1dcc3')
  box(g, x - 1.2, y - 1.2, w + 2.4, h + 2.4, '#efe9df', 0.5)
  g.fillStyle = s
  g.fillRect(x, y, w, h)
  line(g, '#efe9df', 1, x + w / 2, y, x + w / 2, y + h)
  line(g, '#efe9df', 1, x, y + h * 0.4, x + w, y + h * 0.4)
  // sunlight across the floor
  g.save()
  g.globalCompositeOperation = 'screen'
  g.globalAlpha = 0.3
  g.fillStyle = c.light
  g.beginPath()
  g.moveTo(x + 4, FLOOR + 5)
  g.lineTo(x + w + 4, FLOOR + 5)
  g.lineTo(x + w + 26, H)
  g.lineTo(x + 18, H)
  g.fill()
  g.restore()
}
const sofa = (g: G, x: number, y: number, w: number, c: string, d: string) => {
  shadow(g, x + w / 2, y + 23, w * 0.62)
  box(g, x, y, w, 17, d, 5)
  for (let i = 0; i < 3; i++) box(g, x + 4 + (i * (w - 8)) / 3, y + 2, (w - 8) / 3 - 0.6, 13, c, 3)
  box(g, x - 3, y + 7, 9, 16, c, 4)
  box(g, x + w - 6, y + 7, 9, 16, c, 4)
  box(g, x + 4, y + 12, w - 8, 10, c, 3)
  line(g, d, 0.4, x + w / 3 + 1, y + 13, x + w / 3 + 1, y + 21)
  line(g, d, 0.4, x + (w * 2) / 3 - 1, y + 13, x + (w * 2) / 3 - 1, y + 21)
}
const bed = (g: G, y: number, c: Look) => {
  shadow(g, 50, y + 38, 54)
  box(g, 12, y - 12, 76, 26, '#7a523a', 2)
  box(g, 6, y + 28, 88, 8, '#8b6146', 1.5)
  box(g, 19, y, 28, 13, '#f4ede2', 5)
  box(g, 53, y, 28, 13, '#f4ede2', 5)
  box(g, 11, y + 9, 78, 24, c.a, 6)
  box(g, 11, y + 9, 78, 7, '#f0e7da', 4)
  for (let i = 0; i < 9; i++) line(g, 'rgba(255,255,255,0.22)', 0.6, 16 + i * 8.4, y + 18, 14 + i * 9, y + 32)
}
const lantern = (g: G, x: number, y: number, r: number, c: Look) => {
  line(g, '#4a3c34', 0.35, x, 0, x, y - r)
  glow(g, x, y, r * 4, c.light, 0.6)
  dot(g, x, y, r, '#ffe9c4', r * 0.94)
  for (let i = -4; i <= 4; i++) {
    g.strokeStyle = 'rgba(160,110,60,0.3)'
    g.lineWidth = 0.25
    g.beginPath()
    g.ellipse(x, y + i * r * 0.2, r * Math.sqrt(Math.max(0, 1 - (i * 0.2) ** 2)), r * 0.05, 0, 0, Math.PI)
    g.stroke()
  }
}
const mushroom = (g: G, x: number, y: number, s: number, c: string, light: string) => {
  glow(g, x, y - s * 0.7, s * 3.4, light, 0.6)
  box(g, x - s * 0.18, y - s * 0.8, s * 0.36, s * 0.8, c, s * 0.1)
  dot(g, x, y, s * 0.5, c, s * 0.12)
  g.fillStyle = c
  g.beginPath()
  g.ellipse(x, y - s * 0.75, s * 0.8, s * 0.62, 0, Math.PI, 0)
  g.fill()
  dot(g, x, y - s * 0.75, s * 0.8, '#ffe2b8', s * 0.12)
}
const chair = (g: G, x: number, y: number, f: number, c: string) => {
  line(g, '#cfcac0', 0.8, x + f * 9, y + 20, x - f * 1, y + 20, x, y, x + f * 9, y)
  line(g, '#cfcac0', 0.8, x, y, x - f * 2, y - 16)
  box(g, Math.min(x, x + f * 10), y - 1.4, 10, 2.4, c, 1)
  line(g, c, 2.6, x - f * 0.8, y - 7, x - f * 1.8, y - 15)
}
const shelf = (g: G, x: number, y: number, w: number, rows: number, rowH: number, frame: string, c: Look, seed: number) => {
  shadow(g, x + w / 2, y + rows * rowH + 1, w * 0.6)
  for (let r = 0; r < rows; r++) {
    const base = y + (r + 1) * rowH
    const k = (r + seed) % 3
    if (k === 0) books(g, x + 2, base, w * 0.55, rowH * 0.8, c, r + seed)
    else if (k === 1) {
      mushroom(g, x + w * 0.25, base, rowH * 0.6, c.a, c.light)
      books(g, x + w * 0.5, base, w * 0.46, rowH * 0.75, c, r + seed + 2)
    } else {
      plant(g, x + w * 0.78, base - rowH * 0.25, rowH * 0.5, '#efe6d8')
      books(g, x + 2, base, w * 0.35, rowH * 0.7, c, r + 4)
      dot(g, x + w * 0.5, base - 2.4, 2.4, c.b)
    }
  }
  for (let r = 0; r <= rows; r++) line(g, frame, 1, x, y + r * rowH, x + w, y + r * rowH)
  for (const px of [x, x + w]) line(g, frame, 1, px, y, px, y + rows * rowH + 5)
}

const warm: Look = { wall: '#d9c4ad', floor: '#8c5f43', a: '#d9643a', b: '#8c2f39', light: '#ffc37a' }
const cool: Look = { wall: '#b9c6c6', floor: '#77675c', a: '#376e6f', b: '#da7b93', light: '#ffe0b0' }
const rose: Look = { wall: '#d8b3ab', floor: '#6d4a44', a: '#da7b93', b: '#2f4454', light: '#ffb98a' }
const dusk: Look = { wall: '#65727e', floor: '#3e3331', a: '#e0803f', b: '#6fb5b3', light: '#ffa95c' }
const pale: Look = { wall: '#e3ddd2', floor: '#b3a08a', a: '#c9973f', b: '#376e6f', light: '#fff0c8' }

const SCENES: Scene[] = [
  ['Orange Sofa Arc Lamp', 'living-room', ['retro', 'warm'], (g, c) => { art(g, 12, 24, 22, 29, c, 1); art(g, 40, 30, 14, 18, c, 2); arcLamp(g, 91, -27, c); sofa(g, 16, 72, 62, c.a, '#a8431f'); plant(g, 8, 86, 20, '#efe6d8'); dot(g, 50, 116, 24, '#b98a66', 4); box(g, 48, 116, 4, 8, '#8a5d40'); dot(g, 44, 114.5, 4, c.b, 1); mushroom(g, 58, 114.6, 6, '#e9e2d4', c.light) }, warm],
  ['Paper Lantern Bed', 'bedroom', ['calm', 'japanese'], (g, c) => { windowed(g, 10, 18, 26, 40, c); lantern(g, 62, 30, 13, c); bed(g, 82, c); art(g, 74, 48, 14, 18, c, 0) }, cool],
  ['Steel Record Shelf', 'shelves', ['industrial', 'retro'], (g, c) => { art(g, 34, 12, 26, 26, c, 1); shelf(g, 16, 48, 68, 3, 18, '#c8ccd0', c, 1); mushroom(g, 72, 48, 9, c.a, c.light); plant(g, 26, 45, 12, '#efe6d8') }, dusk],
  ['Round Walnut Table', 'dining-room', ['mid-century', 'simple'], (g, c) => { windowed(g, 58, 16, 30, 50, c); line(g, '#3a2c26', 0.4, 40, 0, 40, 34); glow(g, 40, 46, 40, c.light, 0.5); g.fillStyle = c.a; g.beginPath(); g.moveTo(30, 44); g.quadraticCurveTo(40, 26, 50, 44); g.fill(); shadow(g, 48, 118, 40); chair(g, 14, 94, 1, c.b); chair(g, 84, 94, -1, c.b); dot(g, 48, 86, 32, '#6b412c', 5.5); dot(g, 48, 85, 32, '#8a573b', 5); g.fillStyle = '#6b412c'; g.beginPath(); g.moveTo(43, 89); g.lineTo(53, 89); g.lineTo(60, 118); g.lineTo(36, 118); g.fill(); plant(g, 48, 80, 11, '#efe6d8') }, pale],
  ['Teal Kitchen Tiles', 'kitchen', ['bright', 'tidy'], (g, c) => { for (let y = 0; y < 5; y++) for (let x = 0; x < 13; x++) box(g, x * 8 + (y % 2) * 4 - 4, 46 + y * 5, 7.5, 4.5, y % 2 ? '#d5e0dc' : '#c5d6d2', 0.6); line(g, '#a97c55', 2, 8, 34, 92, 34); for (let i = 0; i < 6; i++) dot(g, 16 + i * 13, 30, 3.4, i % 2 ? c.b : '#efe6d8', 3.6); box(g, 0, 72, 100, 4, '#efe6d8', 0.5); box(g, 0, 76, 100, 38, c.a, 0); for (let i = 1; i < 4; i++) line(g, '#24494b', 0.5, i * 25, 77, i * 25, 113); for (let i = 0; i < 4; i++) line(g, '#e3c37d', 0.8, i * 25 + 9, 82, i * 25 + 16, 82); curve(g, '#d9c08a', 1.2, [40, 72, 40, 56, 52, 56, 52, 64]); plant(g, 82, 66, 14, c.b); glow(g, 50, 40, 60, c.light, 0.25) }, cool],
  ['Low Bed Pink Dusk', 'bedroom', ['cosy', 'warm'], (g, c) => { art(g, 58, 26, 24, 30, c, 2); lantern(g, 28, 34, 15, c); bed(g, 82, c); mushroom(g, 94, 92, 7, '#efe6d8', c.light) }, rose],
  ['Tall Oak Bookcase', 'shelves', ['classic', 'full'], (g, c) => { shelf(g, 20, 14, 58, 5, 17.4, '#8a6244', c, 0); plant(g, 90, 94, 24, '#8c5f43'); glow(g, 88, 30, 50, c.light, 0.3) }, pale],
  ['Night Desk Lamp', 'office', ['quiet', 'dark'], (g, c) => { windowed(g, 52, 18, 34, 34, { ...c, light: '#6fb5b3' }); art(g, 14, 26, 20, 24, c, 1); shadow(g, 50, 117, 50); box(g, 8, 76, 84, 3.4, '#a06d48', 0.6); for (const x of [12, 86]) box(g, x, 79, 2.2, 37, '#7d5236', 0.4); box(g, 40, 55, 30, 18, '#14181d', 1); box(g, 41.2, 56.2, 27.6, 15.4, '#35525c', 0.6); box(g, 53, 73, 4, 3, '#14181d', 0); line(g, c.a, 1.1, 20, 76, 24, 62, 33, 55); glow(g, 35, 64, 34, c.light, 0.7); g.fillStyle = c.a; g.beginPath(); g.moveTo(31, 52); g.lineTo(40, 59); g.lineTo(30, 62); g.fill(); books(g, 74, 76, 14, 12, c, 3); chair(g, 40, 98, 1, c.b) }, dusk],
  ['Green Lounge Corner', 'living-room', ['soft', 'layered'], (g, c) => { windowed(g, 62, 14, 28, 52, c); art(g, 14, 22, 18, 24, c, 0); art(g, 36, 28, 16, 16, c, 2); sofa(g, 10, 74, 58, '#5e7f6c', '#3f5a4c'); plant(g, 88, 88, 24, c.a); mushroom(g, 80, 108, 8, c.b, c.light) }, pale],
  ['Terracotta Bath', 'bathroom', ['spa', 'warm'], (g, c) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 10; x++) box(g, x * 10.2, 46 + y * 6.4, 9.6, 5.8, (x * 7 + y * 3) % 5 ? '#c98f78' : '#b87762', 0.4); g.save(); dot(g, 34, 26, 13, '#efe6d8'); dot(g, 34, 26, 12, '#b9d0d3'); g.restore(); shadow(g, 52, 116, 48); g.fillStyle = '#f4efe7'; g.beginPath(); g.moveTo(10, 84); g.lineTo(94, 84); g.quadraticCurveTo(92, 114, 74, 114); g.lineTo(30, 114); g.quadraticCurveTo(12, 114, 10, 84); g.fill(); box(g, 8, 81, 88, 4.4, '#fffaf2', 2.2); curve(g, '#d9c08a', 1.4, [86, 82, 86, 62, 74, 62, 74, 70]); plant(g, 80, 34, 14, c.b); glow(g, 34, 22, 40, c.light, 0.4) }, rose],
  ['Pink Pop Shelves', 'shelves', ['playful', 'bright'], (g, c) => { art(g, 12, 12, 22, 28, c, 0); art(g, 40, 16, 16, 20, c, 1); art(g, 62, 10, 24, 30, c, 2); shelf(g, 12, 56, 76, 3, 16, c.b, c, 2) }, rose],
  ['Lamp Over Long Table', 'dining-room', ['loft', 'open'], (g, c) => { art(g, 56, 24, 28, 24, c, 1); arcLamp(g, 8, 34, c); shadow(g, 52, 117, 50); chair(g, 26, 97, 1, c.a); chair(g, 78, 97, -1, c.a); box(g, 14, 82, 76, 5, '#d8cbb6', 1); box(g, 22, 87, 9, 29, '#c9baa2', 1); box(g, 72, 87, 9, 29, '#c9baa2', 1); plant(g, 60, 78, 12, c.b); dot(g, 42, 80.5, 5, c.a, 1.8) }, dusk],
]

const ROOMS: Room[] = [
  ['living-room', 'Living room'],
  ['bedroom', 'Bedroom'],
  ['dining-room', 'Dining room'],
  ['kitchen', 'Kitchen'],
  ['shelves', 'Shelves'],
  ['office', 'Office'],
  ['bathroom', 'Bathroom'],
].map(([id, name]) => ({ id, name, count: SCENES.filter((s) => s[1] === id).length }))

function paint([, , , draw, c]: Scene, width: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = Math.round((width * H) / W)
  const g = canvas.getContext('2d')!
  g.scale(width / W, width / W)
  const wall = g.createLinearGradient(0, 0, W, FLOOR)
  wall.addColorStop(0, c.wall)
  wall.addColorStop(1, `color-mix(in srgb, ${c.wall}, #1c1618 22%)`)
  g.fillStyle = wall
  g.fillRect(0, 0, W, H)
  const floor = g.createLinearGradient(0, FLOOR, 0, H)
  floor.addColorStop(0, `color-mix(in srgb, ${c.floor}, #120c0c 30%)`)
  floor.addColorStop(1, c.floor)
  g.fillStyle = floor
  g.fillRect(0, FLOOR, W, H - FLOOR)
  for (let i = -6; i < 16; i++) line(g, 'rgba(20,10,8,0.16)', 0.3, 50 + (i * 10 - 50) * 0.7, FLOOR, 50 + (i * 10 - 50) * 1.5, H)
  box(g, 0, FLOOR - 3, W, 3, `color-mix(in srgb, ${c.wall}, #ffffff 25%)`, 0)
  draw(g, c)
  // evening falls off toward the corners
  const v = g.createRadialGradient(50, 58, 30, 50, 62, 96)
  v.addColorStop(0, 'transparent')
  v.addColorStop(1, 'rgba(18,8,14,0.55)')
  g.fillStyle = v
  g.fillRect(0, 0, W, H)
  return canvas.toDataURL('image/jpeg', 0.9)
}

export class DemoSource implements GallerySource {
  private made = new Map<string, string>()
  async list(): Promise<Listing> {
    const items = SCENES.map(
      ([title, room, style, , look], i): GalleryItem => ({
        id: String(i),
        title,
        category: ROOMS.find((r) => r.id === room)!.name,
        roomId: room,
        sorted: true,
        tags: { style, materials: ['paint', 'paper'], objects: ['drawn for the demo'] },
        colours: [look.wall, look.floor, look.a, look.b, look.light],
        added: '2026-01-01T00:00:00Z',
        width: 1000,
        height: 1300,
        accent: look.a,
      }),
    )
    return { items, rooms: ROOMS, unsorted: 0, failed: [], problem: null }
  }
  url(item: GalleryItem, level: number) {
    const key = `${item.id}/${level}`
    let url = this.made.get(key)
    if (!url) this.made.set(key, (url = paint(SCENES[Number(item.id)], Math.round(PHOTO_SIZES[level] * 0.77))))
    return url
  }
  watch() {
    return () => {}
  }
}
