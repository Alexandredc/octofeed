import { describe, expect, it } from 'vitest'

import { estimateReadingMinutes, htmlToText, parseFeed } from './parse-feed.ts'

const RSS = `<?xml version="1.0"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>Example &amp; Co</title>
    <link>https://example.com</link>
    <item>
      <title>First post</title>
      <link>https://example.com/1</link>
      <guid>post-1</guid>
      <pubDate>Mon, 30 Nov 2026 07:00:00 GMT</pubDate>
      <dc:creator>Ada</dc:creator>
      <description>Short</description>
      <content:encoded><![CDATA[<p>Hello <b>world</b></p><p>Second&nbsp;line</p>]]></content:encoded>
    </item>
  </channel>
</rss>`

const ATOM = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Atom blog</title>
  <link href="https://blog.example/" rel="alternate"/>
  <entry>
    <title type="html">An &lt;em&gt;entry&lt;/em&gt;</title>
    <link href="https://blog.example/a" rel="alternate"/>
    <link href="https://blog.example/a.json" rel="self"/>
    <id>tag:blog.example,2026:a</id>
    <updated>2026-11-29T10:00:00Z</updated>
    <author><name>Grace</name></author>
    <summary>Atom summary</summary>
  </entry>
</feed>`

const JSON_FEED = JSON.stringify({
  version: 'https://jsonfeed.org/version/1.1',
  title: 'JSON feed',
  items: [{ id: 42, url: 'https://json.example/42', title: 'Json item', content_html: '<p>Body</p>', date_published: '2026-11-28T08:00:00Z' }],
})

describe('parseFeed', () => {
  it('reads RSS 2.0 with full content, author and date', () => {
    const feed = parseFeed(RSS)
    expect(feed.title).toBe('Example & Co')
    expect(feed.entries).toEqual([
      {
        externalId: 'post-1',
        url: 'https://example.com/1',
        title: 'First post',
        author: 'Ada',
        publishedAt: '2026-11-30T07:00:00.000Z',
        content: 'Hello world\nSecond line',
      },
    ])
  })

  it('reads Atom and picks the alternate link', () => {
    const [entry] = parseFeed(ATOM).entries
    expect(entry).toMatchObject({
      externalId: 'tag:blog.example,2026:a',
      url: 'https://blog.example/a',
      title: 'An entry',
      author: 'Grace',
      publishedAt: '2026-11-29T10:00:00.000Z',
      content: 'Atom summary',
    })
  })

  it('reads JSON Feed', () => {
    const feed = parseFeed(JSON_FEED)
    expect(feed.entries[0]).toMatchObject({ externalId: '42', title: 'Json item', content: 'Body' })
  })

  it('rejects a document that is not a feed', () => {
    expect(() => parseFeed('<html><body>Hi</body></html>')).toThrow('Not an RSS, Atom or JSON feed')
  })
})

describe('htmlToText', () => {
  it('drops scripts and tags and decodes entities', () => {
    expect(htmlToText('<script>alert(1)</script><p>A &lt;b&gt; &#39;c&#x27;</p>')).toBe("A <b> 'c'")
  })
})

describe('estimateReadingMinutes', () => {
  it('counts 220 words per minute, at least one', () => {
    expect(estimateReadingMinutes('word '.repeat(1000), 'article')).toBe(5)
    expect(estimateReadingMinutes('', 'article')).toBe(1)
    expect(estimateReadingMinutes('word '.repeat(5000), 'x')).toBe(5)
  })
})
