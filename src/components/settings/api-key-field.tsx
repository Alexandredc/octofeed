import { ArrowUpRight, Check, FlaskConical, KeyRound, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { ApiKeyProvider } from '@/db/types'
import { useI18n } from '@/i18n/i18n-provider'
import { cn } from '@/lib/utils'
import { removeApiKey, saveApiKeyValue, testApiKey } from '@/server/api-keys.functions'
import type { ApiKeyStatus } from '@/server/secrets/api-keys.server'

export const KEY_PAGES: Record<ApiKeyProvider, string> = {
  jev: 'https://console.typesafe.ai/keys',
  anthropic: 'https://console.anthropic.com/settings/keys',
  openai: 'https://platform.openai.com/api-keys',
  google: 'https://aistudio.google.com/apikey',
  mistral: 'https://console.mistral.ai/api-keys',
}

/**
 * The key of the ranking engine in use: one line once a key is there,
 * a field to paste one otherwise (or when replacing it).
 */
export function ApiKeyField({
  status,
  onChange,
  model,
  idPrefix = 'api-key',
}: {
  /** Keeps ids unique when the same provider's field shows twice on a page. */
  idPrefix?: string
  status: ApiKeyStatus
  onChange: (statuses: ApiKeyStatus[]) => void
  /** Model to test the key with; null for Jev, which has no test. */
  model: string | null
}) {
  const { t } = useI18n()
  const [value, setValue] = useState('')
  const [editing, setEditing] = useState(false)
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null)
  const name = t(`settingsUi.apiKeys.names.${status.provider}`)
  const inputId = `${idPrefix}-${status.provider}`
  const showInput = status.source === null || editing

  async function save() {
    if (value.trim().length < 8) {
      setMessage({ text: t('settingsUi.apiKeys.tooShort'), tone: 'error' })
      return
    }
    try {
      onChange(await saveApiKeyValue({ data: { provider: status.provider, key: value.trim() } }))
      setValue('')
      setEditing(false)
      setMessage(null)
    } catch (error) {
      console.error('Could not save the key', error)
      setMessage({ text: t('settingsUi.apiKeys.error'), tone: 'error' })
    }
  }

  async function remove() {
    if (!window.confirm(t('settingsUi.apiKeys.removeConfirm', { name }))) return
    onChange(await removeApiKey({ data: { provider: status.provider } }))
    setMessage(null)
  }

  async function test() {
    if (!model || status.provider === 'jev') return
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
      {showInput ? (
        <>
          <div className="flex items-center gap-3">
            <label htmlFor={inputId} className="text-[13px] font-medium">
              {t('settingsUi.apiKeys.fieldLabel', { name })}
            </label>
            <a
              href={KEY_PAGES[status.provider]}
              target="_blank"
              rel="noreferrer noopener"
              className="ml-auto inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
            >
              {t('settingsUi.apiKeys.getKey')}
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </a>
          </div>
          <div className="flex gap-2">
            <Input
              id={inputId}
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder={t('settingsUi.apiKeys.placeholder')}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void save()
              }}
              className="h-9 flex-1 font-mono text-xs"
            />
            <Button className="h-9 px-3.5" disabled={value.trim().length === 0} onClick={() => save()}>
              <Check aria-hidden="true" />
              {t('settingsUi.apiKeys.save')}
            </Button>
          </div>
          {editing ? (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {t('settingsUi.apiKeys.keepsCurrent', { hint: status.hint ?? '' })}
              <button
                type="button"
                className="rounded font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                onClick={() => setEditing(false)}
              >
                {t('settingsUi.apiKeys.cancel')}
              </button>
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">{t('settingsUi.apiKeys.missingHint')}</p>
          )}
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-background px-3 py-2.5">
          <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
            <KeyRound className="size-4" />
          </span>
          <div className="grid min-w-0 flex-1 gap-0.5">
            <p className="truncate text-[13px] font-medium text-foreground">{t('settingsUi.apiKeys.fieldLabel', { name })}</p>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span aria-hidden="true" className="size-[7px] shrink-0 rounded-full bg-status-ok" />
              {status.source === 'app'
                ? t('settingsUi.apiKeys.saved', { hint: status.hint ?? '' })
                : t('settingsUi.apiKeys.fromEnv', { hint: status.hint ?? '' })}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {model && (
              <Button variant="ghost" className="h-8 px-2.5 text-[13px]" onClick={() => test()}>
                <FlaskConical aria-hidden="true" />
                {t('settingsUi.apiKeys.test')}
              </Button>
            )}
            <Button variant="outline" className="h-8 px-3 text-[13px]" onClick={() => setEditing(true)}>
              {t('settingsUi.apiKeys.replace')}
            </Button>
            {status.source === 'app' && (
              <Button
                variant="ghost"
                size="icon"
                className="size-8 text-muted-foreground hover:text-[#B91C1C] dark:hover:text-red-400"
                aria-label={t('settingsUi.apiKeys.remove')}
                onClick={() => remove()}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      )}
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
