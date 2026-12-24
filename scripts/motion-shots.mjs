/**
 * Motion check: measures how the scroll and its follow-through behave, and
 * captures a frame sequence of one flick. Needs the dev server.
 * Usage: node scripts/motion-shots.mjs [outDir]
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const out = process.argv[2] ?? 'screenshots'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.on('pageerror', (e) => console.log('[pageerror]', e.message))
await page.goto('http://localhost:5173/gallery?scroll=3', { waitUntil: 'networkidle' })
await page.waitForTimeout(2500)
await page.mouse.move(980, 330)

/** Records scroll position, velocity and flex every frame for ms. */
const record = (ms) =>
  page.evaluate(async (ms) => {
    const { scroll, motion } = window.__motion
    const rows = []
    const t0 = performance.now()
    await new Promise((res) => {
      const f = () => {
        const t = performance.now() - t0
        rows.push([t, scroll.current, scroll.velocity, motion.flex])
        t < ms ? requestAnimationFrame(f) : res()
      }
      requestAnimationFrame(f)
    })
    return rows
  }, ms)

const report = (name, rows) => {
  const at = [0, 100, 200, 300, 500, 800, 1200, 1800, 2400]
  console.log(`\n${name}  (${Math.round((rows.length * 1000) / rows.at(-1)[0])} fps)`)
  for (const t of at) {
    const r = rows.find((x) => x[0] >= t)
    if (r) console.log(`  ${String(t).padStart(4)}ms  pos ${r[1].toFixed(3)}  vel ${r[2].toFixed(2)}  flex ${r[3].toFixed(3)}`)
  }
  const flex = rows.map((r) => r[3])
  console.log(`  flex range ${Math.min(...flex).toFixed(3)} .. ${Math.max(...flex).toFixed(3)}`)
}

let rec = record(2600)
await page.mouse.wheel(0, 100)
report('one wheel notch: should commit to the next card', await rec)

rec = record(2600)
await page.keyboard.press('ArrowDown')
report('arrow key: should land on a card', await rec)

rec = record(3600)
await page.mouse.move(700, 600)
await page.mouse.down()
for (let i = 0; i < 8; i++) { await page.mouse.move(700, 600 - i * 35); await page.waitForTimeout(16) }
await page.mouse.up()
report('drag and throw', await rec)

for (let i = 0; i < 14; i++) { await page.mouse.wheel(0, 140); await page.waitForTimeout(16) }
for (let i = 0; i < 6; i++) await page.screenshot({ path: `${out}/m-${i}.png` })
await page.waitForTimeout(2500)
await page.screenshot({ path: `${out}/m-settled.png` })
await browser.close()
