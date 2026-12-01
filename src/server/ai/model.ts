// Local CLI models (Claude Code, Codex) through the AI SDK.
// Feed content is untrusted: the CLIs get no tools, no settings files and an empty
// working directory, so a prompt injection in an article cannot act on the machine.
import { execFile } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

import type { LanguageModel } from 'ai'
import { claudeCode } from 'ai-sdk-provider-claude-code'
import { codexExec } from 'ai-sdk-provider-codex-cli'

import type { AiProvider } from '../../db/types.ts'

let sandboxDir: string | undefined

function emptyWorkingDirectory(): string {
  sandboxDir ??= mkdtempSync(join(tmpdir(), 'octofeed-ai-'))
  return sandboxDir
}

export const DEFAULT_MODELS: Record<AiProvider, { fast: string; brief: string }> = {
  'claude-code': { fast: 'haiku', brief: 'sonnet' },
  codex: { fast: 'gpt-6-astra', brief: 'gpt-6-astra' },
}

export function getLanguageModel(provider: AiProvider, modelId: string): LanguageModel {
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

const CLI_BINARY: Record<AiProvider, string> = { 'claude-code': 'claude', codex: 'codex' }

/** True when the provider's CLI is on the PATH. */
export async function isCliAvailable(provider: AiProvider): Promise<boolean> {
  try {
    await promisify(execFile)('which', [CLI_BINARY[provider]])
    return true
  } catch {
    return false
  }
}
