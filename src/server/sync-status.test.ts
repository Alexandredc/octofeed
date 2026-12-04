import { describe, expect, it } from 'vitest'

import { sources } from '../db/schema.ts'
import { createTestDb } from '../test/db.ts'
import { readSyncOverview, serverSyncedSources, sourceHealth } from './sync-status.server.ts'

const NOW = new Date('2026-12-04T09:00:00.000Z')
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString()

describe('sourceHealth', () => {
  it('counts a source late past two missed rounds and a quarter of an hour', () => {
    expect(sourceHealth({ status: 'ok', lastSyncAt: minutesAgo(130), syncEveryMinutes: 60 }, NOW)).toBe('ok')
    expect(sourceHealth({ status: 'ok', lastSyncAt: minutesAgo(140), syncEveryMinutes: 60 }, NOW)).toBe('late')
    expect(sourceHealth({ status: 'slow', lastSyncAt: null, syncEveryMinutes: 60 }, NOW)).toBe('late')
    expect(sourceHealth({ status: 'error', lastSyncAt: minutesAgo(1), syncEveryMinutes: 60 }, NOW)).toBe('error')
  })
})

describe('readSyncOverview', () => {
  it('splits RSS and X, lists failing sources first, and skips inactive ones', async () => {
    const db = await createTestDb()
    await db.insert(sources).values([
      { id: 'a', type: 'rss', name: 'Lobsters', url: 'https://a.test/feed', lastSyncAt: minutesAgo(10) },
      { id: 'b', type: 'rss', name: 'Old blog', url: 'https://b.test/feed', lastSyncAt: minutesAgo(600) },
      {
        id: 'c',
        type: 'rss',
        name: 'Broken',
        url: 'https://c.test/feed',
        status: 'error',
        lastSyncAt: minutesAgo(20),
        lastError: { code: 'http_404', message: 'Feed not found (404)', since: minutesAgo(20) },
      },
      { id: 'd', type: 'rss', name: 'Paused', url: 'https://d.test/feed', active: false },
      { id: 'e', type: 'x', name: '@vercel', url: 'vercel', lastSyncAt: minutesAgo(5) },
    ])

    const overview = await readSyncOverview(db, NOW, false)
    expect(overview.health).toBe('error')
    expect(overview.rss).toEqual({
      total: 3,
      upToDate: 1,
      lastSyncAt: minutesAgo(10),
      problems: [
        { id: 'c', name: 'Broken', health: 'error', lastSyncAt: minutesAgo(20), error: 'Feed not found (404)' },
        { id: 'b', name: 'Old blog', health: 'late', lastSyncAt: minutesAgo(600), error: null },
      ],
    })
    expect(overview.x).toEqual({ total: 1, upToDate: 1, lastSyncAt: minutesAgo(5), problems: [] })
  })

  it('reports nothing to sync without an active source', async () => {
    expect((await readSyncOverview(await createTestDb(), NOW, false)).health).toBe('empty')
  })
})

describe('serverSyncedSources', () => {
  it('forces every active source, and leaves X to the browser when relayed', async () => {
    const db = await createTestDb()
    await db.insert(sources).values([
      { id: 'a', type: 'rss', name: 'A', url: 'https://a.test/feed', lastSyncAt: minutesAgo(1) },
      { id: 'b', type: 'rss', name: 'B', url: 'https://b.test/feed', active: false },
      { id: 'x', type: 'x', name: '@x', url: 'x' },
    ])
    expect((await serverSyncedSources(db, false)).map((source) => source.id).sort()).toEqual(['a', 'x'])
    expect((await serverSyncedSources(db, true)).map((source) => source.id)).toEqual(['a'])
  })
})
