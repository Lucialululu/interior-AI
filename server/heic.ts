import { fileURLToPath } from 'node:url'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'

/** HEIC to JPEG on its own thread: it is slow, and must not hold up browsing. */
export function heicToJpeg(input: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: new Uint8Array(input) })
    w.once('message', (m: Uint8Array) => resolve(Buffer.from(m)))
    w.once('error', reject)
    w.once('exit', () => reject(new Error('HEIC conversion stopped')))
  })
}

if (!isMainThread && parentPort) {
  const convert = (await import('heic-convert')).default
  parentPort.postMessage(new Uint8Array(await convert({ buffer: workerData, format: 'JPEG', quality: 0.95 })))
}
