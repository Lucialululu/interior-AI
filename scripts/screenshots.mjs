/**
 * Screenshot helper for visual review.
 * Usage: node scripts/screenshots.mjs <name>=<query> [<name>=<query> ...]
 *   e.g. node scripts/screenshots.mjs v-front="view=vertebra&still=1&yaw=0"
 * Options via env: W, H (viewport), WAIT (ms), BASE (url), OUT (dir), DPR
 * Output: screenshots/<name>.png (gitignored). Also prints GPU renderer + fps.
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const W = Number(process.env.W ?? 1440)
const H = Number(process.env.H ?? 900)
const WAIT = Number(process.env.WAIT ?? 3500)
const BASE = process.env.BASE ?? 'http://localhost:5173/gallery'
const OUT = process.env.OUT ?? 'screenshots'
const DPR = Number(process.env.DPR ?? 1)
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu'],
})
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`))

for (const arg of process.argv.slice(2)) {
  const [name, query = ''] = arg.split('=').length > 1 ? [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)] : [arg, '']
  await page.goto(`${BASE}?${query}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(WAIT)
  const info = await page.evaluate(async () => {
    const c = document.querySelector('canvas')
    const gl = c?.getContext('webgl2')
    const ext = gl?.getExtension('WEBGL_debug_renderer_info')
    const renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'
    const fps = await new Promise((res) => {
      let n = 0
      const t0 = performance.now()
      const tick = () => { n++; if (performance.now() - t0 < 1500) requestAnimationFrame(tick); else res(Math.round((n * 1000) / (performance.now() - t0))) }
      requestAnimationFrame(tick)
    })
    return { renderer, fps }
  })
  await page.screenshot({ path: `${OUT}/${name}.png` })
  console.log(`${name}: ${info.fps} fps  (${info.renderer})`)
}
if (errors.length) console.log('console:\n' + [...new Set(errors)].slice(0, 20).join('\n'))
await browser.close()
