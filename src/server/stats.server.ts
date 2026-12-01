// Stats screen (spec 03): everything comes from recorded actions and session plans.
import { gte, inArray } from 'drizzle-orm'

import type { Db } from '../db/client.ts'
import { itemEvents, items, sessionPlans, sources } from '../db/schema.ts'
import type { CategoryId, ItemAction } from '../db/types.ts'
import { localDay } from './session.server.ts'

const DAY_MS = 24 * 3600_000
const ACTIONS: ItemAction[] = ['summary_enough', 'read_full', 'saved', 'skipped']

export type Insight =
  | { kind: 'overflow'; weekday: number; minutes: number }
  | { kind: 'skipped'; sourceName: string; share: number }
  | { kind: 'category'; category: CategoryId; share: number; average: number }
  | { kind: 'streak'; days: number; best: number }

export interface StatsView {
  days: number
  kpis: {
    sessionsCompleted: number
    streak: number
    averageMinutes: number | null
    chosenMinutes: number
    itemsPerSession: number | null
    /** Share of items read in full that Jev had put in its top 3. Null without data. */
    jevTop3Share: number | null
  }
  minutesPerDay: { date: string; minutes: number | null }[]
  actions: Record<ItemAction, number>
  /** [weekday 0 = Monday][hour] = number of actions. */
  heatmap: number[][]
  minutesByCategory: { category: CategoryId; minutes: number }[]
  sources: { name: string; received: number; handled: number; fullReadShare: number; averageScore: number | null }[]
  insights: Insight[]
}

function mondayFirst(day: number): number {
  return (day + 6) % 7
}

function mode(values: number[], fallback: number): number {
  const counts = new Map<number, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? fallback
}

