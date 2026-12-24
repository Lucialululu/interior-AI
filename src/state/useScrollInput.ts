import { useEffect } from 'react'
import { config } from '../scene/scene.config'
import { isFlat, useView } from './view'
import { NOTHING, pointer as mouse, trackPointer } from './pointer'
import { closePicture, openPicture, useRoute } from '../flow/route'
import { stage } from '../flow/stage'
import { useGallery } from '../gallery/store'
import { goTo, nudge, scroll, stepCard } from './scroll'

/** Wheel / trackpad, vertical touch or mouse drag (with throw), arrow keys. */
export function useScrollInput() {
  useEffect(trackPointer, [])
  useEffect(() => {
    let travel = 0
    let pushed = 0
    let downAt = 0
    let pointer = -1
    let lastY = 0
    let lastT = 0
    let speed = 0 // px per second, smoothed
    // only the spiral scrolls; moving on from an open picture closes it
    const ready = () => {
      const r = useRoute.getState()
      if (r.open) closePicture()
      return r.screen === 'gallery' || r.screen === 'rooms'
    }
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || (e.target as HTMLElement).closest('[id^="leva"], [data-scrolls]')) return
      e.preventDefault()
      if (isFlat(useView.getState())) return
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      if (useRoute.getState().open) {
        // the tail of the scroll that led here must not close it again
        if (stage.open < 0.98) pushed = 0
        else if (Math.abs(dy) > 4) pushed += Math.abs(dy)
        if (pushed < 60) return
        pushed = 0
      }
      if (!ready()) return
      nudge(dy * config.scroll.wheelSpeed)
    }
    const onDown = (e: PointerEvent) => {
      if (pointer !== -1 || !(e.target instanceof HTMLCanvasElement) || !['gallery', 'rooms'].includes(useRoute.getState().screen)) return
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
      if (useRoute.getState().open) {
        if (travel + Math.abs(dy) > 24) closePicture()
        travel += Math.abs(dy)
        return
      }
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
        const { items, offset } = useGallery.getState()
        if (useRoute.getState().open) {
          closePicture()
          return
        }
        const at = mouse.pick()
        if (at === NOTHING) return
        if (at !== Math.round(scroll.target)) goTo(at)
        else openPicture(items[at - offset].id)
        return
      }
      // throw: carry the release speed, unless the pointer had stopped first
      if (e.timeStamp - lastT < 80) nudge(speed * config.scroll.dragSpeed * config.scroll.throwTime)
    }
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, [data-scrolls]')) return
      if (isFlat(useView.getState())) return
      if (useRoute.getState().screen !== 'gallery') return
      if (!/^Arrow/.test(e.key) || !ready()) return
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
