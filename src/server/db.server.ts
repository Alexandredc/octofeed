import { getDb } from '../db/client.ts'
import type { Db } from '../db/client.ts'
import { runMigrations } from '../db/migrate.ts'

let ready: Promise<Db> | undefined

/** Shared database, migrated on first use. */
export function getReadyDb(): Promise<Db> {
  ready ??= (async () => {
    const db = getDb()
    await runMigrations(db)
    return db
  })()
  return ready
}

export function isDemoMode(): boolean {
  return process.env.OCTOFEED_DEMO === '1'
}
