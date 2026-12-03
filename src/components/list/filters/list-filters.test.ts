import { describe, expect, it } from 'vitest'

import type { ItemView } from '@/lib/item-view'
import { clearFilters, countActiveFilters, DEFAULT_LIST_FILTERS, filtersFromSearch, matchesFilters, optionCounts, searchFromFilters, validateListSearch, viewCounts, visibleItems } from './list-filters'

function item(id: string, overrides: Partial<ItemView> = {}): ItemView {
  return {
    id,
    kind: 'article',
    url: `https://example.com/${id}`,
    sourceId: 's',
    sourceName: 'Example',
    sourceType: 'rss',
    author: null,
    publishedAt: '2026-12-03T06:00:00.000Z',
    readingMinutes: 4,
    category: 'secu',
    score: 82,
    breakdown: null,
    title: `Title ${id}`,
    tldr: null,
    keyPoints: [],
    whyForYou: null,
    thread: null,
    action: null,
    actedAt: null,
    savedAt: null,
    topic: null,
    filtered: false,
    topicConfidence: null,
    summarized: true,
    ...overrides,
  }
}

const none = new Set<string>()

describe('list filters', () => {
  it('searches title, source and author, and filters by type, source, category and score', () => {
    const post = item('b', { kind: 'x', author: '@secu_daily', title: 'npm alert', sourceId: 'x1', category: 'ia', score: 40 })
    const article = item('a', { title: 'Postgres 18' })
    expect(matchesFilters(article, { ...DEFAULT_LIST_FILTERS, query: 'postgres' })).toBe(true)
    expect(matchesFilters(post, { ...DEFAULT_LIST_FILTERS, query: 'SECU_daily' })).toBe(true)
    expect(matchesFilters(article, { ...DEFAULT_LIST_FILTERS, kind: 'x' })).toBe(false)
    expect(matchesFilters(post, { ...DEFAULT_LIST_FILTERS, sourceIds: ['s'] })).toBe(false)
    expect(matchesFilters(post, { ...DEFAULT_LIST_FILTERS, categoryIds: ['ia', 'data'] })).toBe(true)
    expect(matchesFilters(post, { ...DEFAULT_LIST_FILTERS, minScore: 50 })).toBe(false)
  })

  it('counts each view with the filters, and keeps hidden items apart', () => {
    const items = [
      item('unread'),
      item('read', { action: 'saved' }),
      item('low', { score: 20 }),
      item('picked', { score: 10 }),
      item('noise', { filtered: true }),
      item('x', { kind: 'x' }),
    ]
    expect(viewCounts(items, DEFAULT_LIST_FILTERS, new Set(['picked']))).toEqual({ toRead: 4, relevant: 3, saved: 0, all: 5, hidden: 1 })
    expect(viewCounts(items, { ...DEFAULT_LIST_FILTERS, kind: 'x' }, none)).toEqual({ toRead: 1, relevant: 1, saved: 0, all: 1, hidden: 0 })
  })

  it('sorts by the list order, most recent or shortest first', () => {
    const items = [
      item('a', { publishedAt: '2026-12-01T00:00:00Z', readingMinutes: 9 }),
      item('b', { publishedAt: '2026-12-03T00:00:00Z', readingMinutes: 2 }),
      item('c', { publishedAt: '2026-12-02T00:00:00Z', readingMinutes: 5 }),
    ]
    const ids = (sort: 'score' | 'recent' | 'length') => visibleItems(items, { ...DEFAULT_LIST_FILTERS, sort }, none).map((entry) => entry.id)
    expect(ids('score')).toEqual(['a', 'b', 'c'])
    expect(ids('recent')).toEqual(['b', 'c', 'a'])
    expect(ids('length')).toEqual(['b', 'c', 'a'])
  })

  it('counts a menu’s options without its own selection', () => {
    const items = [item('a', { sourceId: 'hn' }), item('b', { sourceId: 'lwn' }), item('c', { sourceId: 'hn', kind: 'x' })]
    const counts = optionCounts(items, { ...DEFAULT_LIST_FILTERS, sourceIds: ['lwn'], kind: 'article' }, none, 'sources', (entry) => entry.sourceId)
    expect(Object.fromEntries(counts)).toEqual({ hn: 1, lwn: 1 })
  })

  it('filters by maximum length and by how recently the item came in', () => {
    const now = new Date('2026-12-03T12:00:00.000Z')
    const fresh = item('fresh', { publishedAt: '2026-12-03T06:00:00.000Z', readingMinutes: 3 })
    const old = item('old', { publishedAt: '2026-11-30T06:00:00.000Z', readingMinutes: 12 })
    expect(matchesFilters(fresh, { ...DEFAULT_LIST_FILTERS, maxMinutes: 5 }, undefined, now)).toBe(true)
    expect(matchesFilters(old, { ...DEFAULT_LIST_FILTERS, maxMinutes: 10 }, undefined, now)).toBe(false)
    expect(visibleItems([fresh, old], { ...DEFAULT_LIST_FILTERS, receivedWithinHours: 24 }, none, now).map((entry) => entry.id)).toEqual(['fresh'])
    expect(visibleItems([fresh, old], DEFAULT_LIST_FILTERS, none, now)).toHaveLength(2)
    expect(visibleItems([fresh, old], { ...DEFAULT_LIST_FILTERS, receivedWithinHours: 72 }, none, now).map((entry) => entry.id)).toEqual(['fresh'])
  })

  it('counts the active filters, and clears them keeping the view and the sort', () => {
    const filters = { ...DEFAULT_LIST_FILTERS, view: 'all' as const, sort: 'recent' as const, query: 'gke', kind: 'x' as const, maxMinutes: 5 }
    expect(countActiveFilters(DEFAULT_LIST_FILTERS)).toBe(0)
    expect(countActiveFilters(filters)).toBe(3)
    expect(clearFilters(filters)).toEqual({ ...DEFAULT_LIST_FILTERS, view: 'all', sort: 'recent' })
  })

  it('reads and writes the URL, keeping only what differs from the defaults', () => {
    const filters = { ...DEFAULT_LIST_FILTERS, view: 'hidden' as const, query: 'gke', sourceIds: ['hn', 'lwn'], categoryIds: ['cloud' as const], minScore: 60, maxMinutes: 10, receivedWithinHours: 72, sort: 'recent' as const }
    const search = searchFromFilters(filters)
    expect(search).toEqual({ view: 'hidden', q: 'gke', sources: 'hn,lwn', cats: 'cloud', min: 60, max: 10, within: 72, sort: 'recent' })
    expect(filtersFromSearch(search)).toEqual(filters)
    expect(searchFromFilters(DEFAULT_LIST_FILTERS)).toEqual({})
    expect(validateListSearch({ view: 'nope', cats: 'cloud,football', min: '55', max: '7', within: '48', sort: 'random' })).toEqual({ cats: 'cloud' })
  })
})
