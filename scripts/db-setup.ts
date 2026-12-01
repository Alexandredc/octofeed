// Prepares the local databases:
//   - data/octofeed.db (or DATABASE_URL): migrations only, real data is never touched;
//   - data/demo.db: migrations, then reset with the demo content.
// Usage: node scripts/db-setup.ts [--demo-only]
import { mkdirSync } from 'node:fs'

import { createDb } from '../src/db/client.ts'
import { seedDemo } from '../src/db/demo/seed-demo.ts'
import { runMigrations } from '../src/db/migrate.ts'

export const DEMO_DATABASE_URL = 'file:data/demo.db'

mkdirSync('data', { recursive: true })

const demoOnly = process.argv.includes('--demo-only')

if (!demoOnly) {
  const url = process.env.DATABASE_URL ?? 'file:data/octofeed.db'
  await runMigrations(createDb(url))
  console.log(`db: migrated ${url}`)
}

const demoDb = createDb(DEMO_DATABASE_URL)
await runMigrations(demoDb)
await seedDemo(demoDb)
console.log(`db: demo data loaded into ${DEMO_DATABASE_URL}`)
