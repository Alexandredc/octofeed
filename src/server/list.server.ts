import { desc, eq, gte, isNotNull, or } from 'drizzle-orm'

import type { Db } from '../db/client.ts'
import { items, sessionPlans } from '../db/schema.ts'
import type { Locale } from '../db/types.ts'
import type { ItemView } from '../lib/item-view.ts'
import { getProfile, itemsWithSources, loadItemViews, summaryLocaleFor } from './items.server.ts'
import { weightedScore } from './ranking/fill.ts'
import { localDay } from './session.server.ts'

export interface ListView {
  items: ItemView[]
  /** Ids in today's session(s). */
  sessionItemIds: string[]
  /** The reader's topic labels, to offer adding a filtered item's category as one. */
  topics?: string[]
}

/**
 * Every recent item: today's session first in the ranker's order, then the others
 * by weighted score, unscored ones last.
 */
/** How far back the list goes; older items stay in the base for the stats until the retention removes them. */
export const LIST_WINDOW_DAYS = 7

export async function loadList(db: Db, { uiLocale, now, days = LIST_WINDOW_DAYS }: { uiLocale: Locale; now: Date; days?: number }): Promise<ListView> {
  const profileRow = await getProfile(db)
  const since = new Date(now.getTime() - days * 24 * 3600_000).toISOString()
  const rows = await itemsWithSources(db).where(or(gte(items.publishedAt, since), isNotNull(items.savedAt))).orderBy(desc(items.publishedAt))
  const views = await loadItemViews(db, rows, summaryLocaleFor(profileRow, uiLocale))
  const weights = new Map(rows.map((row) => [row.item.id, row.source.weight]))

  const plans = await db
    .select({ itemIds: sessionPlans.itemIds })
    .from(sessionPlans)
    .where(eq(sessionPlans.date, localDay(now)))
    .orderBy(desc(sessionPlans.createdAt))
  const sessionOrder = new Map<string, number>()
  for (const plan of plans) for (const id of plan.itemIds) if (!sessionOrder.has(id)) sessionOrder.set(id, sessionOrder.size)

  const rank = (view: ItemView) =>
    view.score === null ? -1 : weightedScore({ ...view, score: view.score, tldr: '', sourceWeight: weights.get(view.id) ?? 'normal' })

  const sorted = [...views].sort((a, b) => {
    const inA = sessionOrder.get(a.id)
    const inB = sessionOrder.get(b.id)
    if (inA !== undefined || inB !== undefined) return (inA ?? Infinity) - (inB ?? Infinity)
    return rank(b) - rank(a) || b.publishedAt.localeCompare(a.publishedAt)
  })

  return { items: sorted, sessionItemIds: [...sessionOrder.keys()], topics: (profileRow?.topics ?? []).map((topic) => topic.label) }
}
