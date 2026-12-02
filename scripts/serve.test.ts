import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it, vi } from 'vitest'

import { startBackgroundJobs, staticFile } from './serve.ts'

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

describe('startBackgroundJobs', () => {
  it('starts the morning scheduler inside the app as soon as the server listens', async () => {
    const fetch = vi.fn(async (_request: Request) => new Response(null, { status: 204 }))
    await startBackgroundJobs({ fetch }, 8128)
    const request = fetch.mock.calls[0]![0]
    expect(request.method).toBe('POST')
    expect(request.url).toBe('http://localhost:8128/api/scheduler')
  })

  it('keeps the server up when the scheduler fails to start', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(startBackgroundJobs({ fetch: async () => Promise.reject(new Error('boom')) }, 8128)).resolves.toBeUndefined()
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })
})
