import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

import { cleanupBacklog, countCleanup, undoCleanup } from './backlog.server.ts'
import { getReadyDb } from './db.server.ts'
import { refreshSummaries } from './ingest/background.server.ts'

const ruleSchema = z.object({
  belowScore: z.number().int().min(1).max(100).nullable(),
  olderThanDays: z.number().int().min(1).max(365).nullable(),
  kind: z.enum(['article', 'x']).nullable(),
  everything: z.boolean().default(false),
})

/** How many unread items a cleanup would mark read. */
export const previewBacklogCleanup = createServerFn({ method: 'POST' })
  .validator(ruleSchema)
  .handler(async ({ data }) => ({ count: await countCleanup(await getReadyDb(), data) }))

export const runBacklogCleanup = createServerFn({ method: 'POST' })
  .validator(ruleSchema)
  .handler(async ({ data }) => {
    const result = await cleanupBacklog(await getReadyDb(), data)
    refreshSummaries()
    return result
  })

export const undoBacklogCleanup = createServerFn({ method: 'POST' })
  .validator(z.object({ at: z.string().datetime() }))
  .handler(async ({ data }) => ({ restored: await undoCleanup(await getReadyDb(), data.at) }))
