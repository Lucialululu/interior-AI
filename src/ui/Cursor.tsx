import { useEffect, useRef } from 'react'
import { useGallery } from '../gallery/store'
import { useRoute } from '../flow/route'
import { config } from '../scene/scene.config'
import { motion } from '../state/motion'
import { NOTHING, pointer } from '../state/pointer'

const fine = window.matchMedia('(hover: hover) and (pointer: fine)')

/**
 * Dot plus trailing ring on a spring. The ring opens to show a label over
 * pictures and settles around nearby buttons, which lean toward it
 * (anything with data-magnetic). Not shown for touch.
 */
export function Cursor() {
  const dot = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const label = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!fine.matches) return
    const root = document.documentElement
    let id = 0
    let last = performance.now()
    let x = 0, y = 0, vx = 0, vy = 0, size = 30, vs = 0
    let shown = false
    let hasDragged = false
    let native = false // over something that needs the normal cursor
    let text = ''

    const over = (e: PointerEvent) => {
      native = !!(e.target as Element).closest?.('[id^="leva"], input, textarea, select')
    }
    const tick = (now: number) => {
      id = requestAnimationFrame(tick)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const show = pointer.present && !pointer.touch && !native
      if (show !== shown) {
        shown = show
        root.classList.toggle('has-cursor', show)
        dot.current!.style.opacity = ring.current!.style.opacity = show ? '1' : '0'
        if (show) { x = pointer.x; y = pointer.y; vx = vy = 0 }
      }
      const c = config.cursor

      // buttons lean toward the pointer when it comes close
      let tx = pointer.x
      let ty = pointer.y
      let wanted: number = c.size
      let snapped = false
      for (const el of document.querySelectorAll<HTMLElement>('[data-magnetic]')) {
        const mx = Number(el.dataset.mx ?? 0)
        const my = Number(el.dataset.my ?? 0)
        const r = el.getBoundingClientRect()
        const cx = r.left + r.width / 2 - mx
        const cy = r.top + r.height / 2 - my
        const dx = pointer.x - cx
        const dy = pointer.y - cy
        const near = show && !(el as HTMLButtonElement).disabled && Math.hypot(dx, dy) < r.width / 2 + c.magnetReach
        const gx = near ? dx * c.magnet * motion.amount : 0
        const gy = near ? dy * c.magnet * motion.amount : 0
        const k = 1 - Math.exp(-12 * dt)
        const nx = mx + (gx - mx) * k
        const ny = my + (gy - my) * k
        if (Math.abs(nx - mx) + Math.abs(ny - my) > 0.01) {
          el.dataset.mx = String(nx)
          el.dataset.my = String(ny)
          el.style.transform = `translate(${nx.toFixed(2)}px, ${ny.toFixed(2)}px)`
        }
        if (near) { tx = cx + nx; ty = cy + ny; wanted = r.width + 6; snapped = true }
      }
      if (!show) return

      const dragging = pointer.down && pointer.onScene
      if (dragging && Math.hypot(vx, vy) > 60) hasDragged = true
      const { front: index, offset } = useGallery.getState()
      const front = index + offset
      let next = ''
      if (!snapped && pointer.onScene) {
        if (dragging) next = ''
        else if (useRoute.getState().open) next = 'Close'
        else if (pointer.hover === front) next = 'Open'
        else if (pointer.hover !== NOTHING) next = 'View'
        else if (!hasDragged && useRoute.getState().screen === 'gallery') next = 'Drag' // a hint, until used
      }
      if (next !== text) {
        text = next
        if (next) label.current!.textContent = next
        ring.current!.classList.toggle('is-open', !!next)
      }
      if (next) wanted = c.openSize
      else if (dragging) wanted = c.size * 0.72

      if (motion.amount === 0) {
        x = tx; y = ty; size = wanted; vx = vy = 0
      } else {
        const steps = Math.max(1, Math.ceil(dt / 0.008))
        const h = dt / steps
        for (let i = 0; i < steps; i++) {
          vx += ((tx - x) * c.stiffness - vx * c.damping) * h
          vy += ((ty - y) * c.stiffness - vy * c.damping) * h
          vs += ((wanted - size) * c.stiffness * 0.8 - vs * c.damping) * h
          x += vx * h; y += vy * h; size += vs * h
        }
      }
      const speed = Math.hypot(vx, vy)
      const stretch = snapped || next ? 0 : Math.min(0.14, speed / 12000)
      const angle = Math.atan2(vy, vx)
      dot.current!.style.transform = `translate(${pointer.x}px, ${pointer.y}px)`
      const s = ring.current!.style
      s.width = s.height = `${Math.max(8, size).toFixed(1)}px`
      s.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) translate(-50%, -50%) rotate(${angle}rad) scale(${1 + stretch}, ${1 - stretch}) rotate(${-angle}rad)`
    }
    window.addEventListener('pointerover', over)
    id = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('pointerover', over)
      root.classList.remove('has-cursor')
    }
  }, [])

  return (
    <div aria-hidden="true">
      <div ref={ring} className="cursor-ring"><span ref={label} /></div>
      <div ref={dot} className="cursor-dot" />
    </div>
  )
}
