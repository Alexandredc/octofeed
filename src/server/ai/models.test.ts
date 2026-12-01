import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CLAUDE_MODELS, CODEX_FALLBACK, codexModels, modelsFor, resetModelCache } from './models.ts'

beforeEach(() => resetModelCache())

describe('codexModels', () => {
  it('lists the visible models with their display names', async () => {
    const list = vi.fn(async () => ({
      models: [
        { id: 'gpt-6-astra', displayName: 'GPT-6-Astra', description: 'Coding' },
        { id: 'internal', displayName: 'Internal', hidden: true },
      ],
    }))
    expect(await codexModels(list, 0)).toEqual([{ id: 'gpt-6-astra', label: 'GPT-6-Astra', description: 'Coding' }])
  })

  it('caches the list for ten minutes', async () => {
    const list = vi.fn(async () => ({ models: [{ id: 'a' }] }))
    await codexModels(list, 0)
    await codexModels(list, 9 * 60_000)
    expect(list).toHaveBeenCalledTimes(1)
    await codexModels(list, 11 * 60_000)
    expect(list).toHaveBeenCalledTimes(2)
  })

  it('falls back to a known model when the CLI fails', async () => {
    const list = vi.fn(async () => {
      throw new Error('codex not installed')
    })
    expect(await codexModels(list, 0)).toEqual(CODEX_FALLBACK)
  })
})

describe('modelsFor', () => {
  it('offers the Claude Code aliases', async () => {
    expect((await modelsFor('claude-code')).map((model) => model.id)).toEqual(CLAUDE_MODELS.map((model) => model.id))
  })
})
