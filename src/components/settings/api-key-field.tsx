import { ArrowUpRight, FlaskConical, KeyRound } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import type { ApiKeyProvider } from '@/db/types'
import { useI18n } from '@/i18n/i18n-provider'
import { cn } from '@/lib/utils'
import { testApiKey } from '@/server/api-keys.functions'
import type { ApiKeyStatus } from '@/server/secrets/api-keys.server'

export const KEY_PAGES: Record<ApiKeyProvider, string> = {
  jev: 'https://console.typesafe.ai/keys',
  gateway: 'https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai-gateway%2Fapi-keys&title=AI+Gateway+API+keys',
  anthropic: 'https://console.anthropic.com/settings/keys',
  openai: 'https://platform.openai.com/api-keys',
  google: 'https://aistudio.google.com/apikey',
  mistral: 'https://console.mistral.ai/api-keys',
}

/** Where a key comes from: its environment variable, set or still to add. The key itself never shows. */
export function ApiKeyField({
  status,
  model,
}: {
  status: ApiKeyStatus
  /** Model to test the key with; null when the key has no test here. */
  model: string | null
}) {
  const { t } = useI18n()
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null)
  const name = t(`settingsUi.apiKeys.names.${status.provider}`)

  async function test() {
    if (!model || status.provider === 'jev' || status.provider === 'gateway') return
    setMessage(null)
    const result = await testApiKey({ data: { provider: status.provider, model } })
    setMessage(
      result.ok
        ? { text: t('settingsUi.apiKeys.testOk', { model }), tone: 'ok' }
        : { text: t('settingsUi.apiKeys.testFailed', { error: result.error }), tone: 'error' },
    )
  }

  return (
    <div className="grid max-w-xl gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-background px-3 py-2.5">
        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
          <KeyRound className="size-4" />
        </span>
        <div className="grid min-w-0 flex-1 gap-0.5">
          <p className="truncate text-[13px] font-medium text-foreground">{t('settingsUi.apiKeys.fieldLabel', { name })}</p>
          <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
            <span aria-hidden="true" className={cn('size-[7px] shrink-0 rounded-full', status.set ? 'bg-status-ok' : 'bg-status-off')} />
            {status.set ? t('settingsUi.apiKeys.fromEnv', { hint: status.hint ?? '' }) : t('settingsUi.apiKeys.missingEnv')}{' '}
            <code className="rounded bg-muted px-1 font-mono text-[11px] text-foreground">{status.envVar}</code>
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {status.set && model && (
            <Button variant="ghost" className="h-8 px-2.5 text-[13px]" onClick={() => test()}>
              <FlaskConical aria-hidden="true" />
              {t('settingsUi.apiKeys.test')}
            </Button>
          )}
          {!status.set && (
            <a
              href={KEY_PAGES[status.provider]}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-0.5 rounded text-xs font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {t('settingsUi.apiKeys.getKey')}
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </a>
          )}
        </div>
      </div>
      {!status.set && <p className="text-xs text-muted-foreground">{t('settingsUi.apiKeys.envHint', { name: status.envVar })}</p>}
      {message && (
        <p
          role={message.tone === 'error' ? 'alert' : 'status'}
          className={cn('text-xs', message.tone === 'error' ? 'font-medium text-[#B91C1C] dark:text-red-400' : 'text-foreground')}
        >
          {message.text}
        </p>
      )}
    </div>
  )
}
