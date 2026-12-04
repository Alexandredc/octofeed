import { useSyncExternalStore } from 'react'

import { getSyncOverview, syncEverythingNow } from '@/server/sync-status.functions'
import type { SyncOverview } from '@/server/sync-status.server'
import { relayNow } from './x-relay'

export type SyncReport = Awaited<ReturnType<typeof syncEverythingNow>>
export type SyncDeps = { getSyncOverview: typeof getSyncOverview; syncEverythingNow: typeof syncEverythingNow; relayNow: typeof relayNow }
export const DEFAULT_SYNC_DEPS: SyncDeps = { getSyncOverview, syncEverythingNow, relayNow }

/** Kept outside the header, which every screen mounts again: a sync keeps going while the reader moves around. */
export interface SyncState {
  overview: SyncOverview | null
  syncing: boolean
}

const INITIAL: SyncState = { overview: null, syncing: false }
let state = INITIAL
const listeners = new Set<() => void>()

function update(patch: Partial<SyncState>) {
  state = { ...state, ...patch }
  for (const listener of listeners) listener()
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => state,
    () => INITIAL,
  )
}

export async function refreshOverview(deps: SyncDeps = DEFAULT_SYNC_DEPS): Promise<void> {
  try {
    update({ overview: await deps.getSyncOverview() })
  } catch (error) {
    console.warn('[sync-status]', error)
  }
}

/**
 * Starts a sync of every source without waiting for it; `onDone` gets the report, or null when it failed.
 * Returns false when one is already running.
 */
export function startSync(onDone: (report: SyncReport | null) => void, deps: SyncDeps = DEFAULT_SYNC_DEPS): boolean {
  if (state.syncing) return false
  update({ syncing: true })
  const overview = state.overview
  const relaying = overview?.relayed && overview.x.total > 0 ? deps.relayNow() : Promise.resolve(0)
  void Promise.all([deps.syncEverythingNow(), relaying])
    .then(([report]) => report, () => null)
    .then(async (report) => {
      update({ syncing: false })
      await refreshOverview(deps)
      onDone(report)
    })
  return true
}

/** Tests only. */
export function resetSyncState() {
  state = INITIAL
}
