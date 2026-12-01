import { XMLParser } from 'fast-xml-parser'

export interface OpmlFeed {
  name: string
  url: string
}

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', isArray: (name) => name === 'outline' })

/** Feeds of an OPML file, nested folders included. */
export function parseOpml(body: string): OpmlFeed[] {
  const doc = parser.parse(body) as { opml?: { body?: { outline?: unknown[] } } }
  const feeds: OpmlFeed[] = []
  function walk(outlines: unknown[] | undefined) {
    for (const raw of outlines ?? []) {
      const outline = raw as Record<string, unknown>
      const url = outline['@xmlUrl']
      if (typeof url === 'string' && url) {
        const name = outline['@title'] ?? outline['@text'] ?? url
        feeds.push({ name: String(name), url })
      }
      walk(outline.outline as unknown[] | undefined)
    }
  }
  walk(doc.opml?.body?.outline)
  return feeds
}

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export function buildOpml(feeds: OpmlFeed[], title = 'Octofeed'): string {
  const lines = feeds.map(
    (feed) => `    <outline type="rss" text="${escapeXml(feed.name)}" title="${escapeXml(feed.name)}" xmlUrl="${escapeXml(feed.url)}"/>`,
  )
  return `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head><title>${escapeXml(title)}</title></head>
  <body>
${lines.join('\n')}
  </body>
</opml>
`
}
