// RSS 2.0, RSS 1.0 (RDF), Atom and JSON Feed parsing. Pure: no network.
import { XMLParser } from 'fast-xml-parser'

export interface ParsedEntry {
  externalId: string
  url: string
  title: string
  author: string | null
  publishedAt: string | null
  /** Plain text, HTML removed. */
  content: string
}

export interface ParsedFeed {
  title: string
  siteUrl: string | null
  entries: ParsedEntry[]
}

const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  textNodeName: '#text',
  removeNSPrefix: true,
  processEntities: true,
  htmlEntities: true,
  cdataPropName: false,
  parseTagValue: false,
  isArray: (name) => ['item', 'entry', 'link', 'category'].includes(name),
})

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

/** Turns an HTML fragment into readable plain text. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|blockquote|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (match, code: string) => {
      if (code.startsWith('#x') || code.startsWith('#X')) return String.fromCodePoint(parseInt(code.slice(2), 16))
      if (code.startsWith('#')) return String.fromCodePoint(parseInt(code.slice(1), 10))
      return ENTITIES[code.toLowerCase()] ?? match
    })
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim()
}

function text(node: unknown): string {
  if (node === undefined || node === null) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return text(node[0])
  if (typeof node === 'object' && '#text' in node) return text((node as Record<string, unknown>)['#text'])
  return ''
}

function isoDate(value: string): string | null {
  if (!value) return null
  const date = new Date(value.trim())
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function atomLink(links: unknown): string {
  const list = (Array.isArray(links) ? links : [links]) as Record<string, string>[]
  const alternate = list.find((link) => link && (!link['@rel'] || link['@rel'] === 'alternate'))
  return alternate?.['@href'] ?? list[0]?.['@href'] ?? ''
}

function parseJsonFeed(body: string): ParsedFeed {
  const feed = JSON.parse(body) as {
    title?: string
    home_page_url?: string
    items?: {
      id?: string | number
      url?: string
      title?: string
      content_html?: string
      content_text?: string
      summary?: string
      date_published?: string
      authors?: { name?: string }[]
      author?: { name?: string }
    }[]
  }
  return {
    title: feed.title ?? '',
    siteUrl: feed.home_page_url ?? null,
    entries: (feed.items ?? []).map((entry) => {
      const content = entry.content_text ?? htmlToText(entry.content_html ?? entry.summary ?? '')
      return {
        externalId: String(entry.id ?? entry.url ?? ''),
        url: entry.url ?? '',
        title: entry.title ?? content.slice(0, 140),
        author: entry.authors?.[0]?.name ?? entry.author?.name ?? null,
        publishedAt: isoDate(entry.date_published ?? ''),
        content,
      }
    }),
  }
}

export function parseFeed(body: string): ParsedFeed {
  const trimmed = body.trimStart()
  if (trimmed.startsWith('{')) return parseJsonFeed(trimmed)

  const doc = xml.parse(trimmed) as Record<string, any>

  if (doc.feed) {
    const feed = doc.feed
    return {
      title: text(feed.title),
      siteUrl: atomLink(feed.link) || null,
      entries: (feed.entry ?? []).map((entry: Record<string, any>) => {
        const url = atomLink(entry.link)
        const content = htmlToText(text(entry.content) || text(entry.summary))
        return {
          externalId: text(entry.id) || url,
          url,
          title: htmlToText(text(entry.title)),
          author: text(entry.author?.name) || null,
          publishedAt: isoDate(text(entry.published) || text(entry.updated)),
          content,
        }
      }),
    }
  }

  const channel = doc.rss?.channel ?? doc.RDF?.channel
  const rawItems: Record<string, any>[] = doc.rss?.channel?.item ?? doc.RDF?.item ?? []
  if (!channel && rawItems.length === 0) throw new Error('Not an RSS, Atom or JSON feed')

  return {
    title: htmlToText(text(channel?.title)),
    siteUrl: text(channel?.link) || null,
    entries: rawItems.map((entry) => {
      const url = text(entry.link)
      const content = htmlToText(text(entry.encoded) || text(entry.description))
      const title = htmlToText(text(entry.title))
      return {
        externalId: text(entry.guid) || url || title,
        url,
        title: title || content.slice(0, 140),
        author: text(entry.creator) || text(entry.author) || null,
        publishedAt: isoDate(text(entry.pubDate) || text(entry.date)),
        content,
      }
    }),
  }
}

/** Reading time at 220 words per minute, at least 1 minute. */
export function estimateReadingMinutes(content: string, kind: 'article' | 'x'): number {
  const words = content.split(/\s+/).filter(Boolean).length
  const minutes = Math.ceil(words / 220)
  return kind === 'x' ? Math.min(Math.max(minutes, 1), 5) : Math.max(minutes, 1)
}
