import { useNavigate } from '@tanstack/react-router'
import { Check, Cpu, HardDrive, Timer, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { LogoMark } from '@/components/brand/logo-mark'
import { ModelSelect, ProviderPicker, PROVIDERS, TestConnection, GatewayKey } from '@/components/settings/ai-section'
import { Field} from '@/components/settings/fields'
import { DaysPicker } from '@/components/settings/general-section'
import { XHomeButton } from '@/components/settings/x-home-button'
import { X_HOME_URL } from '@/server/ingest/x-source'
import { useProfile } from '@/components/settings/use-profile'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { ProfileRow, SourceRow } from '@/db/schema'
import type { AiProvider, Topic } from '@/db/types'
import { RadioCards } from '@/components/ui/radio-cards'
import { Select } from '@/components/ui/select'
import { Toggle } from '@/components/ui/toggle'
import { useI18n } from '@/i18n/i18n-provider'
import { translateList } from '@/i18n/messages'
import { setUiPreferences } from '@/i18n/preferences.functions'
import { cn } from '@/lib/utils'
import { completeOnboarding } from '@/server/onboarding.functions'
import { createSource, detectSource, importOpml } from '@/server/settings.functions'

const STEPS = ['welcome', 'model', 'sources', 'interests', 'routine'] as const

export const SUGGESTED_FEEDS = [
  { name: 'Simon Willison', url: 'https://simonwillison.net/atom/everything/' },
  { name: 'Hacker News · Best', url: 'https://hnrss.org/best' },
  { name: 'Postgres Weekly', url: 'https://postgresweekly.com/rss/' },
  { name: 'Google Cloud Blog', url: 'https://cloudblog.withgoogle.com/rss/' },
  { name: 'The Pragmatic Engineer', url: 'https://newsletter.pragmaticengineer.com/feed' },
  { name: 'Lobsters', url: 'https://lobste.rs/rss' },
]

type TopicState = 'ignored' | Topic['level']

/** ignored → followed → priority → ignored. */
export function nextTopicState(state: TopicState): TopicState {
  return state === 'ignored' ? 'followed' : state === 'followed' ? 'priority' : 'ignored'
}

export function OnboardingScreen({
  initial,
}: {
  initial: { profile: ProfileRow; sources: SourceRow[]; detected: Record<AiProvider, boolean> }
}) {
  const { t, locale } = useI18n()
  const navigate = useNavigate()
  const { profile, save } = useProfile(initial.profile)
  const [step, setStep] = useState(0)
  const [added, setAdded] = useState<{ name: string; url: string }[]>(initial.sources.map((s) => ({ name: s.name, url: s.url })))
  const [finishing, setFinishing] = useState(false)
  const current = STEPS[step] ?? 'welcome'
  const isLast = step === STEPS.length - 1

  async function finish() {
    setFinishing(true)
    await completeOnboarding()
    await navigate({ to: '/session' })
  }

  const stepContent: Record<(typeof STEPS)[number], ReactNode> = {
    welcome: <WelcomeStep profile={profile} save={save} />,
    model: <ModelStep profile={profile} save={save} detected={initial.detected} />,
    sources: <SourcesStep profile={profile} save={save} added={added} onAdded={(source) => setAdded((list) => [...list, source])} />,
    interests: <InterestsStep profile={profile} save={save} />,
    routine: <RoutineStep profile={profile} save={save} />,
  }

  const provider = PROVIDERS.find((entry) => entry.id === profile.ai.provider)

  return (
    <div className="min-h-dvh bg-surface">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex max-w-[1100px] items-center gap-2.5 px-4 py-3 sm:px-8">
          <span className="flex size-8 items-center justify-center rounded-lg bg-logo-navy">
            <LogoMark size={22} />
          </span>
          <span className="text-[15px] font-semibold">{t('app.name')}</span>
          <span className="ml-2 hidden text-[13px] text-muted-foreground sm:inline">{t('onboarding.tagline')}</span>
        </div>
      </header>

      <main className="mx-auto max-w-[1100px] px-4 py-6 sm:px-8 sm:py-10">
        <ol aria-label={t('onboarding.stepper')} className="flex gap-2">
          {STEPS.map((id, index) => (
            <li key={id} className="flex-1">
              <span
                aria-current={index === step ? 'step' : undefined}
                className={cn('block h-1.5 rounded-full', index < step ? 'bg-[#93C5FD]' : index === step ? 'bg-primary' : 'bg-border')}
              />
              <span className={cn('mt-2 hidden text-xs sm:block', index === step ? 'font-semibold' : 'text-muted-foreground')}>
                {t(`onboarding.steps.${id}`)}
              </span>
              <span className="sr-only">{t('onboarding.step', { n: index + 1, total: STEPS.length, name: t(`onboarding.steps.${id}`) })}</span>
            </li>
          ))}
        </ol>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_280px]">
          <div className="rounded-2xl border border-border bg-card p-5 sm:p-8">
            {stepContent[current]}

            <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-border pt-5">
              {step > 0 && (
                <Button variant="ghost" onClick={() => setStep(step - 1)}>
                  {t('onboarding.back')}
                </Button>
              )}
              <span className="flex-1" />
              {!isLast && (
                <Button variant="outline" onClick={() => setStep(step + 1)}>
                  {t('onboarding.later')}
                </Button>
              )}
              <Button
                className="h-10 px-5"
                disabled={finishing}
                onClick={() => (isLast ? void finish() : setStep(step + 1))}
              >
                {isLast ? (finishing ? t('onboarding.finishing') : t('onboarding.finish')) : t('onboarding.continue')}
              </Button>
            </div>
          </div>

          <aside aria-label={t('onboarding.summary')} className="hidden h-fit rounded-2xl border border-border bg-card p-5 text-[13px] lg:block">
            <h2 className="font-semibold">{t('onboarding.summary')}</h2>
            <dl className="mt-4 space-y-3">
              <SummaryRow label={t('onboarding.summaryModel')} value={`${provider?.name ?? ''} · ${profile.ai.fastModel}`} />
              <SummaryRow label={t('onboarding.summarySources')} value={String(added.length)} />
              <SummaryRow label={t('onboarding.summaryTopics')} value={String(profile.topics.length)} />
              <SummaryRow label={t('onboarding.summarySession')} value={t('app.minutesShort', { n: profile.defaultMinutes })} />
            </dl>
            <p className="mt-4 text-xs text-muted-foreground">{locale === 'fr' ? 'Français' : 'English'}</p>
          </aside>
        </div>
      </main>
    </div>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="truncate font-medium">{value}</dd>
    </div>
  )
}

