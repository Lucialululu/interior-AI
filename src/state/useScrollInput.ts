import { useEffect } from 'react'
import { config } from '../scene/scene.config'
import { NOTHING, pointer as mouse, trackPointer } from './pointer'
import { goTo, nudge, scroll, stepCard } from './scroll'

/** Placeholder input: wheel / trackpad, vertical touch or mouse drag (with throw), arrow keys. */
export function useScrollInput() {
  useEffect(trackPointer, [])
  useEffect(() => {
    let travel = 0
    let downAt = 0
    let pointer = -1
    let lastY = 0
    let lastT = 0
    let speed = 0 // px per second, smoothed
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || (e.target as HTMLElement).closest('[id^="leva"], [data-scrolls]')) return
      e.preventDefault()
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      nudge(dy * config.scroll.wheelSpeed)
    }
    const onDown = (e: PointerEvent) => {
      if (pointer !== -1 || !(e.target instanceof HTMLCanvasElement)) return
      pointer = e.pointerId
      scroll.held = true
      lastY = e.clientY
      lastT = e.timeStamp
      speed = 0
      travel = 0
      downAt = e.timeStamp
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return
      const dy = lastY - e.clientY
      const dt = Math.max(1, e.timeStamp - lastT) / 1000
      travel += Math.hypot(e.movementX, e.movementY)
      speed += (dy / dt - speed) * 0.35
      nudge(dy * config.scroll.dragSpeed)
      lastY = e.clientY
      lastT = e.timeStamp
    }
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return
      pointer = -1
      scroll.held = false
      // a click or tap on a card further along brings it to the front
      if (e.type === 'pointerup' && travel < 8 && e.timeStamp - downAt < 450) {
        if (mouse.hover !== NOTHING && mouse.hover !== Math.round(scroll.target)) goTo(mouse.hover)
        return
      }
      // throw: carry the release speed, unless the pointer had stopped first
      if (e.timeStamp - lastT < 80) nudge(speed * config.scroll.dragSpeed * config.scroll.throwTime)
    }
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, [data-scrolls]')) return
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') stepCard(1)
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') stepCard(-1)
    }
    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    window.addEventListener('keydown', onKey)
    return () => {
      scroll.held = false
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('keydown', onKey)
    }
  }, [])
}
