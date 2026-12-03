import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ItemView, SessionView } from '@/lib/item-view'
import { renderInApp } from '@/test/render'
import { SessionScreen } from './session-screen'

const recordItemAction = vi.fn(async (_: unknown) => {})
const finishSession = vi.fn(async (_: unknown) => {})
const rebuildSession = vi.fn(async (_: unknown) => {})

vi.mock('@/server/discovery.functions', () => ({
  getTrialReviews: async () => [],
  getSuggestions: async () => ({ pending: [], lastRunAt: null, running: false, demo: false }),
  requestSuggestions: vi.fn(),
  adoptSourceSuggestion: vi.fn(),
  dismissSourceSuggestion: vi.fn(),
  keepSource: vi.fn(),
}))
vi.mock('@/server/session.functions', () => ({
  recordItemAction: (input: unknown) => recordItemAction(input),
  finishSession: (input: unknown) => finishSession(input),
  rebuildSession: (input: unknown) => rebuildSession(input),
}))

function item(id: string, overrides: Partial<ItemView> = {}): ItemView {
  return {
    id,
    kind: 'article',
    url: `https://example.com/${id}`,
    sourceId: 's',
    sourceName: 'Example',
    sourceType: 'rss',
    author: null,
    publishedAt: new Date().toISOString(),
    readingMinutes: 5,
    category: 'data',
    score: 85,
    breakdown: { relevance: 35, novelty: 20, signal: 15, density: 15 },
    title: `Title ${id}`,
    tldr: `Summary ${id}`,
    keyPoints: ['Point one', 'Point two'],
    whyForYou: 'Because',
    thread: null,
    action: null,
    actedAt: null,
    savedAt: null,
    topic: null,
    filtered: false,
    topicConfidence: null,
    summarized: true,
    ...overrides,
  }
}

function session(items: ItemView[]): SessionView {
  return {
    id: 'plan-1',
    minutes: 15,
    ranker: 'rules',
    requestedRanker: 'rules',
    fellBackToRules: false,
    demo: false,
    items,
    reasons: Object.fromEntries(items.map((entry) => [entry.id, `Reason ${entry.id}`])),
    deferredCount: 0,
    completedAt: null,
    waitingCount: 4,
    pendingAnalysisCount: 0,
    streakBeforeToday: 4,
  }
}

beforeEach(() => {
  recordItemAction.mockClear()
  finishSession.mockClear()
})

