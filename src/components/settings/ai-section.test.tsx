import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { seedDemo } from '@/db/demo/seed-demo'
import { getProfile } from '@/server/items.server'
import type { ApiKeyStatus, VoiceKey } from '@/server/secrets/api-keys.server'
import { createTestDb } from '@/test/db'
import { renderInApp } from '@/test/render'
import { AiSection } from './ai-section'

type Lists = { openai: VoiceKey[]; google: VoiceKey[]; statuses: ApiKeyStatus[] }

const statuses: ApiKeyStatus[] = [
  { provider: 'openai', source: null, hint: null },
  { provider: 'google', source: 'app', hint: 'aaaa' },
]
const addVoiceKeyValue = vi.fn(async (_: unknown): Promise<Lists> => ({ openai: [], google: [], statuses }))
const renameVoiceKeyLabel = vi.fn(async (_: unknown): Promise<Lists> => ({ openai: [], google: [], statuses }))
vi.mock('@/server/settings.functions', () => ({
  listAiModels: async () => [{ id: 'haiku', label: 'Haiku' }],
  testAiConnection: vi.fn(),
}))
vi.mock('@/server/api-keys.functions', () => ({
  saveApiKeyValue: vi.fn(),
  removeApiKey: vi.fn(),
  testApiKey: vi.fn(),
  addVoiceKeyValue: (input: unknown) => addVoiceKeyValue(input),
  renameVoiceKeyLabel: (input: unknown) => renameVoiceKeyLabel(input),
  removeVoiceKeyValue: vi.fn(),
}))

async function renderSection(voiceKeys: { openai: VoiceKey[]; google: VoiceKey[] }) {
  const db = await createTestDb()
  await seedDemo(db, new Date('2026-12-02T07:00:00'), { history: false })
  const profile = (await getProfile(db))!
  renderInApp(
    <AiSection profile={profile} save={async () => {}} detected={{ 'claude-code': true, codex: false }} apiKeys={statuses} voiceKeys={voiceKeys} />,
    { path: '/settings' },
  )
  return (await screen.findByRole('heading', { name: 'Voix de la matinale' })).closest('section')!
}

describe('AiSection voice keys', () => {
  beforeEach(() => {
    addVoiceKeyValue.mockClear()
    renameVoiceKeyLabel.mockClear()
  })

  it('adds a first named key for a speech API', async () => {
    const section = await renderSection({ openai: [], google: [] })
    await userEvent.type(within(section).getByLabelText('Nom de la clé', { selector: '#voice-key-name-openai' }), 'Perso')
    await userEvent.type(within(section).getByLabelText('Clé API', { selector: '#voice-key-openai' }), 'sk-test-1234')
    await userEvent.click(within(section).getAllByRole('button', { name: 'Ajouter' })[0]!)
    expect(addVoiceKeyValue).toHaveBeenCalledWith({ data: { provider: 'openai', label: 'Perso', key: 'sk-test-1234' } })
  })

  it('lists the Gemini keys in order and adds a named backup', async () => {
    const section = await renderSection({
      openai: [],
      google: [
        { id: 'main', label: 'Perso', hint: 'aaaa', source: 'app' },
        { id: 'b1', label: 'Boulot', hint: 'bbbb', source: 'app' },
      ],
    })
    const list = within(section).getByRole('list', { name: 'Clés Gemini (Google)' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('PersoUtilisée en premier')
    expect(rows[1]).toHaveTextContent('BoulotSecours 1')
    expect(within(section).getByText(/crée chaque clé dans un projet différent/)).toBeInTheDocument()

    await userEvent.click(within(section).getByRole('button', { name: 'Ajouter une clé de secours' }))
    const key = within(section).getByLabelText('Clé API', { selector: '#voice-key-google' })
    await userEvent.type(key, 'AIza-third-key')
    await userEvent.click(within(key.closest('form')!).getByRole('button', { name: 'Ajouter' }))
    expect(addVoiceKeyValue).toHaveBeenCalledWith({ data: { provider: 'google', label: 'Clé 3', key: 'AIza-third-key' } })
  })

  it('renames a key', async () => {
    const section = await renderSection({ openai: [], google: [{ id: 'main', label: null, hint: 'aaaa', source: 'app' }] })
    await userEvent.click(within(section).getByRole('button', { name: 'Renommer Clé principale' }))
    const input = within(within(section).getByRole('list', { name: 'Clés Gemini (Google)' })).getByLabelText('Nom de la clé')
    await userEvent.clear(input)
    await userEvent.type(input, 'Projet perso{Enter}')
    expect(renameVoiceKeyLabel).toHaveBeenCalledWith({ data: { provider: 'google', id: 'main', label: 'Projet perso' } })
  })
})
