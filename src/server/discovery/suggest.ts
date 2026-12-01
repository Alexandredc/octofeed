// The AI proposes sources close to what the reader follows; only live feeds are kept.
import { randomUUID } from 'node:crypto'

import { generateText, Output } from 'ai'
import type { LanguageModel } from 'ai'
import { and, eq, gte, inArray, isNotNull, lte } from 'drizzle-orm'
import { z } from 'zod'

import type { Db } from '../../db/client.ts'
import { items, profile, sessionPlans, sourceSuggestions, sources } from '../../db/schema.ts'
import type { Locale, Topic } from '../../db/types.ts'
import { fenceUntrusted, UNTRUSTED_RULES } from '../ai/untrusted.ts'
import { discoverSource, fetchText } from '../ingest/discover.ts'
import type { Fetcher } from '../ingest/discover.ts'
import { parseFeed } from '../ingest/parse-feed.ts'

export const TRIAL_DAYS = 14
const MAX_NEW_SUGGESTIONS = 6
/** A suggested feed must have published within this many days. */
const FRESH_DAYS = 60
const DAY_MS = 24 * 3600_000

export const suggestionsSchema = z.object({
  suggestions: z
    .array(
      z.object({
        name: z.string().describe('Name of the publication or blog'),
        siteUrl: z.string().describe('Home page of the site'),
        feedUrl: z.string().optional().describe('RSS or Atom feed URL, when you know it'),
        reason: z.string().describe('One sentence: why it fits this reader'),
      }),
    )
    .max(12),
})

export type SuggestionCandidate = z.infer<typeof suggestionsSchema>['suggestions'][number]

export interface SourceDigest {
  name: string
  url: string
  /** Mean score of its items over the last 30 days, null when none was scored. */
  averageScore: number | null
  /** Items the reader opened in full or kept. */
  kept: number
}

export interface SuggestionContext {
  profile: { context: string; topics: Topic[] }
  sources: SourceDigest[]
  /** Feeds already proposed (adopted or dismissed): never propose them again. */
  alreadyProposed: string[]
  locale: Locale
}

const LANGUAGE_NAMES: Record<Locale, string> = { fr: 'French', en: 'English' }

export function buildSuggestionPrompt(context: SuggestionContext): { system: string; prompt: string } {
  const priority = context.profile.topics.filter((t) => t.level === 'priority').map((t) => t.label)
  const followed = context.profile.topics.filter((t) => t.level === 'followed').map((t) => t.label)

  const system = `You help a software engineer discover new sources for a morning tech watch.
Propose up to 10 publications they do not follow yet: engineering blogs, independent writers, newsletters or news sites that publish an RSS or Atom feed.
Prefer sources close to the ones they value most, and specific, high-signal ones over large generic outlets. Mix well-known and lesser-known sources, in English and in ${LANGUAGE_NAMES[context.locale]}.
Only propose sites you are confident exist and are still active. Give the feed URL when you know it, otherwise the home page.
Write each reason in ${LANGUAGE_NAMES[context.locale]}, one short sentence, addressing the reader informally (in French, use « tu »).
${UNTRUSTED_RULES}

Reader:
- Context: ${context.profile.context || 'not given'}
- Priority topics: ${priority.join(', ') || 'none'}
- Followed topics: ${followed.join(', ') || 'none'}`

  const followedList = context.sources
    .map((source) => `${source.name} | ${source.url} | average score ${source.averageScore ?? 'n/a'} | kept ${source.kept}`)
    .join('\n')
  const prompt = [
    'Sources they already follow, with how useful each one was (name | feed | average score /100 over 30 days | items kept):',
    fenceUntrusted('followed-sources', followedList || 'none'),
    'Feeds already proposed before, do not propose them again:',
    fenceUntrusted('already-proposed', context.alreadyProposed.join('\n') || 'none'),
  ].join('\n\n')

  return { system, prompt }
}

export async function askForSuggestions(model: LanguageModel, context: SuggestionContext): Promise<SuggestionCandidate[]> {
  const { system, prompt } = buildSuggestionPrompt(context)
  const { output } = await generateText({ model, system, prompt, output: Output.object({ schema: suggestionsSchema }) })
  return output.suggestions
}

