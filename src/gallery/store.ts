import { create } from 'zustand'
import { Locked, PlaceholderSource, ServerSource, type GalleryItem, type GallerySource, type Listing } from './source'
import { goTo, scroll, setBounds } from '../state/scroll'

type GalleryState = Omit<Listing, 'items'> & {
  phase: 'loading' | 'ready' | 'locked' | 'offline'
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

export const useGallery = create<GalleryState>(() => ({
  phase: 'loading',
  items: [],
  offset: 0,
  source: null,
  front: 0,
  unsorted: 0,
  failed: [],
  problem: null,
}))

const demo = new URLSearchParams(location.search).has('demo')
const source: GallerySource = demo ? new PlaceholderSource() : new ServerSource()

function show(next: Listing) {
  const old = useGallery.getState()
  // unchanged pictures keep their identity, so cards are not redrawn for nothing
  const known = new Map(old.items.map((i) => [i.id, i]))
  const items = next.items.map((i) => {
    const k = known.get(i.id)
    return k && k.title === i.title && k.category === i.category ? k : i
  })
  const current = old.items[old.front]
  const found = current ? items.findIndex((i) => i.id === current.id) : -1
  const front = found >= 0 ? found : Math.max(0, Math.min(old.front, items.length - 1))
  const atNewest = old.items.length > 0 && Math.round(scroll.target) === old.offset
  const offset = old.offset + old.front - front
  useGallery.setState({ ...next, items, front, offset, source, phase: 'ready' })
  setBounds(offset, offset + Math.max(0, items.length - 1))
  // someone looking at the newest picture wants to see newer ones arrive
  if (atNewest && offset < old.offset) goTo(offset)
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
