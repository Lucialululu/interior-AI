import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { csrf } from 'hono/csrf'
import { secureHeaders } from 'hono/secure-headers'
import { streamSSE } from 'hono/streaming'
import { z } from 'zod'
import type { Auth } from './auth.ts'
import { GalleryError, type Gallery } from './gallery.ts'
import { BadImage, SIZES } from './process.ts'
import type { Queue } from './queue.ts'

const list = z.array(z.string().trim().min(1).max(40)).max(20)
const Change = z.object({
  title: z.string().trim().min(1).max(60).optional(),
  category: z.string().optional(),
  tags: z.object({ style: list, materials: list, objects: list }).optional(),
})

/** Tells every open page that something changed. */
export class Changes {
  private listeners = new Set<() => void>()
  emit = () => this.listeners.forEach((l) => l())
  on(l: () => void) {
    this.listeners.add(l)
    return () => this.listeners.delete(l)
  }
}

export function createApp(o: { gallery: Gallery; queue: Queue; auth: Auth; changes: Changes; maxUploadBytes: number; serveApp: boolean }) {
  const { gallery, queue, auth, changes } = o
  const app = new Hono()
  app.use(secureHeaders({ referrerPolicy: 'no-referrer' }))
  app.use('/api/*', csrf())

  app.onError((e, c) => {
    if (e instanceof GalleryError) return c.json({ error: e.message }, 404)
    if (e instanceof BadImage) return c.json({ error: e.message }, 422)
    if (e instanceof z.ZodError) return c.json({ error: 'That change is not valid.' }, 400)
    if ('getResponse' in e) return (e as { getResponse(): Response }).getResponse()
    console.error(e)
    return c.json({ error: 'Something went wrong on the server.' }, 500)
  })

  app.post('/api/login', async (c) => {
    const { passcode } = z.object({ passcode: z.string().max(200) }).parse(await c.req.json())
    const result = auth.login(c, passcode)
    if (result === 'ok') return c.json({ ok: true })
    return result === 'slow' ? c.json({ error: 'Too many tries. Wait a minute.' }, 429) : c.json({ error: 'That is not the passcode.' }, 401)
  })
  app.use('/api/*', async (c, next) => (auth.allowed(c) ? next() : c.json({ error: 'Passcode needed.' }, 401)))

  app.get('/api/gallery', async (c) => {
    c.header('Cache-Control', 'no-store')
    return c.json({ categories: gallery.categories(), images: gallery.images(), problem: queue.problem, trashed: await gallery.trashed() })
  })

  app.get('/api/images/:id/:file', async (c) => {
    const size = Number(/^(\d+)\.webp$/.exec(c.req.param('file'))?.[1])
    const id = c.req.param('id')
    if (!(SIZES as readonly number[]).includes(size) || !/^[0-9a-f]{12}$/.test(id)) return c.notFound()
    try {
      const data = await gallery.photo(id, size)
      return c.body(new Uint8Array(data), 200, { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=31536000, immutable' })
    } catch {
      return c.notFound()
    }
  })

  // one picture per request, so each has its own progress, error and retry
  app.post(
    '/api/images',
    bodyLimit({ maxSize: o.maxUploadBytes, onError: (c) => c.json({ error: `Pictures can be up to ${o.maxUploadBytes / 1024 / 1024} MB.` }, 413) }),
    async (c) => {
      const file = (await c.req.parseBody())['file']
      if (!(file instanceof File)) return c.json({ error: 'No picture arrived.' }, 400)
      const r = await gallery.add(Buffer.from(await file.arrayBuffer()), file.name)
      changes.emit()
      queue.kick()
      return c.json(r, r.duplicate ? 200 : 201)
    },
  )

  app.patch('/api/images/:id', async (c) => {
    const id = c.req.param('id')
    const change = Change.parse(await c.req.json())
    if (change.category) gallery.move([id], change.category)
    gallery.edit(id, change)
    changes.emit()
    return c.json(gallery.image(id))
  })

  app.delete('/api/images/:id', async (c) => {
    await gallery.remove(c.req.param('id'))
    changes.emit()
    return c.json({ ok: true })
  })

  app.delete('/api/trash', async (c) => {
    const erased = await gallery.emptyTrash()
    changes.emit()
    return c.json({ erased })
  })

  app.post('/api/images/:id/retry', (c) => {
    gallery.retry(c.req.param('id'))
    changes.emit()
    queue.kick()
    return c.json({ ok: true })
  })

  app.post('/api/queue/retry', (c) => {
    queue.tryNow()
    return c.json({ ok: true })
  })

  app.get('/api/events', (c) =>
    streamSSE(c, async (stream) => {
      const send = () => void stream.writeSSE({ event: 'change', data: '' }).catch(() => {})
      const off = changes.on(send)
      stream.onAbort(() => void off())
      send()
      while (!stream.aborted) {
        await stream.sleep(25_000)
        await stream.writeSSE({ event: 'ping', data: '' })
      }
      off()
    }),
  )
  app.all('/api/*', (c) => c.json({ error: 'Not found.' }, 404))

  if (o.serveApp) {
    app.use('/assets/*', async (c, next) => {
      await next()
      if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable')
    })
    app.use('*', serveStatic({ root: 'dist' }))
    app.get('*', serveStatic({ path: 'dist/index.html' }))
  }
  return app
}
