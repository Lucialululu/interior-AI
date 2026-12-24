import { useEffect, useRef, useState, type FormEvent } from 'react'
import { dissolve } from '../flow/director'
import { closePicture, useRoute } from '../flow/route'
import { stage } from '../flow/stage'
import { api, type GalleryItem, type Tags } from '../gallery/source'
import { readOnly, refresh, useGallery } from '../gallery/store'
import { isFlat, useView } from '../state/view'

const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
const GROUPS: [keyof Tags, string][] = [
  ['style', 'Style'],
  ['materials', 'Materials'],
  ['objects', 'In the picture'],
]
const split = (s: string) => [...new Set(s.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean))]

/** One picture, large and untouched, with everything known about it. */
export function Detail() {
  const open = useRoute((s) => s.open)
  const found = useGallery((s) => (open ? s.byId.get(open) : undefined))
  const source = useGallery((s) => s.source)
  const flat = useView(isFlat)
  const ready = useGallery((s) => s.phase === 'ready')
  const [last, setLast] = useState<GalleryItem | null>(null) // stays readable while it fades out
  const place = useRef<HTMLDivElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const item = found ?? last
  const on = !!open && !!found

  useEffect(() => {
    if (found) setLast(found)
  }, [found])

  // the page's layout decides where the scene puts the photo
  useEffect(() => {
    const el = place.current!
    const measure = () => {
      stage.rect = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }
    }
    measure()
    const seen = new ResizeObserver(measure)
    seen.observe(el)
    window.addEventListener('resize', measure)
    return () => {
      seen.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  useEffect(() => {
    if (!on) return
    const key = (e: KeyboardEvent) => e.key === 'Escape' && closePicture()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [on])

  useEffect(() => {
    if (!on) return
    const before = document.activeElement as HTMLElement | null
    close.current?.focus({ preventScroll: true })
    return () => before?.focus?.({ preventScroll: true })
  }, [on])

  // a link to a picture that has gone
  useEffect(() => {
    if (open && ready && !found) closePicture()
  }, [open, ready, found])

  return (
    <section className={`screen detail${on ? ' is-on' : ''}`} inert={!on} aria-label={item?.title ?? 'Picture'}>
      <div className="detail__photo" ref={place} role={flat ? undefined : 'img'} aria-label={flat ? undefined : item?.title}>
        {flat && item && source && <img src={source.url(item, 2)} alt={item.title} />}
      </div>
      <button type="button" className="pill detail__close" data-magnetic ref={close} onClick={closePicture}>
        Close
      </button>
      {item && <Facts key={item.id} item={item} />}
    </section>
  )
}

function Facts({ item }: { item: GalleryItem }) {
  const rooms = useGallery((s) => s.rooms)
  const [mode, setMode] = useState<'read' | 'edit' | 'delete'>('read')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const attempt = async (work: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try {
      await work()
      setMode('read')
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }
  const change = (body: object) =>
    attempt(async () => {
      await api(`/images/${item.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      await refresh()
    })
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const title = String(f.get('title')).trim()
    const tags = Object.fromEntries(GROUPS.map(([k]) => [k, split(String(f.get(k)))])) as Tags
    // only what was changed: what is left alone can still be improved by sorting
    const body = { ...(title !== item.title && { title }), ...(JSON.stringify(tags) !== JSON.stringify(item.tags) && { tags }) }
    if (Object.keys(body).length) void change(body)
    else setMode('read')
  }
  const remove = () =>
    attempt(async () => {
      await api(`/images/${item.id}`, { method: 'DELETE' })
      await dissolve()
      closePicture()
      await refresh()
    })

  return (
    <div className="facts" data-scrolls>
      {mode === 'edit' ? (
        <form onSubmit={save}>
          <label>
            Title
            <input name="title" defaultValue={item.title} maxLength={60} required autoFocus />
          </label>
          {GROUPS.map(([k, name]) => (
            <label key={k}>
              {name}
              <textarea name={k} rows={2} defaultValue={item.tags[k].join(', ')} />
            </label>
          ))}
          <p className="hint">Separate tags with commas.</p>
          <div className="row">
            <button type="submit" className="pill" disabled={busy}>
              Save
            </button>
            <button type="button" className="text" onClick={() => setMode('read')}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <h1>{item.title}</h1>
          <dl>
            <div>
              <dt>
                <label htmlFor="room">Room</label>
              </dt>
              <dd>
                {readOnly ? (
                  item.category
                ) : (
                  <span className="select">
                    <select id="room" value={item.roomId ?? ''} disabled={busy} onChange={(e) => void change({ category: e.target.value })}>
                      {!item.roomId && <option value="">{item.category}</option>}
                      {rooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                    <svg viewBox="0 0 12 12" aria-hidden="true">
                      <path d="M2 4l4 4 4-4" />
                    </svg>
                  </span>
                )}
              </dd>
            </div>
            {GROUPS.map(
              ([k, name]) =>
                item.tags[k].length > 0 && (
                  <div key={k}>
                    <dt>{name}</dt>
                    <dd>{item.tags[k].join(', ')}</dd>
                  </div>
                ),
            )}
            <div>
              <dt>Colours</dt>
              <dd className="swatches">
                {item.colours.map((c) => (
                  <span key={c} style={{ background: c }} title={c} role="img" aria-label={c} />
                ))}
              </dd>
            </div>
            <div>
              <dt>Added</dt>
              <dd>{date.format(new Date(item.added))}</dd>
            </div>
          </dl>
          {readOnly ? null : mode === 'delete' ? (
            <div role="group" aria-label="Confirm">
              <p>Delete this picture? It stays in the trash until you empty that from the room list.</p>
              <div className="row">
                <button type="button" className="pill" disabled={busy} onClick={() => void remove()}>
                  Delete
                </button>
                <button type="button" className="text" autoFocus onClick={() => setMode('read')}>
                  Keep it
                </button>
              </div>
            </div>
          ) : (
            <div className="row">
              <button type="button" className="pill" onClick={() => setMode('edit')}>
                Edit
              </button>
              <button type="button" className="pill" onClick={() => setMode('delete')}>
                Delete
              </button>
            </div>
          )}
        </>
      )}
      <p className="error" role="alert">
        {error}
      </p>
    </div>
  )
}
