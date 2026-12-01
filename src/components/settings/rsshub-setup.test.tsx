import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderInApp } from '@/test/render'
import { RsshubSetup } from './rsshub-setup'

const getRsshubStatus = vi.fn()
const setupRsshub = vi.fn()
vi.mock('@/server/rsshub.functions', () => ({
  getRsshubStatus: () => getRsshubStatus(),
  setupRsshub: (input: unknown) => setupRsshub(input),
  removeRsshub: vi.fn(),
}))

beforeEach(() => {
  getRsshubStatus.mockReset()
  setupRsshub.mockReset()
})

describe('RsshubSetup', () => {
  it('explains how to get the token and starts RSSHub with it', async () => {
    getRsshubStatus.mockResolvedValue({ docker: 'ok', container: null, portTakenBy: null, reachable: false })
    setupRsshub.mockResolvedValue({ ok: true, tokenAccepted: true })
    renderInApp(<RsshubSetup />, { path: '/settings' })

    expect(await screen.findByText('RSSHub n’est pas encore lancé.')).toBeInTheDocument()
    expect(screen.getByText(/Repère la ligne auth_token/)).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Jeton auth_token'), 'a'.repeat(40))
    await userEvent.click(screen.getByRole('button', { name: 'Lancer RSSHub' }))

    expect(setupRsshub).toHaveBeenCalledWith({ data: { token: 'a'.repeat(40), replaceOther: false } })
    expect(await screen.findByText(/X accepte ton jeton/)).toBeInTheDocument()
  })

  it('only shows the status when RSSHub already runs, and the form on demand', async () => {
    getRsshubStatus.mockResolvedValue({
      docker: 'ok',
      container: null,
      portTakenBy: { name: 'rsshub', image: 'diygod/rsshub' },
      reachable: true,
    })
    renderInApp(<RsshubSetup />, { path: '/settings' })

    expect(await screen.findByText(/RSSHub est configuré et tourne sur ta machine \(conteneur « rsshub »\)/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Jeton auth_token')).not.toBeInTheDocument()
    expect(screen.queryByText('Comment récupérer le jeton')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Changer de jeton' }))
    await userEvent.type(screen.getByLabelText('Jeton auth_token'), 'a'.repeat(40))
    const launch = screen.getByRole('button', { name: 'Lancer RSSHub' })
    expect(launch).toBeDisabled()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Remplacer « rsshub » par le conteneur d’Octofeed' }))
    expect(launch).toBeEnabled()
  })

  it('tells how to start Docker when it is not running', async () => {
    getRsshubStatus.mockResolvedValue({ docker: 'not_running' })
    renderInApp(<RsshubSetup />, { path: '/settings' })
    expect(await screen.findByText(/Docker est installé mais pas démarré/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Jeton auth_token')).not.toBeInTheDocument()
  })
})
