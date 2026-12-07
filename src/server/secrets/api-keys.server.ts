// API keys come from the environment only: `.env` on the Mac, the project's variables on Vercel.
// The settings show whether each one is set, never the key itself.
import type { ApiKeyProvider, VoiceKeyProvider } from '../../db/types.ts'

type Env = Record<string, string | undefined>

export const API_KEY_PROVIDERS: ApiKeyProvider[] = ['jev', 'gateway', 'anthropic', 'openai', 'google', 'mistral']

export const API_KEY_ENV: Record<ApiKeyProvider, string> = {
  jev: 'TYPESAFE_API_KEY',
  gateway: 'AI_GATEWAY_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  openai: 'OPENAI_API_KEY',
  google: 'GOOGLE_GENERATIVE_AI_API_KEY',
  mistral: 'MISTRAL_API_KEY',
}

/** Backup keys of a speech API, tried in order once the main key hits its quota: `Name=key,Other=key`. */
export const VOICE_BACKUP_ENV: Record<VoiceKeyProvider, string> = {
  openai: 'OPENAI_VOICE_BACKUP_KEYS',
  google: 'GOOGLE_VOICE_BACKUP_KEYS',
  azure: 'AZURE_VOICE_BACKUP_KEYS',
}

/** The main key of each speech API: the model's own key, or Azure Speech's, which serves only the voice. */
export const VOICE_MAIN_ENV: Record<VoiceKeyProvider, string> = {
  openai: API_KEY_ENV.openai,
  google: API_KEY_ENV.google,
  azure: 'AZURE_SPEECH_KEY',
}

/** Region of the Azure Speech resource; the free tier was set up in France Central. */
export function azureSpeechRegion(env: Env = process.env): string {
  return clean(env.AZURE_SPEECH_REGION)?.toLowerCase() ?? 'francecentral'
}

export interface ApiKeyStatus {
  provider: ApiKeyProvider
  /** The variable the key is read from. */
  envVar: string
  set: boolean
  /** Last four characters, to tell keys apart. */
  hint: string | null
}

const clean = (value: string | undefined) => value?.trim() || null

export function getApiKey(provider: ApiKeyProvider, env: Env = process.env): string | null {
  return clean(env[API_KEY_ENV[provider]])
}

export function apiKeyStatuses(env: Env = process.env): ApiKeyStatus[] {
  return API_KEY_PROVIDERS.map((provider) => {
    const value = getApiKey(provider, env)
    return { provider, envVar: API_KEY_ENV[provider], set: value !== null, hint: value ? value.slice(-4) : null }
  })
}

/** One key of a speech API, as the settings list it: never the key itself. */
export interface VoiceKey {
  /** `main` for the provider's own variable, `backup-<n>` for the backups. */
  id: string
  label: string | null
  hint: string
  envVar: string
}

/** `Perso=sk-1,Pro=sk-2` → named keys, in that order; an entry without `=` is a key without a name. */
export function parseBackupKeys(value: string | undefined): { label: string | null; secret: string }[] {
  if (!value) return []
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const at = entry.indexOf('=')
      return at > 0 ? { label: entry.slice(0, at).trim(), secret: entry.slice(at + 1).trim() } : { label: null, secret: entry }
    })
    .filter((entry) => entry.secret)
}

function voiceEntries(provider: VoiceKeyProvider, env: Env) {
  const main = clean(env[VOICE_MAIN_ENV[provider]])
  return [
    ...(main ? [{ id: 'main', label: null, secret: main, envVar: VOICE_MAIN_ENV[provider] }] : []),
    ...parseBackupKeys(env[VOICE_BACKUP_ENV[provider]]).map((backup, index) => ({
      id: `backup-${index + 1}`,
      ...backup,
      envVar: VOICE_BACKUP_ENV[provider],
    })),
  ]
}

/** The keys of a speech API in the order the matinal tries them: the main key, then the backups. */
export function voiceKeys(provider: VoiceKeyProvider, env: Env = process.env): VoiceKey[] {
  return voiceEntries(provider, env).map(({ secret, ...entry }) => ({ ...entry, hint: secret.slice(-4) }))
}

/** The secrets behind `voiceKeys`, in the same order. */
export function voiceKeySecrets(provider: VoiceKeyProvider, env: Env = process.env): string[] {
  return voiceEntries(provider, env).map((entry) => entry.secret)
}
