import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { I18nProvider } from '@/i18n/i18n-provider'
import type { Locale } from '@/i18n/messages'
import { TOUR_SEEN_KEY } from '@/components/help/help-menu'
import { AppHeader } from './app-header'

function renderHeaderAt(path: string, locale: Locale = 'fr') {
  const rootRoute = createRootRoute({
    component: () => <AppHeader control={<span>control</span>} />,
  })
  const children = ['/session', '/list', '/stats', '/settings'].map((p) =>
    createRoute({ getParentRoute: () => rootRoute, path: p }),
  )
  const router = createRouter({
    routeTree: rootRoute.addChildren(children),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  return render(
    <I18nProvider locale={locale}>
      <RouterProvider router={router} />
    </I18nProvider>,
  )
}

beforeEach(() => window.localStorage.setItem(TOUR_SEEN_KEY, 'seen'))

describe('AppHeader', () => {
  it('shows the three sections, the settings icon, and marks the current one', async () => {
    renderHeaderAt('/stats')
    const nav = await screen.findByRole('navigation', { name: 'Navigation principale' })
    expect(nav).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Statistiques' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Session' })).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('link', { name: 'Liste' })).toBeInTheDocument()
    const settings = screen.getByRole('link', { name: 'Réglages' })
    expect(nav).not.toContainElement(settings)
    expect(settings).toHaveAttribute('href', '/settings')
  })

  it('marks the settings icon on the settings page', async () => {
    renderHeaderAt('/settings')
    expect(await screen.findByRole('link', { name: 'Réglages' })).toHaveAttribute('aria-current', 'page')
  })

  it('renders the contextual control and the labels in English', async () => {
    renderHeaderAt('/session', 'en')
    expect(await screen.findByRole('link', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByText('control')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Profile' })).not.toBeInTheDocument()
  })
})
