import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { copy404 } from './copy-404.mjs'

let dir
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true })
})

describe('copy404', () => {
  it('copia index.html para 404.html dentro de dist', () => {
    dir = mkdtempSync(join(tmpdir(), 'whatwatch-'))
    writeFileSync(join(dir, 'index.html'), '<html>app</html>')
    copy404(dir)
    expect(readFileSync(join(dir, '404.html'), 'utf8')).toBe('<html>app</html>')
  })

  it('falha se index.html não existir', () => {
    dir = mkdtempSync(join(tmpdir(), 'whatwatch-'))
    expect(() => copy404(dir)).toThrow()
  })
})