type StepProps = { profile: ProfileRow; save: ReturnType<typeof useProfile>['save'] }

function StepTitle({ title, text }: { title: string; text?: string }) {
  return (
    <>
      <h1 className="text-2xl leading-tight font-semibold tracking-[-0.025em] sm:text-[28px]">{title}</h1>
      {text && <p className="mt-2 max-w-2xl text-muted-foreground">{text}</p>}
    </>
  )
}

function WelcomeStep({ profile, save }: StepProps) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const perks = [
    { Icon: HardDrive, title: t('onboarding.perkLocal'), text: t('onboarding.perkLocalText') },
    { Icon: Cpu, title: t('onboarding.perkModel'), text: t('onboarding.perkModelText') },
    { Icon: Timer, title: t('onboarding.perkFast'), text: t('onboarding.perkFastText') },
  ]
  return (
    <div>
      <span className="flex size-16 items-center justify-center rounded-2xl bg-logo-navy">
        <LogoMark size={44} />
      </span>
      <div className="mt-6">
        <StepTitle title={t('onboarding.welcomeTitle')} text={t('onboarding.welcomeText')} />
      </div>
      <ul className="mt-6 grid gap-3 sm:grid-cols-3">
        {perks.map(({ Icon, title, text }) => (
          <li key={title} className="rounded-xl border border-border p-4">
            <Icon className="size-5 text-primary" aria-hidden="true" />
            <p className="mt-2 font-semibold">{title}</p>
            <p className="mt-1 text-[13px] text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>
      <Field label={t('onboarding.language')} className="mt-6 max-w-xs">
        {({ id }) => (
          <Select
            id={id}
            value={profile.uiLocale}
            onChange={async (uiLocale) => {
              await save({ uiLocale })
              await setUiPreferences({ data: { locale: uiLocale } })
              await navigate({ to: '/onboarding', replace: true, reloadDocument: true })
            }}
            options={[
              { value: 'fr', label: 'Français' },
              { value: 'en', label: 'English' },
            ]}
          />
        )}
      </Field>
    </div>
  )
}

function ModelStep({ profile, save, detected }: StepProps & { detected: Record<AiProvider, boolean> }) {
  const { t } = useI18n()
  return (
    <div className="space-y-6">
      <StepTitle title={t('onboarding.modelTitle')} text={t('onboarding.modelText')} />
      <ProviderPicker
        value={profile.ai.provider}
        detected={detected}
        onChange={(provider) => {
          const defaults = PROVIDERS.find((entry) => entry.id === provider)?.defaults ?? { fast: '', brief: '' }
          void save({ ai: { provider, fastModel: defaults.fast, briefModel: defaults.brief } })
        }}
      />
      {profile.ai.provider === 'gateway' && <GatewayKey />}
      <Field label={t('settingsUi.ai.fastModel')} hint={t('settingsUi.ai.fastHint')} className="max-w-sm">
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
      <TestConnection provider={profile.ai.provider} model={profile.ai.fastModel} />
    </div>
  )
}

function SourcesStep({
  profile,
  save,
  added,
  onAdded,
}: StepProps & { added: { name: string; url: string }[]; onAdded: (source: { name: string; url: string }) => void }) {
  const { t } = useI18n()
  const [url, setUrl] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const addedUrls = new Set(added.map((source) => source.url))

  async function addFromUrl() {
    setBusy(true)
    setError(null)
    try {
      const found = await detectSource({ data: { url } })
      await createSource({ data: found })
      onAdded({ name: found.name, url: found.url })
      setUrl('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  async function addSuggestion(feed: { name: string; url: string }) {
    await createSource({ data: { type: 'rss', ...feed } })
    onAdded(feed)
  }

  return (
    <div className="space-y-6">
      <StepTitle title={t('onboarding.sourcesTitle')} text={t('onboarding.sourcesText')} />
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void addFromUrl()
        }}
      >
        <Field label={t('settingsUi.sources.urlLabel')} className="min-w-[240px] flex-1">
          {({ id }) => (
            <Input id={id} value={url} onChange={(event) => setUrl(event.target.value)} placeholder={t('settingsUi.sources.urlPh')} className="h-9" />
          )}
        </Field>
        <Button type="submit" className="h-9" disabled={busy || !url.trim()}>
          {busy ? t('settingsUi.sources.detecting') : t('settingsUi.sources.add')}
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept=".opml,.xml,text/xml"
          className="hidden"
          onChange={async (event) => {
            const file = event.target.files?.[0]
            if (!file) return
            await importOpml({ data: { opml: await file.text() } })
            onAdded({ name: file.name, url: `opml:${file.name}` })
            event.target.value = ''
          }}
        />
        <Button type="button" variant="outline" className="h-9" onClick={() => fileInput.current?.click()}>
          <Upload aria-hidden="true" />
          {t('settings.importOpml')}
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-[13px] text-[#B91C1C] dark:text-red-400">
          {error}
        </p>
      )}

      <div>
        <p className="text-[13px] font-medium">{t('onboarding.suggestions')}</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {SUGGESTED_FEEDS.map((feed) => {
            const on = addedUrls.has(feed.url)
            return (
              <li key={feed.url}>
                <Toggle
                  pressed={on}
                  disabled={on}
                  onPressedChange={() => void addSuggestion(feed)}
                  className="h-9 rounded-full px-3 text-[13px] data-disabled:opacity-100"
                >
                  {on && <Check className="size-3.5" aria-hidden="true" />}
                  {feed.name}
                </Toggle>
              </li>
            )
          })}
        </ul>
      </div>

      {added.length > 0 && (
        <div>
          <p className="text-[13px] font-medium">{t('onboarding.addedSources')}</p>
          <ul className="mt-2 space-y-1 text-[13px] text-muted-foreground">
            {added.map((source) => (
              <li key={source.url} className="truncate">
                {source.name}
              </li>
            ))}
          </ul>
        </div>
      )}

      <Field label={t('onboarding.xFeed')} hint={profile.x.mode === 'none' ? t('onboarding.xLaterText') : t('settingsUi.sources.rsshubHint')} className="max-w-sm">
        {({ id, describedBy }) => (
          <Select
            id={id}
            describedBy={describedBy}
            value={profile.x.mode === 'api' ? 'none' : profile.x.mode}
            onChange={(mode) => void save({ x: { ...profile.x, mode } })}
            options={[
              { value: 'rsshub', label: t('settingsUi.sources.xModes.rsshub') },
              { value: 'none', label: t('onboarding.xLater') },
            ]}
          />
        )}
      </Field>
      {profile.x.mode === 'rsshub' && (
        <XHomeButton
          alreadyAdded={addedUrls.has(X_HOME_URL)}
          onAdded={() => onAdded({ name: t('settingsUi.sources.homeName'), url: X_HOME_URL })}
        />
      )}
    </div>
  )
}

function InterestsStep({ profile, save }: StepProps) {
  const { t, locale } = useI18n()
  const suggestions = translateList(locale, 'onboarding.topicsDefault')
  const labels = [...new Set([...suggestions, ...profile.topics.map((topic) => topic.label)])]
  const stateOf = (label: string): TopicState => profile.topics.find((topic) => topic.label === label)?.level ?? 'ignored'

  function cycle(label: string) {
    const next = nextTopicState(stateOf(label))
    const others = profile.topics.filter((topic) => topic.label !== label)
    void save({ topics: next === 'ignored' ? others : [...others, { label, level: next }] })
  }

  const SYMBOL: Record<TopicState, string> = { ignored: '○', followed: '●', priority: '★' }

  return (
    <div className="space-y-6">
      <StepTitle title={t('onboarding.interestsTitle')} text={t('onboarding.interestsText')} />
      <p className="flex gap-4 text-xs text-muted-foreground" aria-hidden="true">
        <span>○ {t('onboarding.ignored')}</span>
        <span>● {t('onboarding.followed')}</span>
        <span>★ {t('onboarding.priority')}</span>
      </p>
      <ul className="flex flex-wrap gap-2">
        {labels.map((label) => {
          const state = stateOf(label)
          return (
            <li key={label}>
              <button
                type="button"
                onClick={() => cycle(label)}
                aria-label={`${label} : ${t(`onboarding.${state}`)}`}
                className={cn(
                  'flex h-9 items-center gap-1.5 rounded-full border px-3 text-[13px]',
                  state === 'ignored' && 'border-border text-muted-foreground hover:bg-muted',
                  state === 'followed' && 'border-brand-border bg-brand-soft text-brand-soft-foreground',
                  state === 'priority' && 'border-primary bg-primary font-semibold text-primary-foreground',
                )}
              >
                <span aria-hidden="true">{SYMBOL[state]}</span>
                {label}
              </button>
            </li>
          )
        })}
      </ul>
      <Field label={t('onboarding.contextLabel')} hint={t('onboarding.contextHint')}>
        {({ id, describedBy }) => (
          <Textarea
            id={id}
            aria-describedby={describedBy}
            rows={3}
            defaultValue={profile.context}
            onBlur={(event) => event.target.value !== profile.context && void save({ context: event.target.value })}
          />
        )}
      </Field>
    </div>
  )
}

function RoutineStep({ profile, save }: StepProps) {
  const { t } = useI18n()
  const lengths = [
    { minutes: 15, text: t('onboarding.length15') },
    { minutes: 30, text: t('onboarding.length30') },
    { minutes: 60, text: t('onboarding.length60') },
  ] as const
  return (
    <div className="space-y-6">
      <StepTitle title={t('onboarding.routineTitle')} text={t('onboarding.routineText')} />
      <RadioCards
        aria-label={t('settingsUi.general.defaultLength')}
        value={String(profile.defaultMinutes) as '15' | '30' | '60'}
        onValueChange={(next) => void save({ defaultMinutes: Number(next) as 15 | 30 | 60 })}
        className="sm:grid-cols-3"
        options={lengths.map(({ minutes, text }) => ({
          value: String(minutes) as '15' | '30' | '60',
          content: (
            <>
              <span className="block text-xl font-semibold">{t('app.minutesShort', { n: minutes })}</span>
              <span className="mt-1 block text-[13px] text-muted-foreground">{text}</span>
            </>
          ),
        }))}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t('settingsUi.general.briefTime')} hint={t('settingsUi.general.briefTimeHint')}>
          {({ id, describedBy }) => (
            <Input
              id={id}
              type="time"
              aria-describedby={describedBy}
              value={profile.briefTime}
              onChange={(event) => event.target.value && void save({ briefTime: event.target.value })}
              className="h-9 w-36"
            />
          )}
        </Field>
        <Field label={t('settingsUi.general.days')}>
          {() => <DaysPicker label={t('settingsUi.general.days')} value={profile.days} onChange={(days) => void save({ days })} />}
        </Field>
      </div>
    </div>
  )
}
