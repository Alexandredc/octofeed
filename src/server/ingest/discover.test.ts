import { describe, expect, it } from 'vitest'

import { discoverSource, feedLinksFromHtml } from './discover.ts'
import type { Fetcher } from './discover.ts'

const FEED = '<rss version="2.0"><channel><title>The Blog</title><item><title>a</title><link>https://b/1</link></item></channel></rss>'

function fakeFetcher(pages: Record<string, string>): Fetcher {
  return async (url) => {
    const body = pages[url]
    return body === undefined ? new Response('not found', { status: 404 }) : new Response(body)
  }
}

describe('feedLinksFromHtml', () => {
  it('returns absolute URLs of declared feeds', () => {
    const html = '<head><link rel="alternate" type="application/rss+xml" href="/feed.xml"><link rel="stylesheet" href="/a.css"></head>'
    expect(feedLinksFromHtml(html, 'https://blog.example/post')).toEqual(['https://blog.example/feed.xml'])
  })
})

describe('discoverSource', () => {
  it('accepts a feed URL as is', async () => {
    const result = await discoverSource('https://blog.example/feed.xml', fakeFetcher({ 'https://blog.example/feed.xml': FEED }))
    expect(result).toEqual({ type: 'rss', name: 'The Blog', url: 'https://blog.example/feed.xml' })
  })

  it('finds the feed declared by a web page', async () => {
    const fetcher = fakeFetcher({
      'https://blog.example/': '<html><head><link rel="alternate" type="application/atom+xml" href="https://blog.example/atom"></head></html>',
      'https://blog.example/atom': FEED,
    })
    expect(await discoverSource('blog.example', fetcher)).toMatchObject({ url: 'https://blog.example/atom' })
  })

  it('turns X addresses into X sources without fetching', async () => {
    const result = await discoverSource('@secu_daily', fakeFetcher({}))
    expect(result).toEqual({ type: 'x', name: '@secu_daily', url: 'https://x.com/secu_daily' })
  })

  it('recognises the Following timeline', async () => {
    expect(await discoverSource('https://x.com/home', fakeFetcher({}))).toEqual({ type: 'x', name: 'X · Following', url: 'https://x.com/home' })
  })

  it('fails when no feed can be found', async () => {
    await expect(discoverSource('https://nothing.example', fakeFetcher({ 'https://nothing.example/': '<html></html>' }))).rejects.toThrow('No feed found')
  })
})
