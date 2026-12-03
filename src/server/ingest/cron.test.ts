import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Db } from '../../db/client.ts'
import { seedDemo } from '../../db/demo/seed-demo.ts'
import { createTestDb } from '../../test/db.ts'
import { cronSources, isCronAuthorized, runDailyCron } from './cron.server.ts'

const NOW = new Date('2026-12-04T05:00:00Z')
let db: Db

beforeEach(async () => {
  db = await createTestDb()
  await seedDemo(db, NOW, { history: false })
})

describe('isCronAuthorized', () => {
  it('accepts only the CRON_SECRET bearer, and nothing without the variable', () => {
    const env = { CRON_SECRET: 's3cret-value' }
    expect(isCronAuthorized('Bearer s3cret-value', env)).toBe(true)
    expect(isCronAuthorized('Bearer wrong', env)).toBe(false)
    expect(isCronAuthorized(null, env)).toBe(false)
    expect(isCronAuthorized('Bearer ', {})).toBe(false)
  })
})

describe('cronSources', () => {
  it('leaves the X sources to the Mac when no RSSHub is reachable', async () => {
    const all = await cronSources(db, { RSSHUB_URL: 'http://localhost:1200' })
    const hosted = await cronSources(db, {})
    expect(all.some((source) => source.type === 'x')).toBe(true)
    expect(hosted.some((source) => source.type === 'x')).toBe(false)
    expect(hosted.length).toBe(all.filter((source) => source.type !== 'x').length)
  })
})

describe('runDailyCron', () => {
  it('runs every step, and one failing step does not stop the next', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const report = { synced: 3, added: 2, errors: 0, analyzed: 2 }
    const steps = {
      ingest: vi.fn(async () => report),
      composeSession: vi.fn(async () => {
        throw new Error('ranker down')
      }),
      suggestSources: vi.fn(async () => {}),
    }
    const result = await runDailyCron(db, steps, NOW, {})
    expect(steps.ingest).toHaveBeenCalledWith(expect.not.arrayContaining([expect.objectContaining({ type: 'x' })]))
    expect(steps.suggestSources).toHaveBeenCalled()
    expect(result).toMatchObject({ ingest: report, failed: ['session'] })
    expect(result.upkeep).toEqual({ deleted: expect.any(Number), expired: expect.any(Number), matinals: 0 })
  })
})
