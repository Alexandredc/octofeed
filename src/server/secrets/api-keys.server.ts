// API keys typed in the settings, encrypted at rest with a key that stays on this machine.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

import { eq } from 'drizzle-orm'

import type { Db } from '../../db/client.ts'
import { DEFAULT_DATABASE_URL } from '../../db/client.ts'
import { apiKeys } from '../../db/schema.ts'
import type { ApiKeyProvider } from '../../db/types.ts'

export const API_KEY_PROVIDERS: ApiKeyProvider[] = ['jev', 'anthropic', 'openai', 'google', 'mistral']

/** Environment variables still honoured, for keys kept in `.env`. */
export const API_KEY_ENV: Record<ApiKeyProvider, string> = {
  jev: 'TYPESAFE_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  openai: 'OPENAI_API_KEY',
  google: 'GOOGLE_GENERATIVE_AI_API_KEY',
  mistral: 'MISTRAL_API_KEY',
}

/**
 * 32-byte key from `OCTOFEED_SECRET_KEY` (base64), or a file created next to the local database.
 * Hosting later (Turso) needs the environment variable, since there is no local file there.
 */
export function loadSecretKey(env: NodeJS.ProcessEnv = process.env): Buffer {
  if (env.OCTOFEED_SECRET_KEY) {
    const key = Buffer.from(env.OCTOFEED_SECRET_KEY, 'base64')
    if (key.length !== 32) throw new Error('OCTOFEED_SECRET_KEY must be 32 bytes, base64-encoded')
    return key
  }
  const url = env.DATABASE_URL ?? DEFAULT_DATABASE_URL
  const folder = url.startsWith('file:') ? dirname(resolve(url.slice('file:'.length))) : resolve('data')
  const file = resolve(folder, '.secret-key')
  if (!existsSync(file)) {
    mkdirSync(folder, { recursive: true })
    writeFileSync(file, randomBytes(32).toString('base64'), { mode: 0o600 })
  }
  chmodSync(file, 0o600)
  return Buffer.from(readFileSync(file, 'utf8').trim(), 'base64')
}

export function encryptSecret(plain: string, key: Buffer): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64')
}

export function decryptSecret(sealed: string, key: Buffer): string {
  const raw = Buffer.from(sealed, 'base64')
  const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12))
  decipher.setAuthTag(raw.subarray(12, 28))
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8')
}

export interface ApiKeyStatus {
  provider: ApiKeyProvider
  /** Where the key comes from: saved in the app, the environment, or nowhere. */
  source: 'app' | 'env' | null
  hint: string | null
}

export async function saveApiKey(db: Db, provider: ApiKeyProvider, value: string, key: Buffer = loadSecretKey()): Promise<void> {
  const trimmed = value.trim()
  const row = { provider, secret: encryptSecret(trimmed, key), hint: trimmed.slice(-4), updatedAt: new Date().toISOString() }
  await db.insert(apiKeys).values(row).onConflictDoUpdate({ target: apiKeys.provider, set: row })
}

export async function deleteApiKey(db: Db, provider: ApiKeyProvider): Promise<void> {
  await db.delete(apiKeys).where(eq(apiKeys.provider, provider))
}

/** The key to use: the one saved in the app first, then the environment. */
export async function getApiKey(
  db: Db,
  provider: ApiKeyProvider,
  env: NodeJS.ProcessEnv = process.env,
  loadKey: () => Buffer = loadSecretKey,
): Promise<string | null> {
  const [row] = await db.select().from(apiKeys).where(eq(apiKeys.provider, provider))
  if (row) return decryptSecret(row.secret, loadKey())
  return env[API_KEY_ENV[provider]] || null
}

export async function apiKeyStatuses(db: Db, env: NodeJS.ProcessEnv = process.env): Promise<ApiKeyStatus[]> {
  const rows = await db.select({ provider: apiKeys.provider, hint: apiKeys.hint }).from(apiKeys)
  return API_KEY_PROVIDERS.map((provider) => {
    const saved = rows.find((row) => row.provider === provider)
    if (saved) return { provider, source: 'app', hint: saved.hint }
    const fromEnv = env[API_KEY_ENV[provider]]
    return { provider, source: fromEnv ? 'env' : null, hint: fromEnv ? fromEnv.slice(-4) : null }
  })
}
