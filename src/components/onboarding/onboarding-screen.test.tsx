import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ProfileRow } from '@/db/schema'
import { renderInApp } from '@/test/render'
import { nextTopicState, OnboardingScreen } from './onboarding-screen'

const saveProfile = vi.fn(async (_: unknown) => ({}))
const createSource = vi.fn(async (_: unknown) => ({ id: 'new', created: true }))
const completeOnboarding = vi.fn(async () => {})

vi.mock('@/server/settings.functions', () => ({
  saveProfile: (input: unknown) => saveProfile(input),
  createSource: (input: unknown) => createSource(input),
  detectSource: vi.fn(),
  importOpml: vi.fn(),
  testAiConnection: vi.fn(),
  listAiModels: vi.fn(async () => [{ id: 'haiku', label: 'Haiku' }]),
}))
vi.mock('@/server/onboarding.functions', () => ({ completeOnboarding: () => completeOnboarding() }))
vi.mock('@/i18n/preferences.functions', () => ({ setUiPreferences: vi.fn() }))

const profile: ProfileRow = {
  id: 1,
  displayName: '',
  context: '',
  topics: [],
  defaultMinutes: 30,
  briefTime: '07:00',
  days: ['mon', 'tue', 'wed', 'thu', 'fri'],
  uiLocale: 'fr',
  summaryLocale: 'same',
  ranker: 'rules',
  rankerFallbackToRules: true,
  ai: { provider: 'claude-code', fastModel: 'haiku', briefModel: 'sonnet' },
  x: { mode: 'rsshub', rsshubUrl: 'http://localhost:1200', lists: [] },
  scoreWeights: { relevance: 40, novelty: 25, signal: 20, density: 15 },
  retentionDays: 90,
  filteredExpiryDays: 3,
  onboardedAt: null,
  lastSuggestionsAt: null,
  matinal: { auto: true, voice: 'system' },
  rankerModels: {},
  updatedAt: '2026-12-01T00:00:00.000Z',
}

beforeEach(() => {
  saveProfile.mockClear()
  createSource.mockClear()
  completeOnboarding.mockClear()
})

describe('nextTopicState', () => {
  it('cycles ignored → followed → priority → ignored', () => {
    expect(nextTopicState('ignored')).toBe('followed')
    expect(nextTopicState('followed')).toBe('priority')
    expect(nextTopicState('priority')).toBe('ignored')
  })
})

describe('OnboardingScreen', () => {
  it('walks through the five steps and saves along the way', async () => {
    renderInApp(<OnboardingScreen initial={{ profile, sources: [], detected: { 'claude-code': true, codex: false, gateway: false } }} />, {
      path: '/onboarding',
    })
    expect(await screen.findByRole('heading', { name: 'Bienvenue sur Octofeed' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    expect(screen.getByRole('heading', { name: 'Quel modèle pour lire à ta place ?' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    await userEvent.click(screen.getByRole('button', { name: 'Simon Willison' }))
    expect(createSource).toHaveBeenCalledWith({
      data: { type: 'rss', name: 'Simon Willison', url: 'https://simonwillison.net/atom/everything/' },
    })

    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    await userEvent.click(screen.getByRole('button', { name: 'Postgres : ignoré' }))
    await userEvent.click(screen.getByRole('button', { name: 'Postgres : suivi' }))
    expect(saveProfile).toHaveBeenLastCalledWith({ data: { topics: [{ label: 'Postgres', level: 'priority' }] } })

    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    await userEvent.click(screen.getByRole('radio', { name: /60 min/ }))
    expect(saveProfile).toHaveBeenLastCalledWith({ data: { defaultMinutes: 60 } })

    await userEvent.click(screen.getByRole('button', { name: 'Générer ma première session' }))
    expect(completeOnboarding).toHaveBeenCalled()
  })
})
