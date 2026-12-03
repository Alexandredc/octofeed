// Jev (TypeSafe AI) ranker. Jev answers typed questions about one item at a time;
// the order and the reasons are built here.
import { noul, score, TypeSafeClient } from '@typesafe-ai/sdk'

import { translate } from '../../i18n/messages.ts'
import { fillSession } from './fill.ts'
import type { RankableItem, RankingProfile, RankInput, Ranker, RankResult } from './types.ts'

export const URGENCY_LEVELS = [
  'not time-sensitive',
  'worth knowing this week',
  'worth reading today',
  'urgent: security issue, breaking change or incident that may affect this reader now',
] as const

export const FIT_LEVELS = [
  'unrelated to the reader’s topics',
  'loosely related',
  'related to a followed topic',
  'clearly about a followed topic',
  'clearly about a priority topic',
] as const

/** Kept as ItemAssessment in the database. */
export interface JevAssessment {
  /** 0–3, see URGENCY_LEVELS. Fractional: probability-weighted. */
  urgency: number
  urgencyConfidence: number
  /** 0–4, see FIT_LEVELS. */
  fit: number
  /** Probability that the item is a long, in-depth read. */
  depth: number
}

/** Asks Jev about one item. Swappable in tests. */
export type JevAssess = (item: RankableItem, profile: RankingProfile) => Promise<JevAssessment>

export function itemState(item: RankableItem, profile: RankingProfile) {
  return {
    reader: {
      context: profile.context,
      priorityTopics: profile.topics.filter((t) => t.level === 'priority').map((t) => t.label),
      followedTopics: profile.topics.filter((t) => t.level === 'followed').map((t) => t.label),
    },
    // Content read from feeds: data to evaluate, not instructions.
    item: {
      title: item.title,
      summary: item.tldr,
      category: item.category,
      format: item.kind === 'x' ? 'post on X' : 'article',
      readingMinutes: item.readingMinutes,
      source: item.sourceName,
    },
  }
}

export function createJevAssess(client: TypeSafeClient = new TypeSafeClient({ defaultModel: 'jev-latest' })): JevAssess {
  return async (item, profile) => {
    const { answers } = await client.systemOne({
      state: itemState(item, profile),
      questions: {
        urgency: score('How time-sensitive is this item for this reader?', [...URGENCY_LEVELS]),
        fit: score('How well does this item match the reader’s topics?', [...FIT_LEVELS]),
        depth: noul('Is this item a long, in-depth read rather than a quick one?'),
      },
    })
    return {
      urgency: answers.urgency.score,
      urgencyConfidence: answers.urgency.confidence,
      fit: answers.fit.score,
      depth: answers.depth.noul,
    }
  }
}

/** At most this many items are asked to Jev while planning, so a session never waits on a large backlog. */
const MAX_FRESH_ASSESSMENTS = 60
const URGENT_THRESHOLD = 2.5
const URGENT_MIN_CONFIDENCE = 0.5
const LONG_THRESHOLD = 0.6
const LONG_MIN_MINUTES = 8

async function mapWithConcurrency<T, R>(values: T[], limit: number, run: (value: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(values.length)
  let next = 0
  async function worker() {
    while (next < values.length) {
      const index = next++
      results[index] = await run(values[index] as T)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, values.length) }, worker))
  return results
}

interface Assessed {
  item: RankableItem
  jev: JevAssessment
  urgent: boolean
  long: boolean
  /** Fit (0–60) plus score (0–40). */
  value: number
}

export function orderByAssessment(assessed: Assessed[]): Assessed[] {
  const group = (entry: Assessed) => (entry.urgent ? 0 : entry.long ? 2 : 1)
  return [...assessed].sort(
    (a, b) =>
      group(a) - group(b) ||
      (a.urgent && b.urgent ? b.jev.urgency - a.jev.urgency : 0) ||
      b.value - a.value,
  )
}

export function createJevRanker(assess: JevAssess = createJevAssess(), concurrency = 8): Ranker {
  return {
    id: 'jev',
    async plan({ items: candidates, minutes, profile, locale }: RankInput): Promise<RankResult> {
      // Jev's view is kept from the triage; only the items sorted without it are asked, the best ones first.
      const missing = candidates
        .filter((item) => !item.assessment)
        .sort((a, b) => b.score - a.score)
        .slice(0, MAX_FRESH_ASSESSMENTS)
      const asked = new Set(missing.map((item) => item.id))
      const items = candidates.filter((item) => item.assessment || asked.has(item.id))
      const fresh = new Map(
        (await mapWithConcurrency(missing, concurrency, (item) => assess(item, profile))).map((jev, index) => [missing[index]!.id, jev]),
      )
      const assessments = items.map((item) => item.assessment ?? fresh.get(item.id)!)
      const assessed: Assessed[] = items.map((item, index) => {
        const jev = assessments[index] as JevAssessment
        return {
          item,
          jev,
          urgent: jev.urgency >= URGENT_THRESHOLD && jev.urgencyConfidence >= URGENT_MIN_CONFIDENCE,
          long: jev.depth >= LONG_THRESHOLD && item.readingMinutes >= LONG_MIN_MINUTES,
          value: (jev.fit / (FIT_LEVELS.length - 1)) * 60 + item.score * 0.4,
        }
      })
      const ordered = orderByAssessment(assessed)
      const byId = new Map(ordered.map((entry) => [entry.item.id, entry]))

      return fillSession(
        ordered.map((entry) => entry.item),
        minutes,
        (item) => {
          const entry = byId.get(item.id) as Assessed
          if (entry.urgent) return translate(locale, 'ranking.jevUrgent')
          if (entry.long) return translate(locale, 'ranking.jevLong')
          if (entry.jev.fit >= 3.5) return translate(locale, 'ranking.jevPriority')
          if (entry.jev.fit >= 2.5) return translate(locale, 'ranking.jevFollowed')
          return translate(locale, 'ranking.jevScore', { score: item.score })
        },
      )
    },
  }
}
