import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Db } from '../../db/client.ts'
import { itemSummaries, items, profile, sources } from '../../db/schema.ts'
import { createTestDb } from '../../test/db.ts'
import type { AnalyzeItemInput } from '../ai/analyze-item.ts'
import { ensureProfile } from '../settings.server.ts'
import { isNoise, resortFiltered, triagePending } from './triage.ts'
import type { TriageResult } from './triage.ts'
import type { Fetcher } from './discover.ts'
import { dueSources, syncSource } from './sync.ts'

const NOW = new Date('2026-12-01T07:00:00.000Z')

function rss(entries: { guid: string; title: string; date?: string; body?: string }[]) {
  const body = entries
    .map(
      (e) =>
        `<item><title>${e.title}</title><link>https://feed.example/${e.guid}</link><guid>${e.guid}</guid>` +
        `<pubDate>${e.date ?? 'Tue, 01 Dec 2026 06:00:00 GMT'}</pubDate><description>${e.body ?? 'Body'}</description></item>`,
    )
    .join('')
  return `<rss version="2.0"><channel><title>Feed</title>${body}</channel></rss>`
}

let db: Db

beforeEach(async () => {
  db = await createTestDb()
})

async function addSource(overrides: Partial<typeof sources.$inferInsert> = {}) {
  const [row] = await db
    .insert(sources)
    .values({ id: 's1', type: 'rss', name: 'Feed', url: 'https://feed.example/rss', ...overrides })
    .returning()
  return row!
}

describe('syncSource', () => {
  it('stores new entries once and marks the source ok', async () => {
    const source = await addSource()
    const fetcher: Fetcher = async () => new Response(rss([{ guid: 'a', title: 'A' }, { guid: 'b', title: 'B' }]))

    expect((await syncSource(db, source, { fetcher, rsshubUrl: '', now: NOW })).added).toBe(2)
    expect((await syncSource(db, source, { fetcher, rsshubUrl: '', now: NOW })).added).toBe(0)

    const [updated] = await db.select().from(sources)
    expect(updated).toMatchObject({ status: 'ok', lastSyncAt: NOW.toISOString(), lastError: null })
  })

  it('applies keyword filters and skips old entries', async () => {
    const source = await addSource({ includeKeywords: ['postgres'], excludeKeywords: ['sponsored'] })
    const fetcher: Fetcher = async () =>
      new Response(
        rss([
          { guid: 'keep', title: 'Postgres 18 is out' },
          { guid: 'ad', title: 'Postgres sponsored post' },
          { guid: 'off', title: 'CSS tricks' },
          { guid: 'old', title: 'Postgres history', date: 'Mon, 02 Nov 2026 06:00:00 GMT' },
        ]),
      )
    await syncSource(db, source, { fetcher, rsshubUrl: '', now: NOW })
    const stored = await db.select().from(items)
    expect(stored.map((row) => row.externalId)).toEqual(['keep'])
  })

  it('fetches X sources through RSSHub', async () => {
    const source = await addSource({ id: 'x1', type: 'x', url: 'https://x.com/secu_daily' })
    const fetcher = vi.fn<Fetcher>(async () => new Response(rss([{ guid: 'p1', title: 'Post' }])))
    await syncSource(db, source, { fetcher, rsshubUrl: 'http://localhost:1200', now: NOW })
    expect(fetcher).toHaveBeenCalledWith('http://localhost:1200/twitter/user/secu_daily', expect.anything())
    const [stored] = await db.select().from(items)
    expect(stored?.kind).toBe('x')
  })

  it('records the error and keeps its start date', async () => {
    const source = await addSource()
    const failing: Fetcher = async () => new Response('gone', { status: 404 })

    await syncSource(db, source, { fetcher: failing, rsshubUrl: '', now: NOW })
    const [afterFirst] = await db.select().from(sources)
    expect(afterFirst).toMatchObject({ status: 'error', lastError: { code: 'HTTP_404', since: NOW.toISOString() } })

    const later = new Date(NOW.getTime() + 3600_000)
    await syncSource(db, afterFirst!, { fetcher: failing, rsshubUrl: '', now: later })
    const [afterSecond] = await db.select().from(sources)
    expect(afterSecond?.lastError?.since).toBe(NOW.toISOString())
  })
})

describe('dueSources', () => {
  it('returns active sources whose interval has elapsed', async () => {
    await addSource({ id: 'never' })
    await addSource({ id: 'recent', lastSyncAt: new Date(NOW.getTime() - 10 * 60_000).toISOString(), syncEveryMinutes: 60 })
    await addSource({ id: 'stale', lastSyncAt: new Date(NOW.getTime() - 2 * 3600_000).toISOString(), syncEveryMinutes: 60 })
    await addSource({ id: 'paused', active: false })
    expect((await dueSources(db, NOW)).map((s) => s.id).sort()).toEqual(['never', 'stale'])
  })
})

