import { screen, within } from '@testing-library/react'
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

  it('shows the Jev score and the pace of each source, and sorts on a column header', async () => {
    const sources = await renderSources()
    const rss = sources.filter((source) => source.type === 'rss')
    const list = () => within(screen.getAllByRole('list').find((ul) => ul.querySelector('li'))!)
    const names = () =>
      list()
        .getAllByRole('button', { name: /^Détails de / })
        .map((button) => button.getAttribute('aria-label')!.replace('Détails de ', ''))

    expect(await screen.findByTestId('sources-scroll')).toHaveClass('overflow-y-auto')
    await userEvent.click(screen.getByRole('button', { name: /Score Jev/ }))
    const byScore = [...rss].sort((a, b) => (b.stats.averageScore ?? -1) - (a.stats.averageScore ?? -1) || a.name.localeCompare(b.name))
    expect(names()).toEqual(byScore.map((source) => source.name))
    const best = byScore[0]!
    expect(screen.getAllByLabelText(`Score Jev moyen de ses contenus sur 30 jours : ${best.stats.averageScore} / 100`).length).toBeGreaterThan(0)
    expect(screen.getAllByLabelText(/^Contenus publiés sur 30 jours : \d+$/).length).toBe(sources.length)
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
