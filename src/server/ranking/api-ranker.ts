// Rankers backed by a model API (Claude, OpenAI, Gemini, Mistral) with the user's key.
import { createAnthropic } from '@ai-sdk/anthropic'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createMistral } from '@ai-sdk/mistral'
import { createOpenAI } from '@ai-sdk/openai'
import type { LanguageModel } from 'ai'

import type { ApiRankerProvider } from '../../db/types.ts'
import { createLlmRanker } from './llm-ranker.ts'
import type { Ranker } from './types.ts'

export function apiLanguageModel(provider: ApiRankerProvider, apiKey: string, modelId: string): LanguageModel {
  switch (provider) {
    case 'anthropic':
      return createAnthropic({ apiKey })(modelId)
    case 'openai':
      return createOpenAI({ apiKey })(modelId)
    case 'google':
      return createGoogleGenerativeAI({ apiKey })(modelId)
    case 'mistral':
      return createMistral({ apiKey })(modelId)
  }
}

/** The key is read when the session is planned, so a key saved a moment ago is used right away. */
export function createApiRanker(
  provider: ApiRankerProvider,
  modelId: string,
  readKey: () => Promise<string | null>,
  modelFor: (provider: ApiRankerProvider, apiKey: string, modelId: string) => LanguageModel = apiLanguageModel,
): Ranker {
  return {
    id: provider,
    async plan(input) {
      const apiKey = await readKey()
      if (!apiKey) throw new Error(`No API key for ${provider}`)
      return createLlmRanker(modelFor(provider, apiKey, modelId)).plan(input)
    },
  }
}
