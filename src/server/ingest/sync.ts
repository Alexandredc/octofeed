// Fetches sources and stores new items. AI analysis is separate (analyze.ts).
import { randomUUID } from 'node:crypto'

import { and, eq, lte, or, isNull } from 'drizzle-orm'

import type { Db } from '../../db/client.ts'
import { items, sources } from '../../db/schema.ts'
import type { SourceRow } from '../../db/schema.ts'
import { fetchText } from './discover.ts'
import type { Fetcher } from './discover.ts'
import { estimateReadingMinutes, htmlToText, parseFeed } from './parse-feed.ts'
import type { ParsedEntry } from './parse-feed.ts'
import { handleFromPostUrl, isRepostOrReply, parseXTarget, rsshubFeedUrl } from './x-source.ts'

const SLOW_MS = 8_000
const MAX_NEW_PER_SYNC = 30
/** The Following timeline moves fast: keep more per pass so nothing is lost between syncs. */
const MAX_NEW_PER_SYNC_TIMELINE = 100
const MAX_AGE_DAYS = 14

export interface SyncContext {
  fetcher: Fetcher
  rsshubUrl: string
  now: Date
}

export interface SyncResult {
  sourceId: string
  added: number
  error?: string
}

/** Address actually fetched for a source. */
export function fetchUrlFor(source: Pick<SourceRow, 'type' | 'url'>, rsshubUrl: string): string {
  if (source.type === 'x') {
    const target = parseXTarget(source.url)
    if (!target) throw new Error(`Not an X account or list: ${source.url}`)
    return rsshubFeedUrl(rsshubUrl, target)
  }
  return source.url
}

function matchesKeywords(entry: ParsedEntry, include: string[], exclude: string[]): boolean {
  const haystack = `${entry.title}\n${entry.content}`.toLowerCase()
  if (exclude.some((word) => word && haystack.includes(word.toLowerCase()))) return false
  if (include.length === 0) return true
  return include.some((word) => word && haystack.includes(word.toLowerCase()))
}

/** Keeps the entries worth storing, newest first. */
export function selectEntries(source: SourceRow, entries: ParsedEntry[], now: Date): ParsedEntry[] {
  const oldest = now.getTime() - MAX_AGE_DAYS * 24 * 60 * 60 * 1000
  return entries
    .filter((entry) => entry.externalId && entry.url)
    .filter((entry) => !entry.publishedAt || new Date(entry.publishedAt).getTime() >= oldest)
    .filter((entry) => matchesKeywords(entry, source.includeKeywords, source.excludeKeywords))
    .filter((entry) => !(source.type === 'x' && source.ignoreRepostsAndReplies && isRepostOrReply(entry.title)))
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
    .slice(0, source.type === 'x' && parseXTarget(source.url)?.kind === 'home' ? MAX_NEW_PER_SYNC_TIMELINE : MAX_NEW_PER_SYNC)
}

async function fullText(context: SyncContext, url: string): Promise<string | null> {
  try {
    const { body } = await fetchText(context.fetcher, url)
    const main = /<article\b[\s\S]*?<\/article>/i.exec(body)?.[0] ?? /<main\b[\s\S]*?<\/main>/i.exec(body)?.[0] ?? body
    return htmlToText(main).slice(0, 30_000)
  } catch {
    return null
  }
}

export async function syncSource(db: Db, source: SourceRow, context: SyncContext): Promise<SyncResult> {
  const started = Date.now()
  const at = context.now.toISOString()
  try {
    const { body } = await fetchText(context.fetcher, fetchUrlFor(source, context.rsshubUrl))
    const feed = parseFeed(body)
    const kind = source.type === 'x' ? 'x' : 'article'
    let added = 0

    for (const entry of selectEntries(source, feed.entries, context.now)) {
      const [existing] = await db
        .select({ id: items.id })
        .from(items)
        .where(and(eq(items.sourceId, source.id), eq(items.externalId, entry.externalId)))
      if (existing) continue

      const content = (source.fetchFullText && kind === 'article' && (await fullText(context, entry.url))) || entry.content
      await db.insert(items).values({
        id: randomUUID(),
        sourceId: source.id,
        kind,
        externalId: entry.externalId,
        url: entry.url,
        author: kind === 'x' ? (handleFromPostUrl(entry.url) ?? entry.author) : null,
        publishedAt: entry.publishedAt ?? at,
        fetchedAt: at,
        readingMinutes: estimateReadingMinutes(content, kind),
        content: `${entry.title}\n\n${content}`.trim(),
      })
      added += 1
    }

    await db
      .update(sources)
      .set({ status: Date.now() - started > SLOW_MS ? 'slow' : 'ok', lastSyncAt: at, lastError: null })
      .where(eq(sources.id, source.id))
    return { sourceId: source.id, added }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    const code = /^HTTP \d+/.exec(message)?.[0]?.replace(' ', '_') ?? 'FETCH_FAILED'
    await db
      .update(sources)
      .set({
        status: 'error',
        lastSyncAt: at,
        lastError: { code, message, since: source.status === 'error' && source.lastError ? source.lastError.since : at },
      })
      .where(eq(sources.id, source.id))
    return { sourceId: source.id, added: 0, error: message }
  }
}

/** Active sources whose sync interval has elapsed. */
export async function dueSources(db: Db, now: Date): Promise<SourceRow[]> {
  const active = await db
    .select()
    .from(sources)
    .where(and(eq(sources.active, true), or(isNull(sources.lastSyncAt), lte(sources.lastSyncAt, now.toISOString()))))
  return active.filter(
    (source) =>
      !source.lastSyncAt ||
      new Date(source.lastSyncAt).getTime() + source.syncEveryMinutes * 60_000 <= now.getTime(),
  )
}

export async function syncSources(db: Db, list: SourceRow[], context: SyncContext): Promise<SyncResult[]> {
  const results: SyncResult[] = []
  for (const source of list) results.push(await syncSource(db, source, context))
  return results
}
