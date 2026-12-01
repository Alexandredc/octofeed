import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

import { getLocale } from '../i18n/locale.functions.ts'
import { getReadyDb, isDemoMode } from './db.server.ts'
import { rankerFor } from './rankers.server.ts'
import { getProfile } from './items.server.ts'
import { completeSession, getOrCreateSession, markAllRead, recordAction } from './session.server.ts'
import { triggerBackgroundSync } from './ingest/background.server.ts'

const minutesInput = z.object({ minutes: z.union([z.literal(15), z.literal(30), z.literal(60)]).optional() })

async function loadSession(minutes: 15 | 30 | 60 | undefined, rebuild: boolean) {
  const db = await getReadyDb()
  const demo = isDemoMode()
  if (!demo) triggerBackgroundSync()
  const profileRow = await getProfile(db)
  return getOrCreateSession(db, {
    minutes: minutes ?? profileRow?.defaultMinutes ?? 30,
    uiLocale: await getLocale(),
    now: new Date(),
    demo,
    rankerFor: (profileRow) => rankerFor(db, profileRow, demo),
    rebuild,
  })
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
  })

export const finishSession = createServerFn({ method: 'POST' })
  .validator(z.object({ sessionId: z.string().min(1), activeSeconds: z.number().min(0) }))
  .handler(async ({ data }) => {
    await completeSession(await getReadyDb(), data)
  })

export const markItemsRead = createServerFn({ method: 'POST' })
  .validator(z.object({ itemIds: z.array(z.string().min(1)).max(5000) }))
  .handler(async ({ data }) => ({ marked: await markAllRead(await getReadyDb(), data.itemIds) }))
