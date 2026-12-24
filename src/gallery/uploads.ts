import { create } from 'zustand'
import { api, Locked } from './source'
import { refresh, useGallery } from './store'

export const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif'
const AT_ONCE = 3

type Upload = { key: number; file: File; state: 'waiting' | 'sending' | 'failed'; reason: string }
type Uploads = {
  /** not finished yet, or failed */
  list: Upload[]
  /** counts for the current run, reset when a new one starts */
  total: number
  done: number
  duplicates: number
  /** ids of pictures added since the page was opened, in order */
  added: string[]
}

export const useUploads = create<Uploads>(() => ({ list: [], total: 0, done: 0, duplicates: 0, added: [] }))
let key = 0

export function upload(files: Iterable<File>) {
  const added = Array.from(files, (file): Upload => ({ key: key++, file, state: 'waiting', reason: '' }))
  if (!added.length) return
  useUploads.setState((s) => {
    const fresh = !s.list.some((u) => u.state !== 'failed')
    return {
      list: [...s.list, ...added],
      total: (fresh ? 0 : s.total) + added.length,
      done: fresh ? 0 : s.done,
      duplicates: fresh ? 0 : s.duplicates,
    }
  })
  pump()
}

export function retryUpload(k: number) {
  const u = useUploads.getState().list.find((x) => x.key === k)
  if (!u) return
  dismissUpload(k)
  upload([u.file])
}

export function dismissUpload(k: number) {
  useUploads.setState((s) => ({ list: s.list.filter((u) => u.key !== k) }))
}

function pump() {
  const { list } = useUploads.getState()
  const free = AT_ONCE - list.filter((u) => u.state === 'sending').length
  list.filter((u) => u.state === 'waiting').slice(0, Math.max(0, free)).forEach((u) => void send(u))
}

const patch = (k: number, change: Partial<Upload>) =>
  useUploads.setState((s) => ({ list: s.list.map((u) => (u.key === k ? { ...u, ...change } : u)) }))

async function send({ key: k, file }: Upload) {
  patch(k, { state: 'sending' })
  try {
    const body = new FormData()
    body.append('file', file)
    const r = await api<{ id: string; duplicate: boolean }>('/images', { method: 'POST', body })
    useUploads.setState((s) => ({
      list: s.list.filter((u) => u.key !== k),
      done: s.done + 1,
      duplicates: s.duplicates + (r.duplicate ? 1 : 0),
      added: r.duplicate ? s.added : [...s.added, r.id],
    }))
    void refresh()
  } catch (e) {
    if (e instanceof Locked) useGallery.setState({ phase: 'locked' })
    patch(k, { state: 'failed', reason: (e as Error).message })
  }
  pump()
}
