import { useEffect, useSyncExternalStore } from 'react'

import { finishXRelay, getXRelayPlan, relayXFeed } from '@/server/x-relay.functions'

const EVERY_MS = 5 * 60_000

/** What the header indicator shows: X's freshness, and whether this browser can relay. */
export interface RelayView {
  /** The plan arrived and this is the hosted site with X sources: the indicator shows. */
  shown: boolean
  lastXSyncAt: string | null
  /** This browser: relaying from the Mac, can't reach RSSHub, can't relay (phone), or not tried yet. */
  here: 'ok' | 'unreachable' | 'phone' | 'unknown'
  lastRelayAt: string | null
  busy: boolean
}

const INITIAL: RelayView = { shown: false, lastXSyncAt: null, here: 'unknown', lastRelayAt: null, busy: false }
let view = INITIAL
const listeners = new Set<() => void>()

function update(patch: Partial<RelayView>) {
  view = { ...view, ...patch }
  for (const listener of listeners) listener()
}

export function useRelayView(): RelayView {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => view,
    () => INITIAL,
  )
}

/** Phones and tablets: their localhost is not the Mac, and trying would prompt for local network access. */
const isTouchDevice = () => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches

type Deps = { getXRelayPlan: typeof getXRelayPlan; relayXFeed: typeof relayXFeed; finishXRelay: typeof finishXRelay; fetch: typeof fetch }

/**
 * Hosted, with the page open on the Mac: fetches the due X feeds from the local RSSHub and hands them to the server.
 * Also refreshes what the header indicator shows.
 */
export async function relayXOnce(
  deps: Deps = { getXRelayPlan, relayXFeed, finishXRelay, fetch: globalThis.fetch.bind(globalThis) },
  canRelay: boolean = !isTouchDevice(),
): Promise<number> {
  const plan = await deps.getXRelayPlan()
  update({ shown: plan.relayed && plan.xSources > 0, lastXSyncAt: plan.lastXSyncAt })
  if (!plan.relayed) return 0
  if (!canRelay) {
    update({ here: 'phone' })
    return 0
  }

  update({ busy: true })
  let relayed = 0
  let reached = false
  try {
    for (const feed of plan.feeds) {
      try {
        const response = await deps.fetch(feed.url, { signal: AbortSignal.timeout(30_000) })
        reached = true
        if (!response.ok) continue
        await deps.relayXFeed({ data: { sourceId: feed.id, body: await response.text() } })
        relayed += 1
      } catch {
        // RSSHub off or out of reach: the next round tries again.
      }
    }
    // Nothing due: one cheap request still tells whether RSSHub answers this site.
    if (plan.feeds.length === 0) {
      reached = await deps
        .fetch(`${plan.rsshubUrl.replace(/\/+$/, '')}/`, { signal: AbortSignal.timeout(5_000) })
        .then((response) => response.ok)
        .catch(() => false)
    }
    if (relayed > 0) {
      await deps.finishXRelay()
      update({ lastXSyncAt: new Date().toISOString(), lastRelayAt: new Date().toISOString() })
    }
    update({ here: reached ? 'ok' : 'unreachable' })
  } finally {
    update({ busy: false })
  }
  return relayed
}

let running: Promise<number> | null = null

/** One round at a time, whoever asks: the timer or the indicator's "Relay now". */
export function relayNow(): Promise<number> {
  running ??= relayXOnce()
    .catch((error: unknown) => {
      console.warn('[x-relay]', error)
      return 0
    })
    .finally(() => (running = null))
  return running
}

export function XRelay() {
  useEffect(() => {
    // On the Mac itself, the server reads RSSHub directly.
    if (['localhost', '127.0.0.1'].includes(window.location.hostname)) return
    const tick = () => {
      if (document.visibilityState === 'visible') void relayNow()
    }
    tick()
    const timer = setInterval(tick, EVERY_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return null
}
