import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Topic } from '@/db/types'
import { renderInApp } from '@/test/render'
import { ModelSelect, ProviderPicker } from './ai-section'
import { ScoreSection, TopicsEditor } from './score-section'
import { seedDemo } from '@/db/demo/seed-demo'
import { getProfile } from '@/server/items.server'
import { createTestDb } from '@/test/db'
import { Field, parseKeywords } from './fields'

const testAiConnection = vi.fn()
const listAiModels = vi.fn(async (_: unknown) => [
  { id: 'haiku', label: 'Haiku', description: 'fastest' },
  { id: 'sonnet', label: 'Sonnet' },
])
vi.mock('@/server/settings.functions', () => ({
  testAiConnection: (input: unknown) => testAiConnection(input),
  listAiModels: (input: unknown) => listAiModels(input),
}))

beforeEach(() => testAiConnection.mockReset())

function TopicsHarness({ initial }: { initial: Topic[] }) {
  const [topics, setTopics] = useState(initial)
  return (
    <>
      <TopicsEditor topics={topics} onChange={setTopics} />
      <output data-testid="topics">{JSON.stringify(topics)}</output>
    </>
  )
}

describe('TopicsEditor', () => {
  it('adds a topic, promotes it to priority and removes it', async () => {
    renderInApp(<TopicsHarness initial={[]} />, { path: '/settings' })
    await userEvent.type(await screen.findByRole('textbox', { name: 'Ajouter un sujet' }), 'Postgres{Enter}')
    expect(screen.getByTestId('topics')).toHaveTextContent('[{"label":"Postgres","level":"followed"}]')

    await userEvent.click(screen.getByRole('button', { name: /^Postgres/ }))
    expect(screen.getByTestId('topics')).toHaveTextContent('"level":"priority"')

    await userEvent.click(screen.getByRole('button', { name: 'Retirer Postgres' }))
    expect(screen.getByTestId('topics')).toHaveTextContent('[]')
  })

  it('ignores duplicates', async () => {
    renderInApp(<TopicsHarness initial={[{ label: 'GCP', level: 'followed' }]} />, { path: '/settings' })
    await userEvent.type(await screen.findByRole('textbox', { name: 'Ajouter un sujet' }), 'gcp{Enter}')
    expect(screen.getByTestId('topics')).toHaveTextContent('[{"label":"GCP","level":"followed"}]')
  })
})

describe('ScoreSection', () => {
  it('sets after how long the filtered items are marked read', async () => {
    const db = await createTestDb()
    await seedDemo(db, new Date('2026-12-02T07:00:00'), { history: false })
    const profile = (await getProfile(db))!
    const save = vi.fn(async () => {})
    renderInApp(<ScoreSection profile={profile} save={save} />, { path: '/settings' })
    const select = await screen.findByRole('combobox', { name: 'Contenus filtrés' })
    expect(select).toHaveTextContent('Marqués comme lus après 3 jours')
    await userEvent.click(select)
    await userEvent.click(await screen.findByRole('option', { name: 'Gardés jusqu’à ce que je les lise' }))
    expect(save).toHaveBeenCalledWith({ filteredExpiryDays: 0 })
  })
})

describe('ProviderPicker', () => {
  it('shows which CLIs are installed and reports the choice', async () => {
    const onChange = vi.fn()
    renderInApp(<ProviderPicker value="claude-code" detected={{ 'claude-code': true, codex: false, gateway: false }} onChange={onChange} />, {
      path: '/settings',
    })
    const claude = await screen.findByRole('radio', { name: /Claude Code/ })
    expect(claude).toBeChecked()
    expect(claude).toHaveAccessibleName(/détecté/)
    expect(screen.getByRole('radio', { name: /Codex CLI/ })).toHaveAccessibleName(/non trouvé dans le PATH/)

    await userEvent.click(screen.getByRole('radio', { name: /Codex CLI/ }))
    expect(onChange).toHaveBeenCalledWith('codex')
  })
})

describe('parseKeywords', () => {
  it('splits on commas and drops blanks', () => {
    expect(parseKeywords(' postgres, , vacuum ,')).toEqual(['postgres', 'vacuum'])
  })
})

function renderModelSelect(value: string, onChange: (model: string) => void) {
  renderInApp(
    <Field label="Modèle">
      {({ id }) => <ModelSelect id={id} provider="claude-code" value={value} onChange={onChange} />}
    </Field>,
    { path: '/settings' },
  )
}

describe('ModelSelect', () => {
  it('lists the provider models and reports the choice', async () => {
    const onChange = vi.fn()
    renderModelSelect('haiku', onChange)
    const trigger = await screen.findByRole('combobox', { name: 'Modèle' })
    await waitFor(() => expect(trigger).toHaveTextContent('Haiku · fastest'))
    expect(listAiModels).toHaveBeenCalledWith({ data: { provider: 'claude-code' } })

    await userEvent.click(trigger)
    await userEvent.click(await screen.findByRole('option', { name: 'Sonnet' }))
    expect(onChange).toHaveBeenCalledWith('sonnet')
  })

  it('keeps a current model that the list does not contain', async () => {
    renderModelSelect('claude-custom', () => {})
    const trigger = await screen.findByRole('combobox', { name: 'Modèle' })
    await waitFor(() => expect(trigger).toHaveTextContent('claude-custom (actuel)'))
  })
})
