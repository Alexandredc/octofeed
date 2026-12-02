import { randomBytes } from 'node:crypto'

import { beforeEach, describe, expect, it } from 'vitest'

import type { Db } from '../../db/client.ts'
import { createTestDb } from '../../test/db.ts'
import { addVoiceKey, getApiKey, removeVoiceKey, renameVoiceKey, voiceKeys, voiceKeySecrets } from './api-keys.server.ts'

const KEY = randomBytes(32)
const env = {}
let db: Db

beforeEach(async () => {
  db = await createTestDb()
})

describe('voice keys', () => {
  it('makes the first key the main one and the next ones backups, in order', async () => {
    await addVoiceKey(db, 'google', 'Perso', 'AIza-first-1111', env, KEY)
    await addVoiceKey(db, 'google', 'Boulot', 'AIza-second-2222', env, KEY)
    await addVoiceKey(db, 'google', 'Asso', 'AIza-third-3333', env, KEY)

    expect(await voiceKeys(db, 'google', env)).toEqual([
      { id: 'main', label: 'Perso', hint: '1111', source: 'app' },
      expect.objectContaining({ label: 'Boulot', hint: '2222', source: 'app' }),
      expect.objectContaining({ label: 'Asso', hint: '3333', source: 'app' }),
    ])
    expect(await voiceKeySecrets(db, 'google', env, () => KEY)).toEqual(['AIza-first-1111', 'AIza-second-2222', 'AIza-third-3333'])
    // The ranking keeps reading the main key.
    expect(await getApiKey(db, 'google', env, () => KEY)).toBe('AIza-first-1111')
    expect(await voiceKeys(db, 'openai', env)).toEqual([])
  })

  it('puts a key from the environment first, before the saved backups', async () => {
    const withEnv = { GOOGLE_GENERATIVE_AI_API_KEY: 'AIza-from-env-9999' }
    await addVoiceKey(db, 'google', 'Secours', 'AIza-backup-2222', withEnv, KEY)

    expect(await voiceKeys(db, 'google', withEnv)).toEqual([
      { id: 'main', label: null, hint: '9999', source: 'env' },
      expect.objectContaining({ label: 'Secours', hint: '2222' }),
    ])
    expect(await voiceKeySecrets(db, 'google', withEnv, () => KEY)).toEqual(['AIza-from-env-9999', 'AIza-backup-2222'])
  })

  it('renames keys, and promotes the next one when the main key goes', async () => {
    await addVoiceKey(db, 'openai', '', 'sk-first-1111', env, KEY)
    await addVoiceKey(db, 'openai', 'Boulot', 'sk-second-2222', env, KEY)
    const [, backup] = await voiceKeys(db, 'openai', env)

    await renameVoiceKey(db, 'openai', 'main', 'Perso')
    await renameVoiceKey(db, 'openai', backup!.id, 'Projet B')
    expect((await voiceKeys(db, 'openai', env)).map((key) => key.label)).toEqual(['Perso', 'Projet B'])

    await removeVoiceKey(db, 'openai', 'main')
    expect(await voiceKeys(db, 'openai', env)).toEqual([{ id: 'main', label: 'Projet B', hint: '2222', source: 'app' }])
    expect(await getApiKey(db, 'openai', env, () => KEY)).toBe('sk-second-2222')

    await removeVoiceKey(db, 'openai', 'main')
    expect(await voiceKeys(db, 'openai', env)).toEqual([])
  })
})
