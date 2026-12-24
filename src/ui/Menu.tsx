import { useRoute } from '../flow/route'
import { Link } from './Link'

export function Menu() {
  const { screen, open } = useRoute()
  const on = screen !== 'entry' && !open
  return (
    <nav className={`screen menu${on ? ' is-on' : ''}`} inert={!on} aria-label="Main">
      <Link to={{ screen: 'rooms' }} aria-current={screen === 'rooms' || screen === 'gallery' ? 'page' : undefined}>
        Gallery
      </Link>
      <Link to={{ screen: 'upload' }} aria-current={screen === 'upload' ? 'page' : undefined}>
        Upload
      </Link>
    </nav>
  )
}
