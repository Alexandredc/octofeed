import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { renderInApp } from '@/test/render'
import { freshness, XRelayStatus } from './x-relay-status'
import type { RelayView } from './x-relay'

vi.mock('@/server/x-relay.functions', () => ({ getXRelayPlan: vi.fn(), relayXFeed: vi.fn(), finishXRelay: vi.fn() }))

const NOW = new Date('2026-12-04T09:00:00.000Z')
const view = (patch: Partial<RelayView>): RelayView => ({ shown: true, lastXSyncAt: null, here: 'unknown', lastRelayAt: null, busy: false, ...patch })

describe('freshness', () => {
  it('goes from fresh to stale after half an hour, and old after six hours', () => {
    expect(freshness('2026-12-04T08:45:00.000Z', NOW)).toBe('fresh')
    expect(freshness('2026-12-04T06:00:00.000Z', NOW)).toBe('stale')
    expect(freshness('2026-12-03T20:00:00.000Z', NOW)).toBe('old')
    expect(freshness(null, NOW)).toBe('old')
  })
})

describe('XRelayStatus', () => {
  it('stays hidden on the Mac itself', () => {
    renderInApp(<XRelayStatus view={view({ shown: false })} now={NOW} />, { path: '/session' })
    expect(screen.queryByRole('button', { name: 'Relais X' })).not.toBeInTheDocument()
  })

  it('explains the state in a tooltip, and the details with what to do in the panel', async () => {
    renderInApp(<XRelayStatus view={view({ lastXSyncAt: '2026-12-04T08:52:00.000Z', here: 'unreachable' })} now={NOW} />, { path: '/session' })
    const trigger = await screen.findByRole('button', { name: 'Relais X' })
    await userEvent.hover(trigger)
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/X est à jour\. Dernière mise à jour il y a 8 min/)
    await userEvent.click(trigger)
    const panel = await screen.findByRole('dialog', { name: 'Relais X' })
    expect(panel).toHaveTextContent('n’arrive pas à joindre RSSHub')
    expect(panel).toHaveTextContent('octofeed relay start')
    expect(screen.getByRole('button', { name: 'Relancer maintenant' })).toBeEnabled()
  })

  it('tells a phone that X comes through the Mac, with no relay button', async () => {
    renderInApp(<XRelayStatus view={view({ lastXSyncAt: '2026-12-03T20:00:00.000Z', here: 'phone' })} now={NOW} />, { path: '/session' })
    await userEvent.click(await screen.findByRole('button', { name: 'Relais X' }))
    const panel = await screen.findByRole('dialog', { name: 'Relais X' })
    expect(panel).toHaveTextContent('X n’est plus à jour.')
    expect(panel).toHaveTextContent('garde Octofeed ouvert dans Chrome ou Firefox sur le Mac')
    expect(screen.queryByRole('button', { name: 'Relancer maintenant' })).not.toBeInTheDocument()
  })
})
