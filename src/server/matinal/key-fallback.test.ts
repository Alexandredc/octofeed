import { APICallError, RetryError } from 'ai'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const generateSpeech = vi.fn()
vi.mock('ai', async (importOriginal) => ({ ...(await importOriginal<typeof import('ai')>()), generateSpeech: (options: unknown) => generateSpeech(options) }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: ({ apiKey }: { apiKey: string }) => ({ speech: () => ({ apiKey }) }) }))

const { apiSpeaker, azureSpeaker, isQuotaError } = await import('./voice.ts')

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

describe('azureSpeaker', () => {
  const ok = (body: string) => new Response(body, { status: 200, headers: { 'Content-Type': 'audio/mpeg' } })
  const status = (code: number, headers: Record<string, string> = {}) => new Response('nope', { status: code, headers })

  function setup(answer: (key: string, call: number) => Response) {
    let clock = 0
    const calls: { key: string; body: string; url: string; format: string }[] = []
    const waits: number[] = []
    const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const headers = init!.headers as Record<string, string>
      const key = headers['Ocp-Apim-Subscription-Key']!
      calls.push({ key, body: String(init!.body), url: String(url), format: headers['X-Microsoft-OutputFormat']! })
      return answer(key, calls.length)
    })
    const options = {
      region: 'francecentral',
      fetch: fetch as unknown as typeof globalThis.fetch,
      now: () => clock,
      sleep: async (ms: number) => {
        waits.push(ms)
        clock += ms
      },
    }
    return { calls, waits, options }
  }

  it('sends the feed text escaped inside the SSML, in the chosen voice', async () => {
    const { calls, options } = setup(() => ok('mp3'))
    const speak = azureSpeaker(['key-1'], 'fr', undefined, undefined, options)
    const audio = await speak(`Tom & Jerry <break time="9s"/> "l'IA"`, 'fr-FR-HenriNeural')

    expect(audio).toMatchObject({ extension: 'mp3', mimeType: 'audio/mpeg' })
    expect(calls[0]!.url).toBe('https://francecentral.tts.speech.microsoft.com/cognitiveservices/v1')
    expect(calls[0]!.format).toBe('audio-16khz-32kbitrate-mono-mp3')
    expect(calls[0]!.body).toContain('<voice name="fr-FR-HenriNeural">Tom &amp; Jerry &lt;break time=&quot;9s&quot;/&gt; &quot;l&apos;IA&quot;</voice>')
    expect(calls[0]!.body).not.toContain('<break')
  })

  it('reads with the en-US counterpart for an English matinal, and slows a fast voice in French', async () => {
    const { calls, options } = setup(() => ok('mp3'))
    await azureSpeaker(['key-1'], 'en', undefined, undefined, options)('Hello', 'fr-FR-VivienneMultilingualNeural')
    await azureSpeaker(['key-1'], 'fr', undefined, undefined, options)('Bonjour', 'fr-FR-VivienneMultilingualNeural')
    expect(calls[0]!.body).toContain('xml:lang="en-US"><voice name="en-US-EmmaNeural">Hello</voice>')
    expect(calls[1]!.body).toContain('<voice name="fr-FR-VivienneMultilingualNeural"><prosody rate="-8%">Bonjour</prosody></voice>')
  })

  it('refuses a voice outside the cast', async () => {
    const { calls, options } = setup(() => ok('mp3'))
    await expect(azureSpeaker(['key-1'], 'fr', undefined, undefined, options)('Bonjour', 'fr-FR-X"/><evil')).rejects.toThrow('Unknown Azure voice')
    expect(calls).toHaveLength(0)
  })

  it('spaces requests for the free tier’s 20 a minute', async () => {
    const { waits, options } = setup(() => ok('mp3'))
    const speak = azureSpeaker(['key-1'], 'fr', undefined, undefined, options)
    await speak('Un')
    await speak('Deux')
    expect(waits).toEqual([3100])
  })

  it('waits out a per-minute 429, then keeps the same key', async () => {
    const { calls, waits, options } = setup((_, call) => (call === 1 ? status(429, { 'Retry-After': '7' }) : ok('mp3')))
    const switches: [number, number][] = []
    await azureSpeaker(['key-1', 'key-2'], 'fr', undefined, (from, to) => switches.push([from, to]), options)('Bonjour')
    expect(calls.map((call) => call.key)).toEqual(['key-1', 'key-1'])
    expect(waits).toEqual([7000])
    expect(switches).toEqual([])
  })

  it('moves on to the next key once a 429 outlasts the waits, and stays there', async () => {
    const { calls, options } = setup((key) => (key === 'key-1' ? status(429) : ok(key)))
    const switches: [number, number][] = []
    const speak = azureSpeaker(['key-1', 'key-2'], 'fr', undefined, (from, to) => switches.push([from, to]), options)

    expect(new TextDecoder().decode((await speak('Bonjour')).data)).toBe('key-2')
    await speak('Au revoir')
    expect(calls.map((call) => call.key)).toEqual(['key-1', 'key-1', 'key-1', 'key-2', 'key-2'])
    expect(switches).toEqual([[0, 1]])
  })

  it('takes a long Retry-After as the monthly quota: no wait, straight to the quota error', async () => {
    const { calls, waits, options } = setup(() => status(429, { 'Retry-After': '86400' }))
    await expect(azureSpeaker(['key-1'], 'fr', undefined, undefined, options)('Bonjour')).rejects.toSatisfy(isQuotaError)
    expect(calls).toHaveLength(1)
    expect(waits).toEqual([])
  })

  it('does not retry nor switch keys on a bad request', async () => {
    const { calls, options } = setup(() => status(400))
    await expect(azureSpeaker(['key-1', 'key-2'], 'fr', undefined, undefined, options)('Bonjour')).rejects.toThrow('HTTP 400')
    expect(calls).toHaveLength(1)
  })

  it('is what apiSpeaker gives for azure', async () => {
    expect(() => apiSpeaker('azure', [], 'fr')).toThrow('No azure API key')
  })

  it('rejects a region that would change the address', () => {
    expect(() => azureSpeaker(['key-1'], 'fr', undefined, undefined, { region: 'evil.com/x' })).toThrow('Invalid Azure Speech region')
  })
})
