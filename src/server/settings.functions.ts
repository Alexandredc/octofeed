import { createServerFn } from '@tanstack/react-start'
import { setCookie } from '@tanstack/react-start/server'
import { generateText } from 'ai'
import { eq } from 'drizzle-orm'
import { z } from 'zod'

import { itemEvents, itemSummaries, items, sessionPlans, sources } from '../db/schema.ts'
import { CATEGORY_IDS } from '../db/types.ts'
import type { CategoryId } from '../db/types.ts'
import { LOCALE_COOKIE, readLocale } from '../i18n/locale.functions.ts'
import { gatewayModel, getLanguageModel, isCliAvailable } from './ai/model.ts'
import { modelsFor } from './ai/models.ts'
import { getReadyDb, isDemoMode } from './db.server.ts'
import { getProfile } from './items.server.ts'
import { ingestionState, resortAfterTopicsChange, runIngestionNow } from './ingest/background.server.ts'
import { discoverSource } from './ingest/discover.ts'
import { runIngestion } from './ingest/run.ts'
import { buildOpml, parseOpml } from './opml.ts'
import { authConfig } from './auth/tokens.ts'
import { apiKeyStatuses, getApiKey, voiceKeys } from './secrets/api-keys.server.ts'
import {
  addSource,
  applyRetention,
  deleteSource,
  ensureProfile,
  listSourcesWithStats,
  updateProfile,
  updateSource,
} from './settings.server.ts'

const rankerSchema = z.enum(['jev', 'rules', 'llm', 'recent', 'anthropic', 'openai', 'google', 'mistral'])
const minutesSchema = z.union([z.literal(15), z.literal(30), z.literal(60)])
const weekday = z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])
const categorySchema = z.enum(CATEGORY_IDS as [CategoryId, ...CategoryId[]])

const matinalCastSchema = z.object({
  host: z.string().min(1).max(40),
  perTopic: z.boolean(),
  topics: z.partialRecord(z.enum(['ia', 'cloud', 'data', 'secu', 'tooling', 'front', 'orga']), z.string().min(1).max(40)),
})

export const getSettings = createServerFn({ method: 'GET' }).handler(async () => {
  const db = await getReadyDb()
  const [profileRow, sourceList, claude, codex, gatewayKey] = await Promise.all([
    ensureProfile(db, readLocale()),
    listSourcesWithStats(db, new Date()),
    isCliAvailable('claude-code'),
    isCliAvailable('codex'),
    getApiKey('gateway'),
  ])
  return {
    profile: profileRow,
    sources: sourceList,
    detected: { 'claude-code': claude, codex, gateway: gatewayKey !== null },
    apiKeys: apiKeyStatuses(),
    voiceKeys: { openai: voiceKeys('openai'), google: voiceKeys('google') },
    ingestion: ingestionState(),
    databaseUrl: process.env.DATABASE_URL ?? 'file:data/octofeed.db',
    demo: isDemoMode(),
    signInEnabled: authConfig() !== null,
  }
})

export type SettingsData = Awaited<ReturnType<typeof getSettings>>

export const saveProfile = createServerFn({ method: 'POST' })
  .validator(
    z
      .object({
        displayName: z.string().max(80),
        context: z.string().max(4000),
        topics: z.array(z.object({ label: z.string().min(1).max(60), level: z.enum(['followed', 'priority']) })).max(60),
        defaultMinutes: minutesSchema,
        briefTime: z.string().regex(/^\d{2}:\d{2}$/),
        days: z.array(weekday),
        uiLocale: z.enum(['fr', 'en']),
        summaryLocale: z.enum(['same', 'original', 'fr', 'en']),
        ranker: rankerSchema,
        rankerFallbackToRules: z.boolean(),
        rankerModels: z.partialRecord(z.enum(['anthropic', 'openai', 'google', 'mistral']), z.string().min(1).max(100)),
        ai: z.object({ provider: z.enum(['claude-code', 'codex', 'gateway']), fastModel: z.string().min(1), briefModel: z.string().min(1) }),
        x: z.object({ mode: z.enum(['rsshub', 'api', 'none']), rsshubUrl: z.string().optional(), lists: z.array(z.string()) }),
        scoreWeights: z.object({
          relevance: z.number().int().min(0).max(100),
          novelty: z.number().int().min(0).max(100),
          signal: z.number().int().min(0).max(100),
          density: z.number().int().min(0).max(100),
        }),
        retentionDays: z.number().int().min(7).max(3650),
        filteredExpiryDays: z.number().int().min(0).max(30),
        onboardedAt: z.string().nullable(),
        matinal: z.object({
          auto: z.boolean(),
          voice: z.enum(['system', 'openai', 'google']),
          cast: z.partialRecord(z.enum(['openai', 'google']), matinalCastSchema).optional(),
        }),
      })
      .partial(),
  )
  .handler(async ({ data }) => {
    const db = await getReadyDb()
    const before = data.topics ? (await getProfile(db))?.topics : undefined
    const row = await updateProfile(db, data)
    if (data.topics && JSON.stringify(before) !== JSON.stringify(data.topics)) void resortAfterTopicsChange()
    if (data.uiLocale) setCookie(LOCALE_COOKIE, data.uiLocale, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
    if (data.retentionDays) await applyRetention(db, data.retentionDays, new Date())
    return row
  })

export const detectSource = createServerFn({ method: 'POST' })
  .validator(z.object({ url: z.string().min(1).max(2000) }))
  .handler(async ({ data }) => discoverSource(data.url))

export const createSource = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      type: z.enum(['rss', 'x']),
      name: z.string().max(200),
      url: z.string().min(1).max(2000),
      syncEveryMinutes: z.number().int().min(5).max(24 * 60).optional(),
      weight: z.enum(['boost', 'normal', 'reduce']).optional(),
    }),
  )
  .handler(async ({ data }) => addSource(await getReadyDb(), data))

