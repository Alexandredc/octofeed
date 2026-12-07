// Turns a chapter's text into an audio file: the Mac's `say`, or a speech API.
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createOpenAI } from '@ai-sdk/openai'
import { generateSpeech } from 'ai'

import type { Locale } from '../../db/types.ts'
import { CAST_VOICES, castVoice } from '../../lib/matinal-cast.ts'
import type { CastProvider } from '../../lib/matinal-cast.ts'
import { azureSpeechRegion } from '../secrets/api-keys.server.ts'

const run = promisify(execFile)

export interface SpokenAudio {
  data: Uint8Array
  extension: string
  mimeType: string
}

/** Reads one chapter aloud, in the given voice when the speaker offers several. */
export type Speak = (text: string, voice?: string) => Promise<SpokenAudio>

export const SPEECH_MODELS = { openai: 'gpt-4o-mini-tts', google: 'gemini-3.8-flash-tts' } as const
const API_VOICES = { openai: 'coral', google: 'Kore', azure: CAST_VOICES.azure[0]!.id } as const

const HOST_STYLE: Record<Locale, string> = {
  fr: 'Animateur radio du matin, ton chaleureux et posé, débit naturel, en français.',
  en: 'Morning radio host, warm and calm, natural pace.',
}

/** Mac voices tried in order; the first one installed wins. Premium and enhanced ones sound far better. */
const PREFERRED_SYSTEM_VOICES: Record<Locale, string[]> = {
  fr: ['Audrey (Premium)', 'Thomas (Premium)', 'Amélie (Premium)', 'Audrey (Enhanced)', 'Thomas (Enhanced)', 'Amélie (Enhanced)', 'Thomas', 'Amélie', 'Audrey'],
  en: ['Ava (Premium)', 'Zoe (Premium)', 'Evan (Premium)', 'Ava (Enhanced)', 'Samantha (Enhanced)', 'Samantha', 'Alex'],
}
/** Character voices that would make the news sound like a joke. */
const NOVELTY_VOICES = ['Eddy', 'Flo', 'Grandma', 'Grandpa', 'Reed', 'Rocko', 'Sandy', 'Shelley', 'Bad News', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Jester', 'Organ', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox', 'Albert', 'Fred', 'Junior', 'Kathy', 'Ralph']
const LOCALE_PREFIX: Record<Locale, string> = { fr: 'fr_', en: 'en_' }

/** Picks a voice from `say -v ?` output: a preferred one, else any voice of the language. */
export function pickSystemVoice(listing: string, locale: Locale): string | null {
  const voices = listing
    .split('\n')
    .map((line) => /^(.+?)\s+([a-z]{2,3}_[A-Z0-9]{2,})\s+#/.exec(line))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => ({ name: match[1]!.trim(), locale: match[2]! }))
    .filter((voice) => voice.locale.startsWith(LOCALE_PREFIX[locale]))
  // Listed names can carry the language, as in « Thomas (French (France)) ».
  for (const preferred of PREFERRED_SYSTEM_VOICES[locale]) {
    const found = voices.find((voice) => voice.name === preferred || voice.name.startsWith(`${preferred} (`))
    if (found) return found.name
  }
  return voices.find((voice) => !NOVELTY_VOICES.some((name) => voice.name.startsWith(name)))?.name ?? null
}

export async function systemSpeaker(locale: Locale): Promise<Speak> {
  if (process.platform !== 'darwin') throw new Error('The system voice needs macOS (the `say` command)')
  const { stdout } = await run('say', ['-v', '?'])
  const voice = pickSystemVoice(stdout, locale)
  return async (text) => {
    const dir = await mkdtemp(join(tmpdir(), 'octofeed-say-'))
    try {
      // The text goes through a file: no length limit, and a leading dash is never read as an option.
      const input = join(dir, 'text.txt')
      const output = join(dir, 'audio.m4a')
      await writeFile(input, text, 'utf8')
      await run('say', [...(voice ? ['-v', voice] : []), '-f', input, '-o', output, '--file-format=m4af', '--data-format=aac'])
      return { data: new Uint8Array(await readFile(output)), extension: 'm4a', mimeType: 'audio/mp4' }
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  }
}

/** A used-up quota or rate limit: worth trying the next key, unlike a bad request. */
export function isQuotaError(error: unknown): boolean {
  const seen = new Set<unknown>()
  let current: unknown = error
  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current)
    const { statusCode, message } = current as { statusCode?: unknown; message?: unknown }
    if (statusCode === 429) return true
    if (typeof message === 'string' && /quota|rate.?limit|resource.?exhausted|\b429\b/i.test(message)) return true
    current = (current as { lastError?: unknown; cause?: unknown }).lastError ?? (current as { cause?: unknown }).cause
  }
  return false
}

