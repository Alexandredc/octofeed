import { eq, inArray } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'

import type { Db } from '../db/client.ts'
import { seedDemo } from '../db/demo/seed-demo.ts'
import { itemEvents, items, sessionPlans } from '../db/schema.ts'
import { createTestDb } from '../test/db.ts'
import { rulesRanker } from './ranking/rules-ranker.ts'
import type { Ranker } from './ranking/types.ts'
import { completeSession, getOrCreateSession, localDay, markAllRead, recordAction, streakBefore } from './session.server.ts'

const NOW = new Date('2026-12-01T07:00:00')

let db: Db

beforeEach(async () => {
  db = await createTestDb()
  await seedDemo(db, NOW, { history: false })
})

function options(minutes: 15 | 30 | 60, ranker: Ranker = rulesRanker) {
  return { minutes, uiLocale: 'fr' as const, now: NOW, demo: false, rankerFor: () => ranker }
}

describe('getOrCreateSession', () => {
  it('builds a plan that fits the chosen length, best scores first', async () => {
    const session = await getOrCreateSession(db, options(15))
    const total = session.items.reduce((sum, item) => sum + item.readingMinutes, 0)
    expect(total).toBeLessThanOrEqual(15)
    // a1 (92, boosted source) comes first with the fixed rules.
    expect(session.items[0]?.id).toBe('a1')
    expect(session.items[0]?.title).toBe('Agents de code : les patterns de sandboxing qui tiennent en production')
    expect(session.reasons.a1).toContain('Score')
    expect(session.ranker).toBe('rules')
  })

  it('reuses today’s plan for the same length', async () => {
    const first = await getOrCreateSession(db, options(30))
    const second = await getOrCreateSession(db, options(30))
    expect(second.id).toBe(first.id)
    expect(await db.select().from(sessionPlans)).toHaveLength(1)
  })

  it('ranks again on demand and replaces the plan nobody started', async () => {
    const first = await getOrCreateSession(db, options(30))
    const rebuilt = await getOrCreateSession(db, { ...options(30), rebuild: true })
    expect(rebuilt.id).not.toBe(first.id)
    expect(rebuilt.items.length).toBeGreaterThan(0)
    expect(await db.select().from(sessionPlans)).toHaveLength(1)
  })

  it('keeps a started plan for the stats when rebuilding', async () => {
    const first = await getOrCreateSession(db, options(30))
    await recordAction(db, { itemId: first.items[0]!.id, action: 'saved', sessionId: first.id }, NOW)
    const rebuilt = await getOrCreateSession(db, { ...options(30), rebuild: true })
    expect(rebuilt.items.map((item) => item.id)).not.toContain(first.items[0]!.id)
    expect(await db.select().from(sessionPlans)).toHaveLength(2)
  })

  it('does not keep an empty plan made before the analysis', async () => {
    await db.update(items).set({ score: null })
    const empty = await getOrCreateSession(db, options(30))
    expect(empty.items).toEqual([])
    expect(empty.pendingAnalysisCount).toBeGreaterThan(0)

    await db.update(items).set({ score: 80 })
    const later = await getOrCreateSession(db, options(30))
    expect(later.items.length).toBeGreaterThan(0)
  })

  it('shows summaries in English when asked', async () => {
    const session = await getOrCreateSession(db, { ...options(15), uiLocale: 'en' })
    expect(session.items[0]?.title).toBe('Coding agents: sandboxing patterns that hold up in production')
  })

  it('records the fallback when the chosen ranker fails', async () => {
    const failing: Ranker = { id: 'jev', plan: () => Promise.reject(new Error('down')) }
    const session = await getOrCreateSession(db, options(15, failing))
    expect(session).toMatchObject({ ranker: 'rules', fellBackToRules: true, requestedRanker: 'jev' })
  })

  it('leaves handled items out of a new plan', async () => {
    await recordAction(db, { itemId: 'a1', action: 'summary_enough' }, NOW)
    const session = await getOrCreateSession(db, options(15))
    expect(session.items.map((item) => item.id)).not.toContain('a1')
  })
})

describe('recordAction and completeSession', () => {
  it('marks several unread items as read at once and leaves handled ones alone', async () => {
    await recordAction(db, { itemId: 'a1', action: 'saved' }, NOW)
    expect(await markAllRead(db, ['a1', 'a2', 'a3'], NOW)).toBe(2)
    const rows = await db.select().from(items).where(inArray(items.id, ['a1', 'a2', 'a3']))
    expect(Object.fromEntries(rows.map((row) => [row.id, row.action]))).toEqual({ a1: 'saved', a2: 'skipped', a3: 'skipped' })
  })

  it('marks an item as unread again', async () => {
    await recordAction(db, { itemId: 'a1', action: 'saved' }, NOW)
    await recordAction(db, { itemId: 'a1', action: 'unread' }, NOW)
    const [row] = await db.select().from(items).where(eq(items.id, 'a1'))
    expect(row).toMatchObject({ action: null, actedAt: null })
  })

  it('stores the action, an event and the session start', async () => {
    const session = await getOrCreateSession(db, options(30))
    await recordAction(db, { itemId: 'a1', action: 'read_full', sessionId: session.id, rank: 1, seconds: 40 }, NOW)

    const [item] = await db.select().from(items).where(eq(items.id, 'a1'))
    expect(item).toMatchObject({ action: 'read_full', actedAt: NOW.toISOString() })
    const events = await db.select().from(itemEvents)
    expect(events).toMatchObject([{ itemId: 'a1', type: 'read_full', rank: 1, seconds: 40 }])

    await completeSession(db, { sessionId: session.id, activeSeconds: 1234.4 }, NOW)
    const [plan] = await db.select().from(sessionPlans)
    expect(plan).toMatchObject({ startedAt: NOW.toISOString(), completedAt: NOW.toISOString(), activeSeconds: 1234 })
  })

  it('does not change the item state for an "opened" event', async () => {
    await recordAction(db, { itemId: 'a2', action: 'opened' }, NOW)
    const [item] = await db.select().from(items).where(eq(items.id, 'a2'))
    expect(item?.action).toBeNull()
  })
})

describe('streakBefore', () => {
  it('counts the finished days in a row up to yesterday', async () => {
    const plan = (id: string, date: string, completedAt: string | null) => ({
      id,
      date,
      minutes: 30 as const,
      ranker: 'rules' as const,
      itemIds: [],
      reasons: {},
      completedAt,
    })
    await db.insert(sessionPlans).values([
      plan('p1', '2026-11-30', '2026-11-30T08:00:00.000Z'),
      plan('p2', '2026-11-29', '2026-11-29T08:00:00.000Z'),
      plan('p3', '2026-11-28', null),
      plan('p4', '2026-11-27', '2026-11-27T08:00:00.000Z'),
    ])
    expect(await streakBefore(db, '2026-12-01')).toBe(2)
    expect(await streakBefore(db, '2026-12-03')).toBe(0)
  })
})

describe('localDay', () => {
  it('formats the local date', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
  })
})
