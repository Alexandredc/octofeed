import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderInApp } from '@/test/render'
import { MatinalProvider } from './matinal-context'
import { HeaderPlayer } from './header-player'

const getMatinal = vi.fn()
const requestMatinal = vi.fn(async () => ({ started: true }))
vi.mock('@/server/matinal.functions', () => ({
  getMatinal: () => getMatinal(),
  requestMatinal: () => requestMatinal(),
}))

const ready = {
  id: '6f1c2b1e-0000-4000-8000-000000000001',
  date: '2026-12-02',
  status: 'ready' as const,
  voice: 'system' as const,
  error: null,
  createdAt: '2026-12-02T06:45:00.000Z',
  chapters: [
    { itemId: null, title: '', url: null, text: 'Bonjour.', mimeType: 'audio/mp4', seconds: 20 },
    { itemId: 'a', title: 'Postgres 18', url: 'https://www.example.com/a', sourceName: 'Example', speaker: 'Charon', text: '…', mimeType: 'audio/mp4', seconds: 100 },
    { itemId: null, title: '', url: null, text: 'Bonne journée.', mimeType: 'audio/mp4', seconds: 10 },
  ],
}

function renderPlayer() {
  return renderInApp(
    <MatinalProvider>
      <HeaderPlayer />
    </MatinalProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  HTMLMediaElement.prototype.play = vi.fn(async () => {})
  HTMLMediaElement.prototype.pause = vi.fn()
})

describe('MobilePlayer', () => {
  it('keeps the popover until the matinal is ready', async () => {
    getMatinal.mockResolvedValue({ matinal: { ...ready, status: 'error', error: 'quota', chapters: [] }, running: false, demo: false })
    renderPlayer()
    await waitFor(() => expect(getMatinal).toHaveBeenCalled())
    await screen.findByRole('button', { name: /Matinale.*Quota de voix épuisé/ })
    expect(document.querySelector('[data-slot=drawer-trigger]')).not.toBeInTheDocument()
  })

  it('opens a full-screen player with every chapter from the header', async () => {
    getMatinal.mockResolvedValue({ matinal: ready, running: false, demo: false })
    const { container } = renderPlayer()
    const bar = await screen.findByRole('group', { name: 'Matinale audio' })

    await userEvent.click(within(bar).getByRole('button', { name: 'Écouter la matinale' }))
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled()

    const phoneTrigger = bar.querySelector<HTMLElement>('[data-slot=drawer-trigger]')!
    expect(phoneTrigger).toHaveAccessibleName(/^Matinale/)
    await userEvent.click(phoneTrigger)
    const player = await screen.findByRole('dialog', { name: 'Ta matinale' })
    expect(within(player).getByText('Chapitre 1 sur 3')).toBeInTheDocument()
    const chapters = within(player).getAllByRole('listitem')
    expect(chapters).toHaveLength(3)

    await userEvent.click(within(player).getByRole('button', { name: /Postgres 18/ }))
    await waitFor(() => expect(container.querySelector('audio')).toHaveAttribute('src', `/api/matinal/${ready.id}/1`))
    expect(within(player).getByText('Chapitre 2 sur 3')).toBeInTheDocument()
    expect(within(player).getByText('avec Charon')).toBeInTheDocument()

    await userEvent.click(within(player).getByRole('button', { name: 'Réduire le lecteur' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ta matinale' })).not.toBeInTheDocument())
  })
})
