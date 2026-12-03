// Clears the reading backlog in one go: low scores, old items, or both.
import { and, eq, isNotNull, isNull, lt, or, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'

import type { Db } from '../db/client.ts'
import { items } from '../db/schema.ts'
import type { ItemKind } from '../db/types.ts'

export interface CleanupRule {
  /** Marks read the unread items scored below this; items not scored yet stay. */
  belowScore: number | null
  /** Marks read the unread items published more than this many days ago. */
  olderThanDays: number | null
  /** Only articles or only X posts; null for both. */
  kind?: ItemKind | null
  /** Every unread item (of that kind), whatever its score or age. */
  everything?: boolean
}

function matching(rule: CleanupRule, now: Date): SQL | undefined {
  const conditions: SQL[] = []
  if (rule.belowScore !== null) conditions.push(and(isNotNull(items.score), lt(items.score, rule.belowScore))!)
  if (rule.olderThanDays !== null) {
    conditions.push(lt(items.publishedAt, new Date(now.getTime() - rule.olderThanDays * 24 * 3600_000).toISOString()))
  }
  if (!rule.everything && conditions.length === 0) return undefined
  return and(isNull(items.action), rule.kind ? eq(items.kind, rule.kind) : undefined, rule.everything ? undefined : or(...conditions))
}

export async function countCleanup(db: Db, rule: CleanupRule, now: Date = new Date()): Promise<number> {
  const where = matching(rule, now)
  if (!where) return 0
  const [row] = await db.select({ count: sql<number>`count(*)` }).from(items).where(where)
  return Number(row?.count ?? 0)
}

/**
 * Marks the matching items read, as skipped, without an event per item: a cleanup says
 * nothing about the reader's taste, so it stays out of the daily activity.
 */
export async function cleanupBacklog(db: Db, rule: CleanupRule, now: Date = new Date()): Promise<{ itemIds: string[]; at: string }> {
  const at = now.toISOString()
  const where = matching(rule, now)
  if (!where) return { itemIds: [], at }
  const changed = await db.update(items).set({ action: 'skipped', actedAt: at }).where(where).returning({ id: items.id })
  return { itemIds: changed.map((row) => row.id), at }
}

/** Takes a cleanup back: only the items it marked, and still untouched since. */
export async function undoCleanup(db: Db, at: string): Promise<number> {
  const restored = await db
    .update(items)
    .set({ action: null, actedAt: null })
    .where(and(eq(items.action, 'skipped'), eq(items.actedAt, at)))
    .returning({ id: items.id })
  return restored.length
}

/**
 * Filtered items nobody rescued are marked read after a few days, so the noise does not pile up.
 * Counted from their arrival; no event, as for a cleanup.
 */
export async function expireFiltered(db: Db, days: number, now: Date = new Date()): Promise<number> {
  if (days <= 0) return 0
  const before = new Date(now.getTime() - days * 24 * 3600_000).toISOString()
  const changed = await db
    .update(items)
    .set({ action: 'skipped', actedAt: now.toISOString() })
    .where(and(isNull(items.action), eq(items.filtered, true), lt(items.fetchedAt, before)))
    .returning({ id: items.id })
  return changed.length
}
