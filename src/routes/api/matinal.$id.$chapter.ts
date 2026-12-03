import { createFileRoute } from '@tanstack/react-router'

import { getReadyDb } from '@/server/db.server'
import { audioResponse } from '@/server/matinal/audio-response'
import { audioStore } from '@/server/matinal/audio-store'
import { chapterFile, matinalRoot } from '@/server/matinal/matinal.server'

export const Route = createFileRoute('/api/matinal/$id/$chapter')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const chapter = Number(params.chapter)
        if (!/^[0-9a-f-]{36}$/.test(params.id) || !Number.isInteger(chapter) || chapter < 0) {
          return new Response('Not found', { status: 404 })
        }
        const entry = await chapterFile(await getReadyDb(), params.id, chapter)
        if (!entry) return new Response('Not found', { status: 404 })
        const data = await audioStore(matinalRoot()).read(params.id, entry.file)
        if (!data) return new Response('Not found', { status: 404 })
        return audioResponse(data, entry.mimeType, request.headers.get('range'))
      },
    },
  },
})
