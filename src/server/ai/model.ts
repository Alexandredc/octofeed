// The AI models through the AI SDK: the local CLIs (Claude Code, Codex) or Vercel AI Gateway.
// Feed content is untrusted: the CLIs get no tools, no settings files and an empty
// working directory, so a prompt injection in an article cannot act on the machine.
import { execFile } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

import { createGateway, wrapLanguageModel } from 'ai'
import type { LanguageModel } from 'ai'
import { claudeCode } from 'ai-sdk-provider-claude-code'
import { codexExec } from 'ai-sdk-provider-codex-cli'

import type { Db } from '../../db/client.ts'
import type { AiProvider, ProfileAi } from '../../db/types.ts'
import { getApiKey } from '../secrets/api-keys.server.ts'

type CliProvider = Exclude<AiProvider, 'gateway'>
type ModelV4 = Extract<LanguageModel, { specificationVersion: 'v4' }>

let sandboxDir: string | undefined

function emptyWorkingDirectory(): string {
  sandboxDir ??= mkdtempSync(join(tmpdir(), 'octofeed-ai-'))
  return sandboxDir
}

export const DEFAULT_MODELS: Record<AiProvider, { fast: string; brief: string }> = {
  'claude-code': { fast: 'haiku', brief: 'sonnet' },
  codex: { fast: 'gpt-6-astra', brief: 'gpt-6-astra' },
  gateway: { fast: 'anthropic/claude-haiku-5.5', brief: 'anthropic/claude-sonnet-5.5' },
}

export function gatewayModel(apiKey: string, modelId: string): LanguageModel {
  return createGateway({ apiKey })(modelId)
}

/** A local CLI model; the Gateway needs its key, see `resolveModel`. */
export function getLanguageModel(provider: CliProvider, modelId: string): LanguageModel {
  const cwd = emptyWorkingDirectory()
  if (provider === 'codex') {
    return codexExec(modelId, {
      cwd,
      sandboxMode: 'read-only',
      approvalMode: 'never',
      skipGitRepoCheck: true,
    })
  }
  return claudeCode(modelId, {
    cwd,
    tools: [],
    allowedTools: [],
    permissionMode: 'dontAsk',
    settingSources: [],
    maxTurns: 3,
  })
}

const CLI_BINARY: Record<CliProvider, string> = { 'claude-code': 'claude', codex: 'codex' }

/** True when the provider's CLI is on the PATH. */
export async function isCliAvailable(provider: CliProvider): Promise<boolean> {
  try {
    await promisify(execFile)('which', [CLI_BINARY[provider]])
    return true
  } catch {
    return false
  }
}

export type ModelRole = 'fast' | 'brief'

const DEFAULT_AI: ProfileAi = { provider: 'claude-code', fastModel: DEFAULT_MODELS['claude-code'].fast, briefModel: DEFAULT_MODELS['claude-code'].brief }

export interface ResolveDeps {
  gatewayKey: (db: Db) => Promise<string | null>
  cliAvailable: (provider: CliProvider) => Promise<boolean>
}

const defaultDeps: ResolveDeps = { gatewayKey: async () => getApiKey('gateway'), cliAvailable: isCliAvailable }

/**
 * The model of the settings for a task. With the Gateway, the first AI CLI found on this machine
 * takes over when the key is missing or a call fails (no credit, quota, outage); hosted, there is none.
 */
export async function resolveModel(db: Db, ai: ProfileAi | undefined, role: ModelRole, deps: ResolveDeps = defaultDeps): Promise<LanguageModel> {
  const settings = ai ?? DEFAULT_AI
  const modelId = role === 'fast' ? settings.fastModel : settings.briefModel
  if (settings.provider !== 'gateway') return getLanguageModel(settings.provider, modelId)

  const [apiKey, cli] = await Promise.all([deps.gatewayKey(db), firstCli(deps)])
  const fallback = cli ? getLanguageModel(cli, DEFAULT_MODELS[cli][role]) : null
  if (!apiKey) {
    if (fallback) return fallback
    throw new Error('No AI Gateway key, and no AI CLI on this machine to fall back on')
  }
  const primary = gatewayModel(apiKey, modelId)
  return fallback ? withFallback(primary, fallback) : primary
}

async function firstCli(deps: ResolveDeps): Promise<CliProvider | null> {
  for (const provider of ['claude-code', 'codex'] as const) if (await deps.cliAvailable(provider)) return provider
  return null
}

const isAbort = (error: unknown) => error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')

/** Calls `fallback` when `primary` fails, unless the caller gave up (abort or timeout). */
export function withFallback(primary: LanguageModel, fallback: LanguageModel): LanguageModel {
  if (typeof primary === 'string' || typeof fallback === 'string') throw new Error('withFallback needs model instances')
  if (primary.specificationVersion !== 'v4' || fallback.specificationVersion !== 'v4') throw new Error('withFallback needs v4 models')
  const backup: ModelV4 = fallback
  return wrapLanguageModel({
    model: primary as ModelV4,
    middleware: {
      specificationVersion: 'v4',
      wrapGenerate: async ({ doGenerate, params }) => {
        try {
          return await doGenerate()
        } catch (error) {
          if (isAbort(error)) throw error
          console.warn('[ai] AI Gateway failed, falling back to the local CLI:', error instanceof Error ? error.message : error)
          return backup.doGenerate(params)
        }
      },
      wrapStream: async ({ doStream, params }) => {
        try {
          return await doStream()
        } catch (error) {
          if (isAbort(error)) throw error
          console.warn('[ai] AI Gateway failed, falling back to the local CLI:', error instanceof Error ? error.message : error)
          return backup.doStream(params)
        }
      },
    },
  })
}
