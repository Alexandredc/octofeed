// AI pass over new items: summary, category and score.
import { and, asc, desc, eq, isNull, lt } from 'drizzle-orm'
import type { LanguageModel } from 'ai'

import type { Db } from '../../db/client.ts'
import { itemSummaries, items, profile, sources } from '../../db/schema.ts'
import type { ProfileRow } from '../../db/schema.ts'
import { DEFAULT_SCORE_WEIGHTS } from '../../db/types.ts'
import type { Locale } from '../../db/types.ts'
import { computeScore } from '../../lib/score.ts'
import { analyzeItem } from '../ai/analyze-item.ts'
import type { AnalyzeItemInput, ItemAnalysis } from '../ai/analyze-item.ts'

const MAX_ATTEMPTS = 3

export type Analyze = (input: AnalyzeItemInput) => Promise<ItemAnalysis>

export function analyzerFor(model: LanguageModel): Analyze {
  return (input) => analyzeItem(model, input)
}

export function summaryLocaleOf(profileRow: ProfileRow | undefined): Locale {
  const setting = profileRow?.summaryLocale ?? 'same'
  return setting === 'fr' || setting === 'en' ? setting : (profileRow?.uiLocale ?? 'fr')
}

export interface AnalyzeOptions {
  analyze: Analyze
  limit?: number
  concurrency?: number
}

/** Analyses items that have no score yet, newest first. Returns how many succeeded. */
export async function analyzePending(db: Db, { analyze, limit = 25, concurrency = 2 }: AnalyzeOptions): Promise<number> {
  const [profileRow] = await db.select().from(profile).where(eq(profile.id, 1))
  const locale = summaryLocaleOf(profileRow)
  const weights = profileRow?.scoreWeights ?? DEFAULT_SCORE_WEIGHTS

  const pending = await db
    .select({ item: items, source: sources })
    .from(items)
    .innerJoin(sources, eq(items.sourceId, sources.id))
    .where(and(isNull(items.score), isNull(items.action), lt(items.analysisAttempts, MAX_ATTEMPTS)))
    .orderBy(asc(items.analysisAttempts), desc(items.publishedAt))
    .limit(limit)

  let succeeded = 0
  let next = 0
  async function worker() {
    while (next < pending.length) {
      const row = pending[next++]
      if (!row) break
      const { item, source } = row
      try {
        const analysis = await analyze({
          kind: item.kind,
          title: item.content?.split('\n')[0] ?? '',
          url: item.url,
          sourceName: source.name,
          author: item.author,
          content: item.content ?? '',
          profile: { context: profileRow?.context ?? '', topics: profileRow?.topics ?? [] },
          locale,
        })
        const breakdown = {
          relevance: analysis.relevance,
          novelty: analysis.novelty,
          signal: analysis.signal,
          density: analysis.density,
        }
        await db
          .update(items)
          .set({
            ...breakdown,
            score: computeScore(breakdown, weights),
            category: analysis.category,
            categoryConfidence: analysis.categoryConfidence,
            analysisError: null,
          })
          .where(eq(items.id, item.id))
        await db
          .insert(itemSummaries)
          .values({
            itemId: item.id,
            locale,
            title: analysis.title,
            tldr: analysis.tldr,
            keyPoints: analysis.keyPoints,
            whyForYou: analysis.whyForYou,
          })
          .onConflictDoUpdate({
            target: [itemSummaries.itemId, itemSummaries.locale],
            set: {
              title: analysis.title,
              tldr: analysis.tldr,
              keyPoints: analysis.keyPoints,
              whyForYou: analysis.whyForYou,
            },
          })
        succeeded += 1
      } catch (error) {
        await db
          .update(items)
          .set({
            analysisAttempts: item.analysisAttempts + 1,
            analysisError: error instanceof Error ? error.message.slice(0, 500) : String(error),
          })
          .where(eq(items.id, item.id))
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, worker))
  return succeeded
}
