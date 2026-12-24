import { create } from 'zustand'
import { Locked, ServerSource, type GalleryItem, type GallerySource, type Listing, type Room } from './source'
import { useRoute } from '../flow/route'
import { goTo, jumpTo, scroll, setBounds } from '../state/scroll'

type GalleryState = Omit<Listing, 'items'> & {
  phase: 'loading' | 'ready' | 'locked' | 'offline'
  /** every picture, newest first */
  all: GalleryItem[]
  byId: Map<string, GalleryItem>
  /** the pictures in the spiral: all, or one category */
  items: GalleryItem[]
  /**
   * Position along the spine of items[0]. New pictures join above the current
   * one by lowering this, so nothing in view has to move.
   */
  offset: number
  source: GallerySource | null
  /** index in items of the card at the front; updated only when it changes */
  front: number
}

const demo = new URLSearchParams(location.search).has('demo')
const source: GallerySource = demo ? new (await import('./demo')).DemoSource() : new ServerSource()
export const readOnly = demo

export const useGallery = create<GalleryState>(() => ({
  phase: 'loading',
  all: [],
  byId: new Map(),
  items: [],
  offset: 0,
  source: null,
  front: 0,
  rooms: [] as Room[],
  unsorted: 0,
  failed: [],
  problem: null,
  trashed: 0,
}))

const pick = (all: GalleryItem[], room: string | null, open: string | null) =>
  // a picture moved to another category stays until it is closed
  room ? all.filter((i) => i.roomId === room || i.id === open) : all

/** What the spiral holds now; may differ from the address while cards are changing over. */
let shown: string | null = useRoute.getState().room

export const shownRoom = () => shown

/** On the room list the pictures go round and round, so there is no first or last. */
export const endless = () => useRoute.getState().screen === 'rooms'

function set(items: GalleryItem[], front: number, offset: number, more: Partial<GalleryState> = {}) {
  useGallery.setState({ ...more, items, front, offset })
  if (endless()) setBounds(-Infinity, Infinity)
  else setBounds(offset, offset + Math.max(0, items.length - 1))
}

/** Joins the coil to the spiral: the picture in front stays exactly where it is. */
export function unroll() {
  const { items, offset } = useGallery.getState()
  const n = Math.max(1, items.length)
  const at = Math.round(scroll.target)
  const start = offset + Math.floor((at - offset) / n) * n
  set(items, at - start, start)
  goTo(at)
}

/** Same pictures, brought up to date around whichever is in front. */
function update(items: GalleryItem[], more: Partial<GalleryState> = {}) {
  const old = useGallery.getState()
  const current = old.items[old.front]
  const found = current ? items.findIndex((i) => i.id === current.id) : -1
  const front = found >= 0 ? found : Math.max(0, Math.min(old.front, items.length - 1))
  const at = endless() ? Math.round(scroll.current) : old.offset + old.front
  const atNewest = old.items.length > 0 && Math.round(scroll.target) === old.offset
  const offset = at - front
  set(items, front, offset, more)
  // someone looking at the newest picture wants to see newer ones arrive
  if (atNewest && !endless() && offset < old.offset && !useRoute.getState().open) goTo(offset)
}

/**
 * Puts a category (null = all) in the spiral. The same category is only
 * refreshed; a new one starts at its first picture, or at `open`, placed
 * `ahead` cards further down the spine so it can be flown to.
 */
export function arrange(room: string | null, open: string | null, ahead?: number) {
  const { all } = useGallery.getState()
  const items = pick(all, room, open)
  shown = room
  if (ahead === undefined) return update(items)
  const here = Math.round(scroll.current)
  const front = open ? Math.max(0, items.findIndex((i) => i.id === open)) : 0
  if (ahead === 0) jumpTo(here)
  set(items, front, here + ahead - front)
  // setBounds pulled the target to the new cards; hold it here until the flight moves it
  scroll.target = here
  scroll.rest = here
}

function show(next: Listing) {
  const old = useGallery.getState()
  // unchanged pictures keep their identity, so cards are not redrawn for nothing
  const all = next.items.map((i) => {
    const k = old.byId.get(i.id)
    return k && JSON.stringify(k) === JSON.stringify(i) ? k : i
  })
  const more = { ...next, all, byId: new Map(all.map((i) => [i.id, i])), source, phase: 'ready' as const }
  update(pick(all, shown, useRoute.getState().open), more)
}

let loading = false
let again = false

/** Brings the page up to date. Calls made while one is running become one more run. */
export async function refresh() {
  if (loading) {
    again = true
    return
  }
  loading = true
  try {
    show(await source.list())
  } catch (e) {
    if (e instanceof Locked) unwatch() // connect() starts again after the passcode
    useGallery.setState({ phase: e instanceof Locked ? 'locked' : 'offline' })
  } finally {
    loading = false
    if (again) {
      again = false
      void refresh()
    }
  }
}

let unwatch = () => {}
/** Starts (or, after the passcode, restarts) following the gallery. */
export function connect() {
  unwatch()
  void refresh()
  unwatch = source.watch(() => void refresh())
}
connect()
