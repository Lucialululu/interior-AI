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
  /** deleted pictures still kept on the computer */
  trashed: number
}

/** The server wants the passcode. */
export class Locked extends Error {}

/** Where pictures come from. */
export interface GallerySource {
  list(): Promise<Listing>
  /** level is an index into PHOTO_SIZES */
  url(item: GalleryItem, level: number): string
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
    const { images, categories, problem, trashed } = await api<{
      images: ServerImage[]
      categories: Room[]
      problem: Listing['problem']
      trashed: number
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
      trashed,
    }
  }
  url(item: GalleryItem, level: number) {
    return `/api/images/${item.id}/${PHOTO_SIZES[level]}.webp`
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
