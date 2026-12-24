import { useRoute } from '../flow/route'
import { toggleGrid, useView } from '../state/view'
import { Link } from './Link'

export function Menu() {
  const { screen, open } = useRoute()
  const on = screen !== 'entry' && !open
  const { grid, broken } = useView()
  return (
    <nav className={`screen menu${on ? ' is-on' : ''}`} inert={!on} aria-label="Main">
      <Link to={{ screen: 'rooms' }} aria-current={screen === 'rooms' || screen === 'gallery' ? 'page' : undefined}>
        Gallery
      </Link>
      <Link to={{ screen: 'upload' }} aria-current={screen === 'upload' ? 'page' : undefined}>
        Upload
      </Link>
      {screen === 'gallery' && !broken && (
        <button type="button" className="menu__view" aria-pressed={grid} aria-label="Show as a grid" title={grid ? 'Show the spiral' : 'Show as a grid'} onClick={toggleGrid}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2.5 2.5h4v4h-4zM9.5 2.5h4v4h-4zM2.5 9.5h4v4h-4zM9.5 9.5h4v4h-4z" />
          </svg>
        </button>
      )}
    </nav>
  )
}
