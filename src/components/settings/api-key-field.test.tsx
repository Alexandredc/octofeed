import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderInApp } from '@/test/render'
import type { ApiKeyStatus } from '@/server/secrets/api-keys.server'
import { ApiKeyField } from './api-key-field'

const saveApiKeyValue = vi.fn()
const removeApiKey = vi.fn()
const testApiKey = vi.fn()
vi.mock('@/server/api-keys.functions', () => ({
  saveApiKeyValue: (input: unknown) => saveApiKeyValue(input),
  removeApiKey: (input: unknown) => removeApiKey(input),
  testApiKey: (input: unknown) => testApiKey(input),
}))

beforeEach(() => vi.clearAllMocks())

describe('ApiKeyField', () => {
  it('asks for the key when there is none, and saves it', async () => {
    const saved: ApiKeyStatus[] = [{ provider: 'anthropic', source: 'app', hint: '3456' }]
    saveApiKeyValue.mockResolvedValue(saved)
    const onChange = vi.fn()
    renderInApp(<ApiKeyField status={{ provider: 'anthropic', source: null, hint: null }} onChange={onChange} model="claude-sonnet-5-5" />, {
      path: '/settings',
    })
    const input = await screen.findByLabelText('Clé API Claude (Anthropic)')
    expect(input).toHaveAttribute('type', 'password')
    await userEvent.type(input, 'sk-ant-api-123456')
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(saveApiKeyValue).toHaveBeenCalledWith({ data: { provider: 'anthropic', key: 'sk-ant-api-123456' } })
    expect(onChange).toHaveBeenCalledWith(saved)
  })

  it('shows one line once a key is saved, and replaces it on demand', async () => {
    renderInApp(<ApiKeyField status={{ provider: 'jev', source: 'app', hint: 'd68c' }} onChange={() => {}} model={null} />, { path: '/settings' })
    expect(await screen.findByText('Clé API Jev (TypeSafe AI)')).toBeInTheDocument()
    expect(screen.getByText('Enregistrée · …d68c')).toBeInTheDocument()
    expect(screen.queryByLabelText('Clé API Jev (TypeSafe AI)')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tester' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remplacer' }))
    expect(screen.getByLabelText('Clé API Jev (TypeSafe AI)')).toBeInTheDocument()
    expect(screen.getByText(/La clé actuelle \(…d68c\) reste active/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(screen.getByText('Enregistrée · …d68c')).toBeInTheDocument()
  })

  it('tests a saved key against the chosen model', async () => {
    testApiKey.mockResolvedValue({ ok: false, error: 'invalid x-api-key' })
    renderInApp(<ApiKeyField status={{ provider: 'openai', source: 'env', hint: 'wxyz' }} onChange={() => {}} model="gpt-5.5" />, {
      path: '/settings',
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Tester' }))
    expect(testApiKey).toHaveBeenCalledWith({ data: { provider: 'openai', model: 'gpt-5.5' } })
    expect(await screen.findByRole('alert')).toHaveTextContent('Échec : invalid x-api-key')
  })
})
