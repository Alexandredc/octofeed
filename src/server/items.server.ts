import { and, desc, eq, inArray, isNull, gte } from 'drizzle-orm'

import type { Db } from '../db/client.ts'
import { itemSummaries, itemThreads, items, profile, sources } from '../db/schema.ts'
import type { ItemRow, ProfileRow, SourceRow } from '../db/schema.ts'
import type { Locale } from '../db/types.ts'
import type { ItemView } from '../lib/item-view.ts'

export async function getProfile(db: Db): Promise<ProfileRow | undefined> {
  const [row] = await db.select().from(profile).where(eq(profile.id, 1))
  return row
}

/** Language of the summaries for a given interface language. */
export function summaryLocaleFor(row: ProfileRow | undefined, uiLocale: Locale): Locale | 'original' {
  const setting = row?.summaryLocale ?? 'same'
  return setting === 'same' ? uiLocale : setting
}

/** Builds the screen view of the given items, with summaries in `locale` when available. */
export async function loadItemViews(
  db: Db,
  rows: { item: ItemRow; source: SourceRow }[],
  locale: Locale | 'original',
): Promise<ItemView[]> {
  if (rows.length === 0) return []
  const ids = rows.map((row) => row.item.id)
  const summaries = await db.select().from(itemSummaries).where(inArray(itemSummaries.itemId, ids))
  const threads = await db.select().from(itemThreads).where(inArray(itemThreads.itemId, ids))

  function pick<T extends { itemId: string; locale: Locale }>(list: T[], id: string): T | undefined {
    const forItem = list.filter((entry) => entry.itemId === id)
    return (locale !== 'original' && forItem.find((entry) => entry.locale === locale)) || forItem[0]
  }

  return rows.map(({ item, source }) => {
    const summary = pick(summaries, item.id)
    const thread = pick(threads, item.id)
    const hasScore = item.score !== null
    return {
      id: item.id,
      kind: item.kind,
      url: item.url,
      sourceId: source.id,
      sourceName: source.name,
      sourceType: source.type,
      author: item.author,
      publishedAt: item.publishedAt,
      readingMinutes: item.readingMinutes,
      category: source.forcedCategory ?? item.category,
      score: item.score,
      breakdown: hasScore
        ? {
            relevance: item.relevance ?? 0,
            novelty: item.novelty ?? 0,
            signal: item.signal ?? 0,
            density: item.density ?? 0,
          }
        : null,
      title: summary?.title ?? item.content?.slice(0, 120) ?? item.url,
      tldr: summary?.tldr ?? null,
      keyPoints: summary?.keyPoints ?? [],
      whyForYou: summary?.whyForYou ?? null,
      thread: thread
        ? { post: thread.post, conversationSummary: thread.conversationSummary, replies: thread.replies }
        : null,
      action: item.action,
      actedAt: item.actedAt,
      savedAt: item.savedAt,
      topic: item.topic,
      filtered: item.filtered,
      topicConfidence: item.topicConfidence,
      summarized: summary !== undefined,
    }
  })
}

export function itemsWithSources(db: Db) {
  return db.select({ item: items, source: sources }).from(items).innerJoin(sources, eq(items.sourceId, sources.id))
}

/** Items a new session can use: scored, not noise, not handled yet, from active sources, recent. */
export async function loadCandidates(db: Db, now: Date, maxAgeDays = 7) {
  const since = new Date(now.getTime() - maxAgeDays * 24 * 60 * 60 * 1000).toISOString()
  const rows = await itemsWithSources(db)
    .where(and(isNull(items.action), eq(sources.active, true), gte(items.publishedAt, since)))
    .orderBy(desc(items.publishedAt))
  return rows.filter((row) => row.item.score !== null && !row.item.filtered)
}