describe('triagePending', () => {
  const topics = [{ label: 'Postgres', level: 'priority' as const }]
  const sorted = (overrides: Partial<TriageResult> = {}): TriageResult => ({
    relevance: 40,
    novelty: 25,
    signal: 10,
    density: 15,
    category: 'data',
    categoryConfidence: 0.8,
    topic: 'Postgres',
    topicConfidence: 0.9,
    assessment: { urgency: 1, urgencyConfidence: 0.7, fit: 4, depth: 0.2 },
    by: 'jev',
    ...overrides,
  })

  async function addItems(...titles: string[]) {
    await ensureProfile(db, 'fr')
    await db.update(profile).set({ topics })
    const [existing] = await db.select().from(sources)
    const source = existing ?? (await addSource())
    const entries = titles.map((title) => ({ guid: title, title }))
    await syncSource(db, source, { fetcher: async () => new Response(rss(entries)), rsshubUrl: '', now: NOW })
  }

  it('stores the score, category, topic and Jev view, and hides what matches no topic', async () => {
    await addItems('Postgres 19', 'Football')
    const jev = vi.fn(async (input: AnalyzeItemInput) =>
      input.title === 'Football' ? sorted({ topic: null, topicConfidence: 0.95, relevance: 0 }) : sorted(),
    )
    const cli = vi.fn()
    expect(await triagePending(db, { jev, cli })).toBe(2)

    const rows = Object.fromEntries((await db.select().from(items)).map((row) => [row.content?.split('\n')[0], row]))
    expect(rows['Postgres 19']).toMatchObject({ score: 90, category: 'data', topic: 'Postgres', filtered: false, triagedBy: 'jev', assessment: { fit: 4 } })
    expect(rows.Football).toMatchObject({ topic: null, filtered: true, topicConfidence: 0.95 })
    expect(cli).not.toHaveBeenCalled()
    expect(await db.select().from(itemSummaries)).toEqual([])
  })

  it('keeps an item when Jev is not sure it matches no topic', async () => {
    await addItems('Maybe')
    await triagePending(db, { jev: async () => sorted({ topic: null, topicConfidence: 0.4 }), cli: vi.fn() })
    expect((await db.select().from(items))[0]).toMatchObject({ filtered: false })
    expect(isNoise({ topic: null, topicConfidence: 0.9 }, [])).toBe(false)
  })

  it('falls back to the CLI without Jev or when Jev fails, and sorts again with Jev later', async () => {
    await addItems('A')
    const cli = vi.fn(async () => sorted({ by: 'cli', assessment: null, relevance: 20 }))
    await triagePending(db, { jev: null, cli })
    expect((await db.select().from(items))[0]).toMatchObject({ triagedBy: 'cli', assessment: null })

    // Jev set up later: the item the CLI sorted gets Jev's score.
    await triagePending(db, { jev: async () => sorted(), cli })
    expect((await db.select().from(items))[0]).toMatchObject({ triagedBy: 'jev', score: 90 })
    expect(cli).toHaveBeenCalledTimes(1)

    await addItems('B')
    const failing = vi.fn(async () => {
      throw new Error('Jev down')
    })
    await triagePending(db, { jev: failing, cli })
    expect(cli).toHaveBeenCalledTimes(2)
  })

  it('sorts the filtered items again after the topics change', async () => {
    await addItems('Football', 'Postgres')
    await triagePending(db, { jev: async (input) => (input.title === 'Football' ? sorted({ topic: null }) : sorted()), cli: vi.fn() })
    expect(await resortFiltered(db)).toBe(1)

    const jev = vi.fn(async () => sorted({ topic: 'Postgres' }))
    await triagePending(db, { jev, cli: vi.fn() })
    expect(jev).toHaveBeenCalledTimes(1)
    expect((await db.select().from(items)).every((row) => !row.filtered)).toBe(true)
  })

  it('counts failures and gives up after three attempts', async () => {
    await addItems('A')
    const cli = vi.fn(async () => {
      throw new Error('CLI not logged in')
    })
    for (let i = 0; i < 4; i++) await triagePending(db, { jev: null, cli })

    expect(cli).toHaveBeenCalledTimes(3)
    expect((await db.select().from(items))[0]).toMatchObject({ score: null, analysisAttempts: 3, analysisError: 'CLI not logged in' })
  })
})

describe('Following timeline source', () => {
  it('fetches home_latest, keeps up to 100 posts and stores each author handle', async () => {
    const source = await addSource({ id: 'home', type: 'x', url: 'https://x.com/home' })
    const posts = Array.from({ length: 120 }, (_, index) => ({ guid: `p${index}`, title: `Post ${index}` }))
    const body = rss(posts).replaceAll('https://feed.example/p', 'https://x.com/someone/status/p')
    const fetcher = vi.fn<Fetcher>(async () => new Response(body))

    const result = await syncSource(db, source, { fetcher, rsshubUrl: 'http://localhost:1200', now: NOW })

    expect(fetcher).toHaveBeenCalledWith('http://localhost:1200/twitter/home_latest', expect.anything())
    expect(result.added).toBe(100)
    const [stored] = await db.select().from(items).limit(1)
    expect(stored?.author).toBe('@someone')
  })
})
