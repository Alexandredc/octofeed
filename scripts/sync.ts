// Ingestion from the command line (cron, launchd): pnpm sync
import { createDb } from '../src/db/client.ts'
import { runMigrations } from '../src/db/migrate.ts'
import { runIngestion } from '../src/server/ingest/run.ts'

const db = createDb()
await runMigrations(db)
const report = await runIngestion(db)
console.log(
  `sync: ${report.synced} source(s), ${report.added} new item(s), ${report.errors} error(s), ${report.analyzed} analysed`,
)
