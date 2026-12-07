import { ArrowUpRight, KeyRound } from 'lucide-react'

import type { VoiceKeyProvider } from '@/db/types'
import { useI18n } from '@/i18n/i18n-provider'
import type { VoiceKey } from '@/server/secrets/api-keys.server'
import { KEY_PAGES } from './api-key-field'

const ENV: Record<VoiceKeyProvider, { main: string; backups: string; page: string }> = {
  openai: { main: 'OPENAI_API_KEY', backups: 'OPENAI_VOICE_BACKUP_KEYS', page: KEY_PAGES.openai },
  google: { main: 'GOOGLE_GENERATIVE_AI_API_KEY', backups: 'GOOGLE_VOICE_BACKUP_KEYS', page: KEY_PAGES.google },
  azure: {
    main: 'AZURE_SPEECH_KEY',
    backups: 'AZURE_VOICE_BACKUP_KEYS',
    page: 'https://portal.azure.com/#create/Microsoft.CognitiveServicesSpeechServices',
  },
}

/** Every key of one speech API, read from the environment, in the order the matinal tries them when a quota runs out. */
export function VoiceKeys({ provider, keys }: { provider: VoiceKeyProvider; keys: VoiceKey[] }) {
  const { t } = useI18n()
  const providerName = t(`settingsUi.apiKeys.names.${provider}`)
  const nameOf = (key: VoiceKey, index: number) =>
    key.label || (key.id === 'main' ? t('settingsUi.voiceKeys.mainName') : t('settingsUi.voiceKeys.defaultName', { n: index + 1 }))

  return (
    <div className="grid max-w-xl gap-2">
      <div className="flex items-center gap-3">
        <h3 className="text-[13px] font-medium">{t('settingsUi.voiceKeys.title', { name: providerName })}</h3>
        <a
          href={ENV[provider].page}
          target="_blank"
          rel="noreferrer noopener"
          className="ml-auto inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
        >
          {t('settingsUi.apiKeys.getKey')}
          <ArrowUpRight aria-hidden="true" className="size-3.5" />
        </a>
      </div>

      {keys.length > 0 ? (
        <ol aria-label={t('settingsUi.voiceKeys.title', { name: providerName })} className="grid divide-y divide-border rounded-lg border border-border bg-background">
          {keys.map((key, index) => (
            <li key={key.id} className="flex items-center gap-3 px-3 py-2.5">
              <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                <KeyRound className="size-4" />
              </span>
              <div className="grid min-w-0 flex-1 gap-0.5">
                <p className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-foreground">
                  <span className="truncate">{nameOf(key, index)}</span>
                  <span className="shrink-0 rounded-full bg-muted px-1.5 py-px text-[11px] font-medium text-muted-foreground">
                    {index === 0 ? t('settingsUi.voiceKeys.first') : t('settingsUi.voiceKeys.backup', { n: index })}
                  </span>
                </p>
                <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                  <span aria-hidden="true" className="size-[7px] shrink-0 rounded-full bg-status-ok" />
                  {t('settingsUi.apiKeys.fromEnv', { hint: key.hint })}{' '}
                  <code className="rounded bg-muted px-1 font-mono text-[11px] text-foreground">{key.envVar}</code>
                </p>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="rounded-lg border border-dashed border-border px-3 py-2.5 text-xs text-muted-foreground">{t('settingsUi.voiceKeys.none')}</p>
      )}

      <p className="text-xs text-muted-foreground">
        {t('settingsUi.voiceKeys.envHint', { main: ENV[provider].main, backups: ENV[provider].backups })}{' '}
        {t('settingsUi.voiceKeys.fallbackHint')} {provider === 'google' && t('settingsUi.voiceKeys.googleProjects')}
        {provider === 'azure' && t('settingsUi.voiceKeys.azureRegion')}
      </p>
    </div>
  )
}
