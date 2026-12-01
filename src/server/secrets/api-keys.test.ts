import { mkdtempSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { randomBytes } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'

import type { Db } from '../../db/client.ts'
import { apiKeys } from '../../db/schema.ts'
import { createTestDb } from '../../test/db.ts'
import { apiKeyStatuses, decryptSecret, deleteApiKey, encryptSecret, getApiKey, loadSecretKey, saveApiKey } from './api-keys.server.ts'

const KEY = randomBytes(32)
let db: Db

beforeEach(async () => {
  db = await createTestDb()
})

describe('encryption', () => {
  it('round-trips and refuses another key', () => {
    const sealed = encryptSecret('sk-ant-secret-1234', KEY)
    expect(sealed).not.toContain('secret')
    expect(decryptSecret(sealed, KEY)).toBe('sk-ant-secret-1234')
    expect(() => decryptSecret(sealed, randomBytes(32))).toThrow()
  })

  it('creates a private key file next to the local database', () => {
    const folder = mkdtempSync(join(tmpdir(), 'octofeed-'))
    const env = { DATABASE_URL: `file:${join(folder, 'octofeed.db')}` }
    const first = loadSecretKey(env)
    expect(first).toHaveLength(32)
    expect(loadSecretKey(env).equals(first)).toBe(true)
    const file = join(folder, '.secret-key')
    expect(statSync(file).mode & 0o777).toBe(0o600)
    expect(readFileSync(file, 'utf8')).not.toBe('')
  })

  it('takes the key from OCTOFEED_SECRET_KEY when set', () => {
    expect(loadSecretKey({ OCTOFEED_SECRET_KEY: KEY.toString('base64') }).equals(KEY)).toBe(true)
  })
})

describe('saved keys', () => {
  it('stores keys encrypted, prefers them to .env and only exposes a hint', async () => {
    const env = { OPENAI_API_KEY: 'sk-env-0000', ANTHROPIC_API_KEY: 'sk-env-9999' }
    await saveApiKey(db, 'openai', ' sk-app-abcd ', KEY)

    const [row] = await db.select().from(apiKeys)
    expect(row?.secret).not.toContain('sk-app')
    expect(await getApiKey(db, 'openai', env, () => KEY)).toBe('sk-app-abcd')
    expect(await getApiKey(db, 'anthropic', env, () => KEY)).toBe('sk-env-9999')
    expect(await getApiKey(db, 'mistral', env, () => KEY)).toBeNull()

    const statuses = await apiKeyStatuses(db, env)
    expect(statuses.find((status) => status.provider === 'openai')).toEqual({ provider: 'openai', source: 'app', hint: 'abcd' })
    expect(statuses.find((status) => status.provider === 'anthropic')).toEqual({ provider: 'anthropic', source: 'env', hint: '9999' })
    expect(JSON.stringify(statuses)).not.toContain('sk-')

    await saveApiKey(db, 'openai', 'sk-app-efgh', KEY)
    expect(await getApiKey(db, 'openai', env, () => KEY)).toBe('sk-app-efgh')
    await deleteApiKey(db, 'openai')
    expect(await getApiKey(db, 'openai', env, () => KEY)).toBe('sk-env-0000')
  })
})
