import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

import { authConfig } from './auth/tokens.ts'
import { getReadyDb, isDemoMode } from './db.server.ts'
import { summarizerFor, triageFor } from './ingest/run.ts'
import { fillSummaryQueue } from './ingest/summaries.ts'
import { triagePending } from './ingest/triage.ts'
import { importRelayedFeed, relayPlan } from './ingest/x-relay.server.ts'
import type { RelayPlan } from './ingest/x-relay.server.ts'
import { getProfile } from './items.server.ts'

/** The X feeds the browser should fetch from the Mac's RSSHub; empty on the Mac itself. */
export const getXRelayPlan = createServerFn({ method: 'GET' }).handler(async (): Promise<RelayPlan> => {
  if (isDemoMode()) return { relayed: false, rsshubUrl: '', feeds: [], xSources: 0, lastXSyncAt: null }
  const db = await getReadyDb()
  return relayPlan(db, await getProfile(db), authConfig() !== null, new Date())
})

export const relayXFeed = createServerFn({ method: 'POST' })
  .validator(z.object({ sourceId: z.string().min(1).max(100), body: z.string().min(1).max(5_000_000) }))
  .handler(async ({ data }) => importRelayedFeed(await getReadyDb(), data.sourceId, data.body, new Date()))

/** After the feeds: sorts the new posts and tops the summaries up, awaited since a hosted function stops once it answers. */
export const finishXRelay = createServerFn({ method: 'POST' }).handler(async () => {
  const db = await getReadyDb()
  const profileRow = await getProfile(db)
  const analyzed = await triagePending(db, await triageFor(db, profileRow))
  await fillSummaryQueue(db, summarizerFor(db, profileRow))
  return { analyzed }
})
