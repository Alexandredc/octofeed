import { migrate } from 'drizzle-orm/libsql/migrator'

import type { Db } from './client.ts'

export const MIGRATIONS_FOLDER = 'drizzle'

export async function runMigrations(db: Db): Promise<void> {
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER })
}
