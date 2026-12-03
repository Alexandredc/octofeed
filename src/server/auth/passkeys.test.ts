import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Db } from '../../db/client.ts'
import { passkeys } from '../../db/schema.ts'
import { createTestDb } from '../../test/db.ts'
import { checkCanRegister, checkPasskey, loginOptions, passkeyCount, registrationOptions, savePasskey } from './passkeys.server.ts'
import type { AuthConfig } from './tokens.ts'

const config: AuthConfig = { origin: 'https://octofeed.example', rpID: 'octofeed.example', secret: 'x'.repeat(40), setupCode: 'open-sesame' }
let db: Db

beforeEach(async () => {
  db = await createTestDb()
})

const publicKey = new Uint8Array([1, 2, 3, 4])

async function register() {
  const verify = vi.fn(async () => ({
    verified: true,
    registrationInfo: { credential: { id: 'cred-1', publicKey, counter: 0, transports: ['internal'] } },
  }))
  await savePasskey(db, config, { response: {} as RegistrationResponseJSON, challenge: 'chal', label: 'Safari on iPhone' }, verify as never)
  return verify
}

describe('who may add a passkey', () => {
  it('asks for the setup code while there is none', async () => {
    await expect(checkCanRegister(db, config, { signedIn: false })).rejects.toThrow('setup-code')
    await expect(checkCanRegister(db, config, { signedIn: false, setupCode: 'nope' })).rejects.toThrow('setup-code')
    await expect(checkCanRegister(db, config, { signedIn: false, setupCode: ' open-sesame ' })).resolves.toBeUndefined()
    await expect(checkCanRegister(db, { ...config, setupCode: null }, { signedIn: false, setupCode: '' })).rejects.toThrow('setup-code')
  })

  it('accepts only the signed-in owner once a passkey exists, even with the code', async () => {
    await register()
    await expect(checkCanRegister(db, config, { signedIn: false, setupCode: 'open-sesame' })).rejects.toThrow('not-allowed')
    await expect(checkCanRegister(db, config, { signedIn: true })).resolves.toBeUndefined()
  })
})

describe('passkeys', () => {
  it('saves a verified passkey for this site', async () => {
    const verify = await register()
    expect(verify).toHaveBeenCalledWith(expect.objectContaining({ expectedChallenge: 'chal', expectedOrigin: config.origin, expectedRPID: config.rpID }))
    const [row] = await db.select().from(passkeys)
    expect(row).toMatchObject({ id: 'cred-1', publicKey: 'AQIDBA', counter: 0, transports: ['internal'], label: 'Safari on iPhone' })
    expect(await passkeyCount(db)).toBe(1)
  })

  it('excludes the passkeys already saved when making a new one', async () => {
    await register()
    const options = await registrationOptions(db, config)
    expect(options.rp).toEqual({ name: 'Octofeed', id: 'octofeed.example' })
    expect(options.excludeCredentials).toEqual([expect.objectContaining({ id: 'cred-1' })])
    expect((await loginOptions(config)).rpId).toBe('octofeed.example')
  })

  it('checks a sign-in against the saved key and moves its counter on', async () => {
    await register()
    const verify = vi.fn(async () => ({ verified: true, authenticationInfo: { newCounter: 7 } }))
    await checkPasskey(db, config, { response: { id: 'cred-1' } as AuthenticationResponseJSON, challenge: 'c2' }, verify as never, new Date('2026-12-04T08:00:00Z'))
    expect(verify).toHaveBeenCalledWith(expect.objectContaining({ credential: expect.objectContaining({ id: 'cred-1', publicKey, counter: 0 }) }))
    const [row] = await db.select().from(passkeys)
    expect(row).toMatchObject({ counter: 7, lastUsedAt: '2026-12-04T08:00:00.000Z' })
  })

  it('refuses a passkey it does not know, or a failed check', async () => {
    await expect(checkPasskey(db, config, { response: { id: 'other' } as AuthenticationResponseJSON, challenge: 'c' })).rejects.toThrow('unknown-passkey')
    await register()
    const verify = vi.fn(async () => ({ verified: false }))
    await expect(checkPasskey(db, config, { response: { id: 'cred-1' } as AuthenticationResponseJSON, challenge: 'c' }, verify as never)).rejects.toThrow('failed')
  })
})
