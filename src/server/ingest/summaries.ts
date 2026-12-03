// Summaries are written ahead only for the next items to read, so opening one never waits;
// anything further down is summarised when it is opened.
import { and, desc, eq, gte, inArray, isNotNull, isNull, lt } from 'drizzle-orm'

import type { Db } from '../../db/client.ts'
import { itemSummaries, items, profile, sessionPlans, sources } from '../../db/schema.ts'
import type { ItemRow, ProfileRow, SourceRow } from '../../db/schema.ts'
import type { Locale } from '../../db/types.ts'
import type { AnalyzeItemInput, ItemSummary } from '../ai/analyze-item.ts'

/** How many of the next items to read always have their summary ready. */
export const SUMMARIES_AHEAD = 20
const MAX_ATTEMPTS = 3
const QUEUE_MAX_AGE_DAYS = 7

export type Summarize = (input: AnalyzeItemInput) => Promise<ItemSummary>

export function summaryLocaleOf(profileRow: ProfileRow | undefined): Locale {
  const setting = profileRow?.summaryLocale ?? 'same'
  return setting === 'fr' || setting === 'en' ? setting : (profileRow?.uiLocale ?? 'fr')
}

/**
 * The next items to read, in the order they will be offered: today's session first,
 * then the other unread items by score. Noise and unsorted items are left out.
 */
export async function readingQueue(db: Db, now: Date, size: number = SUMMARIES_AHEAD): Promise<string[]> {
  const since = new Date(now.getTime() - QUEUE_MAX_AGE_DAYS * 24 * 3600_000).toISOString()
  const unread = await db
    .select({ id: items.id })
    .from(items)
    .innerJoin(sources, eq(items.sourceId, sources.id))
    .where(and(isNull(items.action), eq(items.filtered, false), isNotNull(items.score), eq(sources.active, true), gte(items.publishedAt, since)))
    .orderBy(desc(items.score), desc(items.publishedAt))
  const open = new Set(unread.map((row) => row.id))
  const [plan] = await db
    .select({ itemIds: sessionPlans.itemIds })
    .from(sessionPlans)
    .where(eq(sessionPlans.date, localDayOf(now)))
    .orderBy(desc(sessionPlans.createdAt))
    .limit(1)
  const first = (plan?.itemIds ?? []).filter((id) => open.has(id))
  const taken = new Set(first)
  return [...first, ...unread.map((row) => row.id).filter((id) => !taken.has(id))].slice(0, size)
}

function localDayOf(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

async function loadProfile(db: Db) {
  const [row] = await db.select().from(profile).where(eq(profile.id, 1))
  return row
}

function inputFor(item: ItemRow, source: SourceRow, profileRow: ProfileRow | undefined, locale: Locale): AnalyzeItemInput {
  return {
    kind: item.kind,
    title: item.content?.split('\n')[0] ?? '',
    url: item.url,
    sourceName: source.name,
    author: item.author,
    content: item.content ?? '',
    profile: { context: profileRow?.context ?? '', topics: profileRow?.topics ?? [] },
    locale,
  }
}

async function writeSummary(db: Db, itemId: string, locale: Locale, summary: ItemSummary) {
  const values = { title: summary.title, tldr: summary.tldr, keyPoints: summary.keyPoints, whyForYou: summary.whyForYou }
  await db
    .insert(itemSummaries)
    .values({ itemId, locale, ...values })
    .onConflictDoUpdate({ target: [itemSummaries.itemId, itemSummaries.locale], set: values })
}

/** Summarises the given items that have none yet in the summary language, two at a time. */
export async function summarizeItems(
  db: Db,
  itemIds: string[],
  summarize: Summarize,
  { retryFailed = false }: { retryFailed?: boolean } = {},
): Promise<number> {
  if (itemIds.length === 0) return 0
  const profileRow = await loadProfile(db)
  const locale = summaryLocaleOf(profileRow)
  const done = new Set(
    (await db.select({ id: itemSummaries.itemId }).from(itemSummaries).where(and(inArray(itemSummaries.itemId, itemIds), eq(itemSummaries.locale, locale)))).map(
      (row) => row.id,
    ),
  )
  const rows = await db
    .select({ item: items, source: sources })
    .from(items)
    .innerJoin(sources, eq(items.sourceId, sources.id))
    .where(and(inArray(items.id, itemIds), retryFailed ? undefined : lt(items.summaryAttempts, MAX_ATTEMPTS)))
  const order = new Map(itemIds.map((id, index) => [id, index]))
  const todo = rows.filter((row) => !done.has(row.item.id)).sort((a, b) => order.get(a.item.id)! - order.get(b.item.id)!)

  let written = 0
  let next = 0
  async function worker() {
    while (next < todo.length) {
      const row = todo[next++]
      if (!row) break
      try {
        await writeSummary(db, row.item.id, locale, await summarize(inputFor(row.item, row.source, profileRow, locale)))
        written += 1
      } catch (error) {
        console.error(`[summaries] could not summarise ${row.item.id}:`, error)
        await db.update(items).set({ summaryAttempts: row.item.summaryAttempts + 1 }).where(eq(items.id, row.item.id))
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(2, todo.length) }, worker))
  return written
}

/** Keeps the next items to read summarised. */
export async function fillSummaryQueue(db: Db, summarize: Summarize, now: Date = new Date()): Promise<number> {
  return summarizeItems(db, await readingQueue(db, now), summarize)
}
