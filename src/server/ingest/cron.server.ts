// The daily pass of the hosted version (Vercel Cron), standing in for the Mac's scheduler:
// upkeep, every feed, the session of the day, then the weekly source suggestions when due.
// X stays with the Mac (its RSSHub is local) and the matinal too (its audio is written to disk).
import { timingSafeEqual } from 'node:crypto'

import { and, eq } from 'drizzle-orm'

import type { Db } from '../../db/client.ts'
import { sources } from '../../db/schema.ts'
import type { SourceRow } from '../../db/schema.ts'
import { getProfile } from '../items.server.ts'
import { dailyUpkeep } from './background.server.ts'
import type { IngestReport } from './run.ts'

type Env = Record<string, string | undefined>

/** Vercel sends `Authorization: Bearer <CRON_SECRET>`; without the variable the route stays shut. */
export function isCronAuthorized(header: string | null, env: Env = process.env): boolean {
  const secret = env.CRON_SECRET?.trim()
  if (!secret || !header) return false
  const expected = Buffer.from(`Bearer ${secret}`)
  const given = Buffer.from(header)
  return expected.length === given.length && timingSafeEqual(expected, given)
}

/** Every active source, X ones only when an RSSHub is reachable from here. */
export async function cronSources(db: Db, env: Env = process.env): Promise<SourceRow[]> {
  const active = await db.select().from(sources).where(and(eq(sources.active, true)))
  return env.RSSHUB_URL ? active : active.filter((source) => source.type !== 'x')
}

export interface CronSteps {
  ingest: (only: SourceRow[]) => Promise<IngestReport>
  composeSession: () => Promise<void>
  suggestSources: () => Promise<void>
}

export interface CronReport {
  upkeep: { deleted: number; expired: number } | null
  ingest: IngestReport | null
  failed: string[]
}

/** One failed step never stops the next; the report says which ones failed. */
export async function runDailyCron(db: Db, steps: CronSteps, now: Date = new Date(), env: Env = process.env): Promise<CronReport> {
  const report: CronReport = { upkeep: null, ingest: null, failed: [] }
  const step = async (name: string, action: () => Promise<void>) => {
    try {
      await action()
    } catch (error) {
      console.error(`[cron] ${name} failed:`, error)
      report.failed.push(name)
    }
  }
  const profileRow = await getProfile(db)
  if (profileRow) await step('upkeep', async () => void (report.upkeep = await dailyUpkeep(db, profileRow, now)))
  await step('ingest', async () => void (report.ingest = await steps.ingest(await cronSources(db, env))))
  await step('session', steps.composeSession)
  await step('suggestions', steps.suggestSources)
  return report
}
