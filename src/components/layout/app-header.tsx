import { Link } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

import { LogoMark } from '@/components/brand/logo-mark'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { useI18n } from '@/i18n/i18n-provider'
import type { TranslationKey } from '@/i18n/messages'

const NAV_ITEMS = [
  { to: '/session', label: 'nav.session' },
  { to: '/list', label: 'nav.list' },
  { to: '/stats', label: 'nav.stats' },
  { to: '/settings', label: 'nav.settings' },
] as const satisfies readonly { to: string; label: TranslationKey }[]

/** Shared header: logo, main navigation, a contextual control on the right, theme toggle. */
export function AppHeader({ control }: { control?: ReactNode }) {
  const { t } = useI18n()
  const header = useRef<HTMLElement>(null)

  // Publishes the header's height so bars below it can stick right under it.
  useEffect(() => {
    const element = header.current
    if (!element) return
    const publish = () => document.documentElement.style.setProperty('--app-header-height', `${element.offsetHeight}px`)
    publish()
    const observer = new ResizeObserver(publish)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <header ref={header} className="sticky top-0 z-10 border-b border-border bg-background">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3 sm:px-8">
        <Link to="/session" className="flex items-center gap-2.5 rounded-lg">
          <span className="flex size-8 items-center justify-center rounded-lg bg-logo-navy">
            <LogoMark size={22} />
          </span>
          <span className="text-[15px] font-semibold">{t('app.name')}</span>
        </Link>

        <nav aria-label={t('app.mainNav')} className="hidden flex-wrap gap-0.5 sm:flex">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="inline-flex h-[34px] items-center rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              activeProps={{
                className:
                  'bg-brand-soft font-semibold text-brand-soft-foreground hover:text-brand-soft-foreground',
                'aria-current': 'page',
              }}
            >
              {t(item.label)}
            </Link>
          ))}
        </nav>

        <span className="flex-1" />

        {control}

        <ThemeToggle />
      </div>
    </header>
  )
}
