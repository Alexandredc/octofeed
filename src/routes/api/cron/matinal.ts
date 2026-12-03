import { createFileRoute } from '@tanstack/react-router'

import { getReadyDb, isDemoMode } from '@/server/db.server'
import { isCronAuthorized } from '@/server/ingest/cron.server'
import { isBriefSyncDue } from '@/server/ingest/schedule'
import { getProfile } from '@/server/items.server'
import { audioStore } from '@/server/matinal/audio-store'
import { matinalRoot, pruneMatinals } from '@/server/matinal/matinal.server'
import { maybeRunScheduledMatinal } from '@/server/matinal/run.server'

/**
 * Every hour, from Vercel Cron: removes the matinals older than a day, and at the brief time makes today's one.
 * The function waits for it, so it runs to the end (the matinal gives up by itself after ten minutes).
 */
export const Route = createFileRoute('/api/cron/matinal')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isCronAuthorized(request.headers.get('authorization'))) return new Response('Unauthorized', { status: 401 })
        if (isDemoMode()) return Response.json({ skipped: 'demo' })
        const db = await getReadyDb()
        const now = new Date()
        const removed = await pruneMatinals(db, audioStore(matinalRoot()), now)
        const profileRow = await getProfile(db)
        const due = Boolean(profileRow?.matinal.auto && isBriefSyncDue(profileRow, now, null))
        if (due) await maybeRunScheduledMatinal(profileRow!.uiLocale)
        return Response.json({ removed, attempted: due })
      },
    },
  },
})
