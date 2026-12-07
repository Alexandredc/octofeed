import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import type { ProfileRow } from '@/db/schema'
import type { AiProvider, ApiRankerProvider, RankerId, VoiceKeyProvider } from '@/db/types'
import { API_RANKER_MODELS, defaultApiModel, isApiRanker } from '@/server/ranking/api-models'
import type { ApiKeyStatus, VoiceKey } from '@/server/secrets/api-keys.server'
import { ApiKeyField } from './api-key-field'
import { VoiceKeys } from './voice-keys'
import { RadioCards } from '@/components/ui/radio-cards'
import { Select } from '@/components/ui/select'
import { useI18n } from '@/i18n/i18n-provider'
import { cn } from '@/lib/utils'
import { getApiKeyStatuses } from '@/server/api-keys.functions'
import { listAiModels, testAiConnection } from '@/server/settings.functions'
import { Field, Section, SwitchRow } from './fields'
import type { ProfileUpdate } from './use-profile'

export const PROVIDERS: { id: AiProvider; name: string; defaults: { fast: string; brief: string } }[] = [
  { id: 'claude-code', name: 'Claude Code', defaults: { fast: 'haiku', brief: 'sonnet' } },
  { id: 'codex', name: 'Codex CLI', defaults: { fast: 'gpt-6-astra', brief: 'gpt-6-astra' } },
  { id: 'gateway', name: 'Vercel AI Gateway', defaults: { fast: 'anthropic/claude-haiku-5.5', brief: 'anthropic/claude-sonnet-5.5' } },
]

/** The Gateway's key, with what happens without it; loads its own status so onboarding can use it too. */
export function GatewayKey() {
  const { t } = useI18n()
  const [status, setStatus] = useState<ApiKeyStatus | null>(null)
  useEffect(() => {
    let cancelled = false
    getApiKeyStatuses()
      .then((all) => !cancelled && setStatus(all.find((entry) => entry.provider === 'gateway') ?? null))
      .catch((error: unknown) => console.error('Could not read the AI Gateway key', error))
    return () => {
      cancelled = true
    }
  }, [])
  if (!status) return null
  return (
    <div className="space-y-2">
      <ApiKeyField status={status} model={null} />
      <p className="text-[13px] text-muted-foreground">{t('settingsUi.ai.gatewayFallback')}</p>
    </div>
  )
}

/** Radio cards for the AI provider, each flagged when its CLI is on the PATH. */
export function ProviderPicker({
  value,
  detected,
  onChange,
}: {
  value: AiProvider
  detected: Record<AiProvider, boolean>
  onChange: (provider: AiProvider) => void
}) {
  const { t } = useI18n()
  return (
    <RadioCards
      aria-label={t('settingsUi.ai.provider')}
      value={value}
      onValueChange={onChange}
      className="sm:grid-cols-3"
      options={PROVIDERS.map((provider) => ({
        value: provider.id,
        content: (
          <>
            <span className="block font-semibold">{provider.name}</span>
            <span className={cn('mt-1 flex items-center gap-1.5 text-xs', detected[provider.id] ? 'text-status-ok' : 'text-muted-foreground')}>
              <span aria-hidden="true" className={cn('size-[7px] rounded-full', detected[provider.id] ? 'bg-status-ok' : 'bg-status-off')} />
              {provider.id === 'gateway'
                ? detected.gateway
                  ? t('settingsUi.ai.keyReady')
                  : t('settingsUi.ai.keyMissing')
                : detected[provider.id]
                  ? t('settingsUi.ai.detected')
                  : t('settingsUi.ai.notDetected')}
            </span>
          </>
        ),
      }))}
    />
  )
}

type ModelOption = Awaited<ReturnType<typeof listAiModels>>[number]

/** Dropdown of the models the provider offers; keeps the current one even if it is not listed. */
export function ModelSelect({
  id,
  provider,
  value,
  onChange,
  describedBy,
}: {
  id?: string
  provider: AiProvider
  value: string
  onChange: (model: string) => void
  describedBy?: string
}) {
  const { t } = useI18n()
  const [models, setModels] = useState<ModelOption[] | null>(null)

  useEffect(() => {
    let cancelled = false
    setModels(null)
    listAiModels({ data: { provider } })
      .then((list) => !cancelled && setModels(list))
      .catch(() => !cancelled && setModels([]))
    return () => {
      cancelled = true
    }
  }, [provider])

  if (models === null) {
    return (
      <Select id={id} disabled value={null} onChange={() => {}} options={[]} describedBy={describedBy} placeholder={t('settingsUi.ai.loadingModels')} />
    )
  }

  const options = models.map((model) => ({
    value: model.id,
    label: model.description ? `${model.label} · ${model.description}` : model.label,
  }))
  if (value && !models.some((model) => model.id === value)) {
    options.unshift({ value, label: t('settingsUi.ai.currentModel', { id: value }) })
  }

  return <Select id={id} describedBy={describedBy} value={value} onChange={onChange} options={options} />
}

