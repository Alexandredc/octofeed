import { createFileRoute } from '@tanstack/react-router'

import { AppShell } from '@/components/layout/app-shell'
import { RouteError } from '@/components/layout/route-error'
import { ListScreen } from '@/components/list/list-screen'
import { getList } from '@/server/list.functions'

export const Route = createFileRoute('/list')({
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
  return (
    <AppShell>
      <ListScreen list={list} />
    </AppShell>
  )
}
