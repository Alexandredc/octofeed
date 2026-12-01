// Fills a database with the demo content of the mockups. No network call.
import type { Db } from '../client.ts'
import {
  itemEvents,
  itemSummaries,
  itemThreads,
  items,
  profile,
  sessionPlans,
  sources,
} from '../schema.ts'
import { seedDemoHistory } from './demo-history.ts'
import { DEMO_ITEMS } from './demo-items.ts'

type NewSource = typeof sources.$inferInsert

const HOUR_MS = 60 * 60 * 1000

/** X display names used in the mockups. */
const X_DISPLAY_NAMES: Record<string, string> = {
  '@platform_eng': 'Platform Eng',
  '@secu_daily': 'Sécu Daily',
  '@frontend_notes': 'Frontend Notes',
  '@ml_papers': 'ML Papers',
  '@sre_lena': 'Léna',
  '@maintainer_js': 'JS Maintainer',
  '@a11y_paul': 'Paul · a11y',
}

export const DEMO_SOURCES: NewSource[] = [
  { id: 'src-simon', type: 'rss', name: 'Simon Willison', url: 'https://simonwillison.net/atom/everything/', syncEveryMinutes: 60, weight: 'boost' },
  { id: 'src-hn', type: 'rss', name: 'Hacker News · Best', url: 'https://hnrss.org/best', syncEveryMinutes: 15 },
  { id: 'src-ml-papers', type: 'x', name: '@ml_papers', url: 'https://x.com/ml_papers', syncEveryMinutes: 15, weight: 'reduce', ignoreRepostsAndReplies: true },
  { id: 'src-gcp', type: 'rss', name: 'Google Cloud Blog', url: 'https://cloudblog.withgoogle.com/rss/', syncEveryMinutes: 360 },
  { id: 'src-x-infra', type: 'x', name: 'Liste X « Infra »', url: 'https://x.com/i/lists/infra', syncEveryMinutes: 15, weight: 'boost', status: 'slow' },
  { id: 'src-frontend-notes', type: 'x', name: '@frontend_notes', url: 'https://x.com/frontend_notes', syncEveryMinutes: 60 },
  { id: 'src-pg-weekly', type: 'rss', name: 'Postgres Weekly', url: 'https://postgresweekly.com/rss/', syncEveryMinutes: 360, weight: 'boost', status: 'error' },
  { id: 'src-pragmatic', type: 'rss', name: 'The Pragmatic Engineer', url: 'https://newsletter.pragmaticengineer.com/feed', syncEveryMinutes: 360, fetchFullText: true },
  { id: 'src-lobsters', type: 'rss', name: 'Lobsters', url: 'https://lobste.rs/rss', syncEveryMinutes: 60, weight: 'reduce' },
  { id: 'src-css-tricks', type: 'rss', name: 'CSS-Tricks', url: 'https://css-tricks.com/feed/', syncEveryMinutes: 360, active: false, status: 'off' },
]

/** Which demo source each mockup item comes from. */
const ITEM_SOURCE: Record<string, string> = {
  'Simon Willison': 'src-simon',
  'Hacker News': 'src-hn',
  '@ml_papers': 'src-ml-papers',
  'Google Cloud Blog': 'src-gcp',
  '@platform_eng': 'src-x-infra',
  '@secu_daily': 'src-x-infra',
  '@frontend_notes': 'src-frontend-notes',
  'Postgres Weekly': 'src-pg-weekly',
  'The Pragmatic Engineer': 'src-pragmatic',
  Lobsters: 'src-lobsters',
}

function itemUrl(sourceUrl: string, kind: string, id: string): string {
  const base = new URL(sourceUrl)
  return kind === 'x' ? `https://x.com/i/status/demo-${id}` : `${base.origin}/demo/${id}`
}

/** Deletes every row, children first. */
export async function clearDatabase(db: Db): Promise<void> {
  await db.delete(itemEvents)
  await db.delete(sessionPlans)
  await db.delete(itemThreads)
  await db.delete(itemSummaries)
  await db.delete(items)
  await db.delete(sources)
  await db.delete(profile)
}

export async function seedDemo(db: Db, now: Date = new Date(), { history = true } = {}): Promise<void> {
  const iso = (offsetMs: number) => new Date(now.getTime() - offsetMs).toISOString()

  await clearDatabase(db)

  await db.insert(profile).values({
    id: 1,
    displayName: 'Démo',
    context:
      'Lead dev sur une plateforme data sur GCP. Je suis les agents IA, la sécurité de la supply chain et Postgres.',
    topics: [
      { label: 'Agents IA', level: 'priority' },
      { label: 'Sécurité supply chain', level: 'priority' },
      { label: 'GCP', level: 'followed' },
      { label: 'Postgres', level: 'followed' },
      { label: 'Workflows durables', level: 'followed' },
    ],
    defaultMinutes: 30,
    briefTime: '07:00',
    days: ['mon', 'tue', 'wed', 'thu', 'fri'],
    uiLocale: 'fr',
    summaryLocale: 'same',
    ranker: 'jev',
    rankerFallbackToRules: true,
    ai: { provider: 'claude-code', fastModel: 'haiku', briefModel: 'sonnet' },
    x: { mode: 'rsshub', rsshubUrl: 'http://localhost:1200', lists: ['https://x.com/i/lists/infra'] },
    onboardedAt: iso(30 * 24 * HOUR_MS),
  })

  await db.insert(sources).values(
    DEMO_SOURCES.map((source) => ({
      ...source,
      lastSyncAt: source.status === 'off' ? null : iso(HOUR_MS / 4),
      lastError:
        source.status === 'error'
          ? { code: 'HTTP_404', message: 'Feed not found', since: iso(2 * 24 * HOUR_MS) }
          : null,
    })),
  )

  const sourceUrls = new Map(DEMO_SOURCES.map((s) => [s.id, s.url]))

  for (const demo of DEMO_ITEMS) {
    const sourceId = ITEM_SOURCE[demo.source]
    if (!sourceId) throw new Error(`Demo item ${demo.id}: unknown source ${demo.source}`)
    const { relevance, novelty, signal, density } = demo.breakdown

    await db.insert(items).values({
      id: demo.id,
      sourceId,
      kind: demo.kind,
      externalId: `demo-${demo.id}`,
      url: itemUrl(sourceUrls.get(sourceId) ?? 'https://example.com', demo.kind, demo.id),
      author: demo.kind === 'x' ? demo.source : null,
      publishedAt: iso(demo.ageHours * HOUR_MS),
      fetchedAt: iso(demo.ageHours * HOUR_MS - 5 * 60 * 1000),
      readingMinutes: demo.readingMinutes,
      category: demo.category,
      categoryConfidence: 0.9,
      score: relevance + novelty + signal + density,
      relevance,
      novelty,
      signal,
      density,
    })

    await db.insert(itemSummaries).values([
      { itemId: demo.id, locale: 'fr', ...demo.fr },
      { itemId: demo.id, locale: 'en', ...demo.en },
    ])

    if (demo.thread) {
      await db.insert(itemThreads).values(
        (['fr', 'en'] as const).map((locale) => {
          const thread = demo.thread![locale]
          return {
            itemId: demo.id,
            locale,
            post: thread.post,
            conversationSummary: thread.conversationSummary,
            replies: thread.replies.map((reply) => ({
              ...reply,
              displayName: X_DISPLAY_NAMES[reply.handle] ?? reply.handle,
            })),
          }
        }),
      )
    }
  }

  if (history) await seedDemoHistory(db, now)
}