function hostOf(url: string): string | null {
  try {
    return new URL(url.includes('://') ? url : `https://${url}`).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}

/** Resolves a candidate to a feed that answers, has entries and published recently; null otherwise. */
export async function checkCandidate(
  candidate: SuggestionCandidate,
  fetcher: Fetcher,
  now: Date,
): Promise<{ url: string; title: string } | null> {
  for (const address of [candidate.feedUrl, candidate.siteUrl]) {
    if (!address) continue
    try {
      const found = await discoverSource(address, fetcher)
      if (found.type !== 'rss') continue
      const feed = parseFeed((await fetchText(fetcher, found.url)).body)
      const latest = feed.entries
        .map((entry) => (entry.publishedAt ? Date.parse(entry.publishedAt) : Number.NaN))
        .filter((time) => !Number.isNaN(time))
        .sort((a, b) => b - a)[0]
      if (feed.entries.length < 3 || latest === undefined || now.getTime() - latest > FRESH_DAYS * DAY_MS) return null
      return { url: found.url, title: found.name }
    } catch {
      // Try the home page next, then give up.
    }
  }
  return null
}

export async function buildSuggestionContext(db: Db, now: Date, locale: Locale): Promise<SuggestionContext> {
  const [profileRow] = await db.select().from(profile).limit(1)
  const since = new Date(now.getTime() - 30 * DAY_MS).toISOString()
  const list = await db.select({ id: sources.id, name: sources.name, url: sources.url, type: sources.type }).from(sources)
  const recent = await db
    .select({ sourceId: items.sourceId, score: items.score, action: items.action })
    .from(items)
    .where(gte(items.publishedAt, since))
  const proposed = await db.select({ url: sourceSuggestions.url }).from(sourceSuggestions)

  return {
    profile: { context: profileRow?.context ?? '', topics: profileRow?.topics ?? [] },
    sources: list
      .filter((source) => source.type === 'rss')
      .map((source) => {
        const own = recent.filter((row) => row.sourceId === source.id)
        const scored = own.filter((row) => row.score !== null)
        return {
          name: source.name,
          url: source.url,
          averageScore: scored.length ? Math.round(scored.reduce((sum, row) => sum + (row.score ?? 0), 0) / scored.length) : null,
          kept: own.filter((row) => row.action === 'read_full' || row.action === 'saved').length,
        }
      })
      .sort((a, b) => (b.averageScore ?? -1) - (a.averageScore ?? -1)),
    alreadyProposed: proposed.map((row) => row.url),
    locale,
  }
}

export interface FindSuggestionsOptions {
  ask: (context: SuggestionContext) => Promise<SuggestionCandidate[]>
  fetcher?: Fetcher
  now?: Date
  locale: Locale
}

/** Replaces the pending suggestions with new, checked ones. Returns how many were stored. */
export async function findSuggestions(db: Db, options: FindSuggestionsOptions): Promise<number> {
  const now = options.now ?? new Date()
  const fetcher = options.fetcher ?? fetch
  const context = await buildSuggestionContext(db, now, options.locale)
  const candidates = await options.ask(context)

  const followedHosts = new Set(
    (await db.select({ url: sources.url }).from(sources)).map((row) => hostOf(row.url)).filter((host): host is string => !!host),
  )
  const known = new Set(context.alreadyProposed)
  await db.delete(sourceSuggestions).where(eq(sourceSuggestions.status, 'pending'))

  const fresh = candidates.filter((candidate) => {
    const host = hostOf(candidate.siteUrl)
    return !host || !followedHosts.has(host)
  })

  let stored = 0
  const queue = [...fresh]
  const seenUrls = new Set<string>()
  const worker = async () => {
    for (let candidate = queue.shift(); candidate && stored < MAX_NEW_SUGGESTIONS; candidate = queue.shift()) {
      const checked = await checkCandidate(candidate, fetcher, now)
      if (!checked || known.has(checked.url) || seenUrls.has(checked.url)) continue
      const host = hostOf(checked.url)
      if (host && followedHosts.has(host)) continue
      if (stored >= MAX_NEW_SUGGESTIONS) return
      seenUrls.add(checked.url)
      stored += 1
      await db.insert(sourceSuggestions).values({
        id: randomUUID(),
        url: checked.url,
        siteUrl: candidate.siteUrl,
        name: candidate.name.trim() || checked.title,
        reason: candidate.reason.trim(),
      })
    }
  }
  await Promise.all([worker(), worker(), worker()])

  await db.update(profile).set({ lastSuggestionsAt: now.toISOString() })
  return stored
}

export interface TrialReview {
  id: string
  name: string
  trialStartedAt: string
  items: number
  averageScore: number | null
  inSessions: number
  kept: number
}

/** Sources whose trial is over and that still wait for a decision, with how they did. */
export async function trialReviews(db: Db, now: Date): Promise<TrialReview[]> {
  const due = new Date(now.getTime() - TRIAL_DAYS * DAY_MS).toISOString()
  const onTrial = await db
    .select({ id: sources.id, name: sources.name, trialStartedAt: sources.trialStartedAt })
    .from(sources)
    .where(and(isNotNull(sources.trialStartedAt), lte(sources.trialStartedAt, due)))
  if (onTrial.length === 0) return []

  const earliest = onTrial.map((source) => source.trialStartedAt ?? '').sort()[0] ?? due
  const rows = await db
    .select({ id: items.id, sourceId: items.sourceId, score: items.score, action: items.action })
    .from(items)
    .where(inArray(items.sourceId, onTrial.map((source) => source.id)))
  const plans = await db.select({ itemIds: sessionPlans.itemIds }).from(sessionPlans).where(gte(sessionPlans.createdAt, earliest))
  const inPlans = new Set(plans.flatMap((plan) => plan.itemIds))

  return onTrial.map((source) => {
    const own = rows.filter((row) => row.sourceId === source.id)
    const scored = own.filter((row) => row.score !== null)
    return {
      id: source.id,
      name: source.name,
      trialStartedAt: source.trialStartedAt ?? '',
      items: own.length,
      averageScore: scored.length ? Math.round(scored.reduce((sum, row) => sum + (row.score ?? 0), 0) / scored.length) : null,
      inSessions: own.filter((row) => inPlans.has(row.id)).length,
      kept: own.filter((row) => row.action === 'read_full' || row.action === 'saved').length,
    }
  })
}

/** Adds the suggested feed as a source on trial. Returns the new source id. */
export async function adoptSuggestion(db: Db, suggestionId: string, now: Date): Promise<string | null> {
  const [suggestion] = await db.select().from(sourceSuggestions).where(eq(sourceSuggestions.id, suggestionId))
  if (!suggestion) return null
  const at = now.toISOString()
  const [existing] = await db.select({ id: sources.id }).from(sources).where(eq(sources.url, suggestion.url))
  const id = existing?.id ?? randomUUID()
  if (!existing) {
    await db.insert(sources).values({ id, type: 'rss', name: suggestion.name, url: suggestion.url, trialStartedAt: at })
  }
  await db.update(sourceSuggestions).set({ status: 'adopted', decidedAt: at }).where(eq(sourceSuggestions.id, suggestionId))
  return id
}

/**
 * Takes an adoption back: the suggestion is pending again, and the source goes only if this
 * adoption created it (same feed, trial started at the adoption).
 */
export async function undoAdoption(db: Db, suggestionId: string): Promise<void> {
  const [suggestion] = await db.select().from(sourceSuggestions).where(eq(sourceSuggestions.id, suggestionId))
  if (suggestion?.status !== 'adopted' || !suggestion.decidedAt) return
  await db
    .delete(sources)
    .where(and(eq(sources.url, suggestion.url), eq(sources.trialStartedAt, suggestion.decidedAt)))
  await db.update(sourceSuggestions).set({ status: 'pending', decidedAt: null }).where(eq(sourceSuggestions.id, suggestionId))
}

export async function dismissSuggestion(db: Db, suggestionId: string, now: Date): Promise<void> {
  await db
    .update(sourceSuggestions)
    .set({ status: 'dismissed', decidedAt: now.toISOString() })
    .where(eq(sourceSuggestions.id, suggestionId))
}

export async function keepTrialSource(db: Db, sourceId: string): Promise<void> {
  await db.update(sources).set({ trialStartedAt: null }).where(eq(sources.id, sourceId))
}

export function suggestionsDue(lastRunAt: string | null, now: Date): boolean {
  return lastRunAt === null || now.getTime() - Date.parse(lastRunAt) >= 7 * DAY_MS
}
