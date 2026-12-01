// A month of past sessions for the demo, so the Stats screen has something to show.
// Deterministic: the same date gives the same history.
import type { Db } from '../client.ts'
import { itemEvents, itemSummaries, items, sessionPlans } from '../schema.ts'
import type { ItemAction } from '../types.ts'
import { DEMO_ITEMS } from './demo-items.ts'

const DAY_MS = 24 * 3600_000

/** Small seeded generator (mulberry32). */
function random(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pickAction(roll: number, category: string, sourceId: string): ItemAction {
  // Lobsters is often skipped, Postgres often read in full: material for the insights.
  if (sourceId === 'src-lobsters') return roll < 0.72 ? 'skipped' : 'summary_enough'
  if (category === 'data') return roll < 0.6 ? 'read_full' : 'summary_enough'
  if (roll < 0.47) return 'summary_enough'
  if (roll < 0.7) return 'read_full'
  if (roll < 0.8) return 'saved'
  return 'skipped'
}

const SOURCE_OF: Record<string, string> = {
  a1: 'src-simon', a2: 'src-x-infra', a3: 'src-pg-weekly', a4: 'src-hn', a5: 'src-frontend-notes', a6: 'src-pragmatic',
  a7: 'src-gcp', a8: 'src-x-infra', a9: 'src-hn', a10: 'src-lobsters', a11: 'src-ml-papers', a12: 'src-hn',
}

function localDayString(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export async function seedDemoHistory(db: Db, now: Date, days = 40): Promise<void> {
  const next = random(20261201)
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())

  for (let daysAgo = days; daysAgo >= 1; daysAgo--) {
    const day = new Date(todayStart.getTime() - daysAgo * DAY_MS)
    const weekday = day.getDay()
    const weekend = weekday === 0 || weekday === 6
    // Most weekdays, some weekends, and an unbroken run over the last 12 days.
    if (daysAgo > 12 && (weekend ? next() > 0.25 : next() > 0.85)) continue

    const minutes = 30 as const
    const start = new Date(day.getTime() + (7 * 60 + Math.floor(next() * 70)) * 60_000)
    const count = weekday === 1 ? 8 : 5 + Math.floor(next() * 2)
    const templates = [...DEMO_ITEMS].sort(() => next() - 0.5).slice(0, count)
    const planId = `demo-plan-${daysAgo}`
    const itemIds: string[] = []
    const reasons: Record<string, string> = {}
    let elapsed = 0
    const events: (typeof itemEvents.$inferInsert)[] = []

    for (const [index, template] of templates.entries()) {
      const id = `h${daysAgo}-${template.id}`
      const sourceId = SOURCE_OF[template.id] ?? 'src-hn'
      const action = pickAction(next(), template.category, sourceId)
      const seconds = Math.round(
        (action === 'read_full' ? template.readingMinutes * 60 : action === 'skipped' ? 20 : 240) * (0.7 + next() * 0.6),
      )
      const { relevance, novelty, signal, density } = template.breakdown
      const actedAt = new Date(start.getTime() + (elapsed + seconds) * 1000).toISOString()
      elapsed += seconds

      await db.insert(items).values({
        id,
        sourceId,
        kind: template.kind,
        externalId: `demo-${id}`,
        url: `https://example.com/demo/${id}`,
        author: template.kind === 'x' ? template.source : null,
        publishedAt: new Date(start.getTime() - (6 + next() * 10) * 3600_000).toISOString(),
        fetchedAt: new Date(start.getTime() - 3600_000).toISOString(),
        readingMinutes: template.readingMinutes,
        category: template.category,
        categoryConfidence: 0.9,
        score: relevance + novelty + signal + density,
        relevance,
        novelty,
        signal,
        density,
        action,
        actedAt,
      })
      await db.insert(itemSummaries).values([
        { itemId: id, locale: 'fr', ...template.fr },
        { itemId: id, locale: 'en', ...template.en },
      ])
      itemIds.push(id)
      reasons[id] = '—'
      events.push({ itemId: id, sessionId: planId, type: action, rank: index + 1, seconds, createdAt: actedAt })
    }

    // Mondays overflow: the weekend piles up.
    const activeSeconds = Math.round(elapsed * (weekday === 1 ? 1.5 : 1))
    await db.insert(sessionPlans).values({
      id: planId,
      date: localDayString(day),
      minutes,
      ranker: 'jev',
      itemIds,
      reasons,
      deferredCount: Math.floor(next() * 4),
      createdAt: start.toISOString(),
      startedAt: start.toISOString(),
      completedAt: new Date(start.getTime() + activeSeconds * 1000).toISOString(),
      activeSeconds,
    })
    await db.insert(itemEvents).values(events)
  }
}
