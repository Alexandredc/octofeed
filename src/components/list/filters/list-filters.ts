import { CATEGORY_IDS } from '@/db/types'
import type { CategoryId } from '@/db/types'
import type { ItemView } from '@/lib/item-view'

/** What the list shows: the views of the tabs. */
export type ListTab = 'toRead' | 'relevant' | 'saved' | 'all' | 'hidden'
export type KindFilter = 'all' | 'article' | 'x'
export type SortKey = 'score' | 'recent' | 'length'

export const LIST_TABS: readonly ListTab[] = ['toRead', 'relevant', 'saved', 'all', 'hidden']
export const SORT_KEYS: readonly SortKey[] = ['score', 'recent', 'length']
export const SCORE_STEPS = [50, 60, 70, 80] as const
export const LENGTH_STEPS = [2, 5, 10] as const
export const PERIOD_STEPS = [24, 72] as const

export interface ListFilters {
  view: ListTab
  query: string
  kind: KindFilter
  /** Empty: every source. */
  sourceIds: string[]
  /** Empty: every category. */
  categoryIds: CategoryId[]
  minScore: number | null
  maxMinutes: number | null
  /** Published within this many hours. */
  receivedWithinHours: number | null
  sort: SortKey
}

export const DEFAULT_LIST_FILTERS: ListFilters = {
  view: 'toRead',
  query: '',
  kind: 'all',
  sourceIds: [],
  categoryIds: [],
  minScore: null,
  maxMinutes: null,
  receivedWithinHours: null,
  sort: 'score',
}

/** How many filters narrow the list, for « N filtres actifs · Tout effacer ». */
export function countActiveFilters(filters: ListFilters): number {
  return [
    filters.query.trim() !== '',
    filters.kind !== 'all',
    filters.sourceIds.length > 0,
    filters.categoryIds.length > 0,
    filters.minScore !== null,
    filters.maxMinutes !== null,
    filters.receivedWithinHours !== null,
  ].filter(Boolean).length
}

/** Clears the filters, keeping the view and the sort. */
export function clearFilters(filters: ListFilters): ListFilters {
  return { ...DEFAULT_LIST_FILTERS, view: filters.view, sort: filters.sort }
}

/** The direction each sort reads in, for `aria-sort`. */
export const SORT_DIRECTION: Record<SortKey, 'ascending' | 'descending'> = { score: 'descending', recent: 'descending', length: 'ascending' }

/** Score from which an item counts as relevant, unless it is in today's session. */
export const RELEVANT_MIN_SCORE = 70

export function isRelevant(item: ItemView, inSession: Set<string>): boolean {
  return inSession.has(item.id) || (item.score ?? 0) >= RELEVANT_MIN_SCORE
}

/** The search params of the list, short and only when they differ from the defaults. */
export interface ListSearch {
  view?: ListTab
  q?: string
  kind?: KindFilter
  sources?: string
  cats?: string
  min?: number
  max?: number
  within?: number
  sort?: SortKey
}

const list = (value: unknown) =>
  typeof value === 'string' && value
    ? value
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
    : []

export function validateListSearch(search: Record<string, unknown>): ListSearch {
  const out: ListSearch = {}
  if (LIST_TABS.includes(search.view as ListTab) && search.view !== DEFAULT_LIST_FILTERS.view) out.view = search.view as ListTab
  if (typeof search.q === 'string' && search.q) out.q = search.q.slice(0, 200)
  if (search.kind === 'article' || search.kind === 'x') out.kind = search.kind
  const sources = list(search.sources)
  if (sources.length) out.sources = sources.join(',')
  const cats = list(search.cats).filter((id) => (CATEGORY_IDS as readonly string[]).includes(id))
  if (cats.length) out.cats = cats.join(',')
  const min = Number(search.min)
  if ((SCORE_STEPS as readonly number[]).includes(min)) out.min = min
  const max = Number(search.max)
  if ((LENGTH_STEPS as readonly number[]).includes(max)) out.max = max
  const within = Number(search.within)
  if ((PERIOD_STEPS as readonly number[]).includes(within)) out.within = within
  if (SORT_KEYS.includes(search.sort as SortKey) && search.sort !== DEFAULT_LIST_FILTERS.sort) out.sort = search.sort as SortKey
  return out
}

