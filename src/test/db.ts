import { createDb } from '../db/client.ts'
import type { Db } from '../db/client.ts'
import { runMigrations } from '../db/migrate.ts'

/** Fresh in-memory database with every migration applied. */
export async function createTestDb(): Promise<Db> {
  const db = createDb(':memory:')
  await runMigrations(db)
  return db
}
