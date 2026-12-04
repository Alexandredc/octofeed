import { createServerFn } from '@tanstack/react-start'

import { authConfig } from './auth/tokens.ts'
import { getReadyDb, isDemoMode } from './db.server.ts'
import { runIngestionNow } from './ingest/background.server.ts'
import { readSyncOverview, serverSyncedSources } from './sync-status.server.ts'

/** Hosted without a reachable RSSHub: X comes from the browser on the Mac (see x-relay). */
const isRelayed = () => authConfig() !== null && !process.env.RSSHUB_URL

export const getSyncOverview = createServerFn({ method: 'GET' }).handler(async () =>
  readSyncOverview(await getReadyDb(), new Date(), isRelayed()),
)

/** The header's "Sync now": every active source the server fetches, due or not. */
export const syncEverythingNow = createServerFn({ method: 'POST' }).handler(async () => {
  if (isDemoMode()) return { synced: 0, added: 0, errors: 0, analyzed: 0 }
  return runIngestionNow({ only: await serverSyncedSources(await getReadyDb(), isRelayed()) })
})
