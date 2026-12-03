// Sign-in with the owner's passkey, once hosted. These are the only server functions open before signing in
// (with the language and theme ones): see `accessFor` in auth/tokens.ts.
import { createServerFn } from '@tanstack/react-start'
import { deleteCookie, getCookie, getRequestHeader, setCookie } from '@tanstack/react-start/server'
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server'
import { z } from 'zod'

import { AuthError, checkCanRegister, checkPasskey, loginOptions, passkeyCount, registrationOptions, savePasskey } from './auth/passkeys.server.ts'
import type { AuthErrorCode } from './auth/passkeys.server.ts'
import { authConfig, CHALLENGE_COOKIE, CHALLENGE_MINUTES, isSession, readToken, SESSION_COOKIE, SESSION_DAYS, sessionToken, signToken } from './auth/tokens.ts'
import type { AuthConfig } from './auth/tokens.ts'
import { getReadyDb } from './db.server.ts'

const cookieOptions = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' } as const

function requireConfig(): AuthConfig {
  const config = authConfig()
  if (!config) throw new Error('Sign-in is off: OCTOFEED_ORIGIN is not set')
  return config
}

const signedIn = (config: AuthConfig) => isSession(getCookie(SESSION_COOKIE), config.secret)

function keepChallenge(config: AuthConfig, challenge: string, purpose: 'register' | 'login') {
  const exp = Date.now() + CHALLENGE_MINUTES * 60_000
  setCookie(CHALLENGE_COOKIE, signToken({ kind: 'challenge', challenge, purpose, exp }, config.secret), {
    ...cookieOptions,
    maxAge: CHALLENGE_MINUTES * 60,
  })
}

function takeChallenge(config: AuthConfig, purpose: 'register' | 'login'): string {
  const token = readToken(getCookie(CHALLENGE_COOKIE), config.secret)
  deleteCookie(CHALLENGE_COOKIE, cookieOptions)
  if (token?.kind !== 'challenge' || token.purpose !== purpose) throw new Error('The sign-in took too long: try again')
  return token.challenge
}

function startSession(config: AuthConfig) {
  setCookie(SESSION_COOKIE, sessionToken(config.secret), { ...cookieOptions, maxAge: SESSION_DAYS * 86_400 })
}

/** Whether sign-in is on here, whether the visitor is signed in, and whether a passkey exists yet. */
export const getAuthState = createServerFn({ method: 'GET' }).handler(async () => {
  const config = authConfig()
  if (!config) return { enabled: false as const, signedIn: true, hasPasskey: false }
  return { enabled: true as const, signedIn: signedIn(config), hasPasskey: (await passkeyCount(await getReadyDb())) > 0 }
})

/** The reasons the page tells apart; errors thrown in production reach the browser without their message. */
type AuthResult<T> = ({ ok: true } & T) | { ok: false; error: AuthErrorCode; detail?: string }

async function attempt<T>(action: () => Promise<T>): Promise<AuthResult<T>> {
  try {
    return { ok: true, ...(await action()) }
  } catch (error) {
    if (error instanceof AuthError) return { ok: false, error: error.code }
    console.error('[auth]', error)
    // The cause, for the owner to report: messages from the WebAuthn checks hold no secret.
    return { ok: false, error: 'failed', detail: error instanceof Error ? error.message.slice(0, 300) : String(error).slice(0, 300) }
  }
}

export const startPasskeyRegistration = createServerFn({ method: 'POST' })
  .validator(z.object({ setupCode: z.string().max(200).optional() }))
  .handler(({ data }) =>
    attempt(async () => {
      const config = requireConfig()
      const db = await getReadyDb()
      await checkCanRegister(db, config, { signedIn: signedIn(config), setupCode: data.setupCode })
      const options = await registrationOptions(db, config)
      keepChallenge(config, options.challenge, 'register')
      // As text: the options are plain JSON, but their types allow buffers the serializer refuses.
      return { optionsJSON: JSON.stringify(options) }
    }),
  )

export const finishPasskeyRegistration = createServerFn({ method: 'POST' })
  .validator(z.object({ response: z.custom<RegistrationResponseJSON>((value) => typeof value === 'object' && value !== null), setupCode: z.string().max(200).optional() }))
  .handler(({ data }) =>
    attempt(async () => {
      const config = requireConfig()
      const db = await getReadyDb()
      // Checked again: the code could be wrong on the second call even if the first one passed.
      await checkCanRegister(db, config, { signedIn: signedIn(config), setupCode: data.setupCode })
      await savePasskey(db, config, { response: data.response, challenge: takeChallenge(config, 'register'), label: getRequestHeader('user-agent') ?? null })
      startSession(config)
      return {}
    }),
  )

export const startPasskeyLogin = createServerFn({ method: 'POST' }).handler(() =>
  attempt(async () => {
    const config = requireConfig()
    const options = await loginOptions(config)
    keepChallenge(config, options.challenge, 'login')
    return { optionsJSON: JSON.stringify(options) }
  }),
)

export const finishPasskeyLogin = createServerFn({ method: 'POST' })
  .validator(z.object({ response: z.custom<AuthenticationResponseJSON>((value) => typeof value === 'object' && value !== null) }))
  .handler(({ data }) =>
    attempt(async () => {
      const config = requireConfig()
      await checkPasskey(await getReadyDb(), config, { response: data.response, challenge: takeChallenge(config, 'login') })
      startSession(config)
      return {}
    }),
  )

export const signOut = createServerFn({ method: 'POST' }).handler(() => {
  deleteCookie(SESSION_COOKIE, cookieOptions)
  return { ok: true as const }
})
