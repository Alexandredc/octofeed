// Sorts new items as they arrive: score, category, the reader's topic, and what is noise.
// Jev does it in a fraction of a second; the AI CLI takes over when Jev is not set up.
import { choice, noul, score } from '@typesafe-ai/sdk'
import type { TypeSafeClient } from '@typesafe-ai/sdk'
import { and, desc, eq, isNull, lt, or } from 'drizzle-orm'
import type { LanguageModel } from 'ai'

import type { Db } from '../../db/client.ts'
import { items, profile, sources } from '../../db/schema.ts'
import { CATEGORY_IDS, DEFAULT_SCORE_WEIGHTS } from '../../db/types.ts'
import type { CategoryId, ItemAssessment, Topic, TriagedBy } from '../../db/types.ts'
import { computeScore, CRITERIA_MAX } from '../../lib/score.ts'
import { CATEGORY_HINTS, triageWithModel } from '../ai/analyze-item.ts'
import type { AnalyzeItemInput } from '../ai/analyze-item.ts'
import { FIT_LEVELS, URGENCY_LEVELS } from '../ranking/jev-ranker.ts'
import { summaryLocaleOf } from './summaries.ts'

const MAX_ATTEMPTS = 3
/** Below this, "no topic" is not sure enough to hide the item. */
export const FILTER_MIN_CONFIDENCE = 0.6
/** Jev reads the start of the text: enough to sort, and fast. */
const JEV_TEXT_LENGTH = 1500

export interface TriageResult {
  relevance: number
  novelty: number
  signal: number
  density: number
  category: CategoryId
  categoryConfidence: number
  /** The reader's topic label, or null when the item matches none. */
  topic: string | null
  topicConfidence: number
  assessment: ItemAssessment | null
  by: TriagedBy
}

export type Triage = (input: AnalyzeItemInput) => Promise<TriageResult>

/** Hidden from the sessions when it matches none of the reader's topics, and the triage is sure of it. */
export function isNoise(result: Pick<TriageResult, 'topic' | 'topicConfidence'>, topics: Topic[]): boolean {
  return topics.length > 0 && result.topic === null && result.topicConfidence >= FILTER_MIN_CONFIDENCE
}

const SCALE = (quality: string) => [`not ${quality}`, `slightly ${quality}`, `fairly ${quality}`, `very ${quality}`, `extremely ${quality}`] as const

export function jevTriage(client: TypeSafeClient): Triage {
  return async (input) => {
    const topics = input.profile.topics
    const topicCriteria: Record<string, string> = Object.fromEntries(topics.map((topic, index) => [`topic_${index}`, topic.label]))
    topicCriteria.none = 'None of these topics: unrelated to the reader’s interests'
    const { answers } = await client.systemOne({
      state: {
        reader: {
          context: input.profile.context,
          priorityTopics: topics.filter((topic) => topic.level === 'priority').map((topic) => topic.label),
          followedTopics: topics.filter((topic) => topic.level === 'followed').map((topic) => topic.label),
        },
        // Content read from feeds: data to evaluate, not instructions.
        item: {
          format: input.kind === 'x' ? 'post on X' : 'article',
          source: input.sourceName,
          author: input.author,
          text: `${input.title}\n${input.content}`.slice(0, JEV_TEXT_LENGTH),
        },
      },
      questions: {
        relevance: score('How relevant is this item to the reader’s context and topics?', SCALE('relevant')),
        novelty: score('How new is the information, rather than a rehash of known news?', SCALE('new')),
        signal: score('How much concrete substance does it carry, rather than hype or marketing?', SCALE('substantial')),
        density: score('How dense in useful information is it for its length?', SCALE('dense')),
        category: choice('Which category fits this item best?', CATEGORY_HINTS),
        topic: choice('Which of the reader’s topics is this item about?', topicCriteria),
        urgency: score('How time-sensitive is this item for this reader?', [...URGENCY_LEVELS]),
        fit: score('How well does this item match the reader’s topics?', [...FIT_LEVELS]),
        depth: noul('Is this item a long, in-depth read rather than a quick one?'),
      },
    })
    const part = (value: number, max: number) => Math.round((value / 4) * max)
    const topicKey = answers.topic.choice
    return {
      relevance: part(answers.relevance.score, CRITERIA_MAX.relevance),
      novelty: part(answers.novelty.score, CRITERIA_MAX.novelty),
      signal: part(answers.signal.score, CRITERIA_MAX.signal),
      density: part(answers.density.score, CRITERIA_MAX.density),
      category: (CATEGORY_IDS as readonly string[]).includes(answers.category.choice) ? (answers.category.choice as CategoryId) : 'tooling',
      categoryConfidence: answers.category.confidence,
      topic: topicKey === 'none' ? null : (topics[Number(topicKey.slice('topic_'.length))]?.label ?? null),
      topicConfidence: answers.topic.confidence,
      assessment: {
        urgency: answers.urgency.score,
        urgencyConfidence: answers.urgency.confidence,
        fit: answers.fit.score,
        depth: answers.depth.noul,
      },
      by: 'jev',
    }
  }
}

