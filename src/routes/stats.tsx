import { createFileRoute } from '@tanstack/react-router'

import { AppShell } from '@/components/layout/app-shell'
import { StatsPeriodControl } from '@/components/layout/header-controls'
import { RouteError } from '@/components/layout/route-error'
import { StatsScreen } from '@/components/stats/stats-screen'
import { DEFAULT_STATS_DAYS, validateDaysSearch } from '@/lib/search-params'
import { getStats } from '@/server/stats.functions'

export const Route = createFileRoute('/stats')({
  validateSearch: validateDaysSearch,
  loaderDeps: ({ search }) => ({ days: search.days ?? DEFAULT_STATS_DAYS }),
  loader: ({ deps }) => getStats({ data: { days: deps.days } }),
  component: StatsPage,
  errorComponent: ({ error }) => (
    <AppShell>
      <RouteError error={error} />
    </AppShell>
  ),
})

function StatsPage() {
  const stats = Route.useLoaderData()
  const navigate = Route.useNavigate()
  return (
    <AppShell
      control={
        <StatsPeriodControl
          value={stats.days as 7 | 30 | 90}
          onValueChange={(next) => navigate({ search: { days: next } })}
        />
      }
    >
      <StatsScreen stats={stats} />
    </AppShell>
  )
}
