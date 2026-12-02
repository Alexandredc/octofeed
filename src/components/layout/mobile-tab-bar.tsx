import { Link } from '@tanstack/react-router'
import { BarChart3, Layers, List, Settings } from 'lucide-react'

import { useI18n } from '@/i18n/i18n-provider'

const TABS = [
  { to: '/session', label: 'nav.session', Icon: Layers },
  { to: '/list', label: 'nav.list', Icon: List },
  { to: '/stats', label: 'nav.stats', Icon: BarChart3 },
  { to: '/settings', label: 'nav.settings', Icon: Settings },
] as const

/** Bottom tab bar on phones (spec 06); the header navigation is hidden there. */
export function MobileTabBar() {
  const { t } = useI18n()
  return (
    <nav
      aria-label={t('app.tabBar')}
      className="fixed inset-x-0 bottom-0 z-30 grid h-[calc(56px+env(safe-area-inset-bottom))] grid-cols-4 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] sm:hidden"
    >
      {TABS.map(({ to, label, Icon }) => (
        <Link
          key={to}
          to={to}
          data-tour={to.slice(1)}
          className="flex min-h-11 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground"
          activeProps={{ className: 'text-brand-soft-foreground', 'aria-current': 'page' }}
        >
          <Icon className="size-5" aria-hidden="true" />
          {t(label)}
        </Link>
      ))}
    </nav>
  )
}
