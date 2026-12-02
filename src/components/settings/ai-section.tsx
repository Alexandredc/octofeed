import { useRouter } from '@tanstack/react-router'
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
import { listAiModels, testAiConnection } from '@/server/settings.functions'
import { Field, Section, SwitchRow } from './fields'
import type { ProfileUpdate } from './use-profile'

export const PROVIDERS: { id: AiProvider; name: string; defaults: { fast: string; brief: string } }[] = [
  { id: 'claude-code', name: 'Claude Code', defaults: { fast: 'haiku', brief: 'sonnet' } },
  { id: 'codex', name: 'Codex CLI', defaults: { fast: 'gpt-6-astra', brief: 'gpt-6-astra' } },
]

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
      className="sm:grid-cols-2"
      options={PROVIDERS.map((provider) => ({
        value: provider.id,
        content: (
          <>
            <span className="block font-semibold">{provider.name}</span>
            <span className={cn('mt-1 flex items-center gap-1.5 text-xs', detected[provider.id] ? 'text-status-ok' : 'text-muted-foreground')}>
              <span aria-hidden="true" className={cn('size-[7px] rounded-full', detected[provider.id] ? 'bg-status-ok' : 'bg-status-off')} />
              {detected[provider.id] ? t('settingsUi.ai.detected') : t('settingsUi.ai.notDetected')}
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
  apiKeys: initialKeys,
  voiceKeys: initialVoiceKeys,
}: {
  profile: ProfileRow
  save: (patch: ProfileUpdate) => Promise<void>
  detected: Record<AiProvider, boolean>
  apiKeys: ApiKeyStatus[]
  voiceKeys: Record<VoiceKeyProvider, VoiceKey[]>
}) {
  const { t } = useI18n()
  const router = useRouter()
  const [apiKeys, setKeyStatuses] = useState(initialKeys)
  const [voiceKeys, setVoiceKeys] = useState(initialVoiceKeys)
  // Other sections, like the matinal voice in Brief, read the keys from the loader.
  function setApiKeys(next: ApiKeyStatus[]) {
    setKeyStatuses(next)
    void router.invalidate()
  }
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
            onChange={setApiKeys}
            model={rankerKey.provider === 'jev' ? null : modelFor(rankerKey.provider)}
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
          <VoiceKeys
            key={provider}
            provider={provider}
            keys={voiceKeys[provider]}
            onChange={({ statuses, ...lists }) => {
              setVoiceKeys(lists)
              setApiKeys(statuses)
            }}
          />
        ))}
      </Section>
    </div>
  )
}

const VOICE_PROVIDERS = ['openai', 'google'] as const

const RANKERS: RankerId[] = ['rules', 'recent', 'jev', 'llm', 'anthropic', 'openai', 'google', 'mistral']

