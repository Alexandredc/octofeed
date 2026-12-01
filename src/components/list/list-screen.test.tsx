import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ItemView } from '@/lib/item-view'
import { renderInApp } from '@/test/render'
import { filterItems, ListScreen, sourcesOf } from './list-screen'

const recordItemAction = vi.fn(async (_: unknown) => {})
const markItemsRead = vi.fn(async (_: unknown) => ({ marked: 0 }))
vi.mock('@/server/session.functions', () => ({
  recordItemAction: (input: unknown) => recordItemAction(input),
  markItemsRead: (input: unknown) => markItemsRead(input),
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
    ...overrides,
  }
}

beforeEach(() => {
  recordItemAction.mockClear()
  markItemsRead.mockClear()
})

describe('filterItems', () => {
  const list = [item('a', { title: 'Postgres 18' }), item('b', { kind: 'x', author: '@secu_daily', title: 'npm alert' })]

  it('filters by type and searches title, source and author', () => {
    expect(filterItems(list, '', 'x').map((i) => i.id)).toEqual(['b'])
    expect(filterItems(list, 'postgres', 'all').map((i) => i.id)).toEqual(['a'])
    expect(filterItems(list, 'SECU_daily', 'all').map((i) => i.id)).toEqual(['b'])
  })

  it('keeps only the chosen source', () => {
    const mixed = [item('a', { sourceId: 'vercel' }), item('b', { sourceId: 'lwn' })]
    expect(filterItems(mixed, '', 'all', 'vercel').map((i) => i.id)).toEqual(['a'])
    expect(filterItems(mixed, '', 'all', 'all').map((i) => i.id)).toEqual(['a', 'b'])
  })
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
    expect(screen.getByText('2 articles à lire')).toBeInTheDocument()
    await userEvent.hover(within(rows[1]!).getByRole('img', { name: 'Dans ta session du jour' }))
    expect(await screen.findByRole('tooltip', { name: 'Dans ta session du jour' })).toBeInTheDocument()
    expect(screen.getByRole('meter', { name: '0 lus sur 2' })).toHaveAttribute('aria-valuenow', '0')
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
    expect(await screen.findByText('1 article à lire')).toBeInTheDocument()
    expect(screen.getByRole('meter', { name: '1 lus sur 2' })).toBeInTheDocument()
    expect(screen.queryByText('Already read')).not.toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Contenus affichés' })).getByRole('radio', { name: 'Tous' }))
    expect(screen.getByText('Already read')).toBeInTheDocument()
  })

  it('removes a row read under the unread filter', async () => {
    renderInApp(<ListScreen list={{ items: [item('a'), item('b')], sessionItemIds: [] }} />, { path: '/list' })
    const [first] = await screen.findAllByRole('button', { name: 'Marquer comme lu' })
    await userEvent.click(first!)
    expect(recordItemAction).toHaveBeenCalledWith({ data: { itemId: 'a', action: 'summary_enough' } })
    expect(screen.queryByText('Title a')).not.toBeInTheDocument()
    expect(screen.getByText('1 article à lire')).toBeInTheDocument()
    expect(screen.getByRole('meter', { name: '1 lus sur 2' })).toHaveAttribute('aria-valuenow', '1')
  })

  it('marks a read item as unread again from the full list', async () => {
    renderInApp(<ListScreen list={{ items: [item('a', { action: 'saved' })], sessionItemIds: [] }} />, { path: '/list' })
    await userEvent.click(within(await screen.findByRole('radiogroup', { name: 'Contenus affichés' })).getByRole('radio', { name: 'Tous' }))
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
    await userEvent.click(await screen.findByRole('button', { name: 'Pertinents' }))
    expect(screen.getByRole('button', { name: 'Pertinents' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Title high')).toBeInTheDocument()
    expect(screen.getByText('Title picked')).toBeInTheDocument()
    expect(screen.queryByText('Title low')).not.toBeInTheDocument()
  })

  it('marks every unread item the filters show as read, after confirming', async () => {
    renderInApp(
      <ListScreen list={{ items: [item('a'), item('b', { kind: 'x' }), item('c', { action: 'saved' })], sessionItemIds: [] }} />,
      { path: '/list' },
    )
    await userEvent.click(within(await screen.findByRole('radiogroup', { name: 'Type de contenu' })).getByRole('radio', { name: 'Articles' }))
    await userEvent.click(screen.getByRole('button', { name: 'Plus d’actions' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Tout marquer comme lu' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Marquer 1 articles comme lus ?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tout marquer comme lu' }))

    expect(markItemsRead).toHaveBeenCalledWith({ data: { itemIds: ['a'] } })
    expect(screen.queryByText('Title a')).not.toBeInTheDocument()
  })

  it('cancels mark-all-as-read from the confirmation', async () => {
    renderInApp(<ListScreen list={{ items: [item('a'), item('b')], sessionItemIds: [] }} />, { path: '/list' })
    await userEvent.click(await screen.findByRole('button', { name: 'Plus d’actions' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Tout marquer comme lu' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Marquer 2 articles comme lus ?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Annuler' }))
    expect(markItemsRead).not.toHaveBeenCalled()
    expect(screen.getByText('Title a')).toBeInTheDocument()
  })

  it('shows a compact dash for items not scored yet', async () => {
    renderInApp(<ListScreen list={{ items: [item('a', { score: null })], sessionItemIds: [] }} />, { path: '/list' })
    expect(await screen.findByRole('img', { name: 'Pas encore noté' })).toHaveTextContent('–')
  })

  it('filters the table by source', async () => {
    renderInApp(
      <ListScreen
        list={{
          items: [item('a', { sourceId: 'v', sourceName: 'Vercel News' }), item('b', { sourceId: 'l', sourceName: 'LWN' })],
          sessionItemIds: [],
        }}
      />,
      { path: '/list' },
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Filtrer par source' }))
    await userEvent.type(await screen.findByRole('combobox', { name: 'Chercher une source' }), 'verc')
    expect(screen.queryByRole('option', { name: 'LWN' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('option', { name: 'Vercel News' }))
    expect(screen.getByText('Title a')).toBeInTheDocument()
    expect(screen.queryByText('Title b')).not.toBeInTheDocument()
    expect(screen.getByText('1 article à lire')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Filtrer par source' })).toHaveTextContent('Vercel News')
  })

  it('says when the search matches nothing', async () => {
    renderInApp(<ListScreen list={{ items: [item('a')], sessionItemIds: [] }} />, { path: '/list' })
    await userEvent.type(await screen.findByRole('searchbox'), 'zzz')
    expect(screen.getByText('Aucun contenu ne correspond.')).toBeInTheDocument()
  })
})

