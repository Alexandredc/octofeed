import { generateText } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { describe, expect, it, vi } from 'vitest'

import type { Db } from '../../db/client.ts'
import type { ProfileAi } from '../../db/types.ts'
import { resolveModel, withFallback } from './model.ts'

const db = {} as Db
const gateway: ProfileAi = { provider: 'gateway', fastModel: 'anthropic/claude-haiku-5.5', briefModel: 'anthropic/claude-sonnet-5.5' }

function reply(text: string) {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: 'text', text }],
      finishReason: { unified: 'stop', raw: undefined },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 1, text: 1, reasoning: undefined },
      },
      warnings: [],
    }),
  })
}

function failing(error: Error) {
  return new MockLanguageModelV4({
    doGenerate: async () => {
      throw error
    },
  })
}

const modelIdOf = (model: Awaited<ReturnType<typeof resolveModel>>) => (typeof model === 'string' ? model : model.modelId)

describe('resolveModel', () => {
  it('keeps a CLI provider as it is', async () => {
    const model = await resolveModel(db, { provider: 'claude-code', fastModel: 'haiku', briefModel: 'sonnet' }, 'brief', {
      gatewayKey: vi.fn(),
      cliAvailable: vi.fn(),
    })
    expect(modelIdOf(model)).toBe('sonnet')
  })

  it('uses the Gateway model of the task when a key is saved', async () => {
    const model = await resolveModel(db, gateway, 'fast', { gatewayKey: async () => 'vck_test', cliAvailable: async () => false })
    expect(modelIdOf(model)).toBe('anthropic/claude-haiku-5.5')
  })

  it('falls back on the first AI CLI found when there is no key', async () => {
    const model = await resolveModel(db, gateway, 'fast', {
      gatewayKey: async () => null,
      cliAvailable: async (provider) => provider === 'codex',
    })
    expect(modelIdOf(model)).toBe('gpt-6-astra')
  })

  it('says so when there is neither a key nor a CLI, as on Vercel without a key', async () => {
    await expect(resolveModel(db, gateway, 'fast', { gatewayKey: async () => null, cliAvailable: async () => false })).rejects.toThrow(
      'No AI Gateway key',
    )
  })
})

describe('withFallback', () => {
  it('answers with the fallback when the Gateway call fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const model = withFallback(failing(new Error('Insufficient funds')), reply('from the CLI'))
    const { text } = await generateText({ model, prompt: 'Hi', maxRetries: 0 })
    expect(text).toBe('from the CLI')
  })

  it('does not fall back when the caller gave up', async () => {
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' })
    const backup = reply('should not answer')
    const model = withFallback(failing(abort), backup)
    await expect(generateText({ model, prompt: 'Hi', maxRetries: 0 })).rejects.toThrow()
    expect(backup.doGenerateCalls).toHaveLength(0)
  })
})
