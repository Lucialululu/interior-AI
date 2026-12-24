import sharp from 'sharp'
import { heicToJpeg } from './heic.ts'

export const SIZES = [320, 1024, 2048] as const
const EXT: Record<string, string> = { jpeg: 'jpg', png: 'png', webp: 'webp', heif: 'heic' }

/** A problem with the file itself, worded for the person who uploaded it. */
export class BadImage extends Error {}

const hex = (rgb: number[]) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

/** Five representative colours, most common first, plus one accent weighted to the colourful parts. */
function colours(data: Buffer) {
  const buckets = new Map<number, number[]>()
  const acc = [0, 0, 0, 0]
  for (let i = 0; i < data.length; i += 3) {
    const p = [data[i], data[i + 1], data[i + 2]]
    const key = ((p[0] >> 5) << 10) | ((p[1] >> 5) << 5) | (p[2] >> 5)
    const b = buckets.get(key) ?? [0, 0, 0, 0]
    const w = 0.02 + ((Math.max(...p) - Math.min(...p)) / 255) ** 2
    for (let c = 0; c < 3; c++) {
      b[c] += p[c]
      acc[c] += p[c] * w
    }
    b[3]++
    acc[3] += w
    buckets.set(key, b)
  }
  const swatches: number[][] = []
  for (const b of [...buckets.values()].sort((x, y) => y[3] - x[3])) {
    const c = [b[0] / b[3], b[1] / b[3], b[2] / b[3]]
    if (swatches.every((s) => Math.hypot(s[0] - c[0], s[1] - c[1], s[2] - c[2]) > 48)) swatches.push(c)
    if (swatches.length === 5) break
  }
  return { accent: hex(acc.slice(0, 3).map((v) => v / acc[3])), colours: swatches.map(hex) }
}

/** Checks an upload and makes everything the app shows from it. */
export async function processImage(input: Buffer) {
  let format: string | undefined
  try {
    format = (await sharp(input).metadata()).format
  } catch {
    throw new BadImage('This file is not a picture I can read.')
  }
  const ext = format && EXT[format]
  if (!ext) throw new BadImage('Only JPEG, PNG, WebP and HEIC pictures work here.')
  try {
    const source = format === 'heif' ? await heicToJpeg(input) : input
    const upright = await sharp(source).rotate().flatten({ background: '#ffffff' }).toColourspace('srgb').png({ compressionLevel: 1 }).toBuffer()
    const base = sharp(upright)
    const { width, height } = await base.metadata()
    const versions = await Promise.all(
      SIZES.map((size) =>
        base.clone().resize(size, size, { fit: 'inside', withoutEnlargement: true }).webp({ quality: size === 320 ? 78 : 88 }).toBuffer(),
      ),
    )
    const small = await base.clone().resize(48, 48, { fit: 'fill' }).raw().toBuffer()
    return { ext, width: width!, height: height!, versions, ...colours(small) }
  } catch {
    throw new BadImage('This picture is damaged and could not be opened.')
  }
}
