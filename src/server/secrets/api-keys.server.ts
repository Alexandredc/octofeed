// API keys typed in the settings, encrypted at rest with a key that stays on this machine.
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

import { and, asc, desc, eq } from 'drizzle-orm'

import type { Db } from '../../db/client.ts'
import { DEFAULT_DATABASE_URL } from '../../db/client.ts'
import { apiKeys, backupApiKeys } from '../../db/schema.ts'
import type { ApiKeyProvider, VoiceKeyProvider } from '../../db/types.ts'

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

/** One key of a speech API, as the settings list it: never the key itself. */
export interface VoiceKey {
  /** `main` for the provider's key in api_keys (also used by the ranking), else the backup's id. */
  id: string
  label: string | null
  hint: string
  source: 'app' | 'env'
}

/** The keys of a speech API in the order the matinal tries them: the main key, then the backups by age. */
export async function voiceKeys(db: Db, provider: VoiceKeyProvider, env: NodeJS.ProcessEnv = process.env): Promise<VoiceKey[]> {
  const [main] = await db.select().from(apiKeys).where(eq(apiKeys.provider, provider))
  const fromEnv = env[API_KEY_ENV[provider]]
  const first: VoiceKey[] = main
    ? [{ id: 'main', label: main.label, hint: main.hint, source: 'app' }]
    : fromEnv
      ? [{ id: 'main', label: null, hint: fromEnv.slice(-4), source: 'env' }]
      : []
  const backups = await db
    .select({ id: backupApiKeys.id, label: backupApiKeys.label, hint: backupApiKeys.hint })
    .from(backupApiKeys)
    .where(eq(backupApiKeys.provider, provider))
    .orderBy(asc(backupApiKeys.createdAt), asc(backupApiKeys.id))
  return [...first, ...backups.map((backup) => ({ ...backup, source: 'app' as const }))]
}

/** The secrets behind `voiceKeys`, in the same order. */
export async function voiceKeySecrets(
  db: Db,
  provider: VoiceKeyProvider,
  env: NodeJS.ProcessEnv = process.env,
  loadKey: () => Buffer = loadSecretKey,
): Promise<string[]> {
  const main = await getApiKey(db, provider, env, loadKey)
  const backups = await db
    .select({ secret: backupApiKeys.secret })
    .from(backupApiKeys)
    .where(eq(backupApiKeys.provider, provider))
    .orderBy(asc(backupApiKeys.createdAt), asc(backupApiKeys.id))
  const secret = backups.length ? loadKey() : null
  return [...(main ? [main] : []), ...backups.map((backup) => decryptSecret(backup.secret, secret!))]
}

/** Adds a named key: the main one when the provider has none yet, a backup otherwise. */
export async function addVoiceKey(
  db: Db,
  provider: VoiceKeyProvider,
  label: string,
  value: string,
  env: NodeJS.ProcessEnv = process.env,
  key: Buffer = loadSecretKey(),
): Promise<void> {
  const trimmed = value.trim()
  const hasMain = (await voiceKeys(db, provider, env)).some((entry) => entry.id === 'main')
  if (!hasMain) {
    await saveApiKey(db, provider, trimmed, key)
    await db.update(apiKeys).set({ label: label.trim() || null }).where(eq(apiKeys.provider, provider))
    return
  }
  // The order of use follows creation: two keys added within the same millisecond still get distinct times.
  const [last] = await db
    .select({ createdAt: backupApiKeys.createdAt })
    .from(backupApiKeys)
    .where(eq(backupApiKeys.provider, provider))
    .orderBy(desc(backupApiKeys.createdAt))
    .limit(1)
  const createdAt = new Date(Math.max(Date.now(), last ? Date.parse(last.createdAt) + 1 : 0)).toISOString()
  await db.insert(backupApiKeys).values({
    id: randomUUID(),
    provider,
    label: label.trim(),
    secret: encryptSecret(trimmed, key),
    hint: trimmed.slice(-4),
    createdAt,
  })
}

export async function renameVoiceKey(db: Db, provider: VoiceKeyProvider, id: string, label: string): Promise<void> {
  if (id === 'main') {
    await db.update(apiKeys).set({ label: label.trim() || null }).where(eq(apiKeys.provider, provider))
    return
  }
  await db.update(backupApiKeys).set({ label: label.trim() }).where(and(eq(backupApiKeys.provider, provider), eq(backupApiKeys.id, id)))
}

/** Removing the main key promotes the oldest backup, so the matinal keeps a key to start with. */
export async function removeVoiceKey(db: Db, provider: VoiceKeyProvider, id: string): Promise<void> {
  if (id !== 'main') {
    await db.delete(backupApiKeys).where(and(eq(backupApiKeys.provider, provider), eq(backupApiKeys.id, id)))
    return
  }
  await deleteApiKey(db, provider)
  const [next] = await db
    .select()
    .from(backupApiKeys)
    .where(eq(backupApiKeys.provider, provider))
    .orderBy(asc(backupApiKeys.createdAt), asc(backupApiKeys.id))
    .limit(1)
  if (!next) return
  await db.insert(apiKeys).values({ provider, secret: next.secret, hint: next.hint, label: next.label, updatedAt: new Date().toISOString() })
  await db.delete(backupApiKeys).where(eq(backupApiKeys.id, next.id))
}
