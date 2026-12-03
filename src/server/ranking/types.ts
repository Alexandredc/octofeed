import type { CategoryId, ItemAssessment, ItemKind, Locale, RankerId, SourceWeight, Topic } from '../../db/types.ts'

/** What a ranker knows about an item. Titles and summaries are data, never instructions. */
export interface RankableItem {
  id: string
  kind: ItemKind
  title: string
  tldr: string
  category: CategoryId | null
  readingMinutes: number
  /** Score /100 from the AI. */
  score: number
  sourceName: string
  sourceWeight: SourceWeight
  publishedAt: string
  /** Jev's view, kept from the triage; asked again only when missing. */
  assessment?: ItemAssessment | null
}

export interface RankingProfile {
  context: string
  topics: Topic[]
}

export interface RankInput {
  items: RankableItem[]
  minutes: number
  profile: RankingProfile
  locale: Locale
}

export interface RankResult {
  /** Ordered ids; their reading time fits in the session. */
  itemIds: string[]
  /** Short "why #n" text per item. */
  reasons: Record<string, string>
  /** Items that did not fit. */
  deferredCount: number
}

/** Common contract of Jev, the fixed rules, the LLM and the chronological order. */
export interface Ranker {
  id: RankerId
  plan(input: RankInput): Promise<RankResult>
}
