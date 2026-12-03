import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { getDb } from '../db/client.ts'
import type { Db } from '../db/client.ts'
import { MIGRATIONS_FOLDER, runMigrations } from '../db/migrate.ts'

// Bundled with the server, for a host that ships no drizzle/ folder (Vercel): only what the migrator reads.
const MIGRATION_FILES = import.meta.glob(['../../drizzle/*.sql', '../../drizzle/meta/_journal.json'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

/** The drizzle/ folder when there is one, else a copy of the bundled migrations in the temp folder. */
export function migrationsFolder(files: Record<string, string> = MIGRATION_FILES, base: string = MIGRATIONS_FOLDER): string {
  if (existsSync(join(base, 'meta', '_journal.json'))) return base
  const folder = join(tmpdir(), 'octofeed-drizzle')
  for (const [path, content] of Object.entries(files)) {
    const target = join(folder, path.slice(path.indexOf('drizzle/') + 'drizzle/'.length))
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, content)
  }
  return folder
}

let ready: Promise<Db> | undefined

/** Shared database, migrated on first use. */
export function getReadyDb(): Promise<Db> {
  ready ??= (async () => {
    const db = getDb()
    await runMigrations(db, migrationsFolder())
    return db
  })()
  return ready
}

export function isDemoMode(): boolean {
  return process.env.OCTOFEED_DEMO === '1'
}
