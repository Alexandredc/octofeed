import type { SourceSummary } from '@/server/settings.server'

export type Pace = { unit: 'day' | 'week' | 'month'; n: number } | { unit: 'rare' }

/** How often a source publishes, read off its last 30 days: "~3 / day", "4 / week", "2 / month" or rarer. */
export function sourcePace(itemsLast30Days: number): Pace {
  const perDay = itemsLast30Days / 30
  if (perDay >= 1) return { unit: 'day', n: Math.round(perDay) }
  const perWeek = (itemsLast30Days * 7) / 30
  if (perWeek >= 1) return { unit: 'week', n: Math.round(perWeek) }
  if (itemsLast30Days >= 1) return { unit: 'month', n: itemsLast30Days }
  return { unit: 'rare' }
}

export type SortKey = 'name' | 'weight' | 'score' | 'pace' | 'status'
export interface Sort {
  key: SortKey
  direction: 'asc' | 'desc'
}

/** The direction a column starts in: names A to Z, everything else from the most to the least. */
export const FIRST_DIRECTION: Record<SortKey, Sort['direction']> = { name: 'asc', weight: 'desc', score: 'desc', pace: 'desc', status: 'desc' }

const WEIGHT_RANK = { reduce: 0, normal: 1, boost: 2 } as const
const STATUS_RANK = { off: 0, ok: 1, slow: 2, error: 3 } as const

function value(source: SourceSummary, key: SortKey): number | string | null {
  switch (key) {
    case 'name':
      return source.name.toLocaleLowerCase()
    case 'weight':
      return WEIGHT_RANK[source.weight]
    case 'score':
      return source.stats.averageScore
    case 'pace':
      return source.stats.itemsLast30Days
    case 'status':
      return STATUS_RANK[source.status]
  }
}

/** Sorts a copy; sources without a value (no score yet) stay last either way, ties go by name. */
export function sortSources(list: SourceSummary[], sort: Sort): SourceSummary[] {
  const sign = sort.direction === 'asc' ? 1 : -1
  return [...list].sort((a, b) => {
    const left = value(a, sort.key)
    const right = value(b, sort.key)
    if (left === null || right === null) {
      if (left !== right) return left === null ? 1 : -1
    } else if (left !== right) {
      return (typeof left === 'string' ? left.localeCompare(String(right)) : left - Number(right)) * sign
    }
    return a.name.localeCompare(b.name)
  })
}
