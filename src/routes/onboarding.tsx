import { createFileRoute } from '@tanstack/react-router'

import { RouteError } from '@/components/layout/route-error'
import { OnboardingScreen } from '@/components/onboarding/onboarding-screen'
import { getOnboarding } from '@/server/onboarding.functions'

/** Onboarding has no shared header (see docs/design/specs/00-overview.md). */
export const Route = createFileRoute('/onboarding')({
  loader: () => getOnboarding(),
  component: OnboardingPage,
  errorComponent: ({ error }) => <RouteError error={error} />,
})

function OnboardingPage() {
  return <OnboardingScreen initial={Route.useLoaderData()} />
}
