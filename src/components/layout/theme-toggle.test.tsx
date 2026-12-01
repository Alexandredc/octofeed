import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { renderInApp } from '@/test/render'
import { ThemeToggle } from './theme-toggle'

const setUiPreferences = vi.fn(async (_: unknown) => {})
vi.mock('@/i18n/preferences.functions', () => ({ setUiPreferences: (input: unknown) => setUiPreferences(input) }))

afterEach(() => {
  document.documentElement.classList.remove('dark')
  setUiPreferences.mockClear()
})

describe('ThemeToggle', () => {
  it('switches to dark, then back to light, and saves the choice', async () => {
    renderInApp(<ThemeToggle />)
    await userEvent.click(await screen.findByRole('button', { name: 'Passer en mode sombre' }))
    expect(document.documentElement).toHaveClass('dark')
    expect(setUiPreferences).toHaveBeenLastCalledWith({ data: { theme: 'dark' } })

    await userEvent.click(await screen.findByRole('button', { name: 'Passer en mode clair' }))
    expect(document.documentElement).not.toHaveClass('dark')
    expect(setUiPreferences).toHaveBeenLastCalledWith({ data: { theme: 'light' } })
  })

  it('offers light mode when the page is already dark', async () => {
    document.documentElement.classList.add('dark')
    renderInApp(<ThemeToggle />)
    expect(await screen.findByRole('button', { name: 'Passer en mode clair' })).toBeInTheDocument()
  })
})
