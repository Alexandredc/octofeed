import { createServerFn } from '@tanstack/react-start'
import { generateText } from 'ai'
import { z } from 'zod'

import { getReadyDb, isDemoMode } from './db.server.ts'
import { apiLanguageModel } from './ranking/api-ranker.ts'
import { addVoiceKey, apiKeyStatuses, deleteApiKey, getApiKey, removeVoiceKey, renameVoiceKey, saveApiKey, voiceKeys } from './secrets/api-keys.server.ts'

const providerSchema = z.enum(['jev', 'anthropic', 'openai', 'google', 'mistral'])
const voiceProviderSchema = z.enum(['openai', 'google'])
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

const labelSchema = z.string().trim().max(60)

/** The keys of each speech API, in the order the matinal tries them. */
export const getVoiceKeys = createServerFn({ method: 'GET' }).handler(async () => voiceKeyLists())

async function voiceKeyLists() {
  const db = await getReadyDb()
  return { openai: await voiceKeys(db, 'openai'), google: await voiceKeys(db, 'google'), statuses: await apiKeyStatuses(db) }
}

export const addVoiceKeyValue = createServerFn({ method: 'POST' })
  .validator(z.object({ provider: voiceProviderSchema, label: labelSchema, key: z.string().trim().min(8).max(500) }))
  .handler(async ({ data }) => {
    await addVoiceKey(await getReadyDb(), data.provider, data.label, data.key)
    return voiceKeyLists()
  })

export const renameVoiceKeyLabel = createServerFn({ method: 'POST' })
  .validator(z.object({ provider: voiceProviderSchema, id: z.string().min(1).max(64), label: labelSchema }))
  .handler(async ({ data }) => {
    await renameVoiceKey(await getReadyDb(), data.provider, data.id, data.label)
    return voiceKeyLists()
  })

export const removeVoiceKeyValue = createServerFn({ method: 'POST' })
  .validator(z.object({ provider: voiceProviderSchema, id: z.string().min(1).max(64) }))
  .handler(async ({ data }) => {
    await removeVoiceKey(await getReadyDb(), data.provider, data.id)
    return voiceKeyLists()
  })
