import { create } from 'zustand'

/** Which screen is showing. Kept in the address, so back, reload and links work. */
export type Route = {
  screen: 'entry' | 'rooms' | 'gallery' | 'upload'
  /** category id, or null for all */
  room: string | null
  /** picture shown large, or null */
  open: string | null
}

function parse(path: string): Route {
  const [screen, room, open] = path.split('/').filter(Boolean).map(decodeURIComponent)
  if (screen === 'rooms' || screen === 'upload') return { screen, room: null, open: null }
  if (screen === 'gallery') return { screen, room: !room || room === 'all' ? null : room, open: open ?? null }
  return { screen: 'entry', room: null, open: null }
}

export function pathOf(r: Partial<Route> & { screen: Route['screen'] }) {
  if (r.screen === 'entry') return '/'
  if (r.screen !== 'gallery') return `/${r.screen}`
  if (r.open) return `/gallery/${r.room ?? 'all'}/${r.open}`
  return r.room ? `/gallery/${encodeURIComponent(r.room)}` : '/gallery'
}

export const useRoute = create<Route>(() => parse(location.pathname))
window.addEventListener('popstate', () => useRoute.setState(parse(location.pathname)))

export function go(to: Partial<Route> & { screen: Route['screen'] }, how: 'push' | 'replace' = 'push') {
  const path = pathOf(to)
  if (path === location.pathname) return
  history[how === 'push' ? 'pushState' : 'replaceState']({ inApp: true }, '', path + location.search)
  useRoute.setState(parse(path))
}

export function openPicture(id: string) {
  const { room } = useRoute.getState()
  go({ screen: 'gallery', room, open: id })
}

/** Back to the spiral. Uses the browser's own back step when there is one, so it does not pile up. */
export function closePicture() {
  const { open, room } = useRoute.getState()
  if (!open) return
  if (history.state?.inApp) history.back()
  else go({ screen: 'gallery', room }, 'replace')
}
