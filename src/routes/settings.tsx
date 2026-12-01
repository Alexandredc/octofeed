import { createFileRoute } from '@tanstack/react-router'

import { AppShell } from '@/components/layout/app-shell'
import { RouteError } from '@/components/layout/route-error'
import { SETTINGS_SECTIONS, SettingsScreen } from '@/components/settings/settings-screen'
import type { SettingsSectionId } from '@/components/settings/settings-screen'
import { getSettings } from '@/server/settings.functions'

export const Route = createFileRoute('/settings')({
  validateSearch: (search: Record<string, unknown>): { section?: SettingsSectionId } =>
    SETTINGS_SECTIONS.includes(search.section as SettingsSectionId) ? { section: search.section as SettingsSectionId } : {},
  loader: () => getSettings(),
  component: SettingsPage,
  errorComponent: ({ error }) => (
    <AppShell>
      <RouteError error={error} />
    </AppShell>
  ),
})

function SettingsPage() {
  const data = Route.useLoaderData()
  const { section } = Route.useSearch()
  const { theme } = Route.useRouteContext()
  return (
    <AppShell>
      <SettingsScreen key={data.profile.updatedAt} data={data} section={section ?? 'general'} theme={theme} />
    </AppShell>
  )
}
