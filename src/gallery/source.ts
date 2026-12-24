export type Tags = { style: string[]; materials: string[]; objects: string[] }
export type Room = { id: string; name: string; count: number }

/** One picture in the gallery. */
export type GalleryItem = {
  id: string
  title: string
  /** category name, or what is happening while it has none */
  category: string
  /** category id; null until sorted */
  roomId: string | null
  sorted: boolean
  tags: Tags
  colours: string[]
  /** ISO date */
  added: string
  width: number
  height: number
  /** a representative colour, used for glass tint and ambient light */
  accent: string
}

/** The versions of a photo, by longest edge in pixels. */
export const PHOTO_SIZES = [320, 1024, 2048] as const

/** What the server says about the gallery right now. */
export type Listing = {
  items: GalleryItem[]
  rooms: Room[]
  /** pictures not sorted yet */
  unsorted: number
  failed: { id: string; name: string; reason: string }[]
  /** set while Claude cannot be reached */
  problem: { reason: string; retryAt: string } | null
}

/** The server wants the passcode. */
export class Locked extends Error {}

/** Where pictures come from. */
export interface GallerySource {
  list(): Promise<Listing>
  /** level is an index into PHOTO_SIZES */
  photo(item: GalleryItem, level: number): Promise<Blob>
  /** calls back whenever the gallery may have changed; returns the cleanup */
  watch(changed: () => void): () => void
}

type ServerImage = {
  id: string
  title: string
  category: string | null
  width: number
  height: number
  accent: string
  status: 'queued' | 'sorting' | 'done' | 'failed'
  error: string | null
  fileName: string
  tags: Tags
  colours: string[]
  createdAt: string
}

/** Talks to the gallery server; throws an Error worded for the user. */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, init)
  } catch {
    throw new Error('The gallery is not reachable.')
  }
  const body = (await res.json().catch(() => null)) as (T & { error?: string }) | null
  if (res.status === 401) throw new Locked(body?.error ?? 'Passcode needed.')
  if (!res.ok || !body) throw new Error(body?.error ?? 'The gallery is not reachable.')
  return body
}

export class ServerSource implements GallerySource {
  async list(): Promise<Listing> {
    const { images, categories, problem } = await api<{
      images: ServerImage[]
      categories: Room[]
      problem: Listing['problem']
    }>('/gallery')
    const names = new Map(categories.map((c) => [c.id, c.name]))
    const pending = (i: ServerImage) => i.status === 'queued' || i.status === 'sorting'
    return {
      // newest first
      items: images.reverse().map((i) => ({
        id: i.id,
        title: i.title || (pending(i) ? 'New picture' : 'Untitled'),
        category: (i.category && names.get(i.category)) || (problem ? 'Waiting for Claude' : 'Sorting'),
        width: i.width,
        height: i.height,
        accent: i.accent,
        roomId: i.category,
        sorted: !pending(i),
        tags: i.tags,
        colours: i.colours,
        added: i.createdAt,
      })),
      rooms: categories.map(({ id, name, count }) => ({ id, name, count })),
      unsorted: images.filter(pending).length,
      failed: images.filter((i) => i.status === 'failed').map((i) => ({ id: i.id, name: i.fileName, reason: i.error ?? 'Could not be sorted.' })),
      problem,
    }
  }
  async photo(item: GalleryItem, level: number) {
    const res = await fetch(`/api/images/${item.id}/${PHOTO_SIZES[level]}.webp`)
    if (!res.ok) throw new Error(`photo ${item.id}: ${res.status}`)
    return res.blob()
  }
  watch(changed: () => void) {
    let events: EventSource
    let timer = 0
    const open = () => {
      events = new EventSource('/api/events')
      events.addEventListener('change', changed)
      events.onerror = () => {
        changed() // finds out whether the server is gone or the passcode changed
        if (events.readyState === EventSource.CLOSED) timer = window.setTimeout(open, 3000)
      }
    }
    open()
    return () => {
      clearTimeout(timer)
      events.close()
    }
  }
}

const DEMO: Room[] = [
  { id: 'living-room', name: 'Living room', count: 4 },
  { id: 'bedroom', name: 'Bedroom', count: 4 },
  { id: 'shelves', name: 'Shelves', count: 4 },
]

/** Drawn stand-ins for `?demo`: no server and no private photos needed. */
export class PlaceholderSource implements GallerySource {
  async list() {
    const items = Array.from({ length: 12 }, (_, i) => ({
      id: String(i),
      title: `Sample ${i + 1}`,
      category: DEMO[i % 3].name,
      roomId: DEMO[i % 3].id,
      sorted: true,
      tags: { style: ['drawn'], materials: ['pixels'], objects: ['sofa', 'wall'] },
      colours: ['#d8d0c4', '#3a332e'],
      added: '2026-01-01T00:00:00Z',
      width: i % 3 === 2 ? 1440 : 900,
      height: i % 3 === 2 ? 960 : 1200,
      accent: `#${['8a5a44', '4f6b73', '7d7a5b', '6c5376'][i % 4]}`,
    }))
    return { items, rooms: DEMO, unsorted: 0, failed: [], problem: null }
  }
  watch() {
    return () => {}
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

