import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Db } from '../../db/client.ts'
import { itemSummaries, items, sessionPlans, sources } from '../../db/schema.ts'
import { createTestDb } from '../../test/db.ts'
import type { AnalyzeItemInput } from '../ai/analyze-item.ts'
import { ensureProfile } from '../settings.server.ts'
import { fillSummaryQueue, readingQueue, summarizeItems } from './summaries.ts'

const NOW = new Date('2026-12-03T09:00:00')
let db: Db

const summary = (input: AnalyzeItemInput) => ({ title: `Résumé ${input.title}`, tldr: 'tldr', keyPoints: ['a', 'b'], whyForYou: 'why' })

async function addItem(id: string, score: number | null, overrides: Partial<typeof items.$inferInsert> = {}) {
  await db.insert(items).values({
    id,
    sourceId: 'src',
    kind: 'article',
    externalId: id,
    url: `https://example.com/${id}`,
    content: `${id}\nbody`,
    publishedAt: new Date(NOW.getTime() - 3600_000).toISOString(),
    readingMinutes: 3,
    score,
    ...overrides,
  })
}

beforeEach(async () => {
  db = await createTestDb()
  await ensureProfile(db, 'fr')
  await db.insert(sources).values({ id: 'src', type: 'rss', name: 'Example', url: 'https://example.com/feed' })
})

describe('readingQueue', () => {
  it('puts today’s session first, then the unread items by score, without noise or read items', async () => {
    await addItem('top', 95)
    await addItem('mid', 60)
    await addItem('low', 20)
    await addItem('noise', 99, { filtered: true })
    await addItem('read', 99, { action: 'skipped' })
    await addItem('unsorted', null)
    await db.insert(sessionPlans).values({ id: 'p', date: '2026-12-03', minutes: 15, ranker: 'jev', itemIds: ['low', 'read'], reasons: {} })

    expect(await readingQueue(db, NOW)).toEqual(['low', 'top', 'mid'])
    expect(await readingQueue(db, NOW, 2)).toEqual(['low', 'top'])
  })
})

describe('summaries', () => {
  it('summarises only the head of the queue, and nothing twice', async () => {
    for (let i = 0; i < 25; i++) await addItem(`item-${String(i).padStart(2, '0')}`, 90 - i)
    const summarize = vi.fn(async (input: AnalyzeItemInput) => summary(input))

    expect(await fillSummaryQueue(db, summarize, NOW)).toBe(20)
    expect(await fillSummaryQueue(db, summarize, NOW)).toBe(0)
    const done = (await db.select({ id: itemSummaries.itemId }).from(itemSummaries)).map((row) => row.id)
    expect(done).toHaveLength(20)
    expect(done).not.toContain('item-24')
    expect(summarize).toHaveBeenCalledTimes(20)
  })

  it('summarises an item further down when it is opened, even after failures', async () => {
    await addItem('far', 10, { summaryAttempts: 3 })
    const summarize = vi.fn(async (input: AnalyzeItemInput) => summary(input))
    expect(await summarizeItems(db, ['far'], summarize)).toBe(0)
    expect(await summarizeItems(db, ['far'], summarize, { retryFailed: true })).toBe(1)
    const [row] = await db.select().from(itemSummaries)
    expect(row).toMatchObject({ itemId: 'far', locale: 'fr', title: 'Résumé far' })
  })

  it('counts a failed summary and moves on', async () => {
    await addItem('a', 90)
    await addItem('b', 80)
    const summarize = vi.fn(async (input: AnalyzeItemInput) => {
      if (input.title === 'a') throw new Error('CLI down')
      return summary(input)
    })
    expect(await fillSummaryQueue(db, summarize, NOW)).toBe(1)
    const [a] = await db.select().from(items).where(eq(items.id, 'a'))
    expect(a?.summaryAttempts).toBe(1)
  })
})
