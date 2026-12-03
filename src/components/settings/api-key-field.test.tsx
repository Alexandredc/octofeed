import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderInApp } from '@/test/render'
import { ApiKeyField } from './api-key-field'

const testApiKey = vi.fn()
vi.mock('@/server/api-keys.functions', () => ({
  testApiKey: (input: unknown) => testApiKey(input),
}))

beforeEach(() => vi.clearAllMocks())

describe('ApiKeyField', () => {
  it('says which variable to set when the key is missing, with no field to paste it', async () => {
    renderInApp(<ApiKeyField status={{ provider: 'anthropic', envVar: 'ANTHROPIC_API_KEY', set: false, hint: null }} model="claude-sonnet-5-5" />, {
      path: '/settings',
    })
    expect(await screen.findByText('Clé API Claude (Anthropic)')).toBeInTheDocument()
    expect(screen.getByText(/Manquante/)).toHaveTextContent('Manquante · ANTHROPIC_API_KEY')
    expect(screen.getByText(/Ajoute ANTHROPIC_API_KEY à \.env/)).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tester' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Obtenir une clé/ })).toHaveAttribute('href', 'https://console.anthropic.com/settings/keys')
  })

  it('shows a set key by its last characters only', async () => {
    renderInApp(<ApiKeyField status={{ provider: 'jev', envVar: 'TYPESAFE_API_KEY', set: true, hint: 'd68c' }} model={null} />, { path: '/settings' })
    expect(await screen.findByText(/Définie · …d68c/)).toHaveTextContent('Définie · …d68c · TYPESAFE_API_KEY')
    expect(screen.queryByRole('button', { name: 'Tester' })).not.toBeInTheDocument()
  })

  it('tests a set key against the chosen model', async () => {
    testApiKey.mockResolvedValue({ ok: false, error: 'invalid x-api-key' })
    renderInApp(<ApiKeyField status={{ provider: 'openai', envVar: 'OPENAI_API_KEY', set: true, hint: 'wxyz' }} model="gpt-5.5" />, { path: '/settings' })
    await userEvent.click(await screen.findByRole('button', { name: 'Tester' }))
    expect(testApiKey).toHaveBeenCalledWith({ data: { provider: 'openai', model: 'gpt-5.5' } })
    expect(await screen.findByRole('alert')).toHaveTextContent('Échec : invalid x-api-key')
  })
})
