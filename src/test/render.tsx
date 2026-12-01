import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'

import { I18nProvider } from '@/i18n/i18n-provider'
import type { Locale } from '@/i18n/messages'

const PATHS = ['/session', '/list', '/stats', '/settings', '/onboarding']

/** Renders a component inside the app providers and a memory router. */
export function renderInApp(ui: ReactNode, { path = '/session', locale = 'fr' as Locale } = {}) {
  const rootRoute = createRootRoute({ component: () => <>{ui}</> })
  const router = createRouter({
    routeTree: rootRoute.addChildren(PATHS.map((p) => createRoute({ getParentRoute: () => rootRoute, path: p }))),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  return render(
    <I18nProvider locale={locale}>
      <RouterProvider router={router} />
    </I18nProvider>,
  )
}