export function TestConnection({ provider, model }: { provider: AiProvider; model: string }) {
  const { t } = useI18n()
  const [state, setState] = useState<{ status: 'idle' | 'testing' | 'ok' | 'failed'; error?: string }>({ status: 'idle' })
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="outline"
        disabled={state.status === 'testing'}
        onClick={async () => {
          setState({ status: 'testing' })
          const result = await testAiConnection({ data: { provider, model } })
          setState(result.ok ? { status: 'ok' } : { status: 'failed', error: result.error })
        }}
      >
        {state.status === 'testing' ? t('settingsUi.ai.testing') : t('settingsUi.ai.test')}
      </Button>
      <p role="status" className={cn('text-[13px]', state.status === 'failed' ? 'text-[#B91C1C] dark:text-red-400' : 'text-muted-foreground')}>
        {state.status === 'ok' && t('settingsUi.ai.testOk')}
        {state.status === 'failed' && t('settingsUi.ai.testFailed', { error: state.error ?? '' })}
      </p>
    </div>
  )
}

export function AiSection({
  profile,
  save,
  detected,
  apiKeys,
  voiceKeys,
}: {
  profile: ProfileRow
  save: (patch: ProfileUpdate) => Promise<void>
  detected: Record<AiProvider, boolean>
  apiKeys: ApiKeyStatus[]
  voiceKeys: Record<VoiceKeyProvider, VoiceKey[]>
}) {
  const { t } = useI18n()
  const modelFor = (provider: ApiRankerProvider) => profile.rankerModels[provider] ?? defaultApiModel(provider)
  const rankerKey = profile.ranker === 'jev' || isApiRanker(profile.ranker) ? apiKeys.find((key) => key.provider === profile.ranker) : undefined

  function changeProvider(provider: AiProvider) {
    const defaults = PROVIDERS.find((entry) => entry.id === provider)?.defaults ?? { fast: '', brief: '' }
    void save({ ai: { provider, fastModel: defaults.fast, briefModel: defaults.brief } })
  }

  return (
    <div className="space-y-5">
      <Section title={t('settingsUi.ai.provider')} description={t('settingsUi.ai.noKeys')}>
        <ProviderPicker value={profile.ai.provider} detected={detected} onChange={changeProvider} />
        {profile.ai.provider === 'gateway' && <GatewayKey />}
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t('settingsUi.ai.fastModel')} hint={t('settingsUi.ai.fastHint')}>
            {({ id, describedBy }) => (
              <ModelSelect
                id={id}
                describedBy={describedBy}
                provider={profile.ai.provider}
                value={profile.ai.fastModel}
                onChange={(fastModel) => void save({ ai: { ...profile.ai, fastModel } })}
              />
            )}
          </Field>
          <Field label={t('settingsUi.ai.briefModel')}>
            {({ id }) => (
              <ModelSelect
                id={id}
                provider={profile.ai.provider}
                value={profile.ai.briefModel}
                onChange={(briefModel) => void save({ ai: { ...profile.ai, briefModel } })}
              />
            )}
          </Field>
        </div>
        <TestConnection provider={profile.ai.provider} model={profile.ai.fastModel} />
      </Section>

      <Section title={t('settings.sessionRanking')}>
        <Field label={t('settingsUi.ai.rankerEngine')}>
          {({ id }) => (
            <Select<RankerId>
              id={id}
              value={profile.ranker}
              onChange={(ranker) => void save({ ranker })}
              options={RANKERS.map((value) => ({ value, label: t(`settings.rankingOptions.${value}`) }))}
              className="max-w-sm"
            />
          )}
        </Field>
        {rankerKey && (
          <ApiKeyField
            key={rankerKey.provider}
            status={rankerKey}
            model={rankerKey.provider === 'jev' || rankerKey.provider === 'gateway' ? null : modelFor(rankerKey.provider)}
          />
        )}
        {isApiRanker(profile.ranker) && (
          <Field label={t('settingsUi.ai.rankerModel')}>
            {({ id }) => {
              const provider = profile.ranker as ApiRankerProvider
              return (
                <Select
                  id={id}
                  value={modelFor(provider)}
                  onChange={(model) => void save({ rankerModels: { ...profile.rankerModels, [provider]: model } })}
                  options={API_RANKER_MODELS[provider].map((model) => ({ value: model.id, label: model.label }))}
                  className="max-w-sm"
                />
              )
            }}
          </Field>
        )}
        <div className="max-w-xl rounded-lg border border-border bg-background px-3 py-2.5">
          <SwitchRow
            label={t('settings.fallback')}
            description={t('settings.fallbackHint')}
            checked={profile.rankerFallbackToRules}
            onCheckedChange={(rankerFallbackToRules) => void save({ rankerFallbackToRules })}
          />
        </div>
      </Section>

      <Section title={t('matinal.keysTitle')} description={t('matinal.keysIntro')}>
        {VOICE_PROVIDERS.map((provider) => (
          <VoiceKeys key={provider} provider={provider} keys={voiceKeys[provider]} />
        ))}
      </Section>
    </div>
  )
}

const VOICE_PROVIDERS = ['azure', 'openai', 'google'] as const

const RANKERS: RankerId[] = ['rules', 'recent', 'jev', 'llm', 'anthropic', 'openai', 'google', 'mistral']