/**
 * Reads with the first key, and moves on to the next one when a key's quota is used up;
 * a key that ran out stays skipped for the rest of the matinal.
 */
export function apiSpeaker(
  provider: CastProvider,
  apiKeys: string | readonly string[],
  locale: Locale,
  defaultVoice: string = API_VOICES[provider],
  onSwitch?: (from: number, to: number) => void,
): Speak {
  const keys = typeof apiKeys === 'string' ? [apiKeys] : apiKeys
  if (keys.length === 0) throw new Error(`No ${provider} API key`)
  if (provider === 'azure') return azureSpeaker(keys, locale, defaultVoice, onSwitch)
  const models = keys.map((apiKey) =>
    provider === 'openai' ? createOpenAI({ apiKey }).speech(SPEECH_MODELS.openai) : createGoogleGenerativeAI({ apiKey }).speech(SPEECH_MODELS.google),
  )
  let current = 0
  return async (text, voice = defaultVoice) => {
    for (;;) {
      try {
        const { audio } = await generateSpeech({
          model: models[current]!,
          text,
          voice,
          language: locale,
          // Another key waits behind this one: no point retrying a quota that is gone for the day.
          ...(current < models.length - 1 ? { maxRetries: 0 } : {}),
          ...(provider === 'openai' ? { instructions: HOST_STYLE[locale], outputFormat: 'mp3' } : {}),
        })
        const extension = audio.format || (provider === 'openai' ? 'mp3' : 'wav')
        return { data: audio.uint8Array, extension, mimeType: audio.mediaType || `audio/${extension === 'mp3' ? 'mpeg' : extension}` }
      } catch (error) {
        if (current >= models.length - 1 || !isQuotaError(error)) throw error
        onSwitch?.(current, current + 1)
        current += 1
      }
    }
  }
}

/** An HTTP error from a speech API, with its status so that `isQuotaError` sees a 429. */
export class SpeechApiError extends Error {
  readonly statusCode: number

  constructor(message: string, statusCode: number) {
    super(message)
    this.name = 'SpeechApiError'
    this.statusCode = statusCode
  }
}

/** Verified on F0: `audio-24khz-32kbitrate-mono-mp3` does not exist and answers 400. */
export const AZURE_OUTPUT_FORMAT = 'audio-16khz-32kbitrate-mono-mp3'
const AZURE_LANGUAGES: Record<Locale, string> = { fr: 'fr-FR', en: 'en-US' }
/** The free tier takes 20 requests a minute: one every 3.1 s stays under it. */
const AZURE_SPACING_MS = 3_100
/** Waits on a 429 before the key counts as used up: the per-minute limit clears, the monthly quota does not. */
const AZURE_RATE_RETRIES = 2
const AZURE_LONGEST_WAIT_S = 60

/** Feed text is data: it goes into the SSML as text, never as markup. */
export function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!)
}

export function azureSsml(text: string, voice: string, language: string, rate?: string): string {
  const body = rate ? `<prosody rate="${escapeXml(rate)}">${escapeXml(text)}</prosody>` : escapeXml(text)
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${language}"><voice name="${escapeXml(voice)}">${body}</voice></speak>`
}

export interface AzureSpeakerOptions {
  region?: string
  fetch?: typeof fetch
  sleep?: (ms: number) => Promise<void>
  now?: () => number
}

/**
 * Azure AI Speech over REST: fr-FR voices, or their en-US counterparts for an English matinal.
 * Requests are spaced for the free tier's 20 a minute; a key whose 429 outlasts the waits passes to the next key.
 */
