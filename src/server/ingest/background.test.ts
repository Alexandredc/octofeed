import { describe, expect, it, vi } from 'vitest'

import { items, profile, sources } from '../../db/schema.ts'
import { createTestDb } from '../../test/db.ts'
import { ensureProfile } from '../settings.server.ts'
import { dailyUpkeep, runMorningBrief } from './background.server.ts'

describe('runMorningBrief', () => {
  it('syncs, then composes the session, then prepares the matinal', async () => {
    const order: string[] = []
    await runMorningBrief({
      sync: async () => order.push('sync'),
      composeSession: async () => void order.push('session'),
      prepareMatinal: async () => void order.push('matinal'),
    })
    expect(order).toEqual(['sync', 'session', 'matinal'])
  })

  it('goes on when a step fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const prepareMatinal = vi.fn(async () => {})
    await runMorningBrief({
      sync: async () => Promise.reject(new Error('offline')),
      composeSession: async () => Promise.reject(new Error('ranker down')),
      prepareMatinal,
    })
    expect(prepareMatinal).toHaveBeenCalled()
    expect(error).toHaveBeenCalledTimes(2)
    error.mockRestore()
  })
})

describe('dailyUpkeep', () => {
  it('deletes items past the retention and marks the old filtered items read', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const db = await createTestDb()
    await ensureProfile(db, 'fr')
    await db.update(profile).set({ retentionDays: 30, filteredExpiryDays: 3 })
    await db.insert(sources).values({ id: 's', type: 'rss', name: 'Feed', url: 'https://example.com/feed' })
    const now = new Date('2026-12-03T08:00:00.000Z')
    const ago = (days: number) => new Date(now.getTime() - days * 24 * 3600_000).toISOString()
    const add = (id: string, daysAgo: number, filtered = false) =>
      db.insert(items).values({ id, sourceId: 's', kind: 'article', externalId: id, url: `https://example.com/${id}`, publishedAt: ago(daysAgo), fetchedAt: ago(daysAgo), readingMinutes: 2, filtered })
    await add('ancient', 40)
    await add('noise', 5, true)
    await add('fresh', 1)

    const row = (await db.select().from(profile))[0]!
    const store = { save: async () => {}, read: async () => null, remove: async () => {} }
    expect(await dailyUpkeep(db, row, now, store)).toEqual({ deleted: 1, expired: 1, matinals: 0 })
    const left = await db.select({ id: items.id, action: items.action }).from(items)
    expect(left.sort((a, b) => a.id.localeCompare(b.id))).toEqual([
      { id: 'fresh', action: null },
      { id: 'noise', action: 'skipped' },
    ])
  })
})
