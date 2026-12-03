import { describe, expect, it, vi } from 'vitest'

import { relayXOnce } from './x-relay'

const plan = (feeds: { id: string; url: string }[], relayed = true) => ({
  relayed,
  rsshubUrl: 'http://localhost:1200',
  feeds,
  xSources: 2,
  lastXSyncAt: '2026-12-04T08:00:00.000Z',
})

describe('relayXOnce', () => {
  it('hands each feed RSSHub answered to the server, then sorts them once', async () => {
    const deps = {
      getXRelayPlan: vi.fn(async () =>
        plan([
          { id: 'home', url: 'http://localhost:1200/twitter/home_latest' },
          { id: 'down', url: 'http://localhost:1200/twitter/user/down' },
        ]),
      ),
      relayXFeed: vi.fn(async () => ({ added: 2 })),
      finishXRelay: vi.fn(async () => ({ analyzed: 2 })),
      fetch: vi.fn(async (url: string) => (url.endsWith('/down') ? new Response('', { status: 503 }) : new Response('<rss/>'))),
    }
    expect(await relayXOnce(deps as never, true)).toBe(1)
    expect(deps.relayXFeed).toHaveBeenCalledWith({ data: { sourceId: 'home', body: '<rss/>' } })
    expect(deps.finishXRelay).toHaveBeenCalledTimes(1)
  })

  it('does nothing more when RSSHub is out of reach', async () => {
    const deps = {
      getXRelayPlan: vi.fn(async () => plan([{ id: 'home', url: 'http://localhost:1200/twitter/home_latest' }])),
      relayXFeed: vi.fn(),
      finishXRelay: vi.fn(),
      fetch: vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    }
    expect(await relayXOnce(deps as never, true)).toBe(0)
    expect(deps.relayXFeed).not.toHaveBeenCalled()
    expect(deps.finishXRelay).not.toHaveBeenCalled()
  })

  it('never calls localhost from a phone, nor on the Mac’s own server', async () => {
    const fetch = vi.fn()
    const deps = { getXRelayPlan: vi.fn(async () => plan([{ id: 'home', url: 'http://localhost:1200/x' }])), relayXFeed: vi.fn(), finishXRelay: vi.fn(), fetch }
    expect(await relayXOnce(deps as never, false)).toBe(0)
    deps.getXRelayPlan.mockResolvedValue(plan([], false))
    expect(await relayXOnce(deps as never, true)).toBe(0)
    expect(fetch).not.toHaveBeenCalled()
  })
})
