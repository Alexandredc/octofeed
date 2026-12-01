import { createServerFn } from '@tanstack/react-start'
import { generateText } from 'ai'
import { z } from 'zod'

import { getReadyDb, isDemoMode } from './db.server.ts'
import { apiLanguageModel } from './ranking/api-ranker.ts'
import { apiKeyStatuses, deleteApiKey, getApiKey, saveApiKey } from './secrets/api-keys.server.ts'

const providerSchema = z.enum(['jev', 'anthropic', 'openai', 'google', 'mistral'])
const rankerProviderSchema = z.enum(['anthropic', 'openai', 'google', 'mistral'])

/** Where each key comes from and its last four characters; the keys themselves never leave the server. */
export const getApiKeyStatuses = createServerFn({ method: 'GET' }).handler(async () => apiKeyStatuses(await getReadyDb()))

export const saveApiKeyValue = createServerFn({ method: 'POST' })
  .validator(z.object({ provider: providerSchema, key: z.string().trim().min(8).max(500) }))
  .handler(async ({ data }) => {
    await saveApiKey(await getReadyDb(), data.provider, data.key)
    return apiKeyStatuses(await getReadyDb())
  })

export const removeApiKey = createServerFn({ method: 'POST' })
  .validator(z.object({ provider: providerSchema }))
  .handler(async ({ data }) => {
    await deleteApiKey(await getReadyDb(), data.provider)
    return apiKeyStatuses(await getReadyDb())
  })

/** One tiny request to the provider, to check the key and the model. */
export const testApiKey = createServerFn({ method: 'POST' })
  .validator(z.object({ provider: rankerProviderSchema, model: z.string().min(1).max(100) }))
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (isDemoMode()) return { ok: false, error: 'demo' }
    const apiKey = await getApiKey(await getReadyDb(), data.provider)
    if (!apiKey) return { ok: false, error: 'missing' }
    try {
      await generateText({ model: apiLanguageModel(data.provider, apiKey, data.model), prompt: 'Reply with OK.', maxOutputTokens: 16 })
      return { ok: true }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message.slice(0, 300) : 'failed' }
    }
  })
