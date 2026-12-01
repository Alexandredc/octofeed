import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Db } from '../../db/client.ts'
import { itemSummaries, items, sources } from '../../db/schema.ts'
import { createTestDb } from '../../test/db.ts'
import type { AnalyzeItemInput, ItemAnalysis } from '../ai/analyze-item.ts'
import { analyzePending } from './analyze.ts'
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

const analysis: ItemAnalysis = {
  title: 'Titre',
  tldr: 'Résumé',
  keyPoints: ['Un', 'Deux'],
  whyForYou: 'Parce que',
  category: 'data',
  categoryConfidence: 0.8,
  relevance: 40,
  novelty: 25,
  signal: 10,
  density: 15,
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

describe('analyzePending', () => {
  it('stores the summary, category and weighted score', async () => {
    const source = await addSource()
    await syncSource(db, source, { fetcher: async () => new Response(rss([{ guid: 'a', title: 'A' }])), rsshubUrl: '', now: NOW })

    const analyze = vi.fn(async (_input: AnalyzeItemInput) => analysis)
    expect(await analyzePending(db, { analyze })).toBe(1)

    const [item] = await db.select().from(items)
    expect(item).toMatchObject({ category: 'data', score: 90, relevance: 40 })
    const [summary] = await db.select().from(itemSummaries).where(eq(itemSummaries.itemId, item!.id))
    expect(summary).toMatchObject({ locale: 'fr', title: 'Titre', keyPoints: ['Un', 'Deux'] })
    expect(analyze).toHaveBeenCalledWith(expect.objectContaining({ title: 'A', sourceName: 'Feed' }))
  })

  it('counts failures and gives up after three attempts', async () => {
    const source = await addSource()
    await syncSource(db, source, { fetcher: async () => new Response(rss([{ guid: 'a', title: 'A' }])), rsshubUrl: '', now: NOW })
    const analyze = vi.fn(async () => {
      throw new Error('CLI not logged in')
    })

    for (let i = 0; i < 4; i++) await analyzePending(db, { analyze })

    expect(analyze).toHaveBeenCalledTimes(3)
    const [item] = await db.select().from(items)
    expect(item).toMatchObject({ score: null, analysisAttempts: 3, analysisError: 'CLI not logged in' })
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
