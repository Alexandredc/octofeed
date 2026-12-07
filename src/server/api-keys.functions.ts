import { createServerFn } from '@tanstack/react-start'
import { generateText } from 'ai'
import { z } from 'zod'

import { isDemoMode } from './db.server.ts'
import { apiLanguageModel } from './ranking/api-ranker.ts'
import { apiKeyStatuses, getApiKey, voiceKeys } from './secrets/api-keys.server.ts'

const rankerProviderSchema = z.enum(['anthropic', 'openai', 'google', 'mistral'])

/** Whether each key is set in the environment, with its last four characters; the keys never leave the server. */
export const getApiKeyStatuses = createServerFn({ method: 'GET' }).handler(() => apiKeyStatuses())

/** The keys of each speech API, in the order the matinal tries them. */
export const getVoiceKeys = createServerFn({ method: 'GET' }).handler(() => ({ openai: voiceKeys('openai'), google: voiceKeys('google'), azure: voiceKeys('azure') }))

/** One tiny request to the provider, to check the key and the model. */
export const testApiKey = createServerFn({ method: 'POST' })
  .validator(z.object({ provider: rankerProviderSchema, model: z.string().min(1).max(100) }))
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (isDemoMode()) return { ok: false, error: 'demo' }
    const apiKey = getApiKey(data.provider)
    if (!apiKey) return { ok: false, error: 'missing' }
    try {
      await generateText({ model: apiLanguageModel(data.provider, apiKey, data.model), prompt: 'Reply with OK.', maxOutputTokens: 16 })
      return { ok: true }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message.slice(0, 300) : 'failed' }
    }
  })
