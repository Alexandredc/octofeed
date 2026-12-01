import { createServerFn } from '@tanstack/react-start'
import { desc, eq } from 'drizzle-orm'
import { z } from 'zod'

import { sourceSuggestions } from '../db/schema.ts'
import { getReadyDb, isDemoMode } from './db.server.ts'
import { runSuggestionsNow, suggestionsRunning } from './discovery/run.server.ts'
import { adoptSuggestion, dismissSuggestion, keepTrialSource, trialReviews, undoAdoption } from './discovery/suggest.ts'
import { getProfile } from './items.server.ts'

export const getSuggestions = createServerFn({ method: 'GET' }).handler(async () => {
  const db = await getReadyDb()
  const pending = await db
    .select()
    .from(sourceSuggestions)
    .where(eq(sourceSuggestions.status, 'pending'))
    .orderBy(desc(sourceSuggestions.createdAt))
  return {
    pending,
    lastRunAt: (await getProfile(db))?.lastSuggestionsAt ?? null,
    running: suggestionsRunning(),
    demo: isDemoMode(),
  }
})

export const requestSuggestions = createServerFn({ method: 'POST' }).handler(async () => ({ added: await runSuggestionsNow() }))

const idInput = z.object({ id: z.string().min(1) })

export const adoptSourceSuggestion = createServerFn({ method: 'POST' })
  .validator(idInput)
  .handler(async ({ data }) => ({ sourceId: await adoptSuggestion(await getReadyDb(), data.id, new Date()) }))

export const undoSourceAdoption = createServerFn({ method: 'POST' })
  .validator(idInput)
  .handler(async ({ data }) => undoAdoption(await getReadyDb(), data.id))

export const dismissSourceSuggestion = createServerFn({ method: 'POST' })
  .validator(idInput)
  .handler(async ({ data }) => dismissSuggestion(await getReadyDb(), data.id, new Date()))

export const getTrialReviews = createServerFn({ method: 'GET' }).handler(async () => trialReviews(await getReadyDb(), new Date()))

export const keepSource = createServerFn({ method: 'POST' })
  .validator(idInput)
  .handler(async ({ data }) => keepTrialSource(await getReadyDb(), data.id))
