import type { ReactNode } from 'react'

import { AppHeader } from './app-header'
import { MobileTabBar } from './mobile-tab-bar'
import { XRelay } from './x-relay'

/** Header, page body and, on phones, the bottom tab bar. */
export function AppShell({ control, children }: { control?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-dvh pb-[calc(56px+env(safe-area-inset-bottom))] sm:pb-0">
      <AppHeader control={control} />
      {children}
      <MobileTabBar />
      <XRelay />
    </div>
  )
}
