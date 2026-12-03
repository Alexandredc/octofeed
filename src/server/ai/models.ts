// Models offered in the pickers. Claude Code takes aliases; Codex reports its own catalogue.
import { listModels } from 'ai-sdk-provider-codex-cli'

import type { AiProvider } from '../../db/types.ts'

export interface ModelOption {
  id: string
  label: string
  description?: string
}

export const CLAUDE_MODELS: ModelOption[] = [
  { id: 'haiku', label: 'Haiku', description: 'fastest, most cost-effective' },
  { id: 'sonnet', label: 'Sonnet', description: 'balanced' },
  { id: 'opus', label: 'Opus', description: 'highly capable' },
  { id: 'fable', label: 'Fable', description: 'most capable' },
]

/** A short pick of the AI Gateway catalogue (ids from https://ai-gateway.vercel.sh/v1/models). */
export const GATEWAY_MODELS: ModelOption[] = [
  { id: 'anthropic/claude-haiku-5.5', label: 'Claude Haiku 5.5', description: 'fast, about 1 $ a month for the summaries' },
  { id: 'anthropic/claude-sonnet-5.5', label: 'Claude Sonnet 5.5', description: 'balanced' },
  { id: 'google/gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite', description: 'fast' },
  { id: 'openai/gpt-oss-20b', label: 'gpt-oss-20b', description: 'cheapest' },
  { id: 'mistral/mistral-nemo', label: 'Mistral Nemo', description: 'cheapest' },
]

export const CODEX_FALLBACK: ModelOption[] = [{ id: 'gpt-6-astra', label: 'GPT-6-Astra' }]

type ListCodexModels = () => Promise<{ models: { id: string; displayName?: string; description?: string | null; hidden?: boolean }[] }>

const CACHE_MS = 10 * 60_000
let codexCache: { at: number; models: ModelOption[] } | null = null

/** Visible Codex models, cached ten minutes; the fallback list when the CLI cannot answer. */
export async function codexModels(list: ListCodexModels = listModels, now = Date.now()): Promise<ModelOption[]> {
  if (codexCache && now - codexCache.at < CACHE_MS) return codexCache.models
  try {
    const { models } = await list()
    const options = models
      .filter((model) => !model.hidden)
      .map((model) => ({ id: model.id, label: model.displayName || model.id, description: model.description ?? undefined }))
    if (options.length === 0) return CODEX_FALLBACK
    codexCache = { at: now, models: options }
    return options
  } catch (error) {
    console.warn('[ai] could not list Codex models:', error)
    return CODEX_FALLBACK
  }
}

export function resetModelCache() {
  codexCache = null
}

export async function modelsFor(provider: AiProvider): Promise<ModelOption[]> {
  if (provider === 'gateway') return GATEWAY_MODELS
  return provider === 'codex' ? codexModels() : CLAUDE_MODELS
}
