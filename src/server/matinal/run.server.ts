// Wires the matinal to the app: today's session items, the brief model and the chosen voice.
import { getReadyDb, isDemoMode } from '../db.server.ts'
import type { Locale } from '../../db/types.ts'
import { translate } from '../../i18n/messages.ts'
import { resolveCast } from '../../lib/matinal-cast.ts'
import type { CastProvider } from '../../lib/matinal-cast.ts'
import { resolveModel } from '../ai/model.ts'
import { summarizerFor } from '../ingest/run.ts'
import { summarizeItems } from '../ingest/summaries.ts'
import { getProfile } from '../items.server.ts'
import { rankerFor } from '../rankers.server.ts'
import { voiceKeySecrets } from '../secrets/api-keys.server.ts'
import { getOrCreateSession, localDay } from '../session.server.ts'
import { failInterruptedMatinals, generateMatinal, latestMatinal, MatinalError, matinalRoot, pruneMatinals } from './matinal.server.ts'
import type { MatinalView } from './matinal.server.ts'
import type { GenerationCast } from './matinal.server.ts'
import { audioStore } from './audio-store.ts'
import { writeMatinalScript } from './script.ts'
import { apiSpeaker, systemSpeaker } from './voice.ts'

let running: Promise<string> | null = null

export function matinalRunning(): boolean {
  return running !== null
}

/** Today's matinal; one left "generating" by a stopped server is marked interrupted so it can be started again. */
export async function todayMatinal(): Promise<MatinalView | null> {
  const db = await getReadyDb()
  const date = localDay(new Date())
  const today = await latestMatinal(db, date)
  if (today?.status !== 'generating' || running) return today
  await failInterruptedMatinals(db)
  return latestMatinal(db, date)
}

/** Starts today's matinal unless one is being made; resolves with its id. */
export function startMatinal(uiLocale: Locale): Promise<string> {
  running ??= (async () => {
    try {
      return await buildMatinal(uiLocale)
    } finally {
      running = null
    }
  })()
  return running
}

async function buildMatinal(uiLocale: Locale): Promise<string> {
  const db = await getReadyDb()
  const demo = isDemoMode()
  const profileRow = await getProfile(db)
  const now = new Date()
  const date = localDay(now)
  const store = audioStore(matinalRoot())
  const locale: Locale = profileRow?.summaryLocale === 'fr' || profileRow?.summaryLocale === 'en' ? profileRow.summaryLocale : uiLocale
  // Demo mode makes no external call: the Mac's voice only, and a script from the summaries.
  const voice = demo ? 'system' : (profileRow?.matinal.voice ?? 'system')

  const cast: GenerationCast | null = voice === 'system' ? null : castFor(voice, profileRow?.matinal.cast?.[voice], locale)

  await pruneMatinals(db, store, now).catch((error: unknown) => console.error('[matinal] cleanup failed:', error))

  return generateMatinal(db, {
    date,
    locale,
    voice,
    store,
    pickItems: async () => {
      const sessionOptions = {
        minutes: profileRow?.defaultMinutes ?? 30,
        uiLocale,
        now,
        demo,
        rankerFor: (row: typeof profileRow) => rankerFor(db, row, demo),
      }
      let session = await getOrCreateSession(db, sessionOptions)
      const missing = session.items.filter((item) => !item.summarized).map((item) => item.id)
      // The script tells the summaries: items further down the queue are summarised now.
      if (missing.length && !demo) {
        await summarizeItems(db, missing, summarizerFor(db, profileRow), { retryFailed: true })
        session = await getOrCreateSession(db, sessionOptions)
      }
      const unread = session.items.filter((item) => item.action === null)
      return (unread.length ? unread : session.items).map((item) => ({
        id: item.id,
        kind: item.kind,
        title: item.title,
        url: item.url,
        sourceName: item.sourceName,
        category: item.category,
        author: item.author,
        tldr: item.tldr,
        keyPoints: item.keyPoints,
        whyForYou: item.whyForYou,
      }))
    },
    writeScript: demo
      ? null
      : async (items, scriptCast) =>
          writeMatinalScript(
            await resolveModel(db, profileRow?.ai, 'brief'),
            items,
            {
              locale,
              displayName: profileRow?.displayName ?? '',
              today: now.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }),
              cast: scriptCast,
            },
          ),
    speaker: async () => {
      if (voice === 'system') return systemSpeaker(locale)
      const keys = voiceKeySecrets(voice)
      if (keys.length === 0) throw new MatinalError('no-key', `No ${voice} API key`)
      return apiSpeaker(voice, keys, locale, cast?.host.id, (from, to) =>
        console.warn(`[matinal] ${voice} key ${from + 1} is out of quota, trying key ${to + 1} of ${keys.length}`),
      )
    },
    cast,
  })
}

function castFor(provider: CastProvider, saved: Parameters<typeof resolveCast>[1], locale: Locale): GenerationCast {
  const cast = resolveCast(provider, saved)
  return {
    host: cast.host,
    columnistFor: (category) => (cast.perTopic && category ? cast.topics[category] : null),
    topicLabel: (category) => translate(locale, `categories.${category}`),
  }
}

/** At the brief time, after the morning sync: today's matinal if it is wanted and not made yet. */
export async function maybeRunScheduledMatinal(uiLocale: Locale): Promise<void> {
  const db = await getReadyDb()
  const profileRow = await getProfile(db)
  if (!profileRow?.matinal.auto || running) return
  const today = await todayMatinal()
  if (today && today.status !== 'error') return
  await startMatinal(uiLocale)
}
