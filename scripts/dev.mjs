/** Runs the gallery server and the Vite dev server together, both only on this computer. */
import { spawn } from 'node:child_process'
const run = (args) => spawn(process.execPath, args, { stdio: 'inherit' })
const children = [
  run(['--watch-path=server', '--watch-preserve-output', '--disable-warning=ExperimentalWarning', 'server/index.ts']),
  run(['node_modules/vite/bin/vite.js']),
]
const stop = () => children.forEach((c) => c.kill())
for (const c of children) c.on('exit', () => { stop(); process.exitCode = 1 })
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
