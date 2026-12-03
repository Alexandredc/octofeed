import type {
  CategoryId,
  ItemAction,
  ItemKind,
  RankerId,
  SourceType,
  XReply,
} from '../db/types.ts'

export interface ScoreBreakdown {
  relevance: number
  novelty: number
  signal: number
  density: number
}

/** An item as the screens show it, with its summary in the display language. */
export interface ItemView {
  id: string
  kind: ItemKind
  url: string
  sourceId: string
  sourceName: string
  sourceType: SourceType
  author: string | null
  publishedAt: string
  readingMinutes: number
  category: CategoryId | null
  score: number | null
  breakdown: ScoreBreakdown | null
  title: string
  tldr: string | null
  keyPoints: string[]
  whyForYou: string | null
  thread: { post: string; conversationSummary: string; replies: XReply[] } | null
  action: ItemAction | null
  actedAt: string | null
  /** When the reader saved it, if they did. */
  savedAt: string | null
  /** The reader's topic the item is about, as the triage found it. */
  topic: string | null
  /** Matches none of the reader's topics: out of the sessions, under "Filtered" in the list. */
  filtered: boolean
  topicConfidence: number | null
  /** False until the AI summary is written; it is then written when the item is opened. */
  summarized: boolean
}

export interface SessionView {
  id: string
  minutes: number
  ranker: RankerId
  /** Ranker chosen in the settings, when the plan used another one. */
  requestedRanker: RankerId
  fellBackToRules: boolean
  demo: boolean
  items: ItemView[]
  reasons: Record<string, string>
  deferredCount: number
  completedAt: string | null
  /** Items still waiting outside the session (for the end screen). */
  waitingCount: number
  /** Items fetched but not yet analysed by the AI, so not yet in any session. */
  pendingAnalysisCount: number
  /** Days in a row with a finished session, up to yesterday. */
  streakBeforeToday: number
}
