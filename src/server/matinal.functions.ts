import { createServerFn } from '@tanstack/react-start'
import { waitUntil } from '@vercel/functions'
import { z } from 'zod'

import { readLocale } from '../i18n/locale.functions.ts'
import { isDemoMode } from './db.server.ts'
import { matinalRunning, startMatinal, todayMatinal } from './matinal/run.server.ts'
import { translate } from '../i18n/messages.ts'
import { castVoice } from '../lib/matinal-cast.ts'
import { voiceKeySecrets } from './secrets/api-keys.server.ts'
import { apiSpeaker } from './matinal/voice.ts'

export const getMatinal = createServerFn({ method: 'GET' }).handler(async () => ({
  matinal: await todayMatinal(),
  running: matinalRunning(),
  demo: isDemoMode(),
}))

/** Starts today's matinal in the background; the screen polls `getMatinal` until it is ready. */
export const requestMatinal = createServerFn({ method: 'POST' }).handler(() => {
  const run = startMatinal(readLocale()).catch((error: unknown) => console.error('[matinal] failed:', error))
  // Hosted, a function stops once it answers: waitUntil keeps it alive until the matinal is made. A no-op elsewhere.
  waitUntil(run)
  return { started: true }
})

const previews = new Map<string, { audio: string; mimeType: string }>()

/** A few seconds of a voice, to choose the host and the columnists; kept in memory so each costs once. */
export const previewVoice = createServerFn({ method: 'POST' })
  .validator(z.object({ provider: z.enum(['openai', 'google', 'azure']), voice: z.string().min(1).max(40) }))
  .handler(async ({ data }) => {
    if (isDemoMode()) throw new Error('No external call in demo mode')
    const voice = castVoice(data.provider, data.voice)
    if (!voice) throw new Error('Unknown voice')
    const locale = readLocale()
    const key = `${data.provider}:${voice.id}:${locale}`
    const cached = previews.get(key)
    if (cached) return cached
    const keys = voiceKeySecrets(data.provider)
    if (keys.length === 0) throw new Error('No API key for this voice')
    const audio = await apiSpeaker(data.provider, keys, locale, voice.id)(translate(locale, 'matinal.previewText', { name: voice.name }))
    const preview = { audio: Buffer.from(audio.data).toString('base64'), mimeType: audio.mimeType }
    previews.set(key, preview)
    return preview
  })
