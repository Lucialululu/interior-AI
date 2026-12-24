import { useEffect } from 'react'
import { previewRoom } from '../flow/director'
import { useRoute } from '../flow/route'
import { useGallery } from '../gallery/store'
import { Link } from './Link'

function useRooms() {
  const rooms = useGallery((s) => s.rooms)
  const total = useGallery((s) => s.all.length)
  return [{ id: null, name: 'View all', count: total }, ...rooms.filter((r) => r.count > 0)]
}

/** Every category with pictures in it; pointing at one winds its pictures round the spine. */
export function Rooms() {
  const on = useRoute((s) => s.screen === 'rooms')
  const rooms = useRooms()
  const empty = useGallery((s) => s.phase === 'ready' && s.all.length === 0)
  return (
    <section className={`screen rooms${on ? ' is-on' : ''}`} inert={!on} aria-label="Rooms">
      {empty ? (
        <div className="empty">
          <p>No pictures yet. Add a few and they sort themselves.</p>
          <Link className="pill" to={{ screen: 'upload' }}>
            Upload an image
          </Link>
        </div>
      ) : (
        <ul>
          {rooms.map((r) => (
            <li key={r.id ?? 'all'}>
              <Link
                to={{ screen: 'gallery', room: r.id }}
                onPointerEnter={(e) => e.pointerType === 'mouse' && previewRoom(r.id)}
                onFocus={() => previewRoom(r.id)}
              >
                {r.name}
                <span>{r.count}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** The same list, small, while in the spiral. */
export function RoomSwitch() {
  const { screen, room, open } = useRoute()
  const rooms = useRooms()
  const on = screen === 'gallery' && !open
  const empty = useGallery((s) => s.phase === 'ready' && s.items.length === 0)

  // on phones the list is one line: keep the current room in view
  useEffect(() => {
    if (on) document.querySelector('.switch [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [on, room])

  return (
    <>
      <nav className={`screen switch${on ? ' is-on' : ''}`} inert={!on} aria-label="Rooms" data-scrolls>
        {rooms.map((r) => (
          <Link key={r.id ?? 'all'} to={{ screen: 'gallery', room: r.id }} aria-current={r.id === room ? 'page' : undefined}>
            {r.name}
            <span>{r.count}</span>
          </Link>
        ))}
      </nav>
      {on && empty && (
        <div className="empty empty--centre">
          <p>No pictures here.</p>
          <Link className="pill" to={{ screen: 'rooms' }}>
            All rooms
          </Link>
        </div>
      )}
    </>
  )
}
