import { useEffect, useRef } from 'react'
import { useGallery } from '../gallery/store'
import { scroll } from '../state/scroll'

/** Slim position marker on the right edge, with the count beside it. */
export function Progress() {
  const total = useGallery((s) => s.items.length)
  const front = useGallery((s) => s.front)
  const item = useGallery((s) => s.items[s.front])
  const thumb = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    let id = 0
    const tick = () => {
      const t = total > 1 ? Math.min(1, Math.max(0, scroll.current / (total - 1))) : 0
      if (thumb.current) thumb.current.style.transform = `translateY(${t * 400}%)`
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [total])

  if (!total) return null
  return (
    <>
      <div className="progress" aria-hidden="true">
        <span className="progress__count">
          {String(front + 1).padStart(2, '0')}
          <i>{String(total).padStart(2, '0')}</i>
        </span>
        <span className="progress__track">
          <span ref={thumb} className="progress__thumb" />
        </span>
      </div>
      <p className="sr-only" aria-live="polite">
        {item ? `${front + 1} of ${total}: ${item.title}, ${item.theme}` : ''}
      </p>
    </>
  )
}
