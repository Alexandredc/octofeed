import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderInApp } from '@/test/render'
import { FEATURES } from './features'
import { HelpMenu, TOUR_SEEN_KEY } from './help-menu'

interface TourConfig {
  steps: { element?: Element; popover: { title: string; description: string } }[]
  onDestroyed: () => void
}
const drive = vi.fn()
const driver = vi.fn((_config: TourConfig) => ({ drive }))
vi.mock('driver.js', () => ({ driver: (config: TourConfig) => driver(config) }))

beforeEach(() => {
  vi.clearAllMocks()
  // jsdom lays nothing out: every element counts as on screen.
  vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([new DOMRect()] as unknown as DOMRectList)
  window.localStorage.clear()
})

describe('HelpMenu', () => {
  it('starts the highlighted tour on the first visit, then remembers it', async () => {
    renderInApp(
      <>
        <a href="/list" data-tour="list">Liste</a>
        <HelpMenu />
      </>,
    )
    await waitFor(() => expect(drive).toHaveBeenCalled(), { timeout: 2000 })
    const config = driver.mock.calls[0]![0]
    expect(config.steps).toHaveLength(FEATURES.length + 2)
    const list = config.steps.find((step) => step.popover.title === 'Liste')
    expect(list?.element).toBe(screen.getByText('Liste', { selector: 'a' }))
    const cli = config.steps.find((step) => step.popover.title === 'En arrière-plan')
    expect(cli?.element).toBeUndefined()
    expect(cli?.popover.description).toContain('<code>octofeed start</code>')
    expect(config.steps.at(-1)?.element).toBe(screen.getByRole('button', { name: 'Aide' }))

    config.onDestroyed()
    expect(window.localStorage.getItem(TOUR_SEEN_KEY)).not.toBeNull()
  })

  it('describes each feature, shows the commands like a terminal, and replays the tour', async () => {
    window.localStorage.setItem(TOUR_SEEN_KEY, 'seen')
    renderInApp(<HelpMenu />)
    await userEvent.click(await screen.findByRole('button', { name: 'Aide' }))
    const help = await screen.findByRole('dialog', { name: 'Comment marche Octofeed' })
    expect(within(help).getAllByRole('heading', { level: 3 })).toHaveLength(FEATURES.length)
    expect(within(help).getByText('octofeed logs', { selector: 'code' })).toBeInTheDocument()
    expect(within(help).getByText('le résumé suffit')).toBeInTheDocument()
    expect(within(help).getByRole('link', { name: 'Voir les suggestions' })).toHaveAttribute('href', '/settings?section=sources')
    expect(drive).not.toHaveBeenCalled()

    await userEvent.click(within(help).getByRole('button', { name: 'Revoir la visite guidée' }))
    await waitFor(() => expect(drive).toHaveBeenCalled())
  })
})
