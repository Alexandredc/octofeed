import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { SyncOverview } from '@/server/sync-status.server'
import { renderInApp } from '@/test/render'
import { toast } from '@/components/ui/toaster'
import { SyncStatus } from './sync-status'
import { resetSyncState } from './sync-run'

vi.mock('@/server/sync-status.functions', () => ({ getSyncOverview: vi.fn(), syncEverythingNow: vi.fn() }))
vi.mock('@/components/ui/toaster', () => ({ toast: vi.fn() }))
vi.mock('@/server/x-relay.functions', () => ({ getXRelayPlan: vi.fn(), relayXFeed: vi.fn(), finishXRelay: vi.fn() }))

const NOW = new Date('2026-12-04T09:00:00.000Z')

const overview = (patch: Partial<SyncOverview> = {}): SyncOverview => ({
  health: 'error',
  relayed: false,
  rss: {
    total: 12,
    upToDate: 11,
    lastSyncAt: '2026-12-04T08:55:00.000Z',
    problems: [{ id: 'c', name: 'Broken blog', health: 'error', lastSyncAt: '2026-12-04T08:00:00.000Z', error: 'Feed not found (404)' }],
  },
  x: { total: 2, upToDate: 2, lastSyncAt: '2026-12-04T08:40:00.000Z', problems: [] },
  ...patch,
})

const REPORT = { synced: 14, added: 7, errors: 0, analyzed: 7 }

function setup(data: SyncOverview, sync: Promise<typeof REPORT> = Promise.resolve(REPORT)) {
  const deps = {
    getSyncOverview: vi.fn().mockResolvedValue(data),
    syncEverythingNow: vi.fn().mockReturnValue(sync),
    relayNow: vi.fn().mockResolvedValue(0),
  }
  const view = renderInApp(<SyncStatus deps={deps as never} now={NOW} />, { path: '/session' })
  return { deps, view }
}

beforeEach(() => {
  resetSyncState()
  vi.mocked(toast).mockClear()
})

describe('SyncStatus', () => {
  it('stays hidden without any active source', async () => {
    const { deps } = setup(overview({ health: 'empty' }))
    await waitFor(() => expect(deps.getSyncOverview).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: /Synchronisation des sources/ })).not.toBeInTheDocument()
  })

  it('shows RSS and X on hover, with the failing sources', async () => {
    setup(overview())
    const trigger = await screen.findByRole('button', { name: 'Synchronisation des sources · Des sources sont en erreur.' })
    await userEvent.hover(trigger)
    const panel = await screen.findByRole('dialog', { name: 'Synchronisation' })
    expect(panel).toHaveTextContent('Flux RSS')
    expect(panel).toHaveTextContent('11 / 12 à jour')
    expect(panel).toHaveTextContent('Broken blog')
    expect(panel).toHaveTextContent('Feed not found (404)')
    expect(panel).toHaveTextContent('2 / 2 à jour')
    expect(panel).toHaveTextContent('Dernière synchro il y a 20 min')
  })

  it('syncs every source in the background, relays X when hosted, and tells when it is done', async () => {
    const { deps } = setup(overview({ relayed: true }))
    await userEvent.click(await screen.findByRole('button', { name: /Synchronisation des sources/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Relancer la synchro' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Synchro terminée. Nouveaux contenus : 7.'))
    expect(deps.syncEverythingNow).toHaveBeenCalledTimes(1)
    expect(deps.relayNow).toHaveBeenCalledTimes(1)
    expect(deps.getSyncOverview).toHaveBeenCalledTimes(2)
  })

  it('reloads the screen data once the sync is done', async () => {
    const list = vi.fn().mockReturnValue(null)
    const deps = {
      getSyncOverview: vi.fn().mockResolvedValue(overview()),
      syncEverythingNow: vi.fn().mockResolvedValue(REPORT),
      relayNow: vi.fn().mockResolvedValue(0),
    }
    renderInApp(<SyncStatus deps={deps as never} now={NOW} />, { path: '/list', loaders: { '/list': list } })
    await userEvent.click(await screen.findByRole('button', { name: /Synchronisation des sources/ }))
    await waitFor(() => expect(list).toHaveBeenCalledTimes(1))
    await userEvent.click(await screen.findByRole('button', { name: 'Relancer la synchro' }))
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2))
  })

  it('keeps syncing when the header goes away with a change of screen', async () => {
    let finish: (report: typeof REPORT) => void = () => {}
    const { view } = setup(overview(), new Promise((resolve) => (finish = resolve)))
    await userEvent.click(await screen.findByRole('button', { name: /Synchronisation des sources/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Relancer la synchro' }))
    expect(await screen.findByText(/tu peux continuer à naviguer/)).toBeInTheDocument()
    view.unmount()
    finish({ ...REPORT, errors: 1 })
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Synchro terminée. Nouveaux contenus : 7. Sources en erreur : 1.'))
  })
})
