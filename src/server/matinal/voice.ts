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

const run = promisify(execFile)

export interface SpokenAudio {
  data: Uint8Array
  extension: string
  mimeType: string
}

/** Reads one chapter aloud, in the given voice when the speaker offers several. */
export type Speak = (text: string, voice?: string) => Promise<SpokenAudio>

export const SPEECH_MODELS = { openai: 'gpt-4o-mini-tts', google: 'gemini-3.8-flash-tts' } as const
const API_VOICES = { openai: 'coral', google: 'Kore' } as const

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
  provider: 'openai' | 'google',
  apiKeys: string | readonly string[],
  locale: Locale,
  defaultVoice: string = API_VOICES[provider],
  onSwitch?: (from: number, to: number) => void,
): Speak {
  const keys = typeof apiKeys === 'string' ? [apiKeys] : apiKeys
  if (keys.length === 0) throw new Error(`No ${provider} API key`)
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
