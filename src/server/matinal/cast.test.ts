import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { Db } from '../../db/client.ts'
import { CAST_VOICES, castVoice, defaultCast, resolveCast } from '../../lib/matinal-cast.ts'
import { createTestDb } from '../../test/db.ts'
import { diskStore } from './audio-store.ts'
import { chapterFile, generateMatinal, latestMatinal } from './matinal.server.ts'
import type { GenerateMatinalDeps, GenerationCast } from './matinal.server.ts'
import { buildScriptPrompt, plainScript } from './script.ts'
import type { MatinalItem, ScriptCast } from './script.ts'
import { joinAudio } from './voice.ts'

function item(id: string, overrides: Partial<MatinalItem> = {}): MatinalItem {
  return {
    id,
    kind: 'article',
    title: `Title ${id}`,
    url: `https://example.com/${id}`,
    sourceName: 'Example',
    category: null,
    author: null,
    tldr: `Summary ${id}`,
    keyPoints: [],
    whyForYou: null,
    ...overrides,
  }
}

function wav(samples: number[], rate = 24000): Uint8Array {
  const data = new Uint8Array(samples)
  const out = new Uint8Array(44 + data.length)
  const view = new DataView(out.buffer)
  out.set([..."RIFF"].map((c) => c.charCodeAt(0)), 0)
  view.setUint32(4, 36 + data.length, true)
  out.set([..."WAVEfmt "].map((c) => c.charCodeAt(0)), 8)
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  out.set([..."data"].map((c) => c.charCodeAt(0)), 36)
  view.setUint32(40, data.length, true)
  out.set(data, 44)
  return out
}

describe('joinAudio', () => {
  it('puts WAV takes under one header', () => {
    const joined = joinAudio([
      { data: wav([1, 2]), extension: 'wav', mimeType: 'audio/wav' },
      { data: wav([3, 4, 5, 6]), extension: 'wav', mimeType: 'audio/wav' },
    ])
    expect(joined.data).toEqual(wav([1, 2, 3, 4, 5, 6]))
  })

  it('refuses WAV takes of different formats', () => {
    expect(() =>
      joinAudio([
        { data: wav([1, 2]), extension: 'wav', mimeType: 'audio/wav' },
        { data: wav([3, 4], 16000), extension: 'wav', mimeType: 'audio/wav' },
      ]),
    ).toThrow()
  })

  it('chains MP3 takes', () => {
    const joined = joinAudio([
      { data: new Uint8Array([1]), extension: 'mp3', mimeType: 'audio/mpeg' },
      { data: new Uint8Array([2]), extension: 'mp3', mimeType: 'audio/mpeg' },
    ])
    expect([...joined.data]).toEqual([1, 2])
  })
})

describe('cast', () => {
  it('gives seven distinct columnists, none of them the host', () => {
    for (const provider of ['openai', 'google', 'azure'] as const) {
      const cast = defaultCast(provider)
      const columnists = Object.values(cast.topics)
      expect(new Set(columnists).size).toBe(7)
      expect(columnists).not.toContain(cast.host)
      for (const id of [cast.host, ...columnists]) expect(castVoice(provider, id)).not.toBeNull()
    }
  })

  it('gives every voice its own name', () => {
    for (const voices of Object.values(CAST_VOICES)) expect(new Set(voices.map((voice) => voice.name)).size).toBe(voices.length)
  })

  it('casts Azure with real fr-FR voices, each with an en-US counterpart, Denise hosting', () => {
    expect(defaultCast('azure').host).toBe('fr-FR-DeniseNeural')
    for (const voice of CAST_VOICES.azure) {
      expect(voice.id).toMatch(/^fr-FR-[A-Za-z]+Neural$/)
      expect(voice.en).toMatch(/^en-US-[A-Za-z]+Neural$/)
    }
    expect(new Set(CAST_VOICES.azure.map((voice) => voice.en)).size).toBe(CAST_VOICES.azure.length)
  })

  it('replaces unknown voices with the defaults', () => {
    const cast = resolveCast('google', { host: 'Gone', perTopic: true, topics: { secu: 'Puck', front: 'Gone' } })
    expect(cast.host.id).toBe('Kore')
    expect(cast.topics.secu.id).toBe('Puck')
    expect(cast.topics.front.id).toBe('Despina')
  })
})

