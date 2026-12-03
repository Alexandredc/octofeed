import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'

import type { Db } from '../../db/client.ts'
import { seedDemo } from '../../db/demo/seed-demo.ts'
import { items, sources } from '../../db/schema.ts'
import { createTestDb } from '../../test/db.ts'
import { getProfile } from '../items.server.ts'
import { importRelayedFeed, relayPlan } from './x-relay.server.ts'

const NOW = new Date('2026-12-04T09:00:00Z')
let db: Db
let xSourceId: string

beforeEach(async () => {
  db = await createTestDb()
  await seedDemo(db, new Date('2026-12-01T07:00:00Z'), { history: false })
  const [x] = await db.select().from(sources).where(eq(sources.type, 'x'))
  xSourceId = x!.id
  await db.update(sources).set({ lastSyncAt: null }).where(eq(sources.id, xSourceId))
})

const FEED = `<?xml version="1.0"?><rss version="2.0"><channel><title>X</title>
<item><title>Postgres 19 is out</title><link>https://x.com/someone/status/1999</link><guid>https://x.com/someone/status/1999</guid>
<pubDate>Thu, 04 Dec 2026 08:00:00 GMT</pubDate><description>Big release</description></item>
</channel></rss>`

describe('relayPlan', () => {
  it('lists the due X feeds with the RSSHub URL the browser reaches, only once hosted', async () => {
    const profileRow = await getProfile(db)
    const plan = await relayPlan(db, profileRow, true, NOW, {})
    expect(plan.relayed).toBe(true)
    expect(plan.feeds).toContainEqual({ id: xSourceId, url: expect.stringMatching(/^http:\/\/localhost:1200\/twitter\//) })
    expect(plan.feeds.every((feed) => feed.url.includes('/twitter/'))).toBe(true)
    expect(plan.xSources).toBe(3)
    expect(await relayPlan(db, profileRow, false, NOW, {})).toMatchObject({ relayed: false, feeds: [] })
    expect(await relayPlan(db, profileRow, true, NOW, { RSSHUB_URL: 'http://rsshub' })).toMatchObject({ relayed: false, feeds: [] })
  })

  it('tells when X was last synced, by the Mac or the relay', async () => {
    await db.update(sources).set({ lastSyncAt: '2026-12-04T08:30:00.000Z' }).where(eq(sources.id, xSourceId))
    expect((await relayPlan(db, await getProfile(db), true, NOW, {})).lastXSyncAt).toBe('2026-12-04T08:30:00.000Z')
  })
})

describe('importRelayedFeed', () => {
  it('saves the posts of a feed the browser fetched, once', async () => {
    expect(await importRelayedFeed(db, xSourceId, FEED, NOW)).toEqual({ added: 1 })
    expect(await importRelayedFeed(db, xSourceId, FEED, NOW)).toEqual({ added: 0 })
    const [post] = await db.select().from(items).where(eq(items.externalId, 'https://x.com/someone/status/1999'))
    expect(post).toMatchObject({ kind: 'x', author: '@someone' })
    const [source] = await db.select().from(sources).where(eq(sources.id, xSourceId))
    expect(source?.status).toBe('ok')
  })

  it('refuses a source that is not an X one', async () => {
    const [rss] = await db.select().from(sources).where(eq(sources.type, 'rss'))
    await expect(importRelayedFeed(db, rss!.id, FEED, NOW)).rejects.toThrow('Not an X source')
  })
})
