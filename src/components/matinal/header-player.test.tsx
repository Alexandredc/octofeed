import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderInApp } from '@/test/render'
import { HeaderPlayer } from './header-player'
import { MatinalProvider } from './matinal-context'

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
    { itemId: 'a', title: 'Postgres 18', url: 'https://www.example.com/a', sourceName: 'Example', text: '…', mimeType: 'audio/mp4', seconds: 100 },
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

describe('HeaderPlayer', () => {
  it('names the matinal and offers to prepare it', async () => {
    getMatinal.mockResolvedValue({ matinal: null, running: false, demo: false })
    renderPlayer()
    const group = await screen.findByRole('group', { name: 'Matinale audio' })
    await userEvent.click(await within(group).findByRole('button', { name: /Matinale.*À préparer/ }))
    const panel = await screen.findByRole('dialog', { name: 'Ta matinale' })
    await userEvent.click(within(panel).getByRole('button', { name: 'Préparer' }))
    expect(requestMatinal).toHaveBeenCalled()
    expect(within(panel).getByRole('status')).toHaveTextContent('Préparation en cours')
  })

  it('explains a missing API key', async () => {
    getMatinal.mockResolvedValue({ matinal: { ...ready, status: 'error', error: 'no-key', chapters: [] }, running: false, demo: false })
    renderPlayer()
    await userEvent.click(await screen.findByRole('button', { name: /Matinale.*Échec/ }))
    const panel = await screen.findByRole('dialog', { name: 'Ta matinale' })
    expect(within(panel).getByText(/La voix choisie demande une clé d’API/)).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })

  it('offers to start again after a preparation cut short by a server stop', async () => {
    getMatinal.mockResolvedValue({ matinal: { ...ready, status: 'error', error: 'interrupted', chapters: [] }, running: false, demo: false })
    renderPlayer()
    await userEvent.click(await screen.findByRole('button', { name: /Matinale.*Échec/ }))
    const panel = await screen.findByRole('dialog', { name: 'Ta matinale' })
    expect(within(panel).getByText(/interrompue par un arrêt du serveur/)).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })

  it('names a used-up speech quota and leads to another voice', async () => {
    getMatinal.mockResolvedValue({ matinal: { ...ready, voice: 'google', status: 'error', error: 'quota', chapters: [] }, running: false, demo: false })
    renderPlayer()
    await userEvent.click(await screen.findByRole('button', { name: /Matinale.*Quota de voix épuisé/ }))
    const panel = await screen.findByRole('dialog', { name: 'Ta matinale' })
    expect(within(panel).getByText(/Le quota de Gemini est épuisé/)).toBeInTheDocument()
    expect(within(panel).getByText(/10 enregistrements par jour/)).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'Changer de voix' })).toHaveAttribute('href', '/settings?section=brief')
    expect(within(panel).getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })

  it('explains the monthly Azure free tier when its quota is used up', async () => {
    getMatinal.mockResolvedValue({ matinal: { ...ready, voice: 'azure', status: 'error', error: 'quota', chapters: [] }, running: false, demo: false })
    renderPlayer()
    await userEvent.click(await screen.findByRole('button', { name: /Matinale.*Quota de voix épuisé/ }))
    const panel = await screen.findByRole('dialog', { name: 'Ta matinale' })
    expect(within(panel).getByText(/Le quota de Azure AI Speech est épuisé/)).toBeInTheDocument()
    expect(within(panel).getByText(/500 000 caractères par mois/)).toBeInTheDocument()
    expect(within(panel).queryByText(/10 enregistrements par jour/)).not.toBeInTheDocument()
  })

  it('opens the panel from its icon while the matinal is not ready, as on a phone', async () => {
    getMatinal.mockResolvedValue({ matinal: { ...ready, voice: 'google', status: 'error', error: 'quota', chapters: [] }, running: false, demo: false })
    const { container } = renderPlayer()
    await screen.findByRole('button', { name: /Matinale.*Quota de voix épuisé/ })
    await userEvent.click(container.querySelector('.lucide-headphones')!)
    expect(await screen.findByRole('dialog', { name: 'Ta matinale' })).toBeInTheDocument()
  })

  it('plays the chapters from the header and its panel', async () => {
    getMatinal.mockResolvedValue({ matinal: ready, running: false, demo: false })
    const { container } = renderPlayer()
    const group = await screen.findByRole('group', { name: 'Matinale audio' })
    await userEvent.click(await within(group).findByRole('button', { name: 'Écouter la matinale' }))
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled()
    container.querySelector('audio')!.dispatchEvent(new Event('play'))
    expect(await within(group).findByRole('button', { name: 'Mettre en pause' })).toBeInTheDocument()
    const desktopTrigger = () => group.querySelector<HTMLElement>('[data-slot=popover-trigger]')!
    expect(desktopTrigger()).toHaveAccessibleName(/Matinale.*1\/3 · Introduction/)

    await userEvent.click(desktopTrigger())
    const panel = await screen.findByRole('dialog', { name: 'Ta matinale' })
    expect(within(panel).getByText('1 sujets · 2 min')).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'Example · example.com' })).toHaveAttribute('href', 'https://www.example.com/a')

    await userEvent.click(within(panel).getByRole('button', { name: 'Chapitre suivant' }))
    await waitFor(() => expect(container.querySelector('audio')).toHaveAttribute('src', `/api/matinal/${ready.id}/1`))
    expect(desktopTrigger()).toHaveAccessibleName(/2\/3 · Postgres 18/)
  })
})
