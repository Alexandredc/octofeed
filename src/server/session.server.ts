import { randomUUID } from 'node:crypto'

import { and, count, eq, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm'

import type { Db } from '../db/client.ts'
import { itemEvents, items, sessionPlans, sources } from '../db/schema.ts'
import type { ItemAction, Locale } from '../db/types.ts'
import type { SessionView } from '../lib/item-view.ts'
import { getProfile, itemsWithSources, loadCandidates, loadItemViews, summaryLocaleFor } from './items.server.ts'
import type { Ranker } from './ranking/types.ts'
import { planWithFallback } from './ranking/with-fallback.ts'

/** Local calendar day, YYYY-MM-DD. */
export function localDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export interface GetSessionOptions {
  minutes: 15 | 30 | 60
  uiLocale: Locale
  now: Date
  demo: boolean
  rankerFor: (profile: Awaited<ReturnType<typeof getProfile>>) => Ranker
  /** Ranks again with the items available now, instead of reusing today's plan. */
  rebuild?: boolean
}

/**
 * Today's plan for this length: reused when it exists, otherwise ranked and saved.
 * An empty plan is never kept: it was made before any item was analysed.
 */
export async function getOrCreateSession(db: Db, options: GetSessionOptions): Promise<SessionView> {
  const profileRow = await getProfile(db)
  const day = localDay(options.now)
  const requestedRanker = profileRow?.ranker ?? 'rules'

  let [plan] = await db
    .select()
    .from(sessionPlans)
    .where(and(eq(sessionPlans.date, day), eq(sessionPlans.minutes, options.minutes)))
    .orderBy(sql`${sessionPlans.createdAt} desc`)
    .limit(1)

  const summaryLocale = summaryLocaleFor(profileRow, options.uiLocale)

  if (!plan || options.rebuild || plan.itemIds.length === 0) {
    // A plan nobody started is replaced; a started one stays for the stats.
    if (plan && plan.startedAt === null) await db.delete(sessionPlans).where(eq(sessionPlans.id, plan.id))
    const candidates = await loadCandidates(db, options.now)
    const views = await loadItemViews(db, candidates, summaryLocale)
    const weights = new Map(candidates.map((row) => [row.item.id, row.source.weight]))
    const assessments = new Map(candidates.map((row) => [row.item.id, row.item.assessment]))
    const planned = await planWithFallback(
      options.rankerFor(profileRow),
      {
        items: views.map((view) => ({
          id: view.id,
          kind: view.kind,
          title: view.title,
          tldr: view.tldr ?? '',
          category: view.category,
          readingMinutes: view.readingMinutes,
          score: view.score ?? 0,
          sourceName: view.sourceName,
          sourceWeight: weights.get(view.id) ?? 'normal',
          publishedAt: view.publishedAt,
          assessment: assessments.get(view.id) ?? null,
        })),
        minutes: options.minutes,
        profile: { context: profileRow?.context ?? '', topics: profileRow?.topics ?? [] },
        locale: options.uiLocale,
      },
      { fallbackToRules: profileRow?.rankerFallbackToRules ?? true },
    )
    ;[plan] = await db
      .insert(sessionPlans)
      .values({
        id: randomUUID(),
        date: day,
        minutes: options.minutes,
        ranker: planned.ranker,
        fellBackToRules: planned.fellBackToRules,
        itemIds: planned.itemIds,
        reasons: planned.reasons,
        deferredCount: planned.deferredCount,
      })
      .returning()
  }
  if (!plan) throw new Error('Session plan could not be saved')

  const rows = plan.itemIds.length
    ? await itemsWithSources(db).where(inArray(items.id, plan.itemIds))
    : []
  const views = await loadItemViews(db, rows, summaryLocale)
  const byId = new Map(views.map((view) => [view.id, view]))
  const ordered = plan.itemIds.flatMap((id) => byId.get(id) ?? [])

  const [waiting] = await db
    .select({ value: count() })
    .from(items)
    .innerJoin(sources, eq(items.sourceId, sources.id))
    .where(and(isNull(items.action), eq(sources.active, true)))
  const inPlanWaiting = ordered.filter((view) => view.action === null).length
  const streakBeforeToday = await streakBefore(db, day)
  const [pending] = await db
    .select({ value: count() })
    .from(items)
    .innerJoin(sources, eq(items.sourceId, sources.id))
    .where(and(isNull(items.score), lt(items.analysisAttempts, 3), eq(sources.active, true)))

  return {
    id: plan.id,
    minutes: plan.minutes,
    ranker: plan.ranker,
    requestedRanker,
    fellBackToRules: plan.fellBackToRules,
    demo: options.demo,
    items: ordered,
    reasons: plan.reasons,
    deferredCount: plan.deferredCount,
    completedAt: plan.completedAt,
    waitingCount: Math.max(0, (waiting?.value ?? 0) - inPlanWaiting),
    pendingAnalysisCount: pending?.value ?? 0,
    streakBeforeToday,
  }
}

/** Days in a row with a finished session, ending yesterday (today counts once the session is done). */
export async function streakBefore(db: Db, today: string): Promise<number> {
  const rows = await db
    .selectDistinct({ date: sessionPlans.date })
    .from(sessionPlans)
    .where(and(isNotNull(sessionPlans.completedAt), lt(sessionPlans.date, today)))
  const done = new Set(rows.map((row) => row.date))
  let streak = 0
  const cursor = new Date(`${today}T12:00:00`)
  for (;;) {
    cursor.setDate(cursor.getDate() - 1)
    if (!done.has(localDay(cursor))) return streak
    streak += 1
  }
}

export interface RecordActionInput {
  itemId: string
  action: ItemAction | 'opened' | 'more_like_this' | 'less_like_this' | 'unread'
  sessionId?: string
  rank?: number
  seconds?: number
}

/** Saves what the user did with an item: the item's state and an event for the stats. */
export async function recordAction(db: Db, input: RecordActionInput, now: Date = new Date()): Promise<void> {
  const at = now.toISOString()
  if (input.action === 'unread') {
    await db.update(items).set({ action: null, actedAt: null }).where(eq(items.id, input.itemId))
  } else if (input.action !== 'opened' && input.action !== 'more_like_this' && input.action !== 'less_like_this') {
    await db
      .update(items)
      .set({ action: input.action, actedAt: at, ...(input.action === 'saved' && { savedAt: at }) })
      .where(eq(items.id, input.itemId))
  }
  await db.insert(itemEvents).values({
    itemId: input.itemId,
    sessionId: input.sessionId ?? null,
    type: input.action,
    rank: input.rank ?? null,
    seconds: input.seconds ?? null,
    createdAt: at,
  })
  if (input.sessionId) {
    await db
      .update(sessionPlans)
      .set({ startedAt: at })
      .where(and(eq(sessionPlans.id, input.sessionId), isNull(sessionPlans.startedAt)))
  }
}

/** Saves an item, or takes it out of the saved ones. Its read state does not change. */
export async function setSaved(db: Db, itemId: string, saved: boolean, now: Date = new Date()): Promise<string | null> {
  const savedAt = saved ? now.toISOString() : null
  await db.update(items).set({ savedAt }).where(eq(items.id, itemId))
  return savedAt
}

/** Marks every given item still unread as read in one go; counted as skipped, since none was opened. */
export async function markAllRead(db: Db, itemIds: string[], now: Date = new Date()): Promise<number> {
  if (itemIds.length === 0) return 0
  const at = now.toISOString()
  const changed = await db
    .update(items)
    .set({ action: 'skipped', actedAt: at })
    .where(and(inArray(items.id, itemIds), isNull(items.action)))
    .returning({ id: items.id })
  if (changed.length > 0) {
    await db.insert(itemEvents).values(changed.map((row) => ({ itemId: row.id, type: 'skipped' as const, createdAt: at })))
  }
  return changed.length
}

export async function completeSession(
  db: Db,
  input: { sessionId: string; activeSeconds: number },
  now: Date = new Date(),
): Promise<void> {
  const at = now.toISOString()
  await db
    .update(sessionPlans)
    .set({
      completedAt: at,
      activeSeconds: Math.max(0, Math.round(input.activeSeconds)),
      startedAt: sql`coalesce(${sessionPlans.startedAt}, ${at})`,
    })
    .where(eq(sessionPlans.id, input.sessionId))
}