export async function computeStats(db: Db, { days, now }: { days: number; now: Date }): Promise<StatsView> {
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const periodStart = new Date(todayStart.getTime() - (days - 1) * DAY_MS)
  const since = periodStart.toISOString()
  const dayKeys = Array.from({ length: days }, (_, index) => localDay(new Date(periodStart.getTime() + index * DAY_MS)))

  const plans = (await db.select().from(sessionPlans).where(gte(sessionPlans.date, dayKeys[0] ?? ''))).filter(
    (plan) => plan.completedAt,
  )
  const events = await db.select().from(itemEvents).where(gte(itemEvents.createdAt, since))
  const actionEvents = events.filter((event): event is typeof event & { type: ItemAction } =>
    (ACTIONS as string[]).includes(event.type),
  )
  const eventItemIds = [...new Set(actionEvents.map((event) => event.itemId))]
  const eventItems = eventItemIds.length
    ? await db.select({ id: items.id, category: items.category }).from(items).where(inArray(items.id, eventItemIds))
    : []
  const categoryOf = new Map(eventItems.map((row) => [row.id, row.category]))

  // Minutes per day and streak.
  const minutesByDay = new Map<string, number>()
  for (const plan of plans) minutesByDay.set(plan.date, (minutesByDay.get(plan.date) ?? 0) + plan.activeSeconds / 60)
  const minutesPerDay = dayKeys.map((date) => ({
    date,
    minutes: minutesByDay.has(date) ? Math.round(minutesByDay.get(date) ?? 0) : null,
  }))

  let streak = 0
  for (let index = dayKeys.length - 1; index >= 0; index--) {
    const date = dayKeys[index] as string
    if (minutesByDay.has(date)) streak += 1
    else if (index === dayKeys.length - 1) continue // today may not be done yet
    else break
  }
  let best = 0
  let run = 0
  for (const date of dayKeys) {
    run = minutesByDay.has(date) ? run + 1 : 0
    best = Math.max(best, run)
  }

  const chosenMinutes = mode(plans.map((plan) => plan.minutes), 30)
  const sessionEvents = actionEvents.filter((event) => event.sessionId)
  const completedIds = new Set(plans.map((plan) => plan.id))

  // Jev top 3: items read in full during Jev sessions.
  const jevPlans = new Set(plans.filter((plan) => plan.ranker === 'jev').map((plan) => plan.id))
  const jevFullReads = actionEvents.filter((event) => event.type === 'read_full' && event.sessionId && jevPlans.has(event.sessionId) && event.rank)
  const jevTop3Share = jevFullReads.length
    ? Math.round((jevFullReads.filter((event) => (event.rank ?? 99) <= 3).length / jevFullReads.length) * 100)
    : null

  const actions = Object.fromEntries(ACTIONS.map((action) => [action, actionEvents.filter((event) => event.type === action).length])) as Record<
    ItemAction,
    number
  >

  const heatmap = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0))
  for (const event of actionEvents) {
    const date = new Date(event.createdAt)
    const row = heatmap[mondayFirst(date.getDay())] as number[]
    row[date.getHours()] = (row[date.getHours()] ?? 0) + 1
  }

  const secondsByCategory = new Map<CategoryId, number>()
  for (const event of actionEvents) {
    const category = categoryOf.get(event.itemId)
    if (category) secondsByCategory.set(category, (secondsByCategory.get(category) ?? 0) + (event.seconds ?? 0))
  }
  const minutesByCategory = [...secondsByCategory.entries()]
    .map(([category, seconds]) => ({ category, minutes: Math.round(seconds / 60) }))
    .filter((entry) => entry.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes)

  // Sources table.
  const sourceRows = new Map<string, { name: string; received: number; handled: number; full: number; skipped: number; scores: number[] }>()
  const joined = await db
    .select({ sourceId: items.sourceId, action: items.action, score: items.score })
    .from(items)
    .where(gte(items.fetchedAt, since))
  const sourceNames = new Map((await db.select({ id: sources.id, name: sources.name }).from(sources)).map((row) => [row.id, row.name]))
  for (const row of joined) {
    const name = sourceNames.get(row.sourceId)
    if (!name) continue
    const entry = sourceRows.get(row.sourceId) ?? { name, received: 0, handled: 0, full: 0, skipped: 0, scores: [] }
    entry.received += 1
    if (row.action) entry.handled += 1
    if (row.action === 'read_full') entry.full += 1
    if (row.action === 'skipped') entry.skipped += 1
    if (row.score !== null) entry.scores.push(row.score)
    sourceRows.set(row.sourceId, entry)
  }
  const sourcesTable = [...sourceRows.values()]
    .map((entry) => ({
      name: entry.name,
      received: entry.received,
      handled: entry.handled,
      fullReadShare: entry.handled ? Math.round((entry.full / entry.handled) * 100) : 0,
      averageScore: entry.scores.length ? Math.round(entry.scores.reduce((a, b) => a + b, 0) / entry.scores.length) : null,
      skippedShare: entry.handled ? Math.round((entry.skipped / entry.handled) * 100) : 0,
    }))
    .sort((a, b) => b.received - a.received)

  // Insights.
  const insights: Insight[] = []
  const overflowByWeekday = new Map<number, number[]>()
  for (const plan of plans) {
    const weekday = new Date(`${plan.date}T12:00:00`).getDay()
    const list = overflowByWeekday.get(weekday) ?? []
    list.push(plan.activeSeconds / 60 - plan.minutes)
    overflowByWeekday.set(weekday, list)
  }
  const worst = [...overflowByWeekday.entries()]
    .filter(([, list]) => list.length >= 2)
    .map(([weekday, list]) => ({ weekday, minutes: Math.round(list.reduce((a, b) => a + b, 0) / list.length) }))
    .sort((a, b) => b.minutes - a.minutes)[0]
  if (worst && worst.minutes >= 5) insights.push({ kind: 'overflow', ...worst })

  const skippedSource = sourcesTable.filter((entry) => entry.handled >= 5 && entry.skippedShare >= 60).sort((a, b) => b.skippedShare - a.skippedShare)[0]
  if (skippedSource) insights.push({ kind: 'skipped', sourceName: skippedSource.name, share: skippedSource.skippedShare })

  const fullReadAverage = actionEvents.length ? (actions.read_full / actionEvents.length) * 100 : 0
  const byCategory = new Map<CategoryId, { total: number; full: number }>()
  for (const event of actionEvents) {
    const category = categoryOf.get(event.itemId)
    if (!category) continue
    const entry = byCategory.get(category) ?? { total: 0, full: 0 }
    entry.total += 1
    if (event.type === 'read_full') entry.full += 1
    byCategory.set(category, entry)
  }
  const standout = [...byCategory.entries()]
    .filter(([, entry]) => entry.total >= 5)
    .map(([category, entry]) => ({ category, share: Math.round((entry.full / entry.total) * 100) }))
    .filter((entry) => entry.share >= fullReadAverage * 1.8 && entry.share >= 40)
    .sort((a, b) => b.share - a.share)[0]
  if (standout) insights.push({ kind: 'category', ...standout, average: Math.round(fullReadAverage) })

  if (streak >= 5) insights.push({ kind: 'streak', days: streak, best })

  return {
    days,
    kpis: {
      sessionsCompleted: plans.length,
      streak,
      averageMinutes: plans.length ? Math.round(plans.reduce((sum, plan) => sum + plan.activeSeconds, 0) / plans.length / 60) : null,
      chosenMinutes,
      itemsPerSession: plans.length
        ? Math.round((sessionEvents.filter((event) => completedIds.has(event.sessionId ?? '')).length / plans.length) * 10) / 10
        : null,
      jevTop3Share,
    },
    minutesPerDay,
    actions,
    heatmap,
    minutesByCategory,
    sources: sourcesTable.map(({ skippedShare: _skipped, ...entry }) => entry),
    insights,
  }
}

