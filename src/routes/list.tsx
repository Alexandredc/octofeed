import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'

import { AppShell } from '@/components/layout/app-shell'
import { RouteError } from '@/components/layout/route-error'
import { filtersFromSearch, searchFromFilters, validateListSearch } from '@/components/list/filters/list-filters'
import { ListScreen } from '@/components/list/list-screen'
import { getList } from '@/server/list.functions'

export const Route = createFileRoute('/list')({
  // The view, filters and sort live in the URL, so a reload or a shared link shows the same screen.
  validateSearch: validateListSearch,
  loader: () => getList(),
  component: ListPage,
  errorComponent: ({ error }) => (
    <AppShell>
      <RouteError error={error} />
    </AppShell>
  ),
})

function ListPage() {
  const list = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const filters = useMemo(() => filtersFromSearch(search), [search])
  return (
    <AppShell>
      <ListScreen
        list={list}
        filters={filters}
        onFiltersChange={(next) => void navigate({ search: searchFromFilters(next), replace: true })}
      />
    </AppShell>
  )
}
