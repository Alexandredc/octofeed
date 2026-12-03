import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { z } from 'zod'

import { items } from '../db/schema.ts'
import { readLocale } from '../i18n/locale.functions.ts'
import type { ItemView } from '../lib/item-view.ts'
import { getReadyDb, isDemoMode } from './db.server.ts'
import { refreshSummaries, resortAfterTopicsChange } from './ingest/background.server.ts'
import { summarizerFor } from './ingest/run.ts'
import { summarizeItems } from './ingest/summaries.ts'
import { getProfile, itemsWithSources, loadItemViews, summaryLocaleFor } from './items.server.ts'
import { updateProfile } from './settings.server.ts'

async function viewOf(itemId: string): Promise<ItemView | null> {
  const db = await getReadyDb()
  const rows = await itemsWithSources(db).where(eq(items.id, itemId))
  const [view] = await loadItemViews(db, rows, summaryLocaleFor(await getProfile(db), readLocale()))
  return view ?? null
}

/** Summarises an item further down the queue now, when the reader opens it. */
export const summarizeItemNow = createServerFn({ method: 'POST' })
  .validator(z.object({ itemId: z.string().min(1) }))
  .handler(async ({ data }): Promise<ItemView | null> => {
    if (isDemoMode()) return viewOf(data.itemId)
    const db = await getReadyDb()
    await summarizeItems(db, [data.itemId], summarizerFor(db, await getProfile(db)), { retryFailed: true })
    return viewOf(data.itemId)
  })

/** Takes an item out of the noise: it can show up in a session again. */
export const keepFilteredItem = createServerFn({ method: 'POST' })
  .validator(z.object({ itemId: z.string().min(1) }))
  .handler(async ({ data }) => {
    await (await getReadyDb()).update(items).set({ filtered: false }).where(eq(items.id, data.itemId))
    refreshSummaries()
    return viewOf(data.itemId)
  })

const RESORT_WAIT_MS = 20_000

/** Adds a topic to the reader's profile from a filtered item; the filtered items are then sorted again. */
export const addTopic = createServerFn({ method: 'POST' })
  .validator(z.object({ label: z.string().trim().min(1).max(60) }))
  .handler(async ({ data }) => {
    const db = await getReadyDb()
    const topics = (await getProfile(db))?.topics ?? []
    if (!topics.some((topic) => topic.label.toLocaleLowerCase() === data.label.toLocaleLowerCase())) {
      await updateProfile(db, { topics: [...topics, { label: data.label, level: 'followed' }] })
      // Jev sorts the filtered items again in a few seconds: the list then reloads with them.
      await Promise.race([resortAfterTopicsChange(), new Promise((resolve) => setTimeout(resolve, RESORT_WAIT_MS))])
    }
    return { topics: ((await getProfile(db))?.topics ?? []).map((topic) => topic.label) }
  })
