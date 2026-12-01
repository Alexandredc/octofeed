// Models offered for each API ranker. Ids come from the AI SDK provider packages.
import type { ApiRankerProvider } from '../../db/types.ts'

export const API_RANKER_PROVIDERS: ApiRankerProvider[] = ['anthropic', 'openai', 'google', 'mistral']

export const API_RANKER_MODELS: Record<ApiRankerProvider, { id: string; label: string }[]> = {
  anthropic: [
    { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
    { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' },
    { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
  ],
  openai: [
    { id: 'gpt-5.5', label: 'GPT-5.5' },
    { id: 'gpt-5.4-mini', label: 'GPT-5.4 mini' },
  ],
  google: [
    { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash' },
    { id: 'gemini-flash-latest', label: 'Gemini Flash (dernier)' },
    { id: 'gemini-pro-latest', label: 'Gemini Pro (dernier)' },
  ],
  mistral: [
    { id: 'mistral-medium-latest', label: 'Mistral Medium' },
    { id: 'mistral-large-latest', label: 'Mistral Large' },
    { id: 'mistral-small-latest', label: 'Mistral Small' },
  ],
}

export function defaultApiModel(provider: ApiRankerProvider): string {
  return API_RANKER_MODELS[provider][0]!.id
}

export function isApiRanker(id: string): id is ApiRankerProvider {
  return (API_RANKER_PROVIDERS as string[]).includes(id)
}
