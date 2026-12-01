import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { staticFile } from './serve.ts'

describe('staticFile', () => {
  const dir = mkdtempSync(join(tmpdir(), 'octofeed-client-'))
  mkdirSync(join(dir, 'assets'))
  writeFileSync(join(dir, 'assets', 'app.js'), '')
  writeFileSync(join(dir, 'favicon.svg'), '')

  it('serves files of the client build', () => {
    expect(staticFile('/assets/app.js', dir)).toBe(join(dir, 'assets', 'app.js'))
    expect(staticFile('/favicon.svg', dir)).toBe(join(dir, 'favicon.svg'))
  })

  it('leaves routes and folders to the app, and never leaves the build folder', () => {
    expect(staticFile('/session', dir)).toBeNull()
    expect(staticFile('/assets', dir)).toBeNull()
    expect(staticFile('/../package.json', dir)).toBeNull()
    expect(staticFile('/%2e%2e/%2e%2e/etc/passwd', dir)).toBeNull()
    expect(staticFile('/%E0%A4%A', dir)).toBeNull()
  })
})
