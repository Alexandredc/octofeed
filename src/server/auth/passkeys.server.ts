// The owner's passkeys (WebAuthn). The first one needs the setup code; later ones, a signed-in session.
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server'
import type { AuthenticationResponseJSON, AuthenticatorTransport, RegistrationResponseJSON } from '@simplewebauthn/server'
import { eq } from 'drizzle-orm'

import type { Db } from '../../db/client.ts'
import { passkeys } from '../../db/schema.ts'
import type { AuthConfig } from './tokens.ts'

const RP_NAME = 'Octofeed'
const USER_NAME = 'octofeed'
// A fixed handle: there is one user, the owner.
const USER_ID = new TextEncoder().encode('octofeed-owner')

export type AuthErrorCode = 'setup-code' | 'not-allowed' | 'unknown-passkey' | 'failed'

export class AuthError extends Error {
  constructor(readonly code: AuthErrorCode) {
    super(code)
  }
}

export async function passkeyCount(db: Db): Promise<number> {
  return (await db.select({ id: passkeys.id }).from(passkeys)).length
}

/** Who may add a passkey: anyone with the setup code while there is none, then only the signed-in owner. */
export async function checkCanRegister(db: Db, config: AuthConfig, input: { signedIn: boolean; setupCode?: string }): Promise<void> {
  if (input.signedIn) return
  if ((await passkeyCount(db)) > 0) throw new AuthError('not-allowed')
  if (!config.setupCode || input.setupCode?.trim() !== config.setupCode) throw new AuthError('setup-code')
}

export async function registrationOptions(db: Db, config: AuthConfig) {
  const existing = await db.select({ id: passkeys.id, transports: passkeys.transports }).from(passkeys)
  return generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: config.rpID,
    userName: USER_NAME,
    userID: USER_ID,
    attestationType: 'none',
    excludeCredentials: existing.map((key) => ({ id: key.id, transports: key.transports as AuthenticatorTransport[] })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
  })
}

export async function savePasskey(
  db: Db,
  config: AuthConfig,
  input: { response: RegistrationResponseJSON; challenge: string; label: string | null },
  verify: typeof verifyRegistrationResponse = verifyRegistrationResponse,
): Promise<void> {
  const result = await verify({
    response: input.response,
    expectedChallenge: input.challenge,
    expectedOrigin: config.origin,
    expectedRPID: config.rpID,
    requireUserVerification: false,
  })
  if (!result.verified) throw new AuthError('failed')
  const { credential } = result.registrationInfo
  await db.insert(passkeys).values({
    id: credential.id,
    publicKey: Buffer.from(credential.publicKey).toString('base64url'),
    counter: credential.counter,
    transports: credential.transports ?? [],
    label: input.label?.slice(0, 80) || null,
  })
}

export function loginOptions(config: AuthConfig) {
  // No allow-list: the browser offers the passkeys it holds for this site, and the server checks the one picked.
  return generateAuthenticationOptions({ rpID: config.rpID, userVerification: 'preferred' })
}

export async function checkPasskey(
  db: Db,
  config: AuthConfig,
  input: { response: AuthenticationResponseJSON; challenge: string },
  verify: typeof verifyAuthenticationResponse = verifyAuthenticationResponse,
  now: Date = new Date(),
): Promise<void> {
  const [stored] = await db.select().from(passkeys).where(eq(passkeys.id, input.response.id))
  if (!stored) throw new AuthError('unknown-passkey')
  const result = await verify({
    response: input.response,
    expectedChallenge: input.challenge,
    expectedOrigin: config.origin,
    expectedRPID: config.rpID,
    requireUserVerification: false,
    credential: {
      id: stored.id,
      publicKey: new Uint8Array(Buffer.from(stored.publicKey, 'base64url')),
      counter: stored.counter,
      transports: stored.transports,
    },
  })
  if (!result.verified) throw new AuthError('failed')
  await db
    .update(passkeys)
    .set({ counter: result.authenticationInfo.newCounter, lastUsedAt: now.toISOString() })
    .where(eq(passkeys.id, stored.id))
}
