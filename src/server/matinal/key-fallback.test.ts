import { APICallError, RetryError } from 'ai'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const generateSpeech = vi.fn()
vi.mock('ai', async (importOriginal) => ({ ...(await importOriginal<typeof import('ai')>()), generateSpeech: (options: unknown) => generateSpeech(options) }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: ({ apiKey }: { apiKey: string }) => ({ speech: () => ({ apiKey }) }) }))

const { apiSpeaker, isQuotaError } = await import('./voice.ts')

function quotaError() {
  const lastError = new APICallError({
    message: 'You exceeded your current quota',
    url: 'https://generativelanguage.googleapis.com',
    requestBodyValues: {},
    statusCode: 429,
  })
  return new RetryError({ message: 'Failed after 3 attempts.', reason: 'maxRetriesExceeded', errors: [lastError] })
}

const audio = (key: string) => ({ audio: { uint8Array: new TextEncoder().encode(key), format: 'wav', mediaType: 'audio/wav' } })

beforeEach(() => {
  generateSpeech.mockReset()
})

describe('apiSpeaker with several keys', () => {
  it('moves on to the next key when a quota runs out, and stays there', async () => {
    generateSpeech.mockImplementation(async ({ model }: { model: { apiKey: string } }) => {
      if (model.apiKey === 'key-1') throw quotaError()
      return audio(model.apiKey)
    })
    const switches: [number, number][] = []
    const speak = apiSpeaker('google', ['key-1', 'key-2'], 'fr', 'Kore', (from, to) => switches.push([from, to]))

    expect(new TextDecoder().decode((await speak('Bonjour')).data)).toBe('key-2')
    expect(new TextDecoder().decode((await speak('Au revoir')).data)).toBe('key-2')
    expect(switches).toEqual([[0, 1]])
    expect(generateSpeech.mock.calls.map(([options]) => [options.model.apiKey, options.maxRetries])).toEqual([
      ['key-1', 0],
      ['key-2', undefined],
      ['key-2', undefined],
    ])
  })

  it('fails with the quota error once every key is used up', async () => {
    generateSpeech.mockRejectedValue(quotaError())
    const speak = apiSpeaker('google', ['key-1', 'key-2'], 'fr')
    await expect(speak('Bonjour')).rejects.toSatisfy(isQuotaError)
    expect(generateSpeech).toHaveBeenCalledTimes(2)
  })

  it('does not switch keys for an error that is not about quota', async () => {
    generateSpeech.mockRejectedValue(new Error('Invalid voice'))
    const speak = apiSpeaker('google', ['key-1', 'key-2'], 'fr')
    await expect(speak('Bonjour')).rejects.toThrow('Invalid voice')
    expect(generateSpeech).toHaveBeenCalledTimes(1)
  })
})