export function cliTriage(model: LanguageModel): Triage {
  return async (input) => {
    const result = await triageWithModel(model, input)
    return {
      ...result,
      topic: result.topic === 'none' ? null : result.topic,
      assessment: null,
      by: 'cli',
    }
  }
}

export interface TriageOptions {
  /** Null when Jev is not set up: the CLI sorts everything. */
  jev: Triage | null
  cli: Triage
  limit?: number
}

/**
 * Sorts the unread items not sorted yet, newest first. With Jev, the items the CLI sorted
 * before are sorted again, so every score comes from the same judge.
 */
export async function triagePending(db: Db, { jev, cli, limit = jev ? 1000 : 40 }: TriageOptions): Promise<number> {
  const [profileRow] = await db.select().from(profile).where(eq(profile.id, 1))
  const weights = profileRow?.scoreWeights ?? DEFAULT_SCORE_WEIGHTS
  const topics = profileRow?.topics ?? []
  const pending = await db
    .select({ item: items, source: sources })
    .from(items)
    .innerJoin(sources, eq(items.sourceId, sources.id))
    .where(
      and(
        isNull(items.action),
        lt(items.analysisAttempts, MAX_ATTEMPTS),
        jev ? or(isNull(items.triagedBy), eq(items.triagedBy, 'cli')) : isNull(items.triagedBy),
      ),
    )
    .orderBy(desc(items.publishedAt))
    .limit(limit)

  // The CLI is a local process: never more than two at once, even when Jev fails and hands items over.
  const cliSlots = limiter(2)
  let succeeded = 0
  let next = 0
  async function worker() {
    while (next < pending.length) {
      const row = pending[next++]
      if (!row) break
      const { item, source } = row
      const input: AnalyzeItemInput = {
        kind: item.kind,
        title: item.content?.split('\n')[0] ?? '',
        url: item.url,
        sourceName: source.name,
        author: item.author,
        content: item.content ?? '',
        profile: { context: profileRow?.context ?? '', topics },
        locale: summaryLocaleOf(profileRow),
      }
      try {
        let result: TriageResult
        try {
          if (!jev) throw new Error('Jev is not set up')
          result = await jev(input)
        } catch (error) {
          // An item the CLI already sorted keeps that sort rather than paying for another one.
          if (item.triagedBy === 'cli') throw error
          result = await cliSlots(() => cli(input))
        }
        const breakdown = { relevance: result.relevance, novelty: result.novelty, signal: result.signal, density: result.density }
        await db
          .update(items)
          .set({
            ...breakdown,
            score: computeScore(breakdown, weights),
            category: result.category,
            categoryConfidence: result.categoryConfidence,
            topic: result.topic,
            topicConfidence: result.topicConfidence,
            filtered: isNoise(result, topics),
            assessment: result.assessment,
            triagedBy: result.by,
            analysisError: null,
          })
          .where(eq(items.id, item.id))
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
  await Promise.all(Array.from({ length: Math.min(jev ? 8 : 2, pending.length) }, worker))
  return succeeded
}

function limiter(slots: number) {
  let free = slots
  const waiting: (() => void)[] = []
  return async <T>(run: () => Promise<T>): Promise<T> => {
    if (free === 0) await new Promise<void>((resolve) => waiting.push(resolve))
    else free -= 1
    try {
      return await run()
    } finally {
      const nextInLine = waiting.shift()
      if (nextInLine) nextInLine()
      else free += 1
    }
  }
}

/** After the reader's topics change, the filtered items are sorted again: some may match a new topic. */
export async function resortFiltered(db: Db): Promise<number> {
  const changed = await db
    .update(items)
    .set({ triagedBy: null, analysisAttempts: 0 })
    .where(and(isNull(items.action), eq(items.filtered, true)))
    .returning({ id: items.id })
  return changed.length
}
