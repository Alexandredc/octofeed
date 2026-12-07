// Domain value types shared by the schema and the app.

export type Locale = 'fr' | 'en'
export type SummaryLocale = Locale | 'same' | 'original'
export type SourceType = 'rss' | 'x' | 'newsletter'
export type ItemKind = 'article' | 'x'
export type CategoryId = 'ia' | 'cloud' | 'data' | 'secu' | 'tooling' | 'front' | 'orga'
/** Rankers that call a model through its API, with a key saved in the settings. */
export type ApiRankerProvider = 'anthropic' | 'openai' | 'google' | 'mistral'
export type RankerId = 'jev' | 'rules' | 'llm' | 'recent' | ApiRankerProvider
/** Services whose API key can be saved from the settings. */
export type ApiKeyProvider = 'jev' | 'gateway' | ApiRankerProvider
export type TriagedBy = 'jev' | 'cli'

/** Jev's answers about an item, reused by the ranking. */
export interface ItemAssessment {
  /** 0–3: not time-sensitive … urgent. */
  urgency: number
  urgencyConfidence: number
  /** 0–4: unrelated … clearly about a priority topic. */
  fit: number
  /** Probability of a long, in-depth read. */
  depth: number
}

/** Speech APIs that can hold backup keys for the matinal. */
export type VoiceKeyProvider = 'openai' | 'google' | 'azure'
export type SyncStatus = 'ok' | 'slow' | 'error' | 'off'
/** boost = up to +10 points, reduce = up to -10 points. */
export type SourceWeight = 'boost' | 'normal' | 'reduce'
export type SuggestionStatus = 'pending' | 'adopted' | 'dismissed'
export type ItemAction = 'summary_enough' | 'read_full' | 'saved' | 'skipped'
export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'
/** The local AI CLIs, or Vercel AI Gateway (an API key, works when hosted). */
export type AiProvider = 'claude-code' | 'codex' | 'gateway'
/** Who reads the audio matinal: the Mac's own voices, or a speech API with a saved key. */
export type MatinalVoice = 'system' | 'openai' | 'google' | 'azure'
export type MatinalStatus = 'generating' | 'ready' | 'error'

export interface ProfileMatinal {
  /** Prepared on its own at the brief time, on the chosen days. */
  auto: boolean
  voice: MatinalVoice
  /** Who speaks on each speech API; the Mac's voice picks its own. */
  cast?: Partial<Record<Exclude<MatinalVoice, 'system'>, MatinalCast>>
}

export interface MatinalCast {
  /** Voice id of the host: intro, outro and the handovers. */
  host: string
  /** One columnist per topic, each with its own voice. */
  perTopic: boolean
  topics: Partial<Record<CategoryId, string>>
}

export interface MatinalChapter {
  /** The item it covers; null for the intro and the outro. */
  itemId: string | null
  title: string
  url: string | null
  /** Where the item comes from; missing on matinals made before it was recorded. */
  sourceName?: string | null
  /** The columnist who covers it, when the matinal has one per topic. */
  speaker?: string | null
  text: string
  /** Audio file name inside the matinal's folder. */
  file: string
  mimeType: string
  /** Estimated from the word count; the player shows the real one once loaded. */
  seconds: number
}

export const CATEGORY_IDS: readonly CategoryId[] = [
  'ia',
  'cloud',
  'data',
  'secu',
  'tooling',
  'front',
  'orga',
]

export interface SyncError {
  code: string
  message: string
  since: string
}

export interface XReply {
  handle: string
  displayName: string
  text: string
  role: 'author' | 'reply'
}

export interface Topic {
  label: string
  level: 'followed' | 'priority'
}

export interface ProfileAi {
  provider: AiProvider
  /** Model for the summary and score of each item. */
  fastModel: string
  /** Model for the daily brief. */
  briefModel: string
}

export interface ProfileX {
  mode: 'rsshub' | 'api' | 'none'
  rsshubUrl?: string
  lists: string[]
}

export interface ScoreWeights {
  relevance: number
  novelty: number
  signal: number
  density: number
}

export const DEFAULT_SCORE_WEIGHTS: ScoreWeights = { relevance: 40, novelty: 25, signal: 20, density: 15 }