describe('script with a cast', () => {
  const cast: ScriptCast = {
    host: { name: 'Camille', gender: 'f' },
    columnists: new Map([['a', { name: 'Marc', gender: 'm', topic: 'Sécurité' }]]),
  }

  it('tells the model who speaks and who hands over', () => {
    const { system, prompt } = buildScriptPrompt([item('a'), item('b')], { locale: 'fr', displayName: '', today: 'mercredi', cast })
    expect(system).toContain('The host is Camille (a woman)')
    expect(system).toContain('Marc (a man)')
    expect(prompt).toContain('Columnist: Marc, on Sécurité')
    expect(prompt).toContain('Covered by the host')
  })

  it('hands over in the plain script too', () => {
    const script = plainScript([item('a'), item('b')], 'fr', cast)
    expect(script.chapters[0]!.handoff).toBe('Sécurité : la parole est à Marc.')
    expect(script.chapters[1]!.handoff).toBe('')
  })
})

describe('generateMatinal with a cast', () => {
  let db: Db
  let root: string

  beforeEach(async () => {
    db = await createTestDb()
    root = mkdtempSync(join(tmpdir(), 'octofeed-cast-test-'))
  })

  afterEach(() => rmSync(root, { recursive: true, force: true }))

  const voices = resolveCast('openai', { ...defaultCast('openai'), perTopic: true })
  const cast: GenerationCast = {
    host: voices.host,
    columnistFor: (category) => (category ? voices.topics[category] : null),
    topicLabel: (category) => category,
  }

  function deps(spoken: string[], overrides: Partial<GenerateMatinalDeps> = {}): GenerateMatinalDeps {
    return {
      date: '2026-12-02',
      locale: 'fr',
      voice: 'openai',
      store: diskStore(root),
      cast,
      pickItems: async () => [item('a', { category: 'secu' }), item('b')],
      writeScript: async (items, scriptCast) => ({
        intro: 'Bonjour.',
        chapters: items.map((entry) => ({
          itemId: entry.id,
          title: entry.title,
          handoff: scriptCast?.columnists.has(entry.id) ? `À toi ${scriptCast.columnists.get(entry.id)!.name}.` : 'ignored',
          text: `Sujet ${entry.id}.`,
        })),
        outro: 'Bonne journée.',
      }),
      speaker: async () => async (text, voice) => {
        spoken.push(`${voice}: ${text}`)
        return { data: new TextEncoder().encode(`[${voice}]${text}`), extension: 'mp3', mimeType: 'audio/mpeg' }
      },
      ...overrides,
    }
  }

  it('has the host hand over to the columnist of the topic, in one file per chapter', async () => {
    const spoken: string[] = []
    const id = await generateMatinal(db, deps(spoken))
    expect(spoken).toEqual(['coral: Bonjour.', 'coral: À toi Marc.', 'onyx: Sujet a.', 'coral: Sujet b.', 'coral: Bonne journée.'])
    const view = await latestMatinal(db, '2026-12-02')
    expect(view!.chapters.map((chapter) => chapter.speaker ?? null)).toEqual([null, 'Marc', null, null])
    const file = await chapterFile(db, id, 1)
    expect(readFileSync(join(root, id, file!.file), 'utf8')).toBe('[coral]À toi Marc.[onyx]Sujet a.')
  })

  it('leaves the chapter to the host when the columnist voice fails', async () => {
    const spoken: string[] = []
    const speaker: GenerateMatinalDeps['speaker'] = async () => async (text, voice) => {
      if (voice === 'onyx') throw new Error('voice down')
      spoken.push(`${voice}: ${text}`)
      return { data: new TextEncoder().encode(text), extension: 'mp3', mimeType: 'audio/mpeg' }
    }
    await generateMatinal(db, deps(spoken, { speaker }))
    expect(spoken).toContain('coral: Sujet a.')
    expect((await latestMatinal(db, '2026-12-02'))!.status).toBe('ready')
  })
})
