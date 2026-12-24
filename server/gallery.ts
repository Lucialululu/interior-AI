import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { FALLBACK, MIN_CONFIDENCE } from './config.ts'
import { openDatabase } from './db.ts'
import { processImage, SIZES } from './process.ts'
import { LocalStorage, type Storage } from './storage.ts'

export type Tags = { style: string[]; materials: string[]; objects: string[] }
export type Status = 'queued' | 'sorting' | 'done' | 'failed'
export type Category = { id: string; name: string; description: string; count: number }
export type Image = {
  id: string
  title: string
  category: string | null
  width: number
  height: number
  accent: string
  colours: string[]
  tags: Tags
  confidence: number | null
  status: Status
  error: string | null
  fileName: string
  createdAt: string
}
export type Sorted = { category: string; title: string; tags: Tags; confidence: number }
/** What the classifier is told about the gallery, built fresh for every batch. */
export type Snapshot = { categories: Category[]; corrections: { title: string; from: string; to: string }[] }

/** A request that cannot be done, worded for the user. */
export class GalleryError extends Error {}

type Row = Record<string, string | number | null>
const NO_TAGS: Tags = { style: [], materials: [], objects: [] }
const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Everything that can be done to the gallery. Used by the server and the command-line tool alike. */
export class Gallery {
  readonly storage: Storage
  private db: ReturnType<typeof openDatabase>
  private dataDir: string

  constructor(dataDir: string, storage: Storage = new LocalStorage(join(dataDir, 'files'))) {
    this.dataDir = dataDir
    this.db = openDatabase(dataDir)
    this.storage = storage
  }

  close() {
    this.db.close()
  }

