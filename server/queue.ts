import { ClassifierUnavailable, type Classifier } from './classifier.ts'
import type { Gallery } from './gallery.ts'

const SETTLE_MS = 1500 // let a multi-file upload gather into one batch
const RETRY_MS = [60_000, 2 * 60_000, 5 * 60_000, 15 * 60_000, 30 * 60_000]

/** Sorts queued pictures in the background, one batch at a time. */
export class Queue {
  /** set while Claude is out of reach */
  problem: { reason: string; retryAt: string } | null = null
  private gallery: Gallery
  private classifier: Classifier
  private batchSize: number
  private changed: () => void
  private timer: NodeJS.Timeout | null = null
  private running = false
  private misses = 0
  private stopped = false

  constructor(gallery: Gallery, classifier: Classifier, batchSize: number, changed: () => void) {
    this.gallery = gallery
    this.classifier = classifier
    this.batchSize = batchSize
    this.changed = changed
    gallery.recoverQueue()
  }

  /** Call after anything that may have added work. Never shortens a wait for Claude. */
  kick() {
    if (this.stopped || this.running || this.problem || this.gallery.waiting() === 0) return
    this.schedule(SETTLE_MS)
  }

  /** The user asked to try again now. */
  tryNow() {
    if (this.running) return
    this.problem = null
    this.schedule(0)
  }

  stop() {
    this.stopped = true
    if (this.timer) clearTimeout(this.timer)
  }

  private schedule(ms: number) {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.work(), ms)
  }

  private async work() {
    if (this.running || this.stopped) return
    this.running = true
    this.problem = null
    try {
      for (;;) {
        const batch = this.gallery.takeBatch(this.batchSize)
        if (batch.length === 0) break
        this.changed()
        const ids = batch.map((b) => b.id)
        try {
          const photos = await Promise.all(ids.map((id) => this.gallery.photo(id, 1024)))
          const answers = await this.classifier.classify(photos, this.gallery.snapshot())
          answers.forEach((a, i) => (a ? this.gallery.saveSorted(ids[i], a) : this.gallery.saveFailure(ids[i], 'Claude gave no usable answer for this picture.')))
          this.misses = 0
        } catch (e) {
          if (e instanceof ClassifierUnavailable) {
            this.gallery.putBack(ids)
            const wait = RETRY_MS[Math.min(this.misses++, RETRY_MS.length - 1)]
            this.problem = { reason: e.message, retryAt: new Date(Date.now() + wait).toISOString() }
            this.schedule(wait)
            break
          }
          const reason = e instanceof Error ? e.message : String(e)
          console.error('Sorting failed:', reason)
          ids.forEach((id) => this.gallery.saveFailure(id, reason))
        }
        this.changed()
      }
    } finally {
      this.running = false
      this.changed()
      this.kick()
    }
  }
}