export const changeSource = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: z.string().min(1),
      patch: z
        .object({
          name: z.string().min(1).max(200),
          active: z.boolean(),
          syncEveryMinutes: z.number().int().min(5).max(24 * 60),
          weight: z.enum(['boost', 'normal', 'reduce']),
          includeKeywords: z.array(z.string().max(80)).max(50),
          excludeKeywords: z.array(z.string().max(80)).max(50),
          fetchFullText: z.boolean(),
          alwaysInBrief: z.boolean(),
          ignoreRepostsAndReplies: z.boolean(),
          forcedCategory: categorySchema.nullable(),
        })
        .partial(),
    }),
  )
  .handler(async ({ data }) => updateSource(await getReadyDb(), data.id, data.patch))

export const removeSource = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => deleteSource(await getReadyDb(), data.id))

export const syncSourceNow = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    if (isDemoMode()) return { synced: 0, added: 0, errors: 0, analyzed: 0 }
    const db = await getReadyDb()
    const only = await db.select().from(sources).where(eq(sources.id, data.id))
    return runIngestion(db, { only })
  })

export const syncAll = createServerFn({ method: 'POST' }).handler(() => runIngestionNow())

export const importOpml = createServerFn({ method: 'POST' })
  .validator(z.object({ opml: z.string().min(1).max(2_000_000) }))
  .handler(async ({ data }) => {
    const db = await getReadyDb()
    let created = 0
    for (const feed of parseOpml(data.opml)) {
      try {
        if ((await addSource(db, { type: 'rss', name: feed.name, url: feed.url })).created) created += 1
      } catch {
        // Skip invalid entries.
      }
    }
    return { created }
  })

export const exportOpml = createServerFn({ method: 'GET' }).handler(async () => {
  const db = await getReadyDb()
  const list = await db.select().from(sources).where(eq(sources.type, 'rss'))
  return buildOpml(list.map((source) => ({ name: source.name, url: source.url })))
})

export const exportJson = createServerFn({ method: 'GET' }).handler(async () => {
  const db = await getReadyDb()
  const [profileRow, sourceRows, itemRows, summaryRows, planRows, eventRows] = await Promise.all([
    ensureProfile(db),
    db.select().from(sources),
    db.select().from(items),
    db.select().from(itemSummaries),
    db.select().from(sessionPlans),
    db.select().from(itemEvents),
  ])
  return JSON.stringify(
    { exportedAt: new Date().toISOString(), profile: profileRow, sources: sourceRows, items: itemRows, summaries: summaryRows, sessions: planRows, events: eventRows },
    null,
    2,
  )
})

export const testAiConnection = createServerFn({ method: 'POST' })
  .validator(z.object({ provider: z.enum(['claude-code', 'codex', 'gateway']), model: z.string().min(1) }))
  .handler(async ({ data }) => {
    if (isDemoMode()) return { ok: false as const, error: 'demo' }
    try {
      // The Gateway is tested on its own, without the CLI fallback that would hide a bad key.
      let model
      if (data.provider === 'gateway') {
        const apiKey = getApiKey('gateway')
        if (!apiKey) return { ok: false as const, error: 'missing key' }
        model = gatewayModel(apiKey, data.model)
      } else {
        model = getLanguageModel(data.provider, data.model)
      }
      const { text } = await generateText({
        model,
        prompt: 'Reply with the single word OK.',
        abortSignal: AbortSignal.timeout(90_000),
      })
      return { ok: true as const, reply: text.trim().slice(0, 40) }
    } catch (error) {
      return { ok: false as const, error: error instanceof Error ? error.message : String(error) }
    }
  })

export const listAiModels = createServerFn({ method: 'GET' })
  .validator(z.object({ provider: z.enum(['claude-code', 'codex', 'gateway']) }))
  .handler(({ data }) => modelsFor(data.provider))
