import { count, eq, isNull } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'

import { createDb } from '../client.ts'
import type { Db } from '../client.ts'
import { runMigrations } from '../migrate.ts'
import { itemEvents, itemSummaries, itemThreads, items, profile, sessionPlans, sources } from '../schema.ts'
import { createTestDb } from '../../test/db.ts'
import { DEMO_ITEMS } from './demo-items.ts'
import { DEMO_SOURCES, seedDemo } from './seed-demo.ts'

let db: Db

beforeEach(async () => {
  db = createDb(':memory:')
  await runMigrations(db)
})

async function countRows(table: typeof items | typeof sources | typeof itemSummaries | typeof itemThreads) {
  const [row] = await db.select({ value: count() }).from(table)
  return row?.value
}

describe('seedDemo', () => {
  it('loads the mockup sources, items and summaries in both languages', async () => {
    await seedDemo(db, new Date(), { history: false })

    expect(await countRows(sources)).toBe(DEMO_SOURCES.length)
    expect(await countRows(items)).toBe(DEMO_ITEMS.length)
    expect(await countRows(itemSummaries)).toBe(DEMO_ITEMS.length * 2)
    expect(await countRows(itemThreads)).toBe(
      DEMO_ITEMS.filter((item) => item.thread).length * 2,
    )
  })

  it('stores the score as the sum of its breakdown', async () => {
    await seedDemo(db, new Date(), { history: false })

    const rows = await db.select().from(items)
    for (const row of rows) {
      expect(row.score).toBe(
        (row.relevance ?? 0) + (row.novelty ?? 0) + (row.signal ?? 0) + (row.density ?? 0),
      )
    }
    const top = rows.find((row) => row.id === 'a1')
    expect(top?.score).toBe(92)
  })

  it('dates items relative to the given time', async () => {
    const now = new Date('2026-12-01T07:00:00.000Z')
    await seedDemo(db, now, { history: false })

    const [a1] = await db.select().from(items).where(eq(items.id, 'a1'))
    expect(a1?.publishedAt).toBe('2026-12-01T05:00:00.000Z')
  })

  it('can run twice without duplicating rows', async () => {
    await seedDemo(db, new Date(), { history: false })
    await seedDemo(db, new Date(), { history: false })

    expect(await countRows(items)).toBe(DEMO_ITEMS.length)
    const profiles = await db.select().from(profile)
    expect(profiles).toHaveLength(1)
  })

  it('names X repliers with their display name', async () => {
    await seedDemo(db, new Date(), { history: false })

    const [thread] = await db
      .select()
      .from(itemThreads)
      .where(eq(itemThreads.itemId, 'a2'))
      .limit(1)
    expect(thread?.replies[0]).toMatchObject({ handle: '@platform_eng', displayName: 'Platform Eng' })
  })
})

describe('demo history', () => {
  it('adds a month of completed sessions with their events, the same way every time', async () => {
    const now = new Date('2026-12-01T07:00:00')
    await seedDemo(db, now)
    const plans = await db.select().from(sessionPlans)
    const events = await db.select().from(itemEvents)
    expect(plans.length).toBeGreaterThan(15)
    expect(plans.every((plan) => plan.completedAt && plan.activeSeconds > 0)).toBe(true)
    expect(events.length).toBeGreaterThan(plans.length * 4)

    const again = await createTestDb()
    await seedDemo(again, now)
    expect((await again.select().from(sessionPlans)).map((plan) => plan.activeSeconds)).toEqual(plans.map((plan) => plan.activeSeconds))
  })

  it('keeps past items out of today’s candidates', async () => {
    await seedDemo(db, new Date('2026-12-01T07:00:00'))
    const open = await db.select().from(items).where(isNull(items.action))
    expect(open.map((row) => row.id).sort()).toEqual(DEMO_ITEMS.map((item) => item.id).sort())
  })
})
