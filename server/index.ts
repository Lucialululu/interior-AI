import { serve } from '@hono/node-server'
import { existsSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import QRCode from 'qrcode'
import { Changes, createApp } from './app.ts'
import { Auth } from './auth.ts'
import { ClaudeCodeClassifier } from './classifier.ts'
import { config } from './config.ts'
import { Gallery } from './gallery.ts'
import { Queue } from './queue.ts'

const gallery = new Gallery(config.dataDir)
const changes = new Changes()
const queue = new Queue(gallery, new ClaudeCodeClassifier(config.model), config.batchSize, changes.emit)
const auth = new Auth(config.passcode, config.dataDir)
const app = createApp({ gallery, queue, auth, changes, maxUploadBytes: config.maxUploadBytes, serveApp: existsSync('dist/index.html') })

// changes made with `npm run gallery` appear in open pages, and new pictures get sorted
let seen = gallery.outsideVersion()
const watch = setInterval(() => {
  const v = gallery.outsideVersion()
  if (v === seen) return
  seen = v
  changes.emit()
  queue.kick()
}, 700)

// without a passcode, stay private to this computer
const lan = config.lan && config.passcode.length >= 6
const server = serve({ fetch: app.fetch, port: config.port, hostname: lan ? '0.0.0.0' : '127.0.0.1' }, async () => {
  queue.kick()
  if (!config.lan) return console.log(`Gallery server ready (this computer only, port ${config.port})`)
  console.log(`\nOn this computer:  http://localhost:${config.port}`)
  if (!lan) return console.log('\nNot open to your phone: set PASSCODE (6 characters or more) in .env first. See .env.example.\n')
  const address = Object.entries(networkInterfaces())
    .filter(([name]) => !/^(utun|bridge|awdl|llw|lo)/.test(name))
    .flatMap(([, list]) => list ?? [])
    .find((a) => a.family === 'IPv4' && !a.internal)?.address
  if (!address) return console.log('\nNo home network found, so your phone cannot connect yet.\n')
  const url = `http://${address}:${config.port}`
  console.log(`On your phone:     ${url}   (same Wi-Fi; passcode is in .env)\n`)
  console.log(await QRCode.toString(url, { type: 'terminal', small: true }))
})
server.on('error', (e: NodeJS.ErrnoException) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${config.port} is already in use. Is the gallery already running?` : e.message)
  process.exit(1)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => {
    clearInterval(watch)
    queue.stop()
    gallery.recoverQueue()
    gallery.close()
    process.exit(0)
  })
