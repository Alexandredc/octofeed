// Builds the audio matinal: script, then one audio file per chapter, tracked in the `matinals` table.
import { randomUUID } from 'node:crypto'
import { basename, dirname, extname, resolve } from 'node:path'

import { and, desc, eq, lt } from 'drizzle-orm'

import type { Db } from '../../db/client.ts'
import { DEFAULT_DATABASE_URL } from '../../db/client.ts'
import { matinals } from '../../db/schema.ts'
import type { CategoryId, Locale, MatinalChapter, MatinalStatus, MatinalVoice } from '../../db/types.ts'
import type { CastVoice } from '../../lib/matinal-cast.ts'
import type { AudioStore } from './audio-store.ts'
import { estimateSeconds, plainScript } from './script.ts'
import type { MatinalItem, MatinalScript, ScriptCast } from './script.ts'
import { isQuotaError, joinAudio } from './voice.ts'
import type { Speak, SpokenAudio } from './voice.ts'

export const MAX_ITEMS = 7
/** A matinal is about today: past a day, it and its audio go. */
export const KEEP_HOURS = 24

/** Audio lives next to the database, one folder per database so demo and real data never mix. */
export function matinalRoot(databaseUrl: string = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL): string {
  const file = databaseUrl.startsWith('file:') ? databaseUrl.slice('file:'.length) : 'data/octofeed.db'
  return resolve(dirname(file), 'matinal', basename(file, extname(file)))
}

export interface MatinalView {
  id: string
  date: string
  status: MatinalStatus
  voice: MatinalVoice
  chapters: Omit<MatinalChapter, 'file'>[]
  error: string | null
  createdAt: string
}

export async function latestMatinal(db: Db, date: string): Promise<MatinalView | null> {
  const [row] = await db.select().from(matinals).where(eq(matinals.date, date)).orderBy(desc(matinals.createdAt)).limit(1)
  if (!row) return null
  return {
    id: row.id,
    date: row.date,
    status: row.status,
    voice: row.voice,
    chapters: row.chapters.map(({ file: _file, ...chapter }) => chapter),
    error: row.error,
    createdAt: row.createdAt,
  }
}

export interface GenerateMatinalDeps {
  date: string
  locale: Locale
  voice: MatinalVoice
  store: AudioStore
  pickItems: () => Promise<MatinalItem[]>
  /** Null in demo mode: the script is then built from the summaries alone. */
  writeScript: ((items: MatinalItem[], cast?: ScriptCast) => Promise<MatinalScript>) | null
  speaker: () => Promise<Speak>
  /** Who speaks, on a speech API; without it one voice reads everything. */
  cast?: GenerationCast | null
  /** Defaults to MATINAL_TIMEOUT_MS. */
  timeoutMs?: number
}

export interface GenerationCast {
  host: CastVoice
  /** The columnist of a topic, or null when the host covers it. */
  columnistFor: (category: CategoryId | null) => CastVoice | null
  topicLabel: (category: CategoryId) => string
}

function scriptCast(items: MatinalItem[], cast: GenerationCast): ScriptCast {
  const columnists = new Map<string, ScriptCast['columnists'] extends Map<string, infer V> ? V : never>()
  for (const item of items) {
    const voice = item.category ? cast.columnistFor(item.category) : null
    if (!voice || !item.category || voice.id === cast.host.id) continue
    columnists.set(item.id, { name: voice.name, gender: voice.gender, topic: cast.topicLabel(item.category) })
  }
  return { host: { name: cast.host.name, gender: cast.host.gender }, columnists }
}

