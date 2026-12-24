import { useEffect } from 'react'
import { attract, skipIntro } from '../flow/director'
import { useRoute } from '../flow/route'
import { lights, palette } from '../scene/palette'
import { Link } from './Link'

/** Two choices over the end of the spine. */
export function Entry() {
  const on = useRoute((s) => s.screen === 'entry')

  useEffect(() => {
    if (!on) return
    // any press or key hurries the intro along
    window.addEventListener('pointerdown', skipIntro)
    window.addEventListener('keydown', skipIntro)
    window.addEventListener('wheel', skipIntro)
    return () => {
      window.removeEventListener('pointerdown', skipIntro)
      window.removeEventListener('keydown', skipIntro)
      window.removeEventListener('wheel', skipIntro)
    }
  }, [on])

  const lure = (colour: string) => ({
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === 'mouse' && attract(e.currentTarget.getBoundingClientRect(), colour),
    onFocus: (e: React.FocusEvent) => attract(e.currentTarget.getBoundingClientRect(), colour),
    onPointerLeave: () => attract(null),
    onBlur: () => attract(null),
  })
  return (
    <section className={`screen entry${on ? ' is-on' : ''}`} inert={!on} aria-label="Start">
      <Link to={{ screen: 'rooms' }} {...lure(lights.teal)}>
        See gallery
      </Link>
      <Link to={{ screen: 'upload' }} {...lure(palette.pink)}>
        Upload an image
      </Link>
    </section>
  )
}
