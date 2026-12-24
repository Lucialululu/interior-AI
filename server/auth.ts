import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { getConnInfo } from '@hono/node-server/conninfo'
import type { Context } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'

const COOKIE = 'gallery'
const YEAR = 365 * 24 * 3600
const TRIES = 5
const WINDOW_MS = 60_000

/** One passcode for other devices. This computer, at localhost, does not need it. */
export class Auth {
  private passcode: string
  private secret: Buffer
  private tries: number[] = []

  constructor(passcode: string, dataDir: string) {
    this.passcode = passcode
    mkdirSync(dataDir, { recursive: true })
    const file = join(dataDir, 'session.secret')
    if (!existsSync(file)) writeFileSync(file, randomBytes(32), { mode: 0o600 })
    this.secret = readFileSync(file)
  }

  /** Changing the passcode signs every device out. */
  private token() {
    return createHmac('sha256', this.secret).update(`session:${this.passcode}`).digest('hex')
  }

  allowed(c: Context) {
    if (isThisComputer(c)) return true
    const cookie = getCookie(c, COOKIE)
    return !!this.passcode && !!cookie && same(cookie, this.token())
  }

  /** 'slow' after too many wrong guesses, counted across all devices. */
  login(c: Context, given: string): 'ok' | 'wrong' | 'slow' {
    const now = Date.now()
    this.tries = this.tries.filter((t) => now - t < WINDOW_MS)
    if (this.tries.length >= TRIES) return 'slow'
    if (!this.passcode || !same(given.trim(), this.passcode)) {
      this.tries.push(now)
      return 'wrong'
    }
    const secure = new URL(c.req.url).protocol === 'https:' || c.req.header('x-forwarded-proto') === 'https'
    setCookie(c, COOKIE, this.token(), { httpOnly: true, sameSite: 'Strict', path: '/', maxAge: YEAR, secure })
    return 'ok'
  }
}

/** Both the connection and the address used must be local, so a proxy or a disguised domain does not count. */
function isThisComputer(c: Context) {
  const from = getConnInfo(c).remote.address ?? ''
  const host = (c.req.header('host') ?? '').replace(/:\d+$/, '')
  const local = /^(::1|127\.\d+\.\d+\.\d+|::ffff:127\.\d+\.\d+\.\d+)$/.test(from) && ['localhost', '127.0.0.1', '[::1]'].includes(host)
  return local && !c.req.header('x-forwarded-for')
}

function same(a: string, b: string) {
  const h = (s: string) => createHmac('sha256', 'compare').update(s).digest()
  return timingSafeEqual(h(a), h(b))
}
