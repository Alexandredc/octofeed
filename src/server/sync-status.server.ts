import { eq } from 'drizzle-orm'

import type { Db } from '../db/client.ts'
import { sources } from '../db/schema.ts'
import type { SourceRow } from '../db/schema.ts'

/** Past this many missed rounds (and a quarter of an hour of slack), a source counts as late. */
const LATE_ROUNDS = 2
const LATE_SLACK_MS = 15 * 60_000

export type SyncHealth = 'ok' | 'late' | 'error'

export interface SourceProblem {
  id: string
  name: string
  health: Exclude<SyncHealth, 'ok'>
  lastSyncAt: string | null
  error: string | null
}

export interface FeedGroup {
  total: number
  upToDate: number
  lastSyncAt: string | null
  problems: SourceProblem[]
}

export interface SyncOverview {
  health: SyncHealth | 'empty'
  rss: FeedGroup
  x: FeedGroup
  /** Hosted: X is fetched by the browser on the Mac, not by the server. */
  relayed: boolean
}

type SourceState = Pick<SourceRow, 'id' | 'name' | 'type' | 'active' | 'status' | 'lastSyncAt' | 'lastError' | 'syncEveryMinutes'>

export function sourceHealth(source: Pick<SourceRow, 'status' | 'lastSyncAt' | 'syncEveryMinutes'>, now: Date): SyncHealth {
  if (source.status === 'error') return 'error'
  if (!source.lastSyncAt) return 'late'
  const age = now.getTime() - Date.parse(source.lastSyncAt)
  return age > LATE_ROUNDS * source.syncEveryMinutes * 60_000 + LATE_SLACK_MS ? 'late' : 'ok'
}

function group(list: SourceState[], now: Date): FeedGroup {
  const problems = list
    .map((source) => ({ source, health: sourceHealth(source, now) }))
    .filter((entry): entry is { source: SourceState; health: 'late' | 'error' } => entry.health !== 'ok')
    .sort((a, b) => (a.health === b.health ? a.source.name.localeCompare(b.source.name) : a.health === 'error' ? -1 : 1))
    .map(({ source, health }) => ({
      id: source.id,
      name: source.name,
      health,
      lastSyncAt: source.lastSyncAt,
      error: health === 'error' ? (source.lastError?.message ?? null) : null,
    }))
  return {
    total: list.length,
    upToDate: list.length - problems.length,
    lastSyncAt: list.map((source) => source.lastSyncAt).filter((at): at is string => at !== null).sort().at(-1) ?? null,
    problems,
  }
}

/** Where the active sources stand: the RSS feeds and the X accounts, apart. */
export function syncOverview(list: SourceState[], now: Date, relayed: boolean): SyncOverview {
  const active = list.filter((source) => source.active && source.type !== 'newsletter')
  const rss = group(active.filter((source) => source.type === 'rss'), now)
  const x = group(active.filter((source) => source.type === 'x'), now)
  const all = [...rss.problems, ...x.problems]
  const health = active.length === 0 ? 'empty' : all.some((p) => p.health === 'error') ? 'error' : all.length ? 'late' : 'ok'
  return { health, rss, x, relayed }
}

export async function readSyncOverview(db: Db, now: Date, relayed: boolean): Promise<SyncOverview> {
  return syncOverview(await db.select().from(sources), now, relayed)
}

/** Every active source the server fetches itself: X stays with the browser when relayed. */
export async function serverSyncedSources(db: Db, relayed: boolean): Promise<SourceRow[]> {
  const active = await db.select().from(sources).where(eq(sources.active, true))
  return active.filter((source) => source.type !== 'newsletter' && !(relayed && source.type === 'x'))
}
