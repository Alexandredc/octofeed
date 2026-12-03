import { migrate } from 'drizzle-orm/libsql/migrator'

import type { Db } from './client.ts'

export const MIGRATIONS_FOLDER = 'drizzle'

export async function runMigrations(db: Db, migrationsFolder: string = MIGRATIONS_FOLDER): Promise<void> {
  await migrate(db, { migrationsFolder })
}
