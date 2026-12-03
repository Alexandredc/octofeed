import { createFileRoute, redirect } from '@tanstack/react-router'

import { LoginScreen, safeNext } from '@/components/auth/login-screen'
import { getAuthState } from '@/server/auth.functions'

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { next?: string } => (typeof search.next === 'string' ? { next: search.next } : {}),
  beforeLoad: async ({ search }) => {
    const state = await getAuthState()
    // Nothing to sign in to on the Mac, or already signed in.
    if (!state.enabled || state.signedIn) throw redirect({ href: safeNext(search.next) })
    return { hasPasskey: state.hasPasskey }
  },
  head: () => ({ meta: [{ name: 'robots', content: 'noindex' }] }),
  component: LoginPage,
})

function LoginPage() {
  const { hasPasskey } = Route.useRouteContext()
  const { next } = Route.useSearch()
  return <LoginScreen hasPasskey={hasPasskey} next={next} />
}
