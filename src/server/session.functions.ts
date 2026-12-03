import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

import { readLocale } from '../i18n/locale.functions.ts'
import { getReadyDb, isDemoMode } from './db.server.ts'
import { rankerFor } from './rankers.server.ts'
import { getProfile } from './items.server.ts'
import { completeSession, getOrCreateSession, markAllRead, recordAction, setSaved } from './session.server.ts'
import { refreshSummaries, triggerBackgroundSync } from './ingest/background.server.ts'

const minutesInput = z.object({ minutes: z.union([z.literal(15), z.literal(30), z.literal(60)]).optional() })

async function loadSession(minutes: 15 | 30 | 60 | undefined, rebuild: boolean) {
  const db = await getReadyDb()
  const demo = isDemoMode()
  if (!demo) triggerBackgroundSync()
  const profileRow = await getProfile(db)
  const session = await getOrCreateSession(db, {
    minutes: minutes ?? profileRow?.defaultMinutes ?? 30,
    uiLocale: readLocale(),
    now: new Date(),
    demo,
    rankerFor: (profileRow) => rankerFor(db, profileRow, demo),
    rebuild,
  })
  // The session sets the reading order: its items are the next to summarise.
  refreshSummaries()
  return session
}

export const getSession = createServerFn({ method: 'GET' })
  .validator(minutesInput)
  .handler(({ data }) => loadSession(data.minutes, false))

/** Ranks today's session again with everything analysed so far. */
export const rebuildSession = createServerFn({ method: 'POST' })
  .validator(minutesInput)
  .handler(async ({ data }) => {
    await loadSession(data.minutes, true)
  })

export const recordItemAction = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      itemId: z.string().min(1),
      action: z.enum(['summary_enough', 'read_full', 'saved', 'skipped', 'opened', 'more_like_this', 'less_like_this', 'unread']),
      sessionId: z.string().optional(),
      rank: z.number().int().positive().optional(),
      seconds: z.number().int().min(0).max(24 * 3600).optional(),
    }),
  )
  .handler(async ({ data }) => {
    await recordAction(await getReadyDb(), data)
    if (data.action !== 'opened') refreshSummaries()
  })

export const setItemSaved = createServerFn({ method: 'POST' })
  // `at` puts back the date of a save that was undone.
  .validator(z.object({ itemId: z.string().min(1), saved: z.boolean(), at: z.string().datetime().optional() }))
  .handler(async ({ data }) => ({ savedAt: await setSaved(await getReadyDb(), data.itemId, data.saved, data.at ? new Date(data.at) : undefined) }))

export const finishSession = createServerFn({ method: 'POST' })
  .validator(z.object({ sessionId: z.string().min(1), activeSeconds: z.number().min(0) }))
  .handler(async ({ data }) => {
    await completeSession(await getReadyDb(), data)
  })

export const markItemsRead = createServerFn({ method: 'POST' })
  .validator(z.object({ itemIds: z.array(z.string().min(1)).max(5000) }))
  .handler(async ({ data }) => {
    const marked = await markAllRead(await getReadyDb(), data.itemIds)
    refreshSummaries()
    return { marked }
  })
