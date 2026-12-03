import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'

import { getUiPreferences, setUiPreferences } from './i18n/preferences.functions.ts'
import {
  finishPasskeyLogin,
  finishPasskeyRegistration,
  getAuthState,
  signOut,
  startPasskeyLogin,
  startPasskeyRegistration,
} from './server/auth.functions.ts'
import { accessFor, authConfig, isSession, readCookie, SESSION_COOKIE } from './server/auth/tokens.ts'

// The server's clock is UTC once hosted: dates (today's session, the matinal) follow the owner's time zone instead.
if (process.env.OCTOFEED_TIMEZONE) process.env.TZ = process.env.OCTOFEED_TIMEZONE

// Defining src/start.ts turns off the default CSRF check on server functions, so it is added back here.
const csrf = createCsrfMiddleware({ filter: (context) => context.handlerType === 'serverFn' })

// Server functions open before signing in: the sign-in itself, and the page's language and theme.
// Compared by URL: in a production build the middleware gets no metadata about the function called.
const PUBLIC_FUNCTIONS = [getAuthState, startPasskeyRegistration, finishPasskeyRegistration, startPasskeyLogin, finishPasskeyLogin, signOut, getUiPreferences, setUiPreferences]
let publicUrls: Set<string> | undefined
const isPublicFunction = (pathname: string) => (publicUrls ??= new Set(PUBLIC_FUNCTIONS.map((fn) => new URL(fn.url, 'http://x').pathname))).has(pathname)

/** Once hosted (`OCTOFEED_ORIGIN` set), every page and server function needs the owner's passkey session. */
const requireSignIn = createMiddleware().server(({ request, pathname, handlerType, next }) => {
  const config = authConfig()
  if (!config) return next()
  const access = accessFor({
    signedIn: isSession(readCookie(request.headers.get('cookie'), SESSION_COOKIE), config.secret),
    handlerType,
    pathname,
    publicFunction: handlerType === 'serverFn' && isPublicFunction(pathname),
  })
  if (access === 'allow') return next()
  if (access === 'unauthorized') return new Response('Sign in first', { status: 401 })
  return new Response(null, { status: 302, headers: { Location: `/login?next=${encodeURIComponent(pathname)}` } })
})

export const startInstance = createStart(() => ({
  requestMiddleware: [csrf, requireSignIn],
}))
