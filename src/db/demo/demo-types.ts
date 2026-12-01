import type { CategoryId, ItemKind, XReply } from '../types.ts'

export interface DemoSummary {
  title: string
  tldr: string
  whyForYou: string
  keyPoints: string[]
}

export interface DemoThread {
  post: string
  conversationSummary: string
  replies: Omit<XReply, 'displayName'>[]
}

export interface DemoItem {
  id: string
  kind: ItemKind
  /** Source name for articles, author handle for X posts. */
  source: string
  category: CategoryId
  readingMinutes: number
  ageHours: number
  breakdown: { relevance: number; novelty: number; signal: number; density: number }
  fr: DemoSummary
  en: DemoSummary
  thread?: { fr: DemoThread; en: DemoThread }
}
