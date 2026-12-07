import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { seedDemo } from '@/db/demo/seed-demo'
import type { ProfileRow } from '@/db/schema'
import { getProfile } from '@/server/items.server'
import { createTestDb } from '@/test/db'
import { renderInApp } from '@/test/render'
import { BriefSection } from './other-sections'

vi.mock('@/server/settings.functions', () => ({ exportJson: vi.fn(), exportOpml: vi.fn() }))
const previewVoice = vi.fn(async (_: unknown) => ({ audio: 'AAAA', mimeType: 'audio/mpeg' }))
vi.mock('@/server/matinal.functions', () => ({ previewVoice: (input: unknown) => previewVoice(input) }))

async function demoProfile(): Promise<ProfileRow> {
  const db = await createTestDb()
  await seedDemo(db, new Date('2026-12-02T07:00:00'), { history: false })
  return (await getProfile(db))!
}

const noKeys = { openai: [], google: [], azure: [] }
const openaiKey = { ...noKeys, openai: [{ id: 'main', label: null, hint: 'abcd', envVar: 'OPENAI_API_KEY' }] }
const azureKey = { ...noKeys, azure: [{ id: 'backup-1', label: 'Perso', hint: 'zzzz', envVar: 'AZURE_VOICE_BACKUP_KEYS' }] }

describe('BriefSection matinal', () => {
  it('saves the morning switch and the voice', async () => {
    const save = vi.fn(async () => {})
    const profile = await demoProfile()
    renderInApp(<BriefSection profile={profile} save={save} voiceKeys={openaiKey} />, { path: '/settings' })

    await userEvent.click(await screen.findByRole('switch', { name: 'Préparer chaque matin' }))
    expect(save).toHaveBeenCalledWith({ matinal: { auto: false, voice: 'system' } })

    await userEvent.click(screen.getByRole('combobox', { name: 'Voix' }))
    await userEvent.click(await screen.findByRole('option', { name: 'OpenAI (gpt-4o-mini-tts)' }))
    expect(save).toHaveBeenLastCalledWith({ matinal: { auto: true, voice: 'openai' } })
  })

  it('offers only the voices that can speak: the Mac, and services with a key', async () => {
    const profile = await demoProfile()
    renderInApp(<BriefSection profile={profile} save={async () => {}} voiceKeys={openaiKey} />, { path: '/settings' })
    await userEvent.click(await screen.findByRole('combobox', { name: 'Voix' }))
    expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual([
      'Voix du Mac (gratuite, hors ligne)',
      'OpenAI (gpt-4o-mini-tts)',
    ])
  })

  it('points to the AI settings when no voice service has a key', async () => {
    const profile = await demoProfile()
    renderInApp(<BriefSection profile={profile} save={async () => {}} voiceKeys={noKeys} />, { path: '/settings' })
    expect(await screen.findByText(/Ajoute une clé Azure, OpenAI ou Gemini dans Réglages › IA pour d’autres voix/)).toBeInTheDocument()
  })

  it('says when the chosen voice still needs its API key', async () => {
    const profile = { ...(await demoProfile()), matinal: { auto: true, voice: 'openai' as const } }
    renderInApp(<BriefSection profile={profile} save={async () => {}} voiceKeys={noKeys} />, { path: '/settings' })
    expect(await screen.findByText(/Cette voix n’a plus de clé d’API/)).toBeInTheDocument()
  })

  it('hides the cast on the Mac voice', async () => {
    const profile = await demoProfile()
    renderInApp(<BriefSection profile={profile} save={async () => {}} voiceKeys={openaiKey} />, { path: '/settings' })
    await screen.findByRole('combobox', { name: 'Voix' })
    expect(screen.queryByRole('combobox', { name: 'Voix de l’animateur' })).not.toBeInTheDocument()
  })

  it('casts a host and one columnist per topic on a speech API, each with a sample', async () => {
    HTMLMediaElement.prototype.play = vi.fn(async () => {})
    const save = vi.fn(async () => {})
    const profile = await demoProfile()
    profile.matinal = { auto: true, voice: 'openai' }
    renderInApp(<BriefSection profile={profile} save={save} voiceKeys={openaiKey} />, { path: '/settings' })

    expect(await screen.findByRole('combobox', { name: 'Voix de l’animateur' })).toHaveTextContent('Camille · chaleureuse')
    await userEvent.click(screen.getByRole('button', { name: 'Écouter la voix de Camille' }))
    expect(previewVoice).toHaveBeenCalledWith({ data: { provider: 'openai', voice: 'coral' } })

    await userEvent.click(screen.getByRole('switch', { name: 'Un chroniqueur par thème' }))
    expect(save).toHaveBeenLastCalledWith({
      matinal: {
        auto: true,
        voice: 'openai',
        cast: {
          openai: {
            host: 'coral',
            perTopic: true,
            topics: { ia: 'nova', cloud: 'ash', data: 'sage', secu: 'onyx', tooling: 'echo', front: 'shimmer', orga: 'verse' },
          },
        },
      },
    })
  })

  it('lists the columnists once the option is on', async () => {
    const profile = await demoProfile()
    profile.matinal = { auto: true, voice: 'openai', cast: { openai: { host: 'coral', perTopic: true, topics: { secu: 'coral' } } } }
    renderInApp(<BriefSection profile={profile} save={async () => {}} voiceKeys={openaiKey} />, { path: '/settings' })
    const list = await screen.findByRole('list', { name: 'Chroniqueurs par thème' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(7)
    expect(within(list).getByRole('combobox', { name: 'Chroniqueur pour Sécurité' })).toHaveTextContent('Camille')
    expect(within(list).getByText(/il couvre ce thème lui-même/)).toBeInTheDocument()
  })

  it('offers Azure with a backup key only, and casts Denise as host by default', async () => {
    const save = vi.fn(async () => {})
    const profile = await demoProfile()
    renderInApp(<BriefSection profile={profile} save={save} voiceKeys={azureKey} />, { path: '/settings' })
    await userEvent.click(await screen.findByRole('combobox', { name: 'Voix' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Azure AI Speech (voix neurales)' }))
    expect(save).toHaveBeenLastCalledWith({ matinal: { auto: true, voice: 'azure' } })
  })

  it('shows the Azure cast with its sample', async () => {
    HTMLMediaElement.prototype.play = vi.fn(async () => {})
    const profile = await demoProfile()
    profile.matinal = { auto: true, voice: 'azure' }
    renderInApp(<BriefSection profile={profile} save={async () => {}} voiceKeys={azureKey} />, { path: '/settings' })
    expect(await screen.findByRole('combobox', { name: 'Voix de l’animateur' })).toHaveTextContent('Denise · claire')
    await userEvent.click(screen.getByRole('button', { name: 'Écouter la voix de Denise' }))
    expect(previewVoice).toHaveBeenCalledWith({ data: { provider: 'azure', voice: 'fr-FR-DeniseNeural' } })
  })
})
