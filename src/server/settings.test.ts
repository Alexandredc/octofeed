import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'

import type { Db } from '../db/client.ts'
import { seedDemo } from '../db/demo/seed-demo.ts'
import { items, profile, sources } from '../db/schema.ts'
import { createTestDb } from '../test/db.ts'
import { buildOpml, parseOpml } from './opml.ts'
import {
  addSource,
  applyRetention,
  ensureProfile,
  listSourcesWithStats,
  updateProfile,
  updateSource,
} from './settings.server.ts'

const NOW = new Date('2026-12-01T07:00:00.000Z')
let db: Db

beforeEach(async () => {
  db = await createTestDb()
})

describe('profile', () => {
  it('is created with defaults on first use, then updated', async () => {
    const created = await ensureProfile(db, 'en')
    expect(created).toMatchObject({ uiLocale: 'en', defaultMinutes: 30, ranker: 'rules', ai: { provider: 'claude-code' } })

    await updateProfile(db, { ranker: 'jev', topics: [{ label: 'Postgres', level: 'priority' }] })
    const [row] = await db.select().from(profile)
    expect(row).toMatchObject({ ranker: 'jev', topics: [{ label: 'Postgres', level: 'priority' }] })
  })
})

describe('sources', () => {
  it('adds a source once and normalises X addresses', async () => {
    const first = await addSource(db, { type: 'x', name: '', url: '@secu_daily' })
    const again = await addSource(db, { type: 'x', name: 'Sécu', url: 'https://twitter.com/secu_daily' })
    expect(first.created).toBe(true)
    expect(again).toEqual({ id: first.id, created: false })
    const [row] = await db.select().from(sources)
    expect(row).toMatchObject({ url: 'https://x.com/secu_daily', name: 'https://x.com/secu_daily', syncEveryMinutes: 15 })
  })

  it('pauses and resumes a source', async () => {
    const { id } = await addSource(db, { type: 'rss', name: 'Blog', url: 'https://blog.example/feed' })
    await updateSource(db, id, { active: false })
    expect((await db.select().from(sources).where(eq(sources.id, id)))[0]).toMatchObject({ active: false, status: 'off' })
    await updateSource(db, id, { active: true, weight: 'boost' })
    expect((await db.select().from(sources).where(eq(sources.id, id)))[0]).toMatchObject({ active: true, status: 'ok', weight: 'boost' })
  })

  it('computes per-source stats from the items', async () => {
    await seedDemo(db, NOW, { history: false })
    const list = await listSourcesWithStats(db, NOW)
    const hn = list.find((source) => source.id === 'src-hn')
    expect(hn?.stats.itemsLast7Days).toBe(3)
    expect(hn?.stats.itemsLast30Days).toBe(3)
    expect(hn?.stats.averageScore).toEqual(expect.any(Number))
    expect(hn?.stats.categories.map((entry) => entry.category)).toEqual(['tooling', 'ia'])
    expect(hn?.stats.histogram).toHaveLength(14)
    expect(hn?.stats.histogram.at(-1)).toBe(3)
  })
})

describe('applyRetention', () => {
  it('deletes old items but keeps the ones saved for later', async () => {
    await seedDemo(db, NOW, { history: false })
    await db.update(items).set({ publishedAt: '2026-01-01T00:00:00.000Z' }).where(eq(items.id, 'a1'))
    await db.update(items).set({ publishedAt: '2026-01-01T00:00:00.000Z', action: 'saved' }).where(eq(items.id, 'a2'))
    await db.update(items).set({ publishedAt: '2026-01-01T00:00:00.000Z', action: 'read_full', savedAt: '2026-01-02T00:00:00.000Z' }).where(eq(items.id, 'a3'))

    expect(await applyRetention(db, 90, NOW)).toBe(1)
    const ids = (await db.select({ id: items.id }).from(items)).map((row) => row.id)
    expect(ids).not.toContain('a1')
    expect(ids).toContain('a2')
    expect(ids).toContain('a3')
  })
})

describe('OPML', () => {
  it('round-trips feeds, nested folders included', () => {
    const opml = `<?xml version="1.0"?><opml version="2.0"><body>
      <outline text="Tech"><outline text="A &amp; B" xmlUrl="https://a.example/feed"/></outline>
      <outline title="C" xmlUrl="https://c.example/rss"/>
    </body></opml>`
    const feeds = parseOpml(opml)
    expect(feeds).toEqual([
      { name: 'A & B', url: 'https://a.example/feed' },
      { name: 'C', url: 'https://c.example/rss' },
    ])
    expect(parseOpml(buildOpml(feeds))).toEqual(feeds)
  })
})
