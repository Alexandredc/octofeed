import { beforeEach, describe, expect, it } from 'vitest'

import type { Db } from '../db/client.ts'
import { seedDemo } from '../db/demo/seed-demo.ts'
import { itemEvents, sessionPlans } from '../db/schema.ts'
import { createTestDb } from '../test/db.ts'
import { computeStats } from './stats.server.ts'

const NOW = new Date('2026-12-01T09:00:00')
let db: Db

beforeEach(async () => {
  db = await createTestDb()
})

describe('computeStats', () => {
  it('returns empty figures without any session', async () => {
    await seedDemo(db, NOW, { history: false })
    const stats = await computeStats(db, { days: 7, now: NOW })
    expect(stats.kpis).toMatchObject({ sessionsCompleted: 0, streak: 0, averageMinutes: null, jevTop3Share: null })
    expect(stats.minutesPerDay).toHaveLength(7)
    expect(stats.minutesPerDay.every((day) => day.minutes === null)).toBe(true)
    expect(stats.insights).toEqual([])
  })

  it('summarises the demo month', async () => {
    await seedDemo(db, NOW)
    const stats = await computeStats(db, { days: 30, now: NOW })

    expect(stats.kpis.sessionsCompleted).toBeGreaterThanOrEqual(12)
    expect(stats.kpis.streak).toBeGreaterThanOrEqual(12)
    expect(stats.kpis.chosenMinutes).toBe(30)
    expect(stats.kpis.jevTop3Share).not.toBeNull()
    expect(Object.values(stats.actions).reduce((a, b) => a + b, 0)).toBeGreaterThan(50)
    expect(stats.heatmap).toHaveLength(7)
    expect(stats.heatmap.flat().reduce((a, b) => a + b, 0)).toBeGreaterThan(50)
    expect(stats.minutesByCategory.length).toBeGreaterThan(3)
    expect(stats.sources.find((source) => source.name === 'Lobsters')).toBeDefined()
    expect(stats.insights.map((insight) => insight.kind)).toEqual(
      expect.arrayContaining(['overflow', 'skipped', 'streak']),
    )
  })

  it('counts a session in the streak and the per-day minutes', async () => {
    await db.insert(sessionPlans).values({
      id: 'p1',
      date: '2026-11-30',
      minutes: 15,
      ranker: 'rules',
      itemIds: [],
      reasons: {},
      completedAt: '2026-11-30T07:20:00.000Z',
      activeSeconds: 900,
    })
    const stats = await computeStats(db, { days: 7, now: NOW })
    expect(stats.kpis).toMatchObject({ sessionsCompleted: 1, streak: 1, averageMinutes: 15, chosenMinutes: 15 })
    expect(stats.minutesPerDay.find((day) => day.date === '2026-11-30')?.minutes).toBe(15)
    expect(await db.select().from(itemEvents)).toEqual([])
  })
})
