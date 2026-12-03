// Runs ingestion in the background of the dev/prod server, at most one pass at a time.
import type { Db } from '../../db/client.ts'
import type { ProfileRow } from '../../db/schema.ts'
import { expireFiltered } from '../backlog.server.ts'
import { maybeRunWeeklySuggestions } from '../discovery/run.server.ts'
import { getReadyDb, isDemoMode } from '../db.server.ts'
import { getProfile } from '../items.server.ts'
import { maybeRunScheduledMatinal } from '../matinal/run.server.ts'
import { rankerFor } from '../rankers.server.ts'
import { getOrCreateSession } from '../session.server.ts'
import { applyRetention } from '../settings.server.ts'
import { runIngestion, summarizerFor, triageFor } from './run.ts'
import { resortFiltered, triagePending } from './triage.ts'
import { fillSummaryQueue } from './summaries.ts'
import type { IngestReport } from './run.ts'
import { dayKey, isBriefSyncDue } from './schedule.ts'

const MIN_INTERVAL_MS = 5 * 60_000

let running: Promise<IngestReport> | null = null
let lastStartedAt = 0
let lastReport: (IngestReport & { finishedAt: string }) | null = null

let summarizing: Promise<void> | null = null
let summarizeAgain = false

/**
 * Tops the summary queue up again after the reader moved on (an item read, a new session,
 * a cleanup). One run at a time; a request during a run asks for one more pass.
 */
export function refreshSummaries(): void {
  if (isDemoMode()) return
  if (summarizing) {
    summarizeAgain = true
    return
  }
  summarizing = (async () => {
    try {
      do {
        summarizeAgain = false
        const db = await getReadyDb()
        await fillSummaryQueue(db, summarizerFor(db, await getProfile(db)))
      } while (summarizeAgain)
    } catch (error) {
      console.error('[summaries] could not fill the queue:', error)
    } finally {
      summarizing = null
    }
  })()
}

let resorting: Promise<void> | null = null
let resortAgain = false

/** Sorts the filtered items again with the new topics, then tops the summaries up; resolves when done. */
export function resortAfterTopicsChange(): Promise<void> {
  if (isDemoMode()) return Promise.resolve()
  if (resorting) {
    resortAgain = true
    return resorting
  }
  resorting = (async () => {
    try {
      do {
        resortAgain = false
        const db = await getReadyDb()
        await resortFiltered(db)
        await triagePending(db, await triageFor(db, await getProfile(db)))
      } while (resortAgain)
      refreshSummaries()
    } catch (error) {
      console.error('[triage] could not sort the filtered items again:', error)
    } finally {
      resorting = null
    }
  })()
  return resorting
}

export function ingestionState() {
  return { running: running !== null, lastReport }
}

/** Starts a pass and waits for it (the "Synchronise" button). */
export function runIngestionNow(): Promise<IngestReport> {
  if (isDemoMode()) return Promise.resolve({ synced: 0, added: 0, errors: 0, analyzed: 0 })
  if (running) return running
  lastStartedAt = Date.now()
  running = (async () => {
    try {
      const report = await runIngestion(await getReadyDb())
      lastReport = { ...report, finishedAt: new Date().toISOString() }
      return report
    } finally {
      running = null
    }
  })()
  return running
}

/** Fire-and-forget pass, throttled; called when a screen loads. */
export function triggerBackgroundSync(): void {
  startBriefScheduler()
  if (isDemoMode() || running || Date.now() - lastStartedAt < MIN_INTERVAL_MS) return
  runIngestionNow()
    .then(() => maybeRunWeeklySuggestions())
    .catch((error: unknown) => console.error('[ingest] background pass failed:', error))
}

let scheduler: ReturnType<typeof setInterval> | undefined
let lastBriefSyncDay: string | null = null
let lastUpkeepDay: string | null = null

/** Once a day: old items past the retention go, and the filtered items nobody rescued are marked read. */
export async function dailyUpkeep(db: Db, profileRow: ProfileRow, now: Date): Promise<{ deleted: number; expired: number }> {
  const deleted = await applyRetention(db, profileRow.retentionDays, now)
  const expired = await expireFiltered(db, profileRow.filteredExpiryDays, now)
  if (deleted || expired) console.log(`[upkeep] ${deleted} old item(s) deleted, ${expired} filtered item(s) marked read`)
  return { deleted, expired }
}

/** While the server runs: 15 minutes before the brief time, syncs every source, composes today's session and prepares the matinal. */
export function startBriefScheduler(): void {
  if (scheduler || isDemoMode()) return
  scheduler = setInterval(async () => {
    try {
      const db = await getReadyDb()
      const profileRow = await getProfile(db)
      const now = new Date()
      if (profileRow && lastUpkeepDay !== dayKey(now)) {
        lastUpkeepDay = dayKey(now)
        await dailyUpkeep(db, profileRow, now).catch((error: unknown) => console.error('[upkeep] failed:', error))
      }
      if (!profileRow || running || !isBriefSyncDue(profileRow, now, lastBriefSyncDay)) return
      lastBriefSyncDay = dayKey(now)
      await runMorningBrief({
        sync: () => runIngestionNow(),
        composeSession: async () => {
          const db = await getReadyDb()
          await getOrCreateSession(db, {
            minutes: profileRow.defaultMinutes,
            uiLocale: profileRow.uiLocale,
            now: new Date(),
            demo: false,
            rankerFor: (row) => rankerFor(db, row, false),
          })
        },
        prepareMatinal: () => maybeRunScheduledMatinal(profileRow.uiLocale),
      })
    } catch (error) {
      console.error('[ingest] scheduled pass failed:', error)
    }
  }, 60_000)
  scheduler.unref?.()
  console.log('[ingest] morning brief scheduler started')
}

export interface MorningSteps {
  sync: () => Promise<unknown>
  composeSession: () => Promise<void>
  prepareMatinal: () => Promise<void>
}

/** The morning routine: fresh items, then today's session ranked from them, then the matinal. One failed step never stops the next. */
export async function runMorningBrief(steps: MorningSteps): Promise<void> {
  for (const [name, step] of [
    ['sync', steps.sync],
    ['session', steps.composeSession],
    ['matinal', steps.prepareMatinal],
  ] as const) {
    try {
      await step()
    } catch (error) {
      console.error(`[ingest] morning ${name} failed:`, error)
    }
  }
}
