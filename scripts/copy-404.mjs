import { copyFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export function copy404(distDir) {
  copyFileSync(join(distDir, 'index.html'), join(distDir, '404.html'))
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : ''
const isDirectRun =
  invokedPath &&
  invokedPath.toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()

if (isDirectRun) {
  copy404(resolve('dist'))
}