describe('SessionScreen', () => {
  it('shows the first card with its reason and the progress', async () => {
    renderInApp(<SessionScreen session={session([item('a'), item('b')])} />)
    expect(await screen.findByRole('heading', { name: 'Title a' })).toBeInTheDocument()
    expect(screen.getByText(/Reason a/)).toBeInTheDocument()
    expect(screen.getByText('1 / 2 · 0 min sur 15')).toBeInTheDocument()
  })

  it('records a skip when moving on with the arrow key', async () => {
    renderInApp(<SessionScreen session={session([item('a'), item('b')])} />)
    await screen.findByRole('heading', { name: 'Title a' })
    await userEvent.keyboard('{ArrowRight}')

    expect(await screen.findByRole('heading', { name: 'Title b' })).toBeInTheDocument()
    expect(recordItemAction).toHaveBeenCalledWith({
      data: expect.objectContaining({ itemId: 'a', action: 'skipped', sessionId: 'plan-1', rank: 1 }),
    })
  })

  it('goes back to the top of the page for the next card', async () => {
    const scrollTo = vi.fn()
    vi.stubGlobal('scrollTo', scrollTo)
    vi.stubGlobal('scrollY', 900)
    try {
      renderInApp(<SessionScreen session={session([item('a'), item('b')])} />)
      await screen.findByRole('heading', { name: 'Title a' })
      scrollTo.mockClear()
      await userEvent.keyboard('{ArrowRight}')
      expect(await screen.findByRole('heading', { name: 'Title b' })).toBeInTheDocument()
      expect(scrollTo).toHaveBeenCalledWith({ top: 0 })
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('records "summary is enough" with the e key', async () => {
    renderInApp(<SessionScreen session={session([item('a'), item('b')])} />)
    await screen.findByRole('heading', { name: 'Title a' })
    await userEvent.keyboard('e')
    expect(recordItemAction).toHaveBeenCalledWith({ data: expect.objectContaining({ itemId: 'a', action: 'summary_enough' }) })
  })

  it('goes back without recording anything', async () => {
    renderInApp(<SessionScreen session={session([item('a'), item('b')])} />)
    await screen.findByRole('heading', { name: 'Title a' })
    await userEvent.keyboard('{ArrowRight}')
    recordItemAction.mockClear()
    await userEvent.keyboard('{ArrowLeft}')
    expect(await screen.findByRole('heading', { name: 'Title a' })).toBeInTheDocument()
    expect(recordItemAction).not.toHaveBeenCalled()
  })

  it('ends the session after the last card', async () => {
    renderInApp(<SessionScreen session={session([item('a')])} />)
    await screen.findByRole('heading', { name: 'Title a' })
    const finishButtons = screen.getAllByRole('button', { name: 'Terminer la session' })
    await userEvent.click(finishButtons[0]!)

    expect(await screen.findByRole('heading', { name: 'Ta veille du jour est bouclée.' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Le poulpe Octofeed/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voir la liste' })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Recomposer la session' })).toBeInTheDocument()
    await waitFor(() => expect(finishSession).toHaveBeenCalledWith({ data: expect.objectContaining({ sessionId: 'plan-1' }) }))
  })

  it('sums up what was seen, saved and read at the end', async () => {
    const items = [
      item('a', { action: 'saved', readingMinutes: 4 }),
      item('b', { action: 'summary_enough', readingMinutes: 6, category: 'secu' }),
      item('c', { action: 'skipped', readingMinutes: 9 }),
      item('d'),
    ]
    renderInApp(<SessionScreen session={session(items)} />)
    await screen.findByRole('heading', { name: 'Title d' })
    await userEvent.click(screen.getAllByRole('button', { name: 'Terminer la session' })[0]!)

    const summary = await screen.findByLabelText('Ta session en chiffres')
    expect(within(summary).getByText('contenus vus').nextSibling).toHaveTextContent('2')
    expect(within(summary).getByText('gardés').nextSibling).toHaveTextContent('1')
    expect(within(summary).getByText('de lecture').nextSibling).toHaveTextContent('10 min')
    // The streak counts today once the session is done (4 days before + today).
    expect(within(summary).getByText('jours d’affilée').nextSibling).toHaveTextContent('5')
    expect(screen.getByText(/2 sujets ont tourné autour de toi/)).toBeInTheDocument()
  })

  it('ignores shortcuts while typing in a field', async () => {
    renderInApp(
      <>
        <input aria-label="field" />
        <SessionScreen session={session([item('a'), item('b')])} />
      </>,
    )
    await screen.findByRole('heading', { name: 'Title a' })
    await userEvent.type(screen.getByRole('textbox', { name: 'field' }), 'e')
    expect(recordItemAction).not.toHaveBeenCalled()
  })

  it('invites to add sources when the session is empty', async () => {
    renderInApp(<SessionScreen session={session([])} />)
    expect(await screen.findByRole('heading', { name: 'Rien à lire pour l’instant' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ajouter des sources' })).toBeInTheDocument()
  })

  it('rebuilds the empty session once items have been analysed', async () => {
    rebuildSession.mockClear()
    renderInApp(<SessionScreen session={{ ...session([]), pendingAnalysisCount: 12 }} />)
    expect(await screen.findByText(/12 contenus sont en cours d’analyse/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Recomposer la session' }))
    await waitFor(() => expect(rebuildSession).toHaveBeenCalledWith({ data: { minutes: 15 } }))
  })
})
