import { useEffect, useRef, useState } from 'react'
import { api } from '../gallery/source'
import { refresh, useGallery } from '../gallery/store'
import { ACCEPT, dismissUpload, retryUpload, upload, useUploads } from '../gallery/uploads'

const pictures = (n: number) => `${n} picture${n === 1 ? '' : 's'}`
const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')

/** Upload button, drop anywhere, and a small account of what is going on. */
export function Upload() {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const empty = useGallery((s) => s.phase === 'ready' && s.items.length === 0)

  useEffect(() => {
    let depth = 0 // dragenter and dragleave also fire for children
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth++
      setOver(true)
    }
    const leave = (e: DragEvent) => {
      if (hasFiles(e) && --depth <= 0) {
        depth = 0
        setOver(false)
      }
    }
    const move = (e: DragEvent) => hasFiles(e) && e.preventDefault()
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setOver(false)
      upload(e.dataTransfer!.files)
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', move)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', move)
      window.removeEventListener('drop', drop)
    }
  }, [])

  const pick = () => input.current?.click()
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={ACCEPT}
        onChange={(e) => {
          upload(e.target.files ?? [])
          e.target.value = '' // so the same file can be picked again
        }}
      />
      <button type="button" className="pill pill--top" data-magnetic onClick={pick}>
        Upload
      </button>
      {empty && (
        <div className="centre">
          <p>No pictures yet. Add a few and they sort themselves.</p>
          <button type="button" className="pill" onClick={pick}>
            Choose pictures
          </button>
        </div>
      )}
      <Activity />
      <div className={`drop${over ? ' is-over' : ''}`} aria-hidden="true">
        <span>Drop to add</span>
      </div>
    </>
  )
}

function Activity() {
  const { list, total, done, duplicates } = useUploads()
  const { unsorted, failed, problem, phase } = useGallery()
  const [note, setNote] = useState('')
  const active = list.some((u) => u.state !== 'failed')

  // say how it went, briefly, once a run is over
  useEffect(() => {
    if (active || !total || !duplicates) return setNote('')
    setNote(`${pictures(duplicates)} already in the gallery`)
    const t = setTimeout(() => setNote(''), 8000)
    return () => clearTimeout(t)
  }, [active, total, duplicates])

  const retry = (id: string) =>
    void api(`/images/${id}/retry`, { method: 'POST' })
      .catch(() => {})
      .then(refresh)
  const lost = list.filter((u) => u.state === 'failed')

  const busy = phase === 'offline' || active || !!note || (phase === 'ready' && unsorted > 0) || lost.length + failed.length > 0

  return (
    <div className={`activity${busy ? ' is-busy' : ''}`}>
      <div role="status">
        {phase === 'offline' && <p>The gallery is not reachable. Trying again.</p>}
        {active && (
          <p>
            Uploading {Math.min(done + 1, total)} of {total}
          </p>
        )}
        {note && <p>{note}</p>}
        {phase === 'ready' && unsorted > 0 && !problem && <p>Sorting {pictures(unsorted)}</p>}
        {phase === 'ready' && unsorted > 0 && problem && (
          <p>
            Waiting for Claude to sort {pictures(unsorted)}
            <small>{problem.reason}</small>
          </p>
        )}
      </div>
      {phase === 'ready' && unsorted > 0 && problem && (
        <button type="button" className="text" onClick={() => void api('/queue/retry', { method: 'POST' }).catch(() => {})}>
          Try now
        </button>
      )}
      {lost.length + failed.length > 0 && (
        <ul data-scrolls tabIndex={0} aria-label="Pictures with a problem">
          {lost.map((u) => (
            <li key={u.key}>
              <span>{u.file.name}</span>
              <small>{u.reason}</small>
              <button type="button" className="text" aria-label={`Retry ${u.file.name}`} onClick={() => retryUpload(u.key)}>
                Retry
              </button>
              <button type="button" className="text" aria-label={`Dismiss ${u.file.name}`} onClick={() => dismissUpload(u.key)}>
                Dismiss
              </button>
            </li>
          ))}
          {failed.map((f) => (
            <li key={f.id}>
              <span>{f.name}</span>
              <small>{f.reason} It is in Misc for now.</small>
              <button type="button" className="text" aria-label={`Sort ${f.name} again`} onClick={() => retry(f.id)}>
                Sort again
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
