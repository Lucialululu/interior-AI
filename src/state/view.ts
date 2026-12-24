import { create } from 'zustand'

/** `grid`: chosen by the user, remembered. `broken`: there is no 3D here, so the grid is all there is. */
type View = { grid: boolean; broken: boolean }

function works() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch {
    return false
  }
}
const KEY = 'gallery-view'
const saved = () => {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export const useView = create<View>(() => ({ grid: saved() === 'grid', broken: !works() }))
export const isFlat = (v: View) => v.grid || v.broken

export function toggleGrid() {
  const grid = !useView.getState().grid
  useView.setState({ grid })
  try {
    localStorage.setItem(KEY, grid ? 'grid' : 'spiral')
  } catch {
    // private window: just not remembered
  }
}
export const giveUpOn3D = () => useView.setState({ broken: true })
