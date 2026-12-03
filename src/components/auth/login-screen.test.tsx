import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderInApp } from '@/test/render'
import { LoginScreen, safeNext } from './login-screen'

const startAuthentication = vi.fn()
const startRegistration = vi.fn()
vi.mock('@simplewebauthn/browser', () => ({
  startAuthentication: (input: unknown) => startAuthentication(input),
  startRegistration: (input: unknown) => startRegistration(input),
}))
const startPasskeyLogin = vi.fn()
const finishPasskeyLogin = vi.fn()
const startPasskeyRegistration = vi.fn()
const finishPasskeyRegistration = vi.fn()
vi.mock('@/server/auth.functions', () => ({
  startPasskeyLogin: () => startPasskeyLogin(),
  finishPasskeyLogin: (input: unknown) => finishPasskeyLogin(input),
  startPasskeyRegistration: (input: unknown) => startPasskeyRegistration(input),
  finishPasskeyRegistration: (input: unknown) => finishPasskeyRegistration(input),
}))

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('safeNext', () => {
  it('goes back only to a page of the site', () => {
    expect(safeNext('/list?view=saved')).toBe('/list?view=saved')
    expect(safeNext('//evil.example')).toBe('/session')
    expect(safeNext('https://evil.example')).toBe('/session')
    expect(safeNext('/login')).toBe('/session')
    expect(safeNext(undefined)).toBe('/session')
  })
})

describe('LoginScreen', () => {
  it('signs in with the passkey and goes back where the visitor was', async () => {
    startPasskeyLogin.mockResolvedValue({ ok: true, optionsJSON: '{"challenge":"abc"}' })
    startAuthentication.mockResolvedValue({ id: 'cred-1' })
    finishPasskeyLogin.mockResolvedValue({ ok: true })
    const onSignedIn = vi.fn()
    renderInApp(<LoginScreen hasPasskey next="/list" onSignedIn={onSignedIn} />, { path: '/login' })
    await userEvent.click(await screen.findByRole('button', { name: 'Se connecter avec ma passkey' }))
    expect(startAuthentication).toHaveBeenCalledWith({ optionsJSON: { challenge: 'abc' } })
    expect(finishPasskeyLogin).toHaveBeenCalledWith({ data: { response: { id: 'cred-1' } } })
    expect(onSignedIn).toHaveBeenCalledWith('/list')
  })

  it('says so when the visitor cancels the passkey prompt', async () => {
    startPasskeyLogin.mockResolvedValue({ ok: true, optionsJSON: '{}' })
    startAuthentication.mockRejectedValue(Object.assign(new Error('cancelled'), { name: 'NotAllowedError' }))
    renderInApp(<LoginScreen hasPasskey onSignedIn={vi.fn()} />, { path: '/login' })
    await userEvent.click(await screen.findByRole('button', { name: 'Se connecter avec ma passkey' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Connexion annulée')
  })

  it('creates the first passkey with the setup code', async () => {
    startPasskeyRegistration.mockResolvedValue({ ok: true, optionsJSON: '{"challenge":"r1"}' })
    startRegistration.mockResolvedValue({ id: 'new' })
    finishPasskeyRegistration.mockResolvedValue({ ok: true })
    const onSignedIn = vi.fn()
    renderInApp(<LoginScreen hasPasskey={false} onSignedIn={onSignedIn} />, { path: '/login' })
    expect(await screen.findByRole('heading', { name: 'Crée ta passkey' })).toBeInTheDocument()
    const create = screen.getByRole('button', { name: 'Créer ma passkey' })
    expect(create).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Code d’installation'), 'open-sesame{Enter}')
    expect(startPasskeyRegistration).toHaveBeenCalledWith({ data: { setupCode: 'open-sesame' } })
    expect(finishPasskeyRegistration).toHaveBeenCalledWith({ data: { response: { id: 'new' }, setupCode: 'open-sesame' } })
    expect(onSignedIn).toHaveBeenCalledWith('/session')
  })

  it('tells a wrong setup code apart', async () => {
    startPasskeyRegistration.mockResolvedValue({ ok: false, error: 'setup-code' })
    renderInApp(<LoginScreen hasPasskey={false} onSignedIn={vi.fn()} />, { path: '/login' })
    await userEvent.type(await screen.findByLabelText('Code d’installation'), 'nope{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('Ce code d’installation n’est pas le bon.')
    expect(startRegistration).not.toHaveBeenCalled()
  })
})
