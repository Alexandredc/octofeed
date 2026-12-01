import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderInApp } from '@/test/render'
import { SourceSuggestions } from './source-suggestions'
import { TrialReviews } from './trial-reviews'

const getSuggestions = vi.fn()
const requestSuggestions = vi.fn()
const adoptSourceSuggestion = vi.fn(async (_: unknown) => ({ sourceId: 'new' }))
const dismissSourceSuggestion = vi.fn(async (_: unknown) => {})
const getTrialReviews = vi.fn()
const keepSource = vi.fn(async (_: unknown) => {})
const removeSource = vi.fn(async (_: unknown) => {})

vi.mock('@/server/discovery.functions', () => ({
  getSuggestions: () => getSuggestions(),
  requestSuggestions: () => requestSuggestions(),
  adoptSourceSuggestion: (input: unknown) => adoptSourceSuggestion(input),
  dismissSourceSuggestion: (input: unknown) => dismissSourceSuggestion(input),
  getTrialReviews: () => getTrialReviews(),
  keepSource: (input: unknown) => keepSource(input),
}))
vi.mock('@/server/settings.functions', () => ({ removeSource: (input: unknown) => removeSource(input) }))

const suggestion = {
  id: 's1',
  url: 'https://fresh.dev/feed.xml',
  siteUrl: 'https://fresh.dev',
  name: 'Fresh Dev',
  reason: 'Proche de ce que tu lis sur Postgres.',
  status: 'pending',
  createdAt: '2026-12-01T07:00:00.000Z',
  decidedAt: null,
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('SourceSuggestions', () => {
  it('lists the suggestions and adopts one on trial', async () => {
    getSuggestions.mockResolvedValue({ pending: [suggestion], lastRunAt: '2026-12-01T07:00:00.000Z', running: false, demo: false })
    const onAdopted = vi.fn()
    const onCountChange = vi.fn()
    renderInApp(<SourceSuggestions onAdopted={onAdopted} onCountChange={onCountChange} />, { path: '/settings' })

    expect(await screen.findByText('Proche de ce que tu lis sur Postgres.')).toBeInTheDocument()
    expect(onCountChange).toHaveBeenLastCalledWith(1)
    await userEvent.click(screen.getByRole('button', { name: 'Adopter Fresh Dev à l’essai' }))

    expect(adoptSourceSuggestion).toHaveBeenCalledWith({ data: { id: 's1' } })
    expect(await screen.findByText('Fresh Dev est à l’essai pour 2 semaines.')).toBeInTheDocument()
    expect(onAdopted).toHaveBeenCalled()
  })

  it('dismisses a suggestion for good', async () => {
    getSuggestions.mockResolvedValue({ pending: [suggestion], lastRunAt: null, running: false, demo: false })
    renderInApp(<SourceSuggestions onAdopted={() => {}} />, { path: '/settings' })
    await userEvent.click(await screen.findByRole('button', { name: 'Ne plus proposer Fresh Dev' }))
    expect(dismissSourceSuggestion).toHaveBeenCalledWith({ data: { id: 's1' } })
    expect(screen.queryByText('Fresh Dev')).not.toBeInTheDocument()
  })

  it('asks the AI for new sources on demand', async () => {
    getSuggestions.mockResolvedValue({ pending: [], lastRunAt: null, running: false, demo: false })
    requestSuggestions.mockResolvedValue({ added: 0 })
    renderInApp(<SourceSuggestions onAdopted={() => {}} />, { path: '/settings' })
    await userEvent.click(await screen.findByRole('button', { name: 'Proposer des sources' }))
    await waitFor(() => expect(requestSuggestions).toHaveBeenCalled())
    expect(await screen.findByText(/n’a pas trouvé de flux vivant/)).toBeInTheDocument()
  })
})

describe('TrialReviews', () => {
  const review = { id: 'src', name: 'Fresh Dev', trialStartedAt: '2026-11-15T07:00:00.000Z', items: 12, averageScore: 71, inSessions: 4, kept: 2 }

  it('shows how the trial went and keeps the source', async () => {
    getTrialReviews.mockResolvedValue([review])
    renderInApp(<TrialReviews />, { path: '/session' })
    expect(await screen.findByText(/12 contenus · score moyen 71 · 4 dans tes sessions · 2 lus ou gardés/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Garder' }))
    expect(keepSource).toHaveBeenCalledWith({ data: { id: 'src' } })
    expect(await screen.findByText('Fresh Dev fait maintenant partie de tes sources.')).toBeInTheDocument()
  })

  it('removes the source when the user says no', async () => {
    getTrialReviews.mockResolvedValue([review])
    renderInApp(<TrialReviews />, { path: '/session' })
    await userEvent.click(await screen.findByRole('button', { name: 'Retirer' }))
    expect(removeSource).toHaveBeenCalledWith({ data: { id: 'src' } })
  })
})
