import {
  HeadContent,
  Scripts,
  createRootRouteWithContext,
} from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { TanStackDevtools } from '@tanstack/react-devtools'
import type { QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import TanStackQueryDevtools from '../integrations/tanstack-query/devtools'
import { I18nProvider } from '@/i18n/i18n-provider'
import { getUiPreferences } from '@/i18n/preferences.functions'
import appCss from '../styles.css?url'
import { Toaster } from '@/components/ui/toaster'
import { MatinalProvider } from '@/components/matinal/matinal-context'
import { ServiceWorker } from '@/components/pwa/service-worker'

interface RouterContext {
  queryClient: QueryClient
}

/** Applies the system theme before the first paint when no explicit theme is chosen. */
const SYSTEM_THEME_SCRIPT = `(function(){try{var d=document.documentElement;if(d.dataset.theme==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches){d.classList.add('dark')}}catch(e){}})()`

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async () => {
    const preferences = await getUiPreferences()
    return { locale: preferences.locale, theme: preferences.theme }
  },
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'theme-color', content: '#0B1F4D' },
      // Installed on a phone: full screen, the status bar over the header (which pads for it).
      { name: 'mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
      { name: 'apple-mobile-web-app-title', content: 'Octofeed' },
      { title: 'Octofeed' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      { rel: 'manifest', href: '/manifest.webmanifest' },
    ],
  }),
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: ReactNode }) {
  const { locale, theme } = Route.useRouteContext()

  return (
    <html lang={locale} data-theme={theme} className={theme === 'dark' ? 'dark' : undefined} suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: SYSTEM_THEME_SCRIPT }} />
      </head>
      <body>
        <I18nProvider locale={locale}>
          <MatinalProvider>
            {children}
            <Toaster />
            <ServiceWorker />
          </MatinalProvider>
        </I18nProvider>
        {import.meta.env.DEV && (
          <TanStackDevtools
            config={{ position: 'bottom-left' }}
            plugins={[
              {
                name: 'Tanstack Router',
                render: <TanStackRouterDevtoolsPanel />,
              },
              TanStackQueryDevtools,
            ]}
          />
        )}
        <Scripts />
      </body>
    </html>
  )
}
