// Runs ingestion in the background of the dev/prod server, at most one pass at a time.
import { maybeRunWeeklySuggestions } from '../discovery/run.server.ts'
import { getReadyDb, isDemoMode } from '../db.server.ts'
import { getProfile } from '../items.server.ts'
import { runIngestion } from './run.ts'
import type { IngestReport } from './run.ts'
import { dayKey, isBriefSyncDue } from './schedule.ts'

const MIN_INTERVAL_MS = 5 * 60_000

let running: Promise<IngestReport> | null = null
let lastStartedAt = 0
let lastReport: (IngestReport & { finishedAt: string }) | null = null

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

/** While the server runs, syncs every source 15 minutes before the brief time. */
export function startBriefScheduler(): void {
  if (scheduler || isDemoMode()) return
  scheduler = setInterval(async () => {
    try {
      const profileRow = await getProfile(await getReadyDb())
      const now = new Date()
      if (!profileRow || running || !isBriefSyncDue(profileRow, now, lastBriefSyncDay)) return
      lastBriefSyncDay = dayKey(now)
      await runIngestionNow()
    } catch (error) {
      console.error('[ingest] scheduled pass failed:', error)
    }
  }, 60_000)
  scheduler.unref?.()
}
