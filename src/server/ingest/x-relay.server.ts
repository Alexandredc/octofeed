// X through the browser, for the hosted version: its RSSHub runs on the Mac, out of Vercel's reach,
// so the Octofeed page open on the Mac fetches the feeds from http://localhost and hands them over.
import { and, eq } from 'drizzle-orm'

import type { Db } from '../../db/client.ts'
import { sources } from '../../db/schema.ts'
import type { ProfileRow } from '../../db/schema.ts'
import { dueSources, fetchUrlFor, syncSource } from './sync.ts'

type Env = Record<string, string | undefined>

export const DEFAULT_RSSHUB_URL = 'http://localhost:1200'

export interface RelayPlan {
  /** False on the Mac itself, whose server reads RSSHub directly: no relay, no indicator. */
  relayed: boolean
  rsshubUrl: string
  /** The X feeds due, with the RSSHub URL the browser can reach. */
  feeds: { id: string; url: string }[]
  xSources: number
  /** The most recent sync of an X source, by the Mac or through the relay. */
  lastXSyncAt: string | null
}

export async function relayPlan(db: Db, profileRow: ProfileRow | undefined, hosted: boolean, now: Date, env: Env = process.env): Promise<RelayPlan> {
  const rsshubUrl = profileRow?.x.rsshubUrl ?? DEFAULT_RSSHUB_URL
  const xSources = await db.select().from(sources).where(and(eq(sources.type, 'x'), eq(sources.active, true)))
  const lastXSyncAt = xSources.map((source) => source.lastSyncAt).filter((at): at is string => at !== null).sort().at(-1) ?? null
  const relayed = hosted && !env.RSSHUB_URL
  const feeds = relayed
    ? (await dueSources(db, now)).filter((source) => source.type === 'x').map((source) => ({ id: source.id, url: fetchUrlFor(source, rsshubUrl) }))
    : []
  return { relayed, rsshubUrl, feeds, xSources: xSources.length, lastXSyncAt }
}

/** Saves one feed the browser fetched, as a normal sync would. */
export async function importRelayedFeed(db: Db, sourceId: string, body: string, now: Date): Promise<{ added: number }> {
  const [source] = await db.select().from(sources).where(and(eq(sources.id, sourceId), eq(sources.type, 'x')))
  if (!source) throw new Error('Not an X source')
  const result = await syncSource(db, source, { fetcher: async () => new Response(body, { status: 200 }), rsshubUrl: 'relay', now })
  return { added: result.added }
}