/** Creates today's matinal and returns its id once every chapter is recorded (or it failed). */
export async function generateMatinal(db: Db, deps: GenerateMatinalDeps): Promise<string> {
  const id = randomUUID()
  await db.insert(matinals).values({ id, date: deps.date, status: 'generating', voice: deps.voice })
  let timedOut = false
  let timer: ReturnType<typeof setTimeout> | undefined
  // A speech or model call that hangs must not leave the matinal "in preparation" forever.
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true
      reject(new MatinalError('timeout', 'The matinal took too long'))
    }, deps.timeoutMs ?? MATINAL_TIMEOUT_MS)
  })
  const record = async (): Promise<MatinalChapter[]> => {
      const items = (await deps.pickItems()).slice(0, MAX_ITEMS)
      if (items.length === 0) throw new MatinalError('no-items', 'Nothing to talk about yet')

      const cast = deps.cast ? scriptCast(items, deps.cast) : undefined
      let script: MatinalScript
      try {
        script = deps.writeScript ? await deps.writeScript(items, cast) : plainScript(items, deps.locale, cast)
      } catch (error) {
        console.error('[matinal] the model could not write the script, using the summaries:', error)
        script = plainScript(items, deps.locale, cast)
      }

      const byId = new Map(items.map((item) => [item.id, item]))
      const host = { itemId: null, title: '', url: null, sourceName: null, handoff: '', voice: null, speaker: null }
      const parts: (Omit<MatinalChapter, 'file' | 'mimeType' | 'seconds'> & { handoff: string; voice: string | null })[] = [
        { ...host, text: script.intro },
        ...script.chapters.map((chapter) => {
          const item = byId.get(chapter.itemId)
          const columnist = item?.category && cast?.columnists.has(chapter.itemId) ? deps.cast!.columnistFor(item.category) : null
          return {
            itemId: chapter.itemId,
            title: item?.title ?? chapter.title,
            url: item?.url ?? null,
            sourceName: item?.sourceName ?? null,
            handoff: columnist ? (chapter.handoff ?? '').trim() : '',
            voice: columnist?.id ?? null,
            speaker: columnist?.name ?? null,
            text: chapter.text,
          }
        }),
        { ...host, text: script.outro },
      ].filter((part) => part.text.trim())

      const speak = await deps.speaker()
      const hostVoice = deps.cast?.host.id
      // A columnist's voice that fails leaves the chapter to the host rather than the whole matinal.
      const speakAs = async (text: string, voice: string): Promise<SpokenAudio> => {
        try {
          return await speak(text, voice)
        } catch (error) {
          console.error(`[matinal] the voice ${voice} failed, the host reads instead:`, error)
          return speak(text, hostVoice)
        }
      }
      const chapters: MatinalChapter[] = []
      for (const [index, { handoff, voice, ...part }] of parts.entries()) {
        if (timedOut) throw new MatinalError('timeout', 'The matinal took too long')
        const takes = voice
          ? [...(handoff ? [await speak(handoff, hostVoice)] : []), await speakAs(part.text, voice)]
          : [await speak(part.text, hostVoice)]
        let audio: SpokenAudio
        try {
          audio = joinAudio(takes)
        } catch (error) {
          console.error('[matinal] could not join the handover, keeping the columnist alone:', error)
          audio = takes.at(-1)!
        }
        const text = handoff ? `${handoff} ${part.text}` : part.text
        const file = `${index}.${audio.extension}`
        await deps.store.save(id, file, audio.data, audio.mimeType)
        chapters.push({ ...part, text, file, mimeType: audio.mimeType, seconds: estimateSeconds(text) })
      }
    return chapters
  }
  try {
    const chapters = await Promise.race([record(), deadline])
    await db.update(matinals).set({ status: 'ready', chapters }).where(eq(matinals.id, id))
  } catch (error) {
    console.error('[matinal] generation failed:', error)
    await deps.store.remove(id).catch((cleanup: unknown) => console.error('[matinal] could not remove the audio:', cleanup))
    await db.update(matinals).set({ status: 'error', error: errorCode(error) }).where(eq(matinals.id, id))
  } finally {
    clearTimeout(timer)
  }
  return id
}

/** Past this, the matinal gives up so the screen can offer to start again. */
export const MATINAL_TIMEOUT_MS = 10 * 60_000

function errorCode(error: unknown): string {
  if (error instanceof MatinalError) return error.code
  return isQuotaError(error) ? 'quota' : 'failed'
}

/**
 * A matinal still "generating" past its own timeout was cut short (a server stop, a hosted function frozen): it is
 * marked interrupted. Judged by age, since the Mac and the hosted version share the base and neither sees the
 * other's runs.
 */
export async function failInterruptedMatinals(db: Db, now: Date = new Date()): Promise<void> {
  const before = new Date(now.getTime() - MATINAL_TIMEOUT_MS - 60_000).toISOString()
  await db
    .update(matinals)
    .set({ status: 'error', error: 'interrupted' })
    .where(and(eq(matinals.status, 'generating'), lt(matinals.createdAt, before)))
}

export class MatinalError extends Error {
  constructor(
    readonly code: 'no-items' | 'no-key' | 'no-voice' | 'timeout',
    message: string,
  ) {
    super(message)
  }
}

/** Removes the matinals made more than a day ago, and their audio. */
export async function pruneMatinals(db: Db, store: AudioStore, now: Date = new Date()): Promise<number> {
  const before = new Date(now.getTime() - KEEP_HOURS * 3_600_000).toISOString()
  const old = await db.select({ id: matinals.id }).from(matinals).where(lt(matinals.createdAt, before))
  for (const { id } of old) await store.remove(id)
  if (old.length) await db.delete(matinals).where(lt(matinals.createdAt, before))
  return old.length
}

/** The file of one chapter, read from the database so a request can never name an arbitrary file. */
export async function chapterFile(db: Db, id: string, chapter: number) {
  const [row] = await db
    .select({ chapters: matinals.chapters })
    .from(matinals)
    .where(and(eq(matinals.id, id), eq(matinals.status, 'ready')))
  const entry = row?.chapters[chapter]
  if (!entry) return null
  return { file: entry.file, mimeType: entry.mimeType }
}
