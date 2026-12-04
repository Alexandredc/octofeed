import { randomUUID } from 'node:crypto'

import { and, desc, eq, isNull, lt, ne, or } from 'drizzle-orm'

import type { Db } from '../db/client.ts'
import { items, profile, sources } from '../db/schema.ts'
import type { ProfileRow, SourceRow } from '../db/schema.ts'
import { DEFAULT_SCORE_WEIGHTS } from '../db/types.ts'
import type { CategoryId, Locale } from '../db/types.ts'
import { DEFAULT_MODELS } from './ai/model.ts'
import { canonicalXUrl, parseXTarget } from './ingest/x-source.ts'

export function defaultProfile(uiLocale: Locale = 'fr'): typeof profile.$inferInsert {
  return {
    id: 1,
    uiLocale,
    ai: { provider: 'claude-code', fastModel: DEFAULT_MODELS['claude-code'].fast, briefModel: DEFAULT_MODELS['claude-code'].brief },
    x: { mode: 'rsshub', rsshubUrl: 'http://localhost:1200', lists: [] },
    scoreWeights: DEFAULT_SCORE_WEIGHTS,
  }
}

/** The profile row, created with defaults on first use. */
export async function ensureProfile(db: Db, uiLocale: Locale = 'fr'): Promise<ProfileRow> {
  const [existing] = await db.select().from(profile).where(eq(profile.id, 1))
  if (existing) return existing
  const [created] = await db.insert(profile).values(defaultProfile(uiLocale)).returning()
  return created as ProfileRow
}

export type ProfilePatch = Partial<Omit<typeof profile.$inferInsert, 'id' | 'updatedAt'>>

export async function updateProfile(db: Db, patch: ProfilePatch): Promise<ProfileRow> {
  await ensureProfile(db)
  const [row] = await db
    .update(profile)
    .set({ ...patch, updatedAt: new Date().toISOString() })
    .where(eq(profile.id, 1))
    .returning()
  return row as ProfileRow
}

export interface SourceStats {
  itemsLast7Days: number
  /** Items published over the last 30 days: the source's pace. */
  itemsLast30Days: number
  /** Average score /100 (Jev, or the AI CLI) of the items published over the last 30 days; null before any is scored. */
  averageScore: number | null
  /** Share of each AI category over the last 30 items, highest first. */
  categories: { category: CategoryId; share: number }[]
  /** Items per day over the last 14 days, oldest first. */
  histogram: number[]
}

export interface SourceSummary extends SourceRow {
  stats: SourceStats
}

export async function listSourcesWithStats(db: Db, now: Date): Promise<SourceSummary[]> {
  const list = await db.select().from(sources).orderBy(sources.type, sources.name)
  const since = new Date(now.getTime() - 14 * 24 * 3600_000).toISOString()
  const recent = await db
    .select({ sourceId: items.sourceId, publishedAt: items.publishedAt, category: items.category, score: items.score })
    .from(items)
    .orderBy(desc(items.publishedAt))

  return list.map((source) => {
    const own = recent.filter((row) => row.sourceId === source.id)
    const last30 = own.slice(0, 30).filter((row) => row.category)
    const counts = new Map<CategoryId, number>()
    for (const row of last30) counts.set(row.category as CategoryId, (counts.get(row.category as CategoryId) ?? 0) + 1)
    const histogram = Array.from({ length: 14 }, () => 0)
    const week = now.getTime() - 7 * 24 * 3600_000
    const month = now.getTime() - 30 * 24 * 3600_000
    let itemsLast7Days = 0
    let itemsLast30Days = 0
    const scores: number[] = []
    for (const row of own) {
      const time = new Date(row.publishedAt).getTime()
      if (time >= week) itemsLast7Days += 1
      if (time >= month) {
        itemsLast30Days += 1
        if (row.score !== null) scores.push(row.score)
      }
      if (row.publishedAt >= since) {
        const daysAgo = Math.floor((now.getTime() - time) / (24 * 3600_000))
        const slot = 13 - Math.min(13, Math.max(0, daysAgo))
        histogram[slot] = (histogram[slot] ?? 0) + 1
      }
    }
    return {
      ...source,
      stats: {
        itemsLast7Days,
        itemsLast30Days,
        averageScore: scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null,
        categories: [...counts.entries()]
          .map(([category, count]) => ({ category, share: Math.round((count / last30.length) * 100) }))
          .sort((a, b) => b.share - a.share),
        histogram,
      },
    }
  })
}

export interface NewSourceInput {
  type: 'rss' | 'x'
  name: string
  url: string
  syncEveryMinutes?: number
  weight?: 'boost' | 'normal' | 'reduce'
}

export function normaliseSourceUrl(input: NewSourceInput): string {
  if (input.type === 'x') {
    const target = parseXTarget(input.url)
    if (!target) throw new Error('Not an X account or list')
    return canonicalXUrl(target)
  }
  return new URL(input.url).toString()
}

/** Adds a source unless the same URL is already there; returns its id. */
export async function addSource(db: Db, input: NewSourceInput): Promise<{ id: string; created: boolean }> {
  const url = normaliseSourceUrl(input)
  const [existing] = await db.select({ id: sources.id }).from(sources).where(eq(sources.url, url))
  if (existing) return { id: existing.id, created: false }
  const id = randomUUID()
  await db.insert(sources).values({
    id,
    type: input.type,
    name: input.name.trim() || url,
    url,
    syncEveryMinutes: input.syncEveryMinutes ?? (input.type === 'x' ? 15 : 60),
    weight: input.weight ?? 'normal',
  })
  return { id, created: true }
}

export type SourcePatch = Partial<
  Pick<
    SourceRow,
    | 'name'
    | 'active'
    | 'syncEveryMinutes'
    | 'weight'
    | 'includeKeywords'
    | 'excludeKeywords'
    | 'fetchFullText'
    | 'alwaysInBrief'
    | 'ignoreRepostsAndReplies'
    | 'forcedCategory'
  >
>

export async function updateSource(db: Db, id: string, patch: SourcePatch): Promise<void> {
  const next: Partial<SourceRow> = { ...patch }
  if (patch.active === false) next.status = 'off'
  if (patch.active === true) next.status = 'ok'
  await db.update(sources).set(next).where(eq(sources.id, id))
}

export async function deleteSource(db: Db, id: string): Promise<void> {
  await db.delete(sources).where(eq(sources.id, id))
}

/** Deletes items older than the retention period, except the ones kept for later. */
export async function applyRetention(db: Db, days: number, now: Date): Promise<number> {
  const before = new Date(now.getTime() - days * 24 * 3600_000).toISOString()
  const deleted = await db
    .delete(items)
    .where(and(lt(items.publishedAt, before), isNull(items.savedAt), or(isNull(items.action), ne(items.action, 'saved'))))
    .returning({ id: items.id })
  return deleted.length
}

