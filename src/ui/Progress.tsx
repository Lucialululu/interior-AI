import { useEffect, useRef } from 'react'
import { openPicture, useRoute } from '../flow/route'
import { useGallery } from '../gallery/store'
import { isFlat, useView } from '../state/view'
import { scroll, stepCard } from '../state/scroll'

/** Slim position marker on the right edge, with the count beside it. */
export function Progress() {
  const total = useGallery((s) => s.items.length)
  const front = useGallery((s) => s.front)
  const item = useGallery((s) => s.items[s.front])
  const thumb = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    let id = 0
    const tick = () => {
      const t = total > 1 ? Math.min(1, Math.max(0, (scroll.current - useGallery.getState().offset) / (total - 1))) : 0
      if (thumb.current) thumb.current.style.transform = `translateY(${t * 400}%)`
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [total])

  const flat = useView(isFlat)
  const on = useRoute((s) => s.screen === 'gallery' && !s.open) && !flat

  if (!total) return null
  return (
    <>
      <div className={`screen progress${on ? ' is-on' : ''}`} inert={!on}>
        <span className="progress__count" aria-hidden="true">
          {String(front + 1).padStart(2, '0')}
          <i>{String(total).padStart(2, '0')}</i>
        </span>
        <span className="progress__rail">
          <button type="button" className="step" data-magnetic aria-label="Previous picture" disabled={front === 0} onClick={() => stepCard(-1)}>
            <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 9 7 4.5 11.5 9" /></svg>
          </button>
          <span className="progress__track" aria-hidden="true">
            <span ref={thumb} className="progress__thumb" />
          </span>
          <button type="button" className="step" data-magnetic aria-label="Next picture" disabled={front === total - 1} onClick={() => stepCard(1)}>
            <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 5 7 9.5 11.5 5" /></svg>
          </button>
        </span>
      </div>
      {/* for keyboards and screen readers; with a mouse, click the picture */}
      <button type="button" className="pill open-front" disabled={!on} onClick={() => item && openPicture(item.id)}>
        Open picture
      </button>
      <p className="sr-only" aria-live="polite">
        {item && on ? `${front + 1} of ${total}: ${item.title}, ${item.category}` : ''}
      </p>
    </>
  )
}