export function filtersFromSearch(search: ListSearch): ListFilters {
  return {
    view: search.view ?? DEFAULT_LIST_FILTERS.view,
    query: search.q ?? '',
    kind: search.kind ?? 'all',
    sourceIds: list(search.sources),
    categoryIds: list(search.cats) as CategoryId[],
    minScore: search.min ?? null,
    maxMinutes: search.max ?? null,
    receivedWithinHours: search.within ?? null,
    sort: search.sort ?? DEFAULT_LIST_FILTERS.sort,
  }
}

export function searchFromFilters(filters: ListFilters): ListSearch {
  return validateListSearch({
    view: filters.view,
    q: filters.query,
    kind: filters.kind,
    sources: filters.sourceIds.join(','),
    cats: filters.categoryIds.join(','),
    min: filters.minScore ?? undefined,
    max: filters.maxMinutes ?? undefined,
    within: filters.receivedWithinHours ?? undefined,
    sort: filters.sort,
  })
}

function matchesQuery(item: ItemView, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return [item.title, item.tldr ?? '', item.sourceName, item.author ?? ''].some((field) => field.toLowerCase().includes(needle))
}

type FilterKey = 'query' | 'kind' | 'sources' | 'categories' | 'score'

const HOUR = 3_600_000

/** The column filters (everything but the view), leaving one out to count that menu's options. */
export function matchesFilters(item: ItemView, filters: ListFilters, except?: FilterKey, now: Date = new Date()): boolean {
  if (except !== 'query' && !matchesQuery(item, filters.query)) return false
  if (except !== 'kind' && filters.kind !== 'all' && item.kind !== filters.kind) return false
  if (except !== 'sources' && filters.sourceIds.length && !filters.sourceIds.includes(item.sourceId)) return false
  if (except !== 'categories' && filters.categoryIds.length && (!item.category || !filters.categoryIds.includes(item.category))) return false
  if (except !== 'score' && filters.minScore !== null && (item.score ?? -1) < filters.minScore) return false
  if (filters.maxMinutes !== null && item.readingMinutes > filters.maxMinutes) return false
  if (filters.receivedWithinHours !== null && now.getTime() - Date.parse(item.publishedAt) > filters.receivedWithinHours * HOUR) return false
  return true
}

export function inView(item: ItemView, view: ListTab, inSession: Set<string>): boolean {
  switch (view) {
    case 'toRead':
      return !item.filtered && item.action === null
    case 'relevant':
      return !item.filtered && item.action === null && isRelevant(item, inSession)
    case 'saved':
      return item.savedAt !== null
    case 'all':
      return !item.filtered
    case 'hidden':
      return item.filtered
  }
}

/** How many items each tab holds with the current filters. */
export function viewCounts(items: ItemView[], filters: ListFilters, inSession: Set<string>, now?: Date): Record<ListTab, number> {
  const counts: Record<ListTab, number> = { toRead: 0, relevant: 0, saved: 0, all: 0, hidden: 0 }
  for (const item of items) {
    if (!matchesFilters(item, filters, undefined, now)) continue
    for (const tab of LIST_TABS) if (inView(item, tab, inSession)) counts[tab] += 1
  }
  return counts
}

/**
 * The items of the view with the filters, sorted. "score" keeps the list's own order:
 * today's session first, then by weighted score.
 */
export function visibleItems(items: ItemView[], filters: ListFilters, inSession: Set<string>, now?: Date): ItemView[] {
  const kept = items.filter((item) => inView(item, filters.view, inSession) && matchesFilters(item, filters, undefined, now))
  if (filters.sort === 'recent') return [...kept].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  if (filters.sort === 'length') return [...kept].sort((a, b) => a.readingMinutes - b.readingMinutes)
  return kept
}

/** Options of a menu with how many items of the view each would show, the other filters applied. */
export function optionCounts<K extends string>(
  items: ItemView[],
  filters: ListFilters,
  inSession: Set<string>,
  except: 'sources' | 'categories',
  keyOf: (item: ItemView) => K | null,
  now?: Date,
): Map<K, number> {
  const counts = new Map<K, number>()
  for (const item of items) {
    if (!inView(item, filters.view, inSession) || !matchesFilters(item, filters, except, now)) continue
    const key = keyOf(item)
    if (key !== null) counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}
