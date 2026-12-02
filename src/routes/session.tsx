import { createFileRoute, redirect } from '@tanstack/react-router'

import { AppShell } from '@/components/layout/app-shell'
import { SessionLengthControl } from '@/components/layout/header-controls'
import { RouteError } from '@/components/layout/route-error'
import { SessionScreen } from '@/components/session/session-screen'
import { validateMinutesSearch } from '@/lib/search-params'
import { needsOnboarding } from '@/server/onboarding.functions'
import { getSession } from '@/server/session.functions'

export const Route = createFileRoute('/session')({
  validateSearch: validateMinutesSearch,
  beforeLoad: async () => {
    if (await needsOnboarding()) throw redirect({ to: '/onboarding' })
  },
  loaderDeps: ({ search }) => ({ minutes: search.minutes }),
  loader: ({ deps }) => getSession({ data: { minutes: deps.minutes } }),
  component: SessionPage,
  errorComponent: ({ error }) => (
    <AppShell>
      <RouteError error={error} />
    </AppShell>
  ),
})

function SessionPage() {
  const session = Route.useLoaderData()
  const navigate = Route.useNavigate()

  return (
    <AppShell>
      <SessionScreen
        key={session.id}
        session={session}
        lengthControl={
          <SessionLengthControl
            value={session.minutes as 15 | 30 | 60}
            onValueChange={(next) => navigate({ search: { minutes: next } })}
          />
        }
      />
    </AppShell>
  )
}