export function azureSpeaker(
  keys: readonly string[],
  locale: Locale,
  defaultVoice: string = API_VOICES.azure,
  onSwitch?: (from: number, to: number) => void,
  options: AzureSpeakerOptions = {},
): Speak {
  if (keys.length === 0) throw new Error('No azure API key')
  const region = options.region ?? azureSpeechRegion()
  if (!/^[a-z0-9]+$/.test(region)) throw new Error(`Invalid Azure Speech region: ${region}`)
  const url = `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`
  const send = options.fetch ?? fetch
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))
  const now = options.now ?? Date.now
  let lastRequest = -Infinity
  let current = 0

  async function request(key: string, ssml: string): Promise<Uint8Array> {
    for (let attempt = 0; ; attempt += 1) {
      const wait = lastRequest + AZURE_SPACING_MS - now()
      if (wait > 0) await sleep(wait)
      lastRequest = now()
      const response = await send(url, {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': key,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': AZURE_OUTPUT_FORMAT,
          'User-Agent': 'octofeed',
        },
        body: ssml,
      })
      if (response.ok) return new Uint8Array(await response.arrayBuffer())
      const detail = (await response.text().catch(() => '')).trim().slice(0, 200)
      if (response.status === 429) {
        const retryAfter = Number(response.headers.get('retry-after'))
        const seconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 5 * (attempt + 1)
        if (attempt < AZURE_RATE_RETRIES && seconds <= AZURE_LONGEST_WAIT_S) {
          await sleep(seconds * 1000)
          continue
        }
        throw new SpeechApiError('Azure Speech quota or rate limit reached (HTTP 429)', 429)
      }
      throw new SpeechApiError(`Azure Speech failed with HTTP ${response.status}${detail ? `: ${detail}` : ''}`, response.status)
    }
  }

  return async (text, voiceId = defaultVoice) => {
    const voice = castVoice('azure', voiceId)
    if (!voice) throw new Error(`Unknown Azure voice: ${voiceId}`)
    const name = locale === 'en' ? (voice.en ?? voice.id) : voice.id
    const ssml = azureSsml(text, name, AZURE_LANGUAGES[locale], locale === 'en' ? undefined : voice.rate)
    for (;;) {
      try {
        return { data: await request(keys[current]!, ssml), extension: 'mp3', mimeType: 'audio/mpeg' }
      } catch (error) {
        if (current >= keys.length - 1 || !isQuotaError(error)) throw error
        onSwitch?.(current, current + 1)
        current += 1
      }
    }
  }
}

/** Plays several takes as one file: MP3 frames simply follow each other, WAV needs one header over all the samples. */
export function joinAudio(parts: SpokenAudio[]): SpokenAudio {
  const [first] = parts
  if (!first) throw new Error('Nothing to join')
  if (parts.length === 1) return first
  if (first.extension !== 'wav') return { ...first, data: concat(parts.map((part) => part.data)) }
  const takes = parts.map((part) => readWav(part.data))
  const format = takes[0]!.format
  if (takes.some((take) => !sameBytes(take.format, format))) throw new Error('The takes do not share one WAV format')
  const samples = concat(takes.map((take) => take.samples))
  const header = new Uint8Array(44)
  const view = new DataView(header.buffer)
  header.set(ascii('RIFF'), 0)
  view.setUint32(4, 36 + samples.length, true)
  header.set(ascii('WAVE'), 8)
  header.set(ascii('fmt '), 12)
  view.setUint32(16, 16, true)
  header.set(format.subarray(0, 16), 20)
  header.set(ascii('data'), 36)
  view.setUint32(40, samples.length, true)
  return { ...first, data: concat([header, samples]) }
}

function readWav(data: Uint8Array): { format: Uint8Array; samples: Uint8Array } {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  let format: Uint8Array | null = null
  let offset = 12
  while (offset + 8 <= data.length) {
    const id = String.fromCharCode(...data.subarray(offset, offset + 4))
    const size = view.getUint32(offset + 4, true)
    const body = data.subarray(offset + 8, offset + 8 + size)
    if (id === 'fmt ') format = body
    if (id === 'data' && format) return { format, samples: body }
    offset += 8 + size + (size % 2)
  }
  throw new Error('Not a WAV file')
}

const ascii = (text: string) => new Uint8Array([...text].map((char) => char.charCodeAt(0)))
const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((byte, index) => byte === b[index])

function concat(chunks: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0))
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.length
  }
  return out
}
