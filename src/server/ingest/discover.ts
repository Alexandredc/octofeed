// Finds the feed behind a URL the user typed (spec 04, "Détecter").
import { parseFeed } from './parse-feed.ts'
import { canonicalXUrl, parseXTarget } from './x-source.ts'

export interface DiscoveredSource {
  type: 'rss' | 'x'
  name: string
  url: string
}

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>

const FEED_LINK = /<link\b[^>]*>/gi

/** Feed URLs declared in an HTML page head. */
export function feedLinksFromHtml(html: string, pageUrl: string): string[] {
  const links: string[] = []
  for (const tag of html.match(FEED_LINK) ?? []) {
    const rel = /rel=["']?([^"'\s>]+)/i.exec(tag)?.[1]?.toLowerCase()
    const type = /type=["']?([^"'\s>]+)/i.exec(tag)?.[1]?.toLowerCase() ?? ''
    const href = /href=["']([^"']+)["']/i.exec(tag)?.[1]
    if (rel === 'alternate' && href && /(rss|atom|feed\+json|json)/.test(type)) {
      links.push(new URL(href, pageUrl).toString())
    }
  }
  return links
}

export async function fetchText(fetcher: Fetcher, url: string, timeoutMs = 15_000): Promise<{ body: string; contentType: string }> {
  const response = await fetcher(url, {
    headers: { 'user-agent': 'Octofeed/0.1 (+local RSS reader)', accept: '*/*' },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: 'follow',
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return { body: await response.text(), contentType: response.headers.get('content-type') ?? '' }
}

export async function discoverSource(input: string, fetcher: Fetcher = fetch): Promise<DiscoveredSource> {
  const xTarget = parseXTarget(input)
  if (xTarget) {
    return {
      type: 'x',
      name: xTarget.kind === 'home' ? 'X · Following' : xTarget.kind === 'user' ? `@${xTarget.id}` : `Liste X ${xTarget.id}`,
      url: canonicalXUrl(xTarget),
    }
  }

  const url = new URL(input.includes('://') ? input.trim() : `https://${input.trim()}`).toString()
  const { body } = await fetchText(fetcher, url)

  try {
    const feed = parseFeed(body)
    return { type: 'rss', name: feed.title || new URL(url).hostname, url }
  } catch {
    // Not a feed: look for one declared in the page.
  }

  for (const feedUrl of feedLinksFromHtml(body, url)) {
    try {
      const feed = parseFeed((await fetchText(fetcher, feedUrl)).body)
      return { type: 'rss', name: feed.title || new URL(url).hostname, url: feedUrl }
    } catch {
      // Try the next declared feed.
    }
  }
  throw new Error('No feed found at this address')
}
