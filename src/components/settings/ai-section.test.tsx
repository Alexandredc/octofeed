import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { seedDemo } from '@/db/demo/seed-demo'
import { getProfile } from '@/server/items.server'
import type { ApiKeyStatus, VoiceKey } from '@/server/secrets/api-keys.server'
import { createTestDb } from '@/test/db'
import { renderInApp } from '@/test/render'
import { AiSection } from './ai-section'

const statuses: ApiKeyStatus[] = [
  { provider: 'openai', envVar: 'OPENAI_API_KEY', set: false, hint: null },
  { provider: 'google', envVar: 'GOOGLE_GENERATIVE_AI_API_KEY', set: true, hint: 'aaaa' },
]
vi.mock('@/server/settings.functions', () => ({
  listAiModels: async () => [{ id: 'haiku', label: 'Haiku' }],
  testAiConnection: vi.fn(),
}))
vi.mock('@/server/api-keys.functions', () => ({
  testApiKey: vi.fn(),
  getApiKeyStatuses: async () => [{ provider: 'gateway', envVar: 'AI_GATEWAY_API_KEY', set: false, hint: null }],
}))

async function renderSection(voiceKeys: { openai: VoiceKey[]; google: VoiceKey[]; azure: VoiceKey[] }) {
  const db = await createTestDb()
  await seedDemo(db, new Date('2026-12-02T07:00:00'), { history: false })
  const profile = (await getProfile(db))!
  renderInApp(
    <AiSection profile={profile} save={async () => {}} detected={{ 'claude-code': true, codex: false, gateway: false }} apiKeys={statuses} voiceKeys={voiceKeys} />,
    { path: '/settings' },
  )
  return (await screen.findByRole('heading', { name: 'Voix de la matinale' })).closest('section')!
}

describe('AiSection voice keys', () => {
  it('lists the Gemini keys from the environment in the order they are tried', async () => {
    const section = await renderSection({
      openai: [],
      azure: [],
      google: [
        { id: 'main', label: null, hint: 'aaaa', envVar: 'GOOGLE_GENERATIVE_AI_API_KEY' },
        { id: 'backup-1', label: 'Boulot', hint: 'bbbb', envVar: 'GOOGLE_VOICE_BACKUP_KEYS' },
      ],
    })
    const rows = within(within(section).getByRole('list', { name: 'Clés Gemini (Google)' })).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Clé principaleUtilisée en premier')
    expect(rows[1]).toHaveTextContent('BoulotSecours 1')
    expect(rows[1]).toHaveTextContent('GOOGLE_VOICE_BACKUP_KEYS')
    expect(within(section).getByText(/crée chaque clé dans un projet différent/)).toBeInTheDocument()
    expect(within(section).queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('says where to put the keys when there is none', async () => {
    const section = await renderSection({ openai: [], google: [], azure: [] })
    expect(within(section).getAllByText('Aucune clé pour l’instant.')).toHaveLength(3)
    expect(within(section).getByText(/clés de secours de OPENAI_VOICE_BACKUP_KEYS/)).toBeInTheDocument()
  })

  it('lists the Azure Speech keys, with the region and where to create the resource', async () => {
    const section = await renderSection({ openai: [], google: [], azure: [{ id: 'main', label: null, hint: 'zzzz', envVar: 'AZURE_SPEECH_KEY' }] })
    const list = within(section).getByRole('list', { name: 'Clés Azure AI Speech' })
    expect(within(list).getByRole('listitem')).toHaveTextContent('AZURE_SPEECH_KEY')
    expect(within(section).getByText(/clés de secours de AZURE_VOICE_BACKUP_KEYS/)).toBeInTheDocument()
    expect(within(section).getByText(/AZURE_SPEECH_REGION \(francecentral par défaut\)/)).toBeInTheDocument()
    expect(within(section).getAllByRole('link', { name: /Obtenir/ })[0]).toHaveAttribute('href', expect.stringContaining('portal.azure.com'))
  })
})

describe('AiSection with Vercel AI Gateway', () => {
  it('offers the Gateway and asks for its key once chosen', async () => {
    const db = await createTestDb()
    await seedDemo(db, new Date('2026-12-02T07:00:00'), { history: false })
    const profile = (await getProfile(db))!
    const save = vi.fn(async () => {})
    const { rerender } = renderInApp(
      <AiSection profile={profile} save={save} detected={{ 'claude-code': true, codex: false, gateway: false }} apiKeys={statuses} voiceKeys={{ openai: [], google: [], azure: [] }} />,
      { path: '/settings' },
    )
    const gatewayCard = await screen.findByRole('radio', { name: /Vercel AI Gateway/ })
    expect(gatewayCard).toHaveAccessibleName(expect.stringContaining('clé à ajouter'))
    await userEvent.click(gatewayCard)
    expect(save).toHaveBeenCalledWith({ ai: { provider: 'gateway', fastModel: 'anthropic/claude-haiku-5.5', briefModel: 'anthropic/claude-sonnet-5.5' } })

    rerender(
      <AiSection
        profile={{ ...profile, ai: { provider: 'gateway', fastModel: 'anthropic/claude-haiku-5.5', briefModel: 'anthropic/claude-sonnet-5.5' } }}
        save={save}
        detected={{ 'claude-code': true, codex: false, gateway: false }}
        apiKeys={statuses}
        voiceKeys={{ openai: [], google: [], azure: [] }}
      />,
    )
    expect(await screen.findByText(/le CLI d’IA installé prend le relais/)).toBeInTheDocument()
    expect(screen.getByText(/Ajoute AI_GATEWAY_API_KEY à \.env/)).toBeInTheDocument()
  })
})
