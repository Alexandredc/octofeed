import { describe, expect, it } from 'vitest'

import { canonicalXUrl, handleFromPostUrl, isRepostOrReply, parseXTarget, rsshubFeedUrl, X_HOME_URL } from './x-source.ts'

describe('parseXTarget', () => {
  it('recognises handles, profile URLs and list URLs', () => {
    expect(parseXTarget('@secu_daily')).toEqual({ kind: 'user', id: 'secu_daily' })
    expect(parseXTarget('https://x.com/platform_eng')).toEqual({ kind: 'user', id: 'platform_eng' })
    expect(parseXTarget('twitter.com/i/lists/123456')).toEqual({ kind: 'list', id: '123456' })
  })

  it('ignores other sites and X pages that are not accounts', () => {
    expect(parseXTarget('https://example.com/feed')).toBeNull()
    expect(parseXTarget('https://x.com/user/status/1')).toBeNull()
  })
})

describe('RSSHub routes', () => {
  it('builds the user and list routes', () => {
    expect(rsshubFeedUrl('http://localhost:1200/', { kind: 'user', id: 'a' })).toBe('http://localhost:1200/twitter/user/a')
    expect(rsshubFeedUrl('http://localhost:1200', { kind: 'list', id: '9' })).toBe('http://localhost:1200/twitter/list/9')
    expect(canonicalXUrl({ kind: 'list', id: '9' })).toBe('https://x.com/i/lists/9')
  })
})

describe('isRepostOrReply', () => {
  it('spots reposts and replies', () => {
    expect(isRepostOrReply('RT @someone: hello')).toBe(true)
    expect(isRepostOrReply('Re @someone thanks')).toBe(true)
    expect(isRepostOrReply('A new thread on Postgres')).toBe(false)
  })
})

describe('Following timeline', () => {
  it('reads x.com/home as the Following timeline, not as an account named "home"', () => {
    expect(parseXTarget('https://x.com/home')).toEqual({ kind: 'home' })
    expect(parseXTarget('x.com/home')).toEqual({ kind: 'home' })
    expect(canonicalXUrl({ kind: 'home' })).toBe(X_HOME_URL)
  })

  it('uses the chronological RSSHub route', () => {
    expect(rsshubFeedUrl('http://localhost:1200', { kind: 'home' })).toBe('http://localhost:1200/twitter/home_latest')
  })
})

describe('handleFromPostUrl', () => {
  it('extracts the author handle from a post URL', () => {
    expect(handleFromPostUrl('https://x.com/vercel/status/2126393272352596140')).toBe('@vercel')
    expect(handleFromPostUrl('https://twitter.com/a_b/status/1')).toBe('@a_b')
    expect(handleFromPostUrl('https://example.com/vercel/status/1')).toBeNull()
  })
})
