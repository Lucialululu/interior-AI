/**
 * Turns a folder of photos into sample gallery data for development.
 * Usage: npm run samples [-- <folder>]   (default: reference/data)
 *
 * Writes WebP versions and manifest.json to data/samples, which is gitignored:
 * these are private photos and must never be committed. Optional titles come
 * from data/samples/titles.json: { "<file name>": ["Title", "Theme"] }.
 */
import sharp from 'sharp'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, parse } from 'node:path'

const src = process.argv[2] ?? 'reference/data'
const out = 'data/samples'
const SIZES = [320, 1024, 2048]
mkdirSync(out, { recursive: true })
const titlesFile = join(out, 'titles.json')
const titles = existsSync(titlesFile) ? JSON.parse(readFileSync(titlesFile, 'utf8')) : {}

/** Average colour, weighted toward the more colourful pixels so grey walls do not win. */
async function accent(img) {
  const { data } = await img.clone().resize(32, 32, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true })
  let r = 0, g = 0, b = 0, sum = 0
  for (let i = 0; i < data.length; i += 3) {
    const max = Math.max(data[i], data[i + 1], data[i + 2])
    const min = Math.min(data[i], data[i + 1], data[i + 2])
    const w = 0.02 + ((max - min) / 255) ** 2
    r += data[i] * w; g += data[i + 1] * w; b += data[i + 2] * w; sum += w
  }
  return '#' + [r, g, b].map((v) => Math.round(v / sum).toString(16).padStart(2, '0')).join('')
}

const files = readdirSync(src)
  .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
  .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
const items = []
for (const file of files) {
  const id = parse(file).name
  const upright = await sharp(join(src, file)).rotate().flatten({ background: '#ffffff' }).toColourspace('srgb').png().toBuffer()
  const img = sharp(upright)
  const { width, height } = await img.metadata()
  for (const size of SIZES) {
    await img.clone().resize(size, size, { fit: 'inside', withoutEnlargement: true }).webp({ quality: size === 320 ? 78 : 88 }).toFile(join(out, `${id}-${size}.webp`))
  }
  const [title, theme] = titles[id] ?? [id, 'Unsorted']
  items.push({ id, title, theme, width, height, accent: await accent(img) })
}
writeFileSync(join(out, 'manifest.json'), JSON.stringify({ items }, null, 1))
console.log(`${items.length} images -> ${out}`)
