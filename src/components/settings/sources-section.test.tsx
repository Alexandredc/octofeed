import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { seedDemo } from '@/db/demo/seed-demo'
import { getProfile } from '@/server/items.server'
import { listSourcesWithStats } from '@/server/settings.server'
import { createTestDb } from '@/test/db'
import { renderInApp } from '@/test/render'
import { SourcesSection } from './sources-section'

const removeSource = vi.fn(async (_: unknown) => {})
vi.mock('@/server/settings.functions', () => ({
  removeSource: (input: unknown) => removeSource(input),
}))
vi.mock('@/server/discovery.functions', () => ({
  getTrialReviews: async () => [],
  getSuggestions: async () => ({ pending: [], lastRunAt: null, running: false, demo: false }),
  requestSuggestions: vi.fn(),
  adoptSourceSuggestion: vi.fn(),
  dismissSourceSuggestion: vi.fn(),
  keepSource: vi.fn(),
}))
vi.mock('@/server/rsshub.functions', () => ({
  getRsshubStatus: async () => ({ docker: 'demo' }),
  setupRsshub: vi.fn(),
  removeRsshub: vi.fn(),
}))

const NOW = new Date('2026-12-01T07:00:00')

async function renderSources() {
  const db = await createTestDb()
  await seedDemo(db, NOW, { history: false })
  const sources = await listSourcesWithStats(db, NOW)
  const profile = (await getProfile(db))!
  renderInApp(<SourcesSection sources={sources} profile={profile} save={async () => {}} />, { path: '/settings' })
  return sources
}

afterEach(() => {
  removeSource.mockClear()
  vi.restoreAllMocks()
})

describe('SourcesSection', () => {
  it('deletes a source from its row after confirmation', async () => {
    const sources = await renderSources()
    const target = sources[0]!
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    await userEvent.click(await screen.findByRole('button', { name: `Supprimer la source ${target.name}` }))

    expect(removeSource).toHaveBeenCalledWith({ data: { id: target.id } })
    expect(screen.queryByRole('button', { name: `Supprimer la source ${target.name}` })).not.toBeInTheDocument()
  })

  it('puts the suggestions in their own tab', async () => {
    await renderSources()
    expect(await screen.findByRole('tab', { name: 'Mes sources' })).toHaveAttribute('aria-selected', 'true')
    await userEvent.click(screen.getByRole('tab', { name: 'À découvrir' }))
    expect(await screen.findByRole('tabpanel', { name: 'À découvrir' })).toHaveTextContent('L’IA te propose des sources')
  })

  it('keeps the source when the confirmation is declined', async () => {
    const sources = await renderSources()
    const target = sources[0]!
    vi.spyOn(window, 'confirm').mockReturnValue(false)

    await userEvent.click(await screen.findByRole('button', { name: `Supprimer la source ${target.name}` }))

    expect(removeSource).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: `Supprimer la source ${target.name}` })).toBeInTheDocument()
  })
})
