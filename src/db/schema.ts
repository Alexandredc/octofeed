// Octofeed database schema (SQLite through libSQL).
// Imports use relative .ts paths so
// the CLI scripts in scripts/ can load this file with plain Node.
import { sql } from 'drizzle-orm'
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'

import type {
  ApiKeyProvider,
  ItemAssessment,
  TriagedBy,
  VoiceKeyProvider,
  ApiRankerProvider,
  CategoryId,
  ItemAction,
  ItemKind,
  MatinalChapter,
  MatinalStatus,
  MatinalVoice,
  ProfileMatinal,
  Locale,
  ProfileAi,
  ProfileX,
  RankerId,
  ScoreWeights,
  SourceType,
  SourceWeight,
  SuggestionStatus,
  SummaryLocale,
  SyncError,
  SyncStatus,
  Topic,
  Weekday,
  XReply,
} from './types.ts'

const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`

export const sources = sqliteTable('sources', {
  id: text('id').primaryKey(),
  type: text('type').$type<SourceType>().notNull(),
  name: text('name').notNull(),
  /** Feed URL, X list/account (RSSHub route) or newsletter address. */
  url: text('url').notNull(),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  syncEveryMinutes: integer('sync_every_minutes').notNull().default(60),
  weight: text('weight').$type<SourceWeight>().notNull().default('normal'),
  status: text('status').$type<SyncStatus>().notNull().default('ok'),
  lastSyncAt: text('last_sync_at'),
  lastError: text('last_error', { mode: 'json' }).$type<SyncError>(),
  includeKeywords: text('include_keywords', { mode: 'json' })
    .$type<string[]>()
    .notNull()
    .default(sql`'[]'`),
  excludeKeywords: text('exclude_keywords', { mode: 'json' })
    .$type<string[]>()
    .notNull()
    .default(sql`'[]'`),
  fetchFullText: integer('fetch_full_text', { mode: 'boolean' }).notNull().default(false),
  alwaysInBrief: integer('always_in_brief', { mode: 'boolean' }).notNull().default(false),
  ignoreRepostsAndReplies: integer('ignore_reposts_and_replies', { mode: 'boolean' })
    .notNull()
    .default(false),
  /** When set, overrides the category the AI infers for each item. */
  forcedCategory: text('forced_category').$type<CategoryId>(),
  /** Set while the source is on trial (adopted from a suggestion); null once kept. */
  trialStartedAt: text('trial_started_at'),
  createdAt: text('created_at').notNull().default(now),
})

/** API keys typed in the settings, encrypted with the local secret key; never sent to the browser. */
export const apiKeys = sqliteTable('api_keys', {
  provider: text('provider').$type<ApiKeyProvider>().primaryKey(),
  /** AES-256-GCM: base64 of iv + auth tag + ciphertext. */
  secret: text('secret').notNull(),
  /** Last four characters, to recognise the key in the settings. */
  hint: text('hint').notNull(),
  /** A name the user gives the key, to tell several apart. */
  label: text('label'),
  updatedAt: text('updated_at').notNull().default(now),
})

/** More keys for a speech API, tried in order once the main key has used up its quota. */
export const backupApiKeys = sqliteTable(
  'backup_api_keys',
  {
    id: text('id').primaryKey(),
    provider: text('provider').$type<VoiceKeyProvider>().notNull(),
    label: text('label').notNull(),
    /** AES-256-GCM, as in api_keys. */
    secret: text('secret').notNull(),
    hint: text('hint').notNull(),
    createdAt: text('created_at').notNull().default(now),
  },
  (table) => [index('backup_api_keys_provider_idx').on(table.provider)],
)

/** Sources the AI proposed, each checked to be a live feed; dismissed ones are never proposed again. */
export const sourceSuggestions = sqliteTable(
  'source_suggestions',
  {
    id: text('id').primaryKey(),
    /** Feed URL, checked before the suggestion is stored. */
    url: text('url').notNull(),
    siteUrl: text('site_url').notNull(),
    name: text('name').notNull(),
    /** Why it fits the reader, in their language. */
    reason: text('reason').notNull(),
    status: text('status').$type<SuggestionStatus>().notNull().default('pending'),
    createdAt: text('created_at').notNull().default(now),
    decidedAt: text('decided_at'),
  },
  (table) => [uniqueIndex('source_suggestions_url_idx').on(table.url)],
)

export const items = sqliteTable(
  'items',
  {
    id: text('id').primaryKey(),
    sourceId: text('source_id')
      .notNull()
      .references(() => sources.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<ItemKind>().notNull(),
    /** Identifier in the source (feed guid, post id): used to skip duplicates. */
    externalId: text('external_id').notNull(),
    url: text('url').notNull(),
    author: text('author'),
    publishedAt: text('published_at').notNull(),
    fetchedAt: text('fetched_at').notNull().default(now),
    readingMinutes: integer('reading_minutes').notNull(),
    /** Raw text kept for the AI; never rendered as HTML. */
    content: text('content'),
    category: text('category').$type<CategoryId>(),
    categoryConfidence: real('category_confidence'),
    /** Score /100 = relevance + novelty + signal + density. Null until the AI has scored it. */
    score: integer('score'),
    relevance: integer('relevance'),
    novelty: integer('novelty'),
    signal: integer('signal'),
    density: integer('density'),
    action: text('action').$type<ItemAction>(),
    actedAt: text('acted_at'),
    /** Kept by the reader, apart from whether it was read: shown under « Sauvegardés », never removed by the retention. */
    savedAt: text('saved_at'),
    /** Failed AI analyses; the item is skipped after a few attempts. */
    analysisAttempts: integer('analysis_attempts').notNull().default(0),
    analysisError: text('analysis_error'),
    /** Who scored and sorted the item: Jev, or the AI CLI when Jev is not set up. */
    triagedBy: text('triaged_by').$type<TriagedBy>(),
    /** The reader's topic the item is about, or null when it matches none. */
    topic: text('topic'),
    /** Off every topic of the reader: kept out of the sessions, shown under "Filtered" in the list. */
    filtered: integer('filtered', { mode: 'boolean' }).notNull().default(false),
    /** How sure the triage is of the topic (or of the lack of one). */
    topicConfidence: real('topic_confidence'),
    /** Jev's view for the ranking, kept so a session never asks again. */
    assessment: text('assessment', { mode: 'json' }).$type<ItemAssessment>(),
    /** Failed summaries; the item is then summarised only when opened. */
    summaryAttempts: integer('summary_attempts').notNull().default(0),
  },
  (table) => [
    uniqueIndex('items_source_external_idx').on(table.sourceId, table.externalId),
    index('items_published_idx').on(table.publishedAt),
  ],
)

/** AI summary of an item, one row per language. */
export const itemSummaries = sqliteTable(
  'item_summaries',
  {
    itemId: text('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    locale: text('locale').$type<Locale>().notNull(),
    title: text('title').notNull(),
    tldr: text('tldr').notNull(),
    keyPoints: text('key_points', { mode: 'json' }).$type<string[]>().notNull(),
    whyForYou: text('why_for_you').notNull(),
    createdAt: text('created_at').notNull().default(now),
  },
  (table) => [primaryKey({ columns: [table.itemId, table.locale] })],
)

/** X conversation attached to an item, one row per language. */
export const itemThreads = sqliteTable(
  'item_threads',
  {
    itemId: text('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    locale: text('locale').$type<Locale>().notNull(),
    post: text('post').notNull(),
    conversationSummary: text('conversation_summary').notNull(),
    replies: text('replies', { mode: 'json' }).$type<XReply[]>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.itemId, table.locale] })],
)

/** Single-row table (id = 1): the user's profile and preferences. */
export const profile = sqliteTable('profile', {
  id: integer('id').primaryKey(),
  displayName: text('display_name').notNull().default(''),
  context: text('context').notNull().default(''),
  topics: text('topics', { mode: 'json' }).$type<Topic[]>().notNull().default(sql`'[]'`),
  defaultMinutes: integer('default_minutes').$type<15 | 30 | 60>().notNull().default(30),
  briefTime: text('brief_time').notNull().default('07:00'),
  days: text('days', { mode: 'json' })
    .$type<Weekday[]>()
    .notNull()
    .default(sql`'["mon","tue","wed","thu","fri"]'`),
  uiLocale: text('ui_locale').$type<Locale>().notNull().default('fr'),
  summaryLocale: text('summary_locale').$type<SummaryLocale>().notNull().default('same'),
  ranker: text('ranker').$type<RankerId>().notNull().default('rules'),
  rankerFallbackToRules: integer('ranker_fallback_to_rules', { mode: 'boolean' })
    .notNull()
    .default(true),
  ai: text('ai', { mode: 'json' }).$type<ProfileAi>().notNull(),
  x: text('x', { mode: 'json' }).$type<ProfileX>().notNull(),
  /** Maximum points of each score criterion (relevance, novelty, signal, density). */
  scoreWeights: text('score_weights', { mode: 'json' })
    .$type<ScoreWeights>()
    .notNull()
    .default(sql`'{"relevance":40,"novelty":25,"signal":20,"density":15}'`),
  /** Items older than this are deleted, unless kept for later. */
  retentionDays: integer('retention_days').notNull().default(90),
  /** Unread filtered items are marked read after this many days; 0 keeps them. */
  filteredExpiryDays: integer('filtered_expiry_days').notNull().default(3),
  onboardedAt: text('onboarded_at'),
  /** Model chosen for each API ranker; the provider's default when missing. */
  rankerModels: text('ranker_models', { mode: 'json' })
    .$type<Partial<Record<ApiRankerProvider, string>>>()
    .notNull()
    .default(sql`'{}'`),
  /** Last time the AI looked for new sources, for the weekly automatic pass. */
  lastSuggestionsAt: text('last_suggestions_at'),
  matinal: text('matinal', { mode: 'json' })
    .$type<ProfileMatinal>()
    .notNull()
    .default(sql`'{"auto":true,"voice":"system"}'`),
  updatedAt: text('updated_at').notNull().default(now),
})

/** The spoken morning brief: one audio file per chapter, under data/matinal/<id>/. */
export const matinals = sqliteTable(
  'matinals',
  {
    id: text('id').primaryKey(),
    /** Local day, YYYY-MM-DD. */
    date: text('date').notNull(),
    status: text('status').$type<MatinalStatus>().notNull(),
    voice: text('voice').$type<MatinalVoice>().notNull(),
    chapters: text('chapters', { mode: 'json' }).$type<MatinalChapter[]>().notNull().default(sql`'[]'`),
    error: text('error'),
    createdAt: text('created_at').notNull().default(now),
  },
  (table) => [index('matinals_date_idx').on(table.date)],
)

export const sessionPlans = sqliteTable(
  'session_plans',
  {
    id: text('id').primaryKey(),
    /** Local day of the session, YYYY-MM-DD. */
    date: text('date').notNull(),
    minutes: integer('minutes').$type<15 | 30 | 60>().notNull(),
    /** Ranker actually used (after a possible fallback). */
    ranker: text('ranker').$type<RankerId>().notNull(),
    fellBackToRules: integer('fell_back_to_rules', { mode: 'boolean' }).notNull().default(false),
    itemIds: text('item_ids', { mode: 'json' }).$type<string[]>().notNull(),
    reasons: text('reasons', { mode: 'json' }).$type<Record<string, string>>().notNull(),
    deferredCount: integer('deferred_count').notNull().default(0),
    createdAt: text('created_at').notNull().default(now),
    startedAt: text('started_at'),
    completedAt: text('completed_at'),
    /** Time actually spent in the session, for the stats. */
    activeSeconds: integer('active_seconds').notNull().default(0),
  },
  (table) => [index('session_plans_date_idx').on(table.date)],
)

/** Every user action on an item: feeds the stats and the interest profile. */
export const itemEvents = sqliteTable(
  'item_events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    itemId: text('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => sessionPlans.id, { onDelete: 'set null' }),
    type: text('type').$type<ItemAction | 'more_like_this' | 'less_like_this' | 'opened' | 'unread'>().notNull(),
    /** Position in the session plan (1-based), when the item was in one. */
    rank: integer('rank'),
    seconds: integer('seconds'),
    createdAt: text('created_at').notNull().default(now),
  },
  (table) => [index('item_events_created_idx').on(table.createdAt)],
)

export type SourceRow = typeof sources.$inferSelect
export type ItemRow = typeof items.$inferSelect
export type ItemSummaryRow = typeof itemSummaries.$inferSelect
export type ItemThreadRow = typeof itemThreads.$inferSelect
export type ProfileRow = typeof profile.$inferSelect
export type SessionPlanRow = typeof sessionPlans.$inferSelect
export type ItemEventRow = typeof itemEvents.$inferSelect
export type SourceSuggestionRow = typeof sourceSuggestions.$inferSelect
