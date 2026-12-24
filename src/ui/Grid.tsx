import { openPicture, useRoute } from '../flow/route'
import { PHOTO_SIZES } from '../gallery/source'
import { useGallery } from '../gallery/store'
import { isFlat, useView } from '../state/view'

/** The same pictures as a plain page: by choice, or where 3D does not work. */
export function Grid() {
  const flat = useView(isFlat)
  const broken = useView((v) => v.broken)
  const { screen, room, open } = useRoute()
  const all = useGallery((s) => s.all)
  const source = useGallery((s) => s.source)
  if (!flat || !source) return null
  const on = screen === 'gallery' && !open
  const items = all.filter((i) => !room || i.roomId === room)
  return (
    <main className={`screen grid${on ? ' is-on' : ''}`} inert={!on} data-scrolls>
      {broken && <p>This browser cannot show the 3D gallery, so here are your pictures as a grid.</p>}
      <ul>
        {items.map((i) => (
          <li key={i.id}>
            <button type="button" onClick={() => openPicture(i.id)}>
              <img
                src={source.url(i, 0)}
                srcSet={`${source.url(i, 0)} ${PHOTO_SIZES[0]}w, ${source.url(i, 1)} ${PHOTO_SIZES[1]}w`}
                sizes="(max-width: 640px) 45vw, 260px"
                width={i.width}
                height={i.height}
                style={{ background: i.accent }}
                loading="lazy"
                decoding="async"
                alt=""
              />
              {i.title}
              <small>{i.category}</small>
            </button>
          </li>
        ))}
      </ul>
    </main>
  )
}
