/** `hover` when no picture is under the pointer (positions along the spine can be negative). */
export const NOTHING = -Infinity

/**
 * The mouse or finger, shared by everything that reacts to it. Mutable and
 * read inside frame loops; never React state.
 */
export const pointer = {
  /** window pixels */
  x: 0,
  y: 0,
  /** -1..1, y up; for touch it only counts while a finger is down */
  nx: 0,
  ny: 0,
  /** true while there is something to react to */
  present: false,
  down: false,
  touch: false,
  /** true when over the canvas rather than a button or panel */
  onScene: false,
  /** position along the spine of the picture under the pointer; written by <Cards> */
  hover: NOTHING,
  /** the same, worked out now: a quick tap can begin and end between two frames */
  pick: (): number => NOTHING,
}

function place(e: PointerEvent) {
  pointer.x = e.clientX
  pointer.y = e.clientY
  pointer.nx = (e.clientX / window.innerWidth) * 2 - 1
  pointer.ny = 1 - (e.clientY / window.innerHeight) * 2
  pointer.touch = e.pointerType === 'touch'
  pointer.onScene = e.target instanceof HTMLCanvasElement
}

/** Starts listening; returns the cleanup. */
export function trackPointer() {
  const move = (e: PointerEvent) => {
    if (!e.isPrimary) return
    place(e)
    pointer.present = true
  }
  const down = (e: PointerEvent) => {
    if (!e.isPrimary) return
    place(e)
    pointer.present = pointer.down = true
  }
  const up = (e: PointerEvent) => {
    if (!e.isPrimary) return
    pointer.down = false
    if (pointer.touch) pointer.present = false
  }
  const gone = () => {
    pointer.present = pointer.down = false
    pointer.hover = NOTHING
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerdown', down)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)
  document.documentElement.addEventListener('pointerleave', gone)
  window.addEventListener('blur', gone)
  return () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerdown', down)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', up)
    document.documentElement.removeEventListener('pointerleave', gone)
    window.removeEventListener('blur', gone)
  }
}
