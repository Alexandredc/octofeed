import { describe, expect, it, vi } from 'vitest'

import { fillSession, weightedScore } from './fill.ts'
import { createApiRanker } from './api-ranker.ts'
import { createJevRanker } from './jev-ranker.ts'
import type { JevAssessment } from './jev-ranker.ts'
import { recentRanker } from './recent-ranker.ts'
import { rulesRanker } from './rules-ranker.ts'
import type { RankableItem, RankInput, Ranker } from './types.ts'
import { planWithFallback } from './with-fallback.ts'

function item(id: string, overrides: Partial<RankableItem> = {}): RankableItem {
  return {
    id,
    kind: 'article',
    title: `Title ${id}`,
    tldr: `Summary ${id}`,
    category: 'ia',
    readingMinutes: 5,
    score: 50,
    sourceName: 'Source',
    sourceWeight: 'normal',
    publishedAt: '2026-12-01T06:00:00.000Z',
    ...overrides,
  }
}

function input(items: RankableItem[], minutes = 30): RankInput {
  return { items, minutes, locale: 'fr', profile: { context: '', topics: [] } }
}

describe('weightedScore', () => {
  it('adds or removes 10 points for boosted or reduced sources, within 0–100', () => {
    expect(weightedScore(item('a', { score: 95, sourceWeight: 'boost' }))).toBe(100)
    expect(weightedScore(item('a', { score: 60, sourceWeight: 'reduce' }))).toBe(50)
    expect(weightedScore(item('a', { score: 5, sourceWeight: 'reduce' }))).toBe(0)
  })
})

describe('fillSession', () => {
  it('keeps items while they fit and lets shorter ones pass a long one', () => {
    const result = fillSession(
      [item('a', { readingMinutes: 10 }), item('b', { readingMinutes: 25 }), item('c', { readingMinutes: 5 })],
      15,
      (_, position) => `#${position}`,
    )
    expect(result.itemIds).toEqual(['a', 'c'])
    expect(result.deferredCount).toBe(1)
    expect(result.reasons).toEqual({ a: '#1', c: '#2' })
  })
})

describe('rulesRanker', () => {
  it('orders by weighted score and fills the session', async () => {
    const result = await rulesRanker.plan(
      input(
        [
          item('low', { score: 40 }),
          item('high', { score: 90 }),
          item('boosted', { score: 85, sourceWeight: 'boost' }),
          item('long', { score: 80, readingMinutes: 30 }),
        ],
        15,
      ),
    )
    expect(result.itemIds).toEqual(['boosted', 'high', 'low'])
    expect(result.deferredCount).toBe(1)
    expect(result.reasons.boosted).toBe('Score 95/100, source mise en avant')
  })
})

describe('recentRanker', () => {
  it('orders by publication date, newest first', async () => {
    const result = await recentRanker.plan(
      input([
        item('old', { publishedAt: '2026-11-30T06:00:00.000Z', score: 99 }),
        item('new', { publishedAt: '2026-12-01T06:00:00.000Z', score: 10 }),
      ]),
    )
    expect(result.itemIds).toEqual(['new', 'old'])
  })
})

