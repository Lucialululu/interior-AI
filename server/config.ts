import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

if (existsSync('.env')) process.loadEnvFile('.env')

export const config = {
  port: Number(process.env.PORT ?? 8787),
  passcode: process.env.PASSCODE?.trim() ?? '',
  dataDir: resolve(process.env.DATA_DIR ?? 'data/library'),
  /** listen on the home network (npm start) or only on this computer (npm run dev) */
  lan: process.argv.includes('--lan'),
  maxUploadBytes: 60 * 1024 * 1024,
  batchSize: 10,
  model: process.env.CLASSIFIER_MODEL ?? 'haiku',
}

/** Where a picture goes when nothing fits or Claude is unsure. Cannot be removed. */
export const FALLBACK = 'misc'
/** Below this confidence a picture goes to the fallback. */
export const MIN_CONFIDENCE = 0.5

/** First-run categories. After that they live in the database and can be edited. */
export const STARTER_CATEGORIES: [id: string, name: string, description: string][] = [
  ['living-room', 'Living room', 'Sofas, lounge chairs, coffee tables; a room for sitting together.'],
  ['bedroom', 'Bedroom', 'A bed is the main subject.'],
  ['dining-room', 'Dining room', 'A dining table with chairs is the main subject.'],
  ['kitchen', 'Kitchen', 'Counters, cabinets, stoves, sinks for cooking.'],
  ['shelves', 'Shelves', 'Shelving, bookcases, sideboards, media units or trolleys, and what is displayed on them, are the main subject, whichever room they stand in.'],
  ['office', 'Office', 'A desk or workspace is the main subject.'],
  ['bathroom', 'Bathroom', 'Baths, showers, basins, toilets.'],
  [FALLBACK, 'Misc', 'Anything that does not clearly belong in one of the others: hallways, outdoors, details, unclear pictures.'],
]
