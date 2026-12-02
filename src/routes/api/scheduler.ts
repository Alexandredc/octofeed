import { createFileRoute } from '@tanstack/react-router'

import { startBriefScheduler } from '@/server/ingest/background.server'

/** Called by the server once it listens, so the morning routine runs without any page open. */
export const Route = createFileRoute('/api/scheduler')({
  server: {
    handlers: {
      POST: () => {
        startBriefScheduler()
        return new Response(null, { status: 204 })
      },
    },
  },
})
