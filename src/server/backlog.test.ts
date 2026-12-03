import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'

import type { Db } from '../db/client.ts'
import { itemEvents, items, sources } from '../db/schema.ts'
import { createTestDb } from '../test/db.ts'
import { cleanupBacklog, countCleanup, expireFiltered, undoCleanup } from './backlog.server.ts'

const NOW = new Date('2026-12-03T12:00:00.000Z')
let db: Db

async function addItem(id: string, score: number | null, daysAgo: number, action: 'saved' | null = null, kind: 'article' | 'x' = 'article') {
  await db.insert(items).values({
    id,
    sourceId: 'src',
    kind,
    externalId: id,
    url: `https://example.com/${id}`,
    publishedAt: new Date(NOW.getTime() - daysAgo * 24 * 3600_000).toISOString(),
    readingMinutes: 3,
    score,
    action,
  })
}

beforeEach(async () => {
  db = await createTestDb()
  await db.insert(sources).values({ id: 'src', type: 'rss', name: 'Example', url: 'https://example.com/feed' })
  await addItem('fresh-high', 90, 0)
  await addItem('fresh-low', 40, 0)
  await addItem('old-high', 85, 10)
  await addItem('not-scored', null, 0)
  await addItem('old-saved', 20, 10, 'saved')
  await addItem('x-low', 30, 0, null, 'x')
})

async function actions() {
  const rows = await db.select({ id: items.id, action: items.action }).from(items)
  return Object.fromEntries(rows.map((row) => [row.id, row.action]))
}

describe('backlog cleanup', () => {
  it('marks read the unread items below a score, keeping those not scored yet', async () => {
    expect(await countCleanup(db, { belowScore: 80, olderThanDays: null }, NOW)).toBe(2)
    const { itemIds } = await cleanupBacklog(db, { belowScore: 80, olderThanDays: null }, NOW)

    expect(itemIds.sort()).toEqual(['fresh-low', 'x-low'])
    expect(await actions()).toMatchObject({ 'fresh-high': null, 'fresh-low': 'skipped', 'not-scored': null, 'old-saved': 'saved' })
  })

  it('marks read the items older than a number of days, or matching either rule', async () => {
    expect(await countCleanup(db, { belowScore: null, olderThanDays: 7 }, NOW)).toBe(1)
    expect(await countCleanup(db, { belowScore: 80, olderThanDays: 7 }, NOW)).toBe(3)
    const { itemIds } = await cleanupBacklog(db, { belowScore: 80, olderThanDays: 7 }, NOW)

    expect(itemIds.sort()).toEqual(['fresh-low', 'old-high', 'x-low'])
    expect(await db.select().from(itemEvents)).toEqual([])
  })

  it('keeps to one type of content when asked', async () => {
    expect(await countCleanup(db, { belowScore: 80, olderThanDays: null, kind: 'x' }, NOW)).toBe(1)
    const { itemIds } = await cleanupBacklog(db, { belowScore: 80, olderThanDays: null, kind: 'article' }, NOW)
    expect(itemIds).toEqual(['fresh-low'])
  })

  it('marks every unread item read when asked, of one type or all', async () => {
    expect(await countCleanup(db, { belowScore: null, olderThanDays: null, kind: 'article', everything: true }, NOW)).toBe(4)
    const { itemIds } = await cleanupBacklog(db, { belowScore: null, olderThanDays: null, everything: true }, NOW)
    expect(itemIds.sort()).toEqual(['fresh-high', 'fresh-low', 'not-scored', 'old-high', 'x-low'])
  })

  it('does nothing without a rule', async () => {
    expect(await countCleanup(db, { belowScore: null, olderThanDays: null }, NOW)).toBe(0)
    expect((await cleanupBacklog(db, { belowScore: null, olderThanDays: null }, NOW)).itemIds).toEqual([])
  })

  it('takes a cleanup back without touching other read items', async () => {
    const { at } = await cleanupBacklog(db, { belowScore: 80, olderThanDays: 7 }, NOW)
    expect(await undoCleanup(db, at)).toBe(3)
    expect(await actions()).toMatchObject({ 'fresh-low': null, 'old-high': null, 'old-saved': 'saved' })
  })
})

describe('expireFiltered', () => {
  it('marks read the filtered items that arrived more than the delay ago, and keeps the rest', async () => {
    const at = (daysAgo: number) => new Date(NOW.getTime() - daysAgo * 24 * 3600_000).toISOString()
    await db.update(items).set({ filtered: true, fetchedAt: at(5) }).where(eq(items.id, 'fresh-low'))
    await db.update(items).set({ filtered: true, fetchedAt: at(1) }).where(eq(items.id, 'x-low'))
    await db.update(items).set({ fetchedAt: at(10) }).where(eq(items.id, 'fresh-high'))

    expect(await expireFiltered(db, 0, NOW)).toBe(0)
    expect(await expireFiltered(db, 3, NOW)).toBe(1)
    expect(await actions()).toMatchObject({ 'fresh-low': 'skipped', 'x-low': null, 'fresh-high': null })
    expect(await db.select().from(itemEvents)).toEqual([])
  })
})
