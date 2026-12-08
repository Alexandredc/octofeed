import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ItemView } from '@/lib/item-view'
import { Toaster, toast } from '@/components/ui/toaster'
import { renderInApp } from '@/test/render'
import { DEFAULT_LIST_FILTERS } from './filters/list-filters'
import { ListScreen, sourcesOf } from './list-screen'

const recordItemAction = vi.fn(async (_: unknown) => {})
const previewBacklogCleanup = vi.fn(async ({ data }: { data: { belowScore: number | null; olderThanDays: number | null; kind: string | null; everything?: boolean } }) => ({
  count: data.olderThanDays === null ? 1 : 2,
}))
const runBacklogCleanup = vi.fn(async (_: unknown) => ({ itemIds: ['low'], at: '2026-12-03T12:00:00.000Z' }))
vi.mock('@/server/backlog.functions', () => ({
  previewBacklogCleanup: (input: { data: { belowScore: number | null; olderThanDays: number | null; kind: string | null; everything?: boolean } }) => previewBacklogCleanup(input),
  runBacklogCleanup: (input: unknown) => runBacklogCleanup(input),
  undoBacklogCleanup: vi.fn(),
}))
const keepFilteredItem = vi.fn(async (_: unknown) => null)
const summarizeItemNow = vi.fn(async ({ data }: { data: { itemId: string } }) => ({
  ...item(data.itemId),
  title: 'Titre résumé',
  tldr: 'Le résumé écrit à l’ouverture.',
  summarized: true,
}))
const addTopic = vi.fn(async (_: unknown) => ({ topics: ['Agents IA', 'Sécurité'] }))
vi.mock('@/server/item-summary.functions', () => ({
  addTopic: (input: unknown) => addTopic(input),
  keepFilteredItem: (input: unknown) => keepFilteredItem(input),
  summarizeItemNow: (input: { data: { itemId: string } }) => summarizeItemNow(input),
}))
const setItemSaved = vi.fn(async ({ data }: { data: { itemId: string; saved: boolean } }) => ({ savedAt: data.saved ? '2026-12-03T12:00:00.000Z' : null }))
vi.mock('@/server/session.functions', () => ({
  recordItemAction: (input: unknown) => recordItemAction(input),
  setItemSaved: (input: { data: { itemId: string; saved: boolean } }) => setItemSaved(input),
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
    readingMinutes: 4,
    category: 'secu',
    score: 82,
    breakdown: null,
    title: `Title ${id}`,
    tldr: null,
    keyPoints: [],
    whyForYou: null,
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

beforeEach(() => {
  recordItemAction.mockClear()
  toast.dismiss()
})

describe('sourcesOf', () => {
  it('lists each source once, sorted by name', () => {
    const list = [
      item('a', { sourceId: 'v', sourceName: 'Vercel News' }),
      item('b', { sourceId: 'l', sourceName: 'lwn.net' }),
      item('c', { sourceId: 'v', sourceName: 'Vercel News' }),
    ]
    expect(sourcesOf(list, 'fr')).toEqual([
      { value: 'l', label: 'lwn.net' },
      { value: 'v', label: 'Vercel News' },
    ])
  })
})

describe('ListScreen', () => {
  it('shows one row per item with the session dot and the X source', async () => {
    renderInApp(
      <ListScreen list={{ items: [item('a'), item('b', { kind: 'x', author: '@secu_daily' })], sessionItemIds: ['a'] }} />,
      { path: '/list' },
    )
    const rows = await screen.findAllByRole('row')
    expect(rows).toHaveLength(3)
    expect(within(rows[1]!).getByRole('img', { name: 'Dans ta session du jour' })).toBeInTheDocument()
    expect(within(rows[1]!).queryByRole('img', { name: 'Post X' })).not.toBeInTheDocument()
    expect(within(rows[2]!).getByRole('img', { name: 'Post X' })).toBeInTheDocument()
    expect(within(rows[2]!).getByText('@secu_daily')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'À lire 2' })).toHaveAttribute('aria-selected', 'true')
    await userEvent.hover(within(rows[1]!).getByRole('img', { name: 'Dans ta session du jour' }))
    expect(await screen.findByRole('tooltip', { name: 'Dans ta session du jour' })).toBeInTheDocument()
  })

  it('marks the focused row as read with the e key', async () => {
    renderInApp(<ListScreen list={{ items: [item('a'), item('b')], sessionItemIds: [] }} />, { path: '/list' })
    const rows = await screen.findAllByRole('row')
    rows[1]!.focus()
    await userEvent.keyboard('j')
    await userEvent.keyboard('e')
    expect(recordItemAction).toHaveBeenCalledWith({ data: { itemId: 'b', action: 'summary_enough' } })
    expect(screen.queryByText('Title b')).not.toBeInTheDocument()
    // Focus lands on the remaining row, so the keyboard keeps working.
    expect(screen.getAllByRole('row')[1]).toHaveFocus()
  })

  it('shows unread items by default and every item on demand', async () => {
    renderInApp(
      <ListScreen list={{ items: [item('a'), item('b', { action: 'saved', title: 'Already read' })], sessionItemIds: [] }} />,
      { path: '/list' },
    )
    expect(await screen.findByRole('tab', { name: 'À lire 1' })).toBeInTheDocument()
    expect(screen.queryByText('Already read')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Tous 2' }))
    expect(screen.getByText('Already read')).toBeInTheDocument()
  })

  it('removes a row read under the unread filter', async () => {
    renderInApp(<ListScreen list={{ items: [item('a'), item('b')], sessionItemIds: [] }} />, { path: '/list' })
    const [first] = await screen.findAllByRole('button', { name: 'Marquer comme lu' })
    await userEvent.click(first!)
    expect(recordItemAction).toHaveBeenCalledWith({ data: { itemId: 'a', action: 'summary_enough' } })
    expect(screen.queryByText('Title a')).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'À lire 1' })).toBeInTheDocument()
  })

  it('marks a read item as unread again from the full list', async () => {
    renderInApp(<ListScreen list={{ items: [item('a', { action: 'saved' })], sessionItemIds: [] }} />, { path: '/list' })
    await userEvent.click(await screen.findByRole('tab', { name: /^Tous/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Marquer comme non lu' }))
    expect(recordItemAction).toHaveBeenLastCalledWith({ data: { itemId: 'a', action: 'unread' } })
  })

  it('opens a preview with the summary when a title is clicked', async () => {
    renderInApp(
      <ListScreen list={{ items: [item('a', { tldr: 'Short summary', keyPoints: ['First point'] })], sessionItemIds: [] }} />,
      { path: '/list' },
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Title a' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Short summary')).toBeInTheDocument()
    expect(within(dialog).getByText('First point')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Marquer comme lu' }))
    expect(recordItemAction).toHaveBeenCalledWith({ data: { itemId: 'a', action: 'summary_enough' } })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('opens the preview from anywhere on the row, but not from its own controls', async () => {
    renderInApp(<ListScreen list={{ items: [item('a', { sourceName: 'Vercel News' })], sessionItemIds: [] }} />, { path: '/list' })
    await userEvent.click(await screen.findByRole('button', { name: 'Marquer comme lu' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole('tab', { name: /^Tous/ }))
    await userEvent.click(screen.getByText('Vercel News'))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('keeps the preview open when an item is marked as unread from it', async () => {
    renderInApp(<ListScreen list={{ items: [item('a', { action: 'summary_enough' })], sessionItemIds: [] }} />, { path: '/list' })
    await userEvent.click(await screen.findByRole('tab', { name: /^Tous/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Title a' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Marquer comme non lu' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('keeps only relevant items when asked: high score or in today’s session', async () => {
    renderInApp(
      <ListScreen
        list={{
          items: [item('high', { score: 85 }), item('low', { score: 40 }), item('picked', { score: 30 })],
          sessionItemIds: ['picked'],
        }}
      />,
      { path: '/list' },
    )
    await userEvent.click(await screen.findByRole('tab', { name: 'Pertinents 2' }))
    expect(screen.getByRole('tab', { name: /^Pertinents/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Title high')).toBeInTheDocument()
    expect(screen.getByText('Title picked')).toBeInTheDocument()
    expect(screen.queryByText('Title low')).not.toBeInTheDocument()
  })

  it('marks every unread item read from the cleanup, by type', async () => {
    renderInApp(<ListScreen list={{ items: [item('a'), item('b', { kind: 'x' })], sessionItemIds: [] }} />, { path: '/list' })
    await userEvent.click(await screen.findByRole('button', { name: 'Nettoyer la file…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Nettoyer la file de lecture' })
    await userEvent.click(within(within(dialog).getByRole('radiogroup', { name: 'Ce qui est marqué comme lu' })).getByRole('radio', { name: 'Tout' }))
    expect(within(dialog).queryByRole('checkbox', { name: 'Score inférieur à' })).not.toBeInTheDocument()
    await userEvent.click(within(within(dialog).getByRole('radiogroup', { name: 'Type de contenu' })).getByRole('radio', { name: 'Posts X' }))
    await vi.waitFor(() =>
      expect(previewBacklogCleanup).toHaveBeenLastCalledWith({ data: { belowScore: 80, olderThanDays: null, kind: 'x', everything: true } }),
    )
  })

  it('cleans up the backlog below a score, with a live count', async () => {
    renderInApp(<ListScreen list={{ items: [item('high', { score: 90 }), item('low', { score: 40 })], sessionItemIds: [] }} />, { path: '/list' })
    await userEvent.click(await screen.findByRole('button', { name: 'Nettoyer la file…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Nettoyer la file de lecture' })
    expect(await within(dialog).findByText('1 contenu sera marqué comme lu.')).toBeInTheDocument()
    expect(previewBacklogCleanup).toHaveBeenLastCalledWith({ data: { belowScore: 80, olderThanDays: null, kind: null, everything: false } })

    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Publiés il y a plus de' }))
    expect(await within(dialog).findByText('2 contenus seront marqués comme lus.')).toBeInTheDocument()
    expect(previewBacklogCleanup).toHaveBeenLastCalledWith({ data: { belowScore: 80, olderThanDays: 3, kind: null, everything: false } })

    await userEvent.click(within(within(dialog).getByRole('radiogroup', { name: 'Type de contenu' })).getByRole('radio', { name: 'Articles' }))
    await vi.waitFor(() => expect(previewBacklogCleanup).toHaveBeenLastCalledWith({ data: { belowScore: 80, olderThanDays: 3, kind: 'article', everything: false } }))
    await within(dialog).findByText('2 contenus seront marqués comme lus.')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Marquer comme lus' }))
    expect(runBacklogCleanup).toHaveBeenCalledWith({ data: { belowScore: 80, olderThanDays: 3, kind: 'article', everything: false } })
    expect(screen.queryByText('Title low')).not.toBeInTheDocument()
    expect(screen.getByText('Title high')).toBeInTheDocument()
  })

  it('keeps filtered items apart, with the reason, and can stop filtering one', async () => {
    renderInApp(
      <ListScreen list={{ items: [item('kept'), item('noise', { filtered: true, topicConfidence: 0.92 })], sessionItemIds: [] }} />,
      { path: '/list' },
    )
    expect(await screen.findByText('Title kept')).toBeInTheDocument()
    expect(screen.queryByText('Title noise')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('tab', { name: 'Masqués 1' }))
    expect(screen.queryByText('Title kept')).not.toBeInTheDocument()
    expect(screen.getByText('Hors sujets · Sécurité')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Title noise' }))
    const preview = await screen.findByRole('dialog', { name: 'Aperçu' })
    expect(within(preview).getByText('Filtré : ne correspond à aucun de tes sujets (sûr à 92 %). Catégorie : Sécurité.')).toBeInTheDocument()
    await userEvent.click(within(preview).getByRole('button', { name: 'Ne plus filtrer' }))
    expect(keepFilteredItem).toHaveBeenCalledWith({ data: { itemId: 'noise' } })
  })

  it('offers the filtered item’s category as a new topic, unless it is followed already', async () => {
    const noise = item('noise', { filtered: true, topicConfidence: 0.9, category: 'data' })
    renderInApp(<ListScreen list={{ items: [noise], sessionItemIds: [], topics: ['Agents IA'] }} />, { path: '/list' })
    await userEvent.click(await screen.findByRole('tab', { name: 'Masqués 1' }))
    await userEvent.click(screen.getByRole('button', { name: 'Title noise' }))
    const preview = await screen.findByRole('dialog', { name: 'Aperçu' })
    await userEvent.click(within(preview).getByRole('button', { name: 'Ajouter « Data & Postgres » à mes sujets' }))
    expect(addTopic).toHaveBeenCalledWith({ data: { label: 'Data & Postgres' } })
  })

  it('does not offer a category the reader already follows', async () => {
    const noise = item('noise', { filtered: true, topicConfidence: 0.9, category: 'secu' })
    renderInApp(<ListScreen list={{ items: [noise], sessionItemIds: [], topics: ['sécurité'] }} />, { path: '/list' })
    await userEvent.click(await screen.findByRole('tab', { name: 'Masqués 1' }))
    await userEvent.click(screen.getByRole('button', { name: 'Title noise' }))
    const preview = await screen.findByRole('dialog', { name: 'Aperçu' })
    expect(within(preview).queryByRole('button', { name: /à mes sujets/ })).not.toBeInTheDocument()
    expect(within(preview).getByRole('button', { name: 'Ne plus filtrer' })).toBeInTheDocument()
  })

  it('writes the summary when an item further down the queue is opened', async () => {
    let finish: () => void = () => {}
    summarizeItemNow.mockImplementationOnce(async ({ data }) => {
      await new Promise<void>((resolve) => (finish = resolve))
      return { ...item(data.itemId), tldr: 'Le résumé écrit à l’ouverture.', summarized: true }
    })
    renderInApp(<ListScreen list={{ items: [item('far', { summarized: false, tldr: null })], sessionItemIds: [] }} />, { path: '/list' })
    await userEvent.click(await screen.findByRole('button', { name: 'Title far' }))
    const preview = await screen.findByRole('dialog', { name: 'Aperçu' })
    expect(await within(preview).findByText('Résumé IA en cours…')).toBeInTheDocument()
    finish()
    expect(await within(preview).findByText('Le résumé écrit à l’ouverture.')).toBeInTheDocument()
    expect(summarizeItemNow).toHaveBeenCalledWith({ data: { itemId: 'far' } })
  })

  it('shows a compact dash for items not scored yet', async () => {
    renderInApp(<ListScreen list={{ items: [item('a', { score: null })], sessionItemIds: [] }} />, { path: '/list' })
    expect(await screen.findByRole('img', { name: 'Pas encore noté' })).toHaveTextContent('–')
  })

  it('filters the table by source from the Source header', async () => {
    renderInApp(
      <ListScreen
        list={{
          items: [item('a', { sourceId: 'v', sourceName: 'Vercel News' }), item('b', { sourceId: 'l', sourceName: 'LWN' }), item('c', { sourceId: 'x', sourceName: 'X', kind: 'x' })],
          sessionItemIds: [],
        }}
      />,
      { path: '/list' },
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Source' }))
    const menu = await screen.findByRole('dialog', { name: 'Source' })
    expect(within(menu).getByRole('checkbox', { name: /LWN/ })).toBeInTheDocument()
    await userEvent.click(within(within(menu).getByRole('radiogroup', { name: 'Type de source' })).getByRole('radio', { name: 'Articles' }))
    expect(within(menu).queryByRole('checkbox', { name: /^𝕏 X/ })).not.toBeInTheDocument()
    await userEvent.click(within(menu).getByRole('checkbox', { name: /Vercel News/ }))
    await userEvent.keyboard('{Escape}')
    expect(screen.getByText('Title a')).toBeInTheDocument()
    expect(screen.queryByText('Title b')).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'À lire 1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Source : Articles · 1' })).toBeInTheDocument()
    expect(screen.getByText(/2 filtres actifs/)).toBeInTheDocument()
    const room = screen.getAllByTestId('tab-count').map((count) => count.style.minWidth)
    expect(room[0]).toBe('calc(1ch + 14px)')

    await userEvent.click(screen.getByRole('button', { name: 'Tout effacer' }))
    expect(screen.getByText('Title b')).toBeInTheDocument()
    expect(screen.getByText('Title c')).toBeInTheDocument()    // The indicator keeps its room, hidden, so the toolbar does not move when a filter comes and goes.
    expect(screen.queryByRole('button', { name: 'Tout effacer' })).not.toBeInTheDocument()
    expect(screen.getByText(/1 filtre actif/).closest('span')).toHaveClass('invisible')
    // Each tab count keeps the room of its unfiltered count, so filtering does not move the tabs.
    expect(screen.getAllByTestId('tab-count').map((count) => count.style.minWidth)).toEqual(room)
  })

  it('says when the search matches nothing, and clears the filters from there', async () => {
    renderInApp(<ListScreen list={{ items: [item('a')], sessionItemIds: [] }} />, { path: '/list' })
    await userEvent.type(await screen.findByRole('searchbox', { name: 'Rechercher dans les titres' }), 'zzz')
    expect(screen.getByText('Aucun contenu ne correspond.')).toBeInTheDocument()
    expect(screen.getByText('0 sur 1 contenus')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Effacer les filtres' }))
    expect(screen.getByText('Title a')).toBeInTheDocument()
  })

  it('goes to the search with the slash key, and Escape clears it', async () => {
    renderInApp(<ListScreen list={{ items: [item('a')], sessionItemIds: [] }} />, { path: '/list' })
    const search = await screen.findByRole('searchbox', { name: 'Rechercher dans les titres' })
    await userEvent.keyboard('/')
    expect(search).toHaveFocus()
    await userEvent.keyboard('zzz')
    expect(screen.getByText('Aucun contenu ne correspond.')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(search).toHaveValue('')
    expect(screen.getByText('Title a')).toBeInTheDocument()
  })

  it('narrows by source and category, with the tab counts following', async () => {
    const onFiltersChange = vi.fn()
    renderInApp(
      <ListScreen
        list={{
          items: [
            item('pg', { sourceId: 'lwn', sourceName: 'lwn.net', category: 'data' }),
            item('ai', { sourceId: 'hn', sourceName: 'Hacker News', category: 'ia' }),
            item('ai2', { sourceId: 'hn', sourceName: 'Hacker News', category: 'ia', score: 40 }),
          ],
          sessionItemIds: [],
        }}
        filters={{ ...DEFAULT_LIST_FILTERS, sourceIds: ['hn'] }}
        onFiltersChange={onFiltersChange}
      />,
      { path: '/list' },
    )
    expect(await screen.findByRole('tab', { name: 'À lire 2' })).toBeInTheDocument()
    expect(screen.queryByText('Title pg')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Source : 1' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Catégorie' }))
    const menu = await screen.findByRole('dialog', { name: 'Catégorie' })
    await userEvent.click(within(menu).getByRole('checkbox', { name: /IA & agents/ }))
    expect(onFiltersChange).toHaveBeenLastCalledWith(expect.objectContaining({ sourceIds: ['hn'], categoryIds: ['ia'] }))
  })

  it('sorts and filters from the Score, Length and Received headers', async () => {
    const onFiltersChange = vi.fn()
    renderInApp(
      <ListScreen list={{ items: [item('a')], sessionItemIds: [] }} filters={{ ...DEFAULT_LIST_FILTERS, maxMinutes: 5 }} onFiltersChange={onFiltersChange} />,
      { path: '/list' },
    )
    expect(await screen.findByRole('columnheader', { name: /^Score/ })).toHaveAttribute('aria-sort', 'descending')
    expect(screen.getByRole('button', { name: 'Durée : ≤ 5' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Score' }))
    const score = await screen.findByRole('dialog', { name: 'Score' })
    await userEvent.click(within(within(score).getByRole('radiogroup', { name: 'Score minimum' })).getByRole('radio', { name: '≥ 60' }))
    expect(onFiltersChange).toHaveBeenLastCalledWith(expect.objectContaining({ minScore: 60, maxMinutes: 5 }))
    await userEvent.keyboard('{Escape}')

    await userEvent.click(screen.getByRole('button', { name: 'Reçu' }))
    const received = await screen.findByRole('dialog', { name: 'Reçu' })
    await userEvent.click(within(received).getByRole('button', { name: 'Plus récents d’abord' }))
    expect(onFiltersChange).toHaveBeenLastCalledWith(expect.objectContaining({ sort: 'recent' }))
    await userEvent.click(within(within(received).getByRole('radiogroup', { name: 'Période' })).getByRole('radio', { name: '24 h' }))
    expect(onFiltersChange).toHaveBeenLastCalledWith(expect.objectContaining({ receivedWithinHours: 24 }))
  })

  it('shows cards and a Filter sheet on a phone', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener: () => {}, removeEventListener: () => {} }))
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
          return []
        }
      },
    )
    try {
      renderInApp(
        <ListScreen list={{ items: [item('a', { readingMinutes: 3 }), item('b', { readingMinutes: 12 })], sessionItemIds: [] }} />,
        { path: '/list' },
      )
      expect(await screen.findByRole('list', { name: 'Contenus' })).toBeInTheDocument()
      expect(screen.queryByRole('table')).not.toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Filtrer' }))
      const sheet = await screen.findByRole('dialog', { name: 'Filtres' })
      await userEvent.click(within(within(sheet).getByRole('radiogroup', { name: 'Durée maximum' })).getByRole('radio', { name: '≤ 5 min' }))
      await userEvent.click(within(sheet).getByRole('button', { name: 'Voir 1 contenus' }))
      expect(screen.getByText('Title a')).toBeInTheDocument()
      expect(screen.queryByText('Title b')).not.toBeInTheDocument()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('saves an item from its row, and lists it under Saved even once read', async () => {
    renderInApp(<ListScreen list={{ items: [item('a'), item('b', { action: 'read_full', savedAt: '2026-12-01T08:00:00.000Z' })], sessionItemIds: [] }} />, {
      path: '/list',
    })
    expect(await screen.findByRole('tab', { name: 'Sauvegardés 1' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Sauvegarder' }))
    expect(setItemSaved).toHaveBeenLastCalledWith({ data: expect.objectContaining({ itemId: 'a', saved: true }) })
    expect(screen.getByRole('tab', { name: 'Sauvegardés 2' })).toBeInTheDocument()
    // Saving does not mark it read.
    expect(screen.getByText('Title a')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('tab', { name: 'Sauvegardés 2' }))
    expect(screen.getByText('Title b')).toBeInTheDocument()
    const rows = screen.getAllByRole('row')
    rows[1]!.focus()
    await userEvent.keyboard('s')
    expect(setItemSaved).toHaveBeenLastCalledWith({ data: { itemId: 'a', saved: false } })
    expect(screen.queryByText('Title a')).not.toBeInTheDocument()
    expect(screen.getAllByRole('row')[1]).toHaveFocus()
  })

  it('undoes a save and a removal from the toast, keeping the first save date', async () => {
    const first = '2026-12-01T08:00:00.000Z'
    renderInApp(
      <>
        <ListScreen list={{ items: [item('a'), item('b', { savedAt: first })], sessionItemIds: [] }} />
        <Toaster />
      </>,
      { path: '/list' },
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Sauvegarder' }))
    await screen.findByText('Sauvegardé. Retrouve-le dans l’onglet « Sauvegardés ».')
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(setItemSaved).toHaveBeenLastCalledWith({ data: { itemId: 'a', saved: false } })
    expect(screen.getByRole('tab', { name: 'Sauvegardés 1' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Retirer des sauvegardes' }))
    expect(setItemSaved).toHaveBeenLastCalledWith({ data: { itemId: 'b', saved: false } })
    expect(screen.getByRole('tab', { name: 'Sauvegardés 0' })).toBeInTheDocument()
    await screen.findByText('Retiré des sauvegardes.')
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(setItemSaved).toHaveBeenLastCalledWith({ data: { itemId: 'b', saved: true, at: first } })
    expect(screen.getByRole('tab', { name: 'Sauvegardés 1' })).toBeInTheDocument()
  })

  it('saves from the preview', async () => {
    renderInApp(<ListScreen list={{ items: [item('a')], sessionItemIds: [] }} />, { path: '/list' })
    await userEvent.click(await screen.findByRole('button', { name: 'Title a' }))
    const preview = await screen.findByRole('dialog', { name: 'Aperçu' })
    await userEvent.click(within(preview).getByRole('button', { name: 'Sauvegarder' }))
    expect(setItemSaved).toHaveBeenLastCalledWith({ data: expect.objectContaining({ itemId: 'a', saved: true }) })
    expect(within(preview).getByRole('button', { name: 'Sauvegardé' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('marks an item read with a swipe on a phone, and takes it back from the toast', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener: () => {}, removeEventListener: () => {} }))
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
          return []
        }
      },
    )
    try {
      renderInApp(
        <>
          <ListScreen list={{ items: [item('a'), item('b')], sessionItemIds: [] }} />
          <Toaster />
        </>,
        { path: '/list' },
      )
      const card = (await screen.findByRole('button', { name: /Title a/ })).parentElement!
      fireEvent.pointerDown(card, { clientX: 300, pointerId: 1, pointerType: 'touch' })
      fireEvent.pointerMove(card, { clientX: 260, pointerId: 1, pointerType: 'touch' })
      fireEvent.pointerMove(card, { clientX: 80, pointerId: 1, pointerType: 'touch' })
      fireEvent.pointerUp(card, { clientX: 80, pointerId: 1, pointerType: 'touch' })
      await waitFor(() => expect(recordItemAction).toHaveBeenCalledWith({ data: { itemId: 'a', action: 'summary_enough' } }))
      expect(screen.queryByText('Title a')).not.toBeInTheDocument()
      await screen.findByText('Marqué comme lu.')
      await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
      expect(recordItemAction).toHaveBeenLastCalledWith({ data: { itemId: 'a', action: 'unread' } })
      expect(await screen.findByText('Title a')).toBeInTheDocument()

      // A short drag stays a tap: nothing is marked.
      recordItemAction.mockClear()
      const other = screen.getByRole('button', { name: /Title b/ }).parentElement!
      fireEvent.pointerDown(other, { clientX: 300, pointerId: 2, pointerType: 'touch' })
      fireEvent.pointerMove(other, { clientX: 280, pointerId: 2, pointerType: 'touch' })
      fireEvent.pointerUp(other, { clientX: 280, pointerId: 2, pointerType: 'touch' })
      expect(recordItemAction).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('shows whether the AI summary is ready on each row', async () => {
    renderInApp(<ListScreen list={{ items: [item('ready'), item('later', { summarized: false })], sessionItemIds: [] }} />, { path: '/list' })
    expect(await screen.findByRole('img', { name: 'Résumé IA prêt' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Résumé IA écrit à l’ouverture' })).toBeInTheDocument()
  })
})

