import { describe, expect, it } from 'vitest'

import type { SourceSummary } from '@/server/settings.server'
import { sortSources, sourcePace } from './source-sort'

const source = (name: string, patch: { score?: number | null; items?: number; weight?: SourceSummary['weight']; status?: SourceSummary['status'] } = {}) =>
  ({
    name,
    weight: patch.weight ?? 'normal',
    status: patch.status ?? 'ok',
    stats: { averageScore: patch.score ?? null, itemsLast30Days: patch.items ?? 0 },
  }) as SourceSummary

describe('sourcePace', () => {
  it('reads the last 30 days per day, per week or per month', () => {
    expect(sourcePace(95)).toEqual({ unit: 'day', n: 3 })
    expect(sourcePace(18)).toEqual({ unit: 'week', n: 4 })
    expect(sourcePace(2)).toEqual({ unit: 'month', n: 2 })
    expect(sourcePace(0)).toEqual({ unit: 'rare' })
  })
})

describe('sortSources', () => {
  const list = [source('Bravo', { score: 62, items: 4 }), source('alpha', { score: null, items: 40 }), source('Charlie', { score: 85, items: 1 })]

  it('sorts by name, score or pace, and keeps unscored sources last', () => {
    expect(sortSources(list, { key: 'name', direction: 'asc' }).map((s) => s.name)).toEqual(['alpha', 'Bravo', 'Charlie'])
    expect(sortSources(list, { key: 'score', direction: 'desc' }).map((s) => s.name)).toEqual(['Charlie', 'Bravo', 'alpha'])
    expect(sortSources(list, { key: 'score', direction: 'asc' }).map((s) => s.name)).toEqual(['Bravo', 'Charlie', 'alpha'])
    expect(sortSources(list, { key: 'pace', direction: 'desc' }).map((s) => s.name)).toEqual(['alpha', 'Bravo', 'Charlie'])
  })

  it('puts failing sources first when sorting by status', () => {
    const states = [source('A'), source('B', { status: 'error' }), source('C', { status: 'off' })]
    expect(sortSources(states, { key: 'status', direction: 'desc' }).map((s) => s.name)).toEqual(['B', 'A', 'C'])
  })
})