  private tx<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const r = work()
      this.db.exec('COMMIT')
      return r
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }

  /** Changes whenever another process has written to the database. */
  outsideVersion() {
    return (this.db.prepare('PRAGMA data_version').get() as { data_version: number }).data_version
  }

  // ---------- reading ----------

  categories(): Category[] {
    return this.db
      .prepare(
        `SELECT c.id, c.name, c.description, count(i.id) AS count
         FROM categories c LEFT JOIN images i ON i.category = c.id GROUP BY c.id ORDER BY c.position, c.name`,
      )
      .all() as unknown as Category[]
  }

  images(category?: string): Image[] {
    const rows = category
      ? this.db.prepare('SELECT * FROM images WHERE category = ? ORDER BY seq').all(category)
      : this.db.prepare('SELECT * FROM images ORDER BY seq').all()
    return (rows as Row[]).map(toImage)
  }

  image(id: string): Image {
    const row = this.db.prepare('SELECT * FROM images WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new GalleryError(`There is no picture ${id}.`)
    return toImage(row)
  }

  /** Finds a category by id or name. */
  category(ref: string): Category {
    const wanted = ref.trim().toLowerCase()
    const c = this.categories().find((x) => x.id === wanted || x.name.toLowerCase() === wanted)
    if (!c) throw new GalleryError(`There is no category "${ref}".`)
    return c
  }

  snapshot(): Snapshot {
    const corrections = this.db
      .prepare('SELECT title, from_name AS "from", to_name AS "to" FROM corrections ORDER BY id DESC LIMIT 10')
      .all() as unknown as Snapshot['corrections']
    return { categories: this.categories(), corrections }
  }

  photo(id: string, size: number) {
    return this.storage.get(`${id}/${size}.webp`)
  }

  // ---------- adding and removing ----------

  async add(data: Buffer, fileName: string): Promise<{ id: string; duplicate: boolean }> {
    const hash = createHash('sha256').update(data).digest('hex')
    const existing = () => this.db.prepare('SELECT id FROM images WHERE hash = ?').get(hash) as { id: string } | undefined
    const before = existing()
    if (before) return { id: before.id, duplicate: true }
    const p = await processImage(data)
    const id = randomBytes(6).toString('hex')
    const original = `${id}/original.${p.ext}`
    const keys = [original, ...SIZES.map((s) => `${id}/${s}.webp`)]
    await this.storage.put(original, data)
    for (let i = 0; i < SIZES.length; i++) await this.storage.put(keys[i + 1], p.versions[i])
    const added = this.db
      .prepare(
        `INSERT OR IGNORE INTO images (id, seq, hash, file_name, original, width, height, accent, colours)
         VALUES (?, (SELECT coalesce(max(seq), 0) + 1 FROM images), ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, hash, fileName.slice(0, 200), original, p.width, p.height, p.accent, JSON.stringify(p.colours))
    if (added.changes === 0) {
      // the same file arrived twice at once
      await this.storage.remove(keys)
      return { id: existing()!.id, duplicate: true }
    }
    return { id, duplicate: false }
  }

  async remove(id: string) {
    const row = this.db.prepare('SELECT original FROM images WHERE id = ?').get(id) as { original: string } | undefined
    if (!row) throw new GalleryError(`There is no picture ${id}.`)
    this.db.prepare('DELETE FROM images WHERE id = ?').run(id)
    await this.storage.remove([row.original, ...SIZES.map((s) => `${id}/${s}.webp`)])
  }

  trashed() {
    return this.storage.trashed()
  }

  /** Erases deleted pictures from the disk. There is no way back. */
  emptyTrash() {
    return this.storage.emptyTrash()
  }

  // ---------- the user's own changes: these always win over Claude ----------

  move(ids: string[], ref: string) {
    const to = this.category(ref)
    this.tx(() => {
      const names = new Map(this.categories().map((c) => [c.id, c.name]))
      for (const id of new Set(ids)) {
        const img = this.image(id)
        this.db.prepare(`UPDATE images SET category = ?, category_locked = 1 WHERE id = ?`).run(to.id, id)
        // a picture Claude gave up on is settled once it has been filed by hand
        this.db.prepare(`UPDATE images SET status = 'done', error = NULL WHERE id = ? AND status = 'failed'`).run(id)
        if (img.category && img.category !== to.id)
          this.db
            .prepare('INSERT INTO corrections (title, from_name, to_name) VALUES (?, ?, ?)')
            .run(img.title || img.fileName, names.get(img.category) ?? img.category, to.name)
      }
    })
    return to
  }

  edit(id: string, change: { title?: string; tags?: Tags }) {
    this.tx(() => {
      this.image(id)
      if (change.title !== undefined) this.db.prepare('UPDATE images SET title = ?, title_locked = 1 WHERE id = ?').run(change.title.trim(), id)
      if (change.tags) this.db.prepare('UPDATE images SET tags = ?, tags_locked = 1 WHERE id = ?').run(JSON.stringify(change.tags), id)
    })
  }

  addCategory(name: string, description = '') {
    const id = slug(name)
    if (!id) throw new GalleryError('A category needs a name.')
    if (this.categories().some((c) => c.id === id || c.name.toLowerCase() === name.trim().toLowerCase()))
      throw new GalleryError(`"${name}" already exists.`)
    // before the fallback, which stays last
    this.tx(() => {
      const { position } = this.db.prepare('SELECT position FROM categories WHERE id = ?').get(FALLBACK) as { position: number }
      this.db.prepare('UPDATE categories SET position = position + 1 WHERE position >= ?').run(position)
      this.db.prepare('INSERT INTO categories (id, name, description, position) VALUES (?, ?, ?, ?)').run(id, name.trim(), description, position)
    })
    return this.category(id)
  }

  renameCategory(ref: string, name: string) {
    const c = this.category(ref)
    if (!slug(name)) throw new GalleryError('A category needs a name.')
    if (this.categories().some((x) => x.id !== c.id && x.name.toLowerCase() === name.trim().toLowerCase()))
      throw new GalleryError(`"${name}" already exists.`)
    this.db.prepare('UPDATE categories SET name = ? WHERE id = ?').run(name.trim(), c.id)
  }

  describeCategory(ref: string, description: string) {
    this.db.prepare('UPDATE categories SET description = ? WHERE id = ?').run(description, this.category(ref).id)
  }

  /** Moves every picture from one category into another and removes the first. */
  mergeCategory(from: string, into: string) {
    const a = this.category(from)
    const b = this.category(into)
    if (a.id === b.id) throw new GalleryError('Those are the same category.')
    if (a.id === FALLBACK) throw new GalleryError(`${a.name} is where unsorted pictures go, so it has to stay.`)
    this.tx(() => {
      this.db.prepare('UPDATE images SET category = ? WHERE category = ?').run(b.id, a.id)
      this.db.prepare('DELETE FROM categories WHERE id = ?').run(a.id)
    })
    return a.count
  }

  /** Full copy of the database, made before bulk changes. */
  backup() {
    const dir = join(this.dataDir, 'backups')
    mkdirSync(dir, { recursive: true })
    const file = join(dir, `gallery-${new Date().toISOString().replace(/[:.]/g, '-')}.db`)
    this.db.prepare('VACUUM INTO ?').run(file)
    return file
  }

  // ---------- the sorting queue ----------

  /** After a crash or restart nothing is really being sorted any more. */
  recoverQueue() {
    this.db.prepare(`UPDATE images SET status = 'queued' WHERE status = 'sorting'`).run()
  }

  waiting() {
    return (this.db.prepare(`SELECT count(*) AS n FROM images WHERE status = 'queued'`).get() as { n: number }).n
  }

  /** Takes the next batch. Pictures that failed before go in small batches, so one bad apple cannot spoil ten. */
  takeBatch(size: number): Image[] {
    return this.tx(() => {
      const rows = this.db.prepare(`SELECT * FROM images WHERE status = 'queued' ORDER BY attempts, seq LIMIT ?`).all(size) as Row[]
      const first = Number(rows[0]?.attempts ?? 0)
      const batch = rows.filter((r) => r.attempts === first).slice(0, first === 0 ? size : first === 1 ? 3 : 1)
      for (const r of batch) this.db.prepare(`UPDATE images SET status = 'sorting' WHERE id = ?`).run(r.id)
      return batch.map((r) => ({ ...toImage(r), status: 'sorting' as const }))
    })
  }

  /** Claude could not be reached: no fault of the pictures, so no attempt is counted. */
  putBack(ids: string[]) {
    for (const id of ids) this.db.prepare(`UPDATE images SET status = 'queued' WHERE id = ? AND status = 'sorting'`).run(id)
  }

  saveSorted(id: string, r: Sorted) {
    const known = this.categories().some((c) => c.id === r.category)
    const category = known && r.confidence >= MIN_CONFIDENCE ? r.category : FALLBACK
    this.db
      .prepare(
        `UPDATE images SET status = 'done', error = NULL, confidence = ?,
           category = CASE WHEN category_locked THEN category ELSE ? END,
           title = CASE WHEN title_locked THEN title ELSE ? END,
           tags = CASE WHEN tags_locked THEN tags ELSE ? END
         WHERE id = ?`,
      )
      .run(r.confidence, category, r.title, JSON.stringify(r.tags), id)
  }

  saveFailure(id: string, reason: string, maxAttempts = 3) {
    this.db
      .prepare(
        `UPDATE images SET attempts = attempts + 1, error = ?,
           status = CASE WHEN attempts + 1 >= ? THEN 'failed' ELSE 'queued' END,
           category = CASE WHEN attempts + 1 >= ? THEN coalesce(category, ?) ELSE category END
         WHERE id = ?`,
      )
      .run(reason, maxAttempts, maxAttempts, FALLBACK, id)
  }

  retry(id: string) {
    this.image(id)
    this.db.prepare(`UPDATE images SET status = 'queued', attempts = 0, error = NULL WHERE id = ? AND status IN ('failed','done')`).run(id)
  }
}

function toImage(r: Row): Image {
  return {
    id: String(r.id),
    title: String(r.title),
    category: r.category as string | null,
    width: Number(r.width),
    height: Number(r.height),
    accent: String(r.accent),
    colours: JSON.parse(String(r.colours)),
    tags: { ...NO_TAGS, ...JSON.parse(String(r.tags)) },
    confidence: r.confidence as number | null,
    status: r.status as Status,
    error: r.error as string | null,
    fileName: String(r.file_name),
    createdAt: String(r.created_at),
  }
}