describe('jev ranker', () => {
  const neutral: JevAssessment = { urgency: 0.5, urgencyConfidence: 0.9, fit: 2, depth: 0.1 }

  it('puts urgent items first, long reads last, and the rest by fit and score', async () => {
    const assessments: Record<string, JevAssessment> = {
      plain: { ...neutral, fit: 2 },
      priority: { ...neutral, fit: 4 },
      urgent: { ...neutral, urgency: 3, fit: 1 },
      long: { ...neutral, fit: 4, depth: 0.9 },
    }
    const ranker = createJevRanker(async (candidate) => assessments[candidate.id] ?? neutral)
    const result = await ranker.plan(
      input([
        item('plain', { score: 70 }),
        item('long', { readingMinutes: 12, score: 90 }),
        item('priority', { score: 60 }),
        item('urgent', { score: 40, readingMinutes: 2 }),
      ]),
    )

    expect(result.itemIds).toEqual(['urgent', 'priority', 'plain', 'long'])
    expect(result.reasons).toMatchObject({
      urgent: 'Urgent : à traiter aujourd’hui',
      priority: 'Colle à tes sujets prioritaires',
      long: 'Format long, gardé pour la fin',
    })
  })

  it('does not treat a low-confidence urgency as urgent', async () => {
    const ranker = createJevRanker(async (candidate) =>
      candidate.id === 'maybe' ? { ...neutral, urgency: 3, urgencyConfidence: 0.2, fit: 0 } : { ...neutral, fit: 3 },
    )
    const result = await ranker.plan(input([item('maybe'), item('fit')]))
    expect(result.itemIds).toEqual(['fit', 'maybe'])
  })

  it('reuses the view kept from the triage and asks Jev only for the rest, best scores first', async () => {
    const assess = vi.fn(async (_candidate: RankableItem) => ({ ...neutral, fit: 4 }))
    const ranker = createJevRanker(assess)
    const kept = item('kept', { assessment: { ...neutral, urgency: 3 }, readingMinutes: 1 })
    const fresh = Array.from({ length: 70 }, (_, index) => item(`fresh-${index}`, { score: index, readingMinutes: 1 }))
    const result = await ranker.plan(input([kept, ...fresh], 60))

    expect(assess).toHaveBeenCalledTimes(60)
    expect(assess.mock.calls.map(([candidate]) => candidate.id)).not.toContain('kept')
    expect(assess.mock.calls.map(([candidate]) => candidate.id)).not.toContain('fresh-9')
    expect(result.itemIds[0]).toBe('kept')
    expect(result.itemIds).not.toContain('fresh-0')
  })
})

describe('planWithFallback', () => {
  const failing: Ranker = {
    id: 'jev',
    plan: vi.fn(async () => {
      throw new Error('Jev is down')
    }),
  }

  it('falls back to the fixed rules when the ranker fails', async () => {
    const result = await planWithFallback(failing, input([item('a')]), { fallbackToRules: true })
    expect(result).toMatchObject({ ranker: 'rules', fellBackToRules: true, itemIds: ['a'] })
  })

  it('falls back when the ranker is too slow', async () => {
    const slow: Ranker = { id: 'llm', plan: () => new Promise(() => {}) }
    const result = await planWithFallback(slow, input([item('a')]), { fallbackToRules: true, timeoutMs: 10 })
    expect(result.fellBackToRules).toBe(true)
  })

  it('rethrows when the fallback is disabled', async () => {
    await expect(planWithFallback(failing, input([item('a')]), { fallbackToRules: false })).rejects.toThrow('Jev is down')
  })

  it('reports the ranker that produced the plan', async () => {
    const result = await planWithFallback(recentRanker, input([item('a')]), { fallbackToRules: true })
    expect(result).toMatchObject({ ranker: 'recent', fellBackToRules: false })
  })
})

describe('API rankers', () => {
  it('fails without a key, so the session falls back to the fixed rules', async () => {
    const ranker = createApiRanker('openai', 'gpt-5.5', async () => null)
    await expect(ranker.plan(input([item('a')]))).rejects.toThrow('No API key for openai')
    const planned = await planWithFallback(ranker, input([item('a')]), { fallbackToRules: true })
    expect(planned).toMatchObject({ ranker: 'rules', fellBackToRules: true, itemIds: ['a'] })
  })

  it('builds the chosen model with the saved key', async () => {
    const modelFor = vi.fn(() => {
      throw new Error('stop here')
    })
    const ranker = createApiRanker('mistral', 'mistral-medium-latest', async () => 'key-123', modelFor)
    await expect(ranker.plan(input([item('a')]))).rejects.toThrow('stop here')
    expect(modelFor).toHaveBeenCalledWith('mistral', 'key-123', 'mistral-medium-latest')
    expect(ranker.id).toBe('mistral')
  })
})
