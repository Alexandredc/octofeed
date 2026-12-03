import { createFileRoute } from '@tanstack/react-router'

import { maybeRunWeeklySuggestions } from '@/server/discovery/run.server'
import { getReadyDb, isDemoMode } from '@/server/db.server'
import { isCronAuthorized, runDailyCron } from '@/server/ingest/cron.server'
import { runIngestion } from '@/server/ingest/run'
import { getProfile } from '@/server/items.server'
import { rankerFor } from '@/server/rankers.server'
import { getOrCreateSession } from '@/server/session.server'

/** Called once a day by Vercel Cron (vercel.json), with the CRON_SECRET bearer; open past the sign-in for that reason. */
export const Route = createFileRoute('/api/cron/daily')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isCronAuthorized(request.headers.get('authorization'))) return new Response('Unauthorized', { status: 401 })
        if (isDemoMode()) return Response.json({ skipped: 'demo' })
        const db = await getReadyDb()
        const report = await runDailyCron(db, {
          ingest: (only) => runIngestion(db, { only }),
          composeSession: async () => {
            const profileRow = await getProfile(db)
            if (!profileRow?.onboardedAt) return
            await getOrCreateSession(db, {
              minutes: profileRow.defaultMinutes,
              uiLocale: profileRow.uiLocale,
              now: new Date(),
              demo: false,
              rankerFor: (row) => rankerFor(db, row, false),
            })
          },
          suggestSources: maybeRunWeeklySuggestions,
        })
        return Response.json(report, { status: report.failed.length ? 500 : 200 })
      },
    },
  },
})
