import { useRouter } from '@tanstack/react-router'
import { Download } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { ProfileRow } from '@/db/schema'
import { Select } from '@/components/ui/select'
import { useI18n } from '@/i18n/i18n-provider'
import { downloadText } from '@/lib/download'
import { exportJson, exportOpml } from '@/server/settings.functions'
import type { MatinalVoice, VoiceKeyProvider } from '@/db/types'
import type { VoiceKey } from '@/server/secrets/api-keys.server'
import { Field, Section, SwitchRow } from './fields'
import { DaysPicker } from './general-section'
import { MatinalCastSettings } from './matinal-cast'
import type { ProfileUpdate } from './use-profile'

const MATINAL_VOICES: MatinalVoice[] = ['system', 'azure', 'openai', 'google']

export function BriefSection({
  profile,
  save,
  voiceKeys,
}: {
  profile: ProfileRow
  save: (patch: ProfileUpdate) => Promise<void>
  /** The keys of each speech API: a main key or a backup is enough to speak. */
  voiceKeys: Record<VoiceKeyProvider, VoiceKey[]>
}) {
  const { t } = useI18n()
  const voice = profile.matinal.voice
  const hasKey = (provider: MatinalVoice) => provider !== 'system' && voiceKeys[provider].length > 0
  const missingKey = voice !== 'system' && !hasKey(voice)
  // Only voices that can actually speak: the Mac's, and the services with a key. The current one stays listed.
  const voices = MATINAL_VOICES.filter((value) => value === 'system' || hasKey(value) || value === voice)
  return (
    <Section title={t('settings.sections.brief')} description={t('settingsUi.brief.intro')}>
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
      <div className="grid gap-4 border-t border-border pt-5">
        <div>
          <h3 className="text-sm font-semibold">{t('matinal.settingsTitle')}</h3>
          <p className="mt-1 text-[13px] text-muted-foreground">{t('matinal.settingsIntro')}</p>
        </div>
        <SwitchRow
          label={t('matinal.auto')}
          description={t('matinal.autoHint')}
          checked={profile.matinal.auto}
          onCheckedChange={(auto) => void save({ matinal: { ...profile.matinal, auto } })}
        />
        <Field
          label={t('matinal.voice')}
          hint={
            missingKey
              ? t('matinal.voiceNeedsKey')
              : voices.length === 1
                ? `${t('matinal.voiceHints.system')} ${t('matinal.moreVoices')}`
                : t(`matinal.voiceHints.${voice}`)
          }
        >
          {({ id, describedBy }) => (
            <Select<MatinalVoice>
              id={id}
              describedBy={describedBy}
              value={voice}
              onChange={(next) => void save({ matinal: { ...profile.matinal, voice: next } })}
              options={voices.map((value) => ({ value, label: t(`matinal.voices.${value}`) }))}
              className="max-w-72"
            />
          )}
        </Field>
        {voice !== 'system' && !missingKey && (
          <MatinalCastSettings
            provider={voice}
            cast={profile.matinal.cast?.[voice]}
            onChange={(cast) => void save({ matinal: { ...profile.matinal, cast: { ...profile.matinal.cast, [voice]: cast } } })}
          />
        )}
      </div>
    </Section>
  )
}

const RETENTION = [30, 90, 180, 365] as const

export function DataSection({
  profile,
  save,
  databaseUrl,
}: {
  profile: ProfileRow
  save: (patch: ProfileUpdate) => Promise<void>
  databaseUrl: string
}) {
  const { t } = useI18n()
  const router = useRouter()
  return (
    <Section title={t('settings.sections.data')}>
      <div>
        <p className="text-[13px] font-medium">{t('settingsUi.data.database')}</p>
        <p className="mt-1 font-mono text-xs text-muted-foreground">{databaseUrl}</p>
      </div>
      <Field label={t('settingsUi.data.retention')} hint={t('settingsUi.data.retentionHint')}>
        {({ id, describedBy }) => (
          <Select
            id={id}
            describedBy={describedBy}
            value={String(profile.retentionDays)}
            onChange={async (value) => {
              await save({ retentionDays: Number(value) })
              await router.invalidate()
            }}
            options={RETENTION.map((days) => ({ value: String(days), label: t('settingsUi.data.retentionDays', { n: days }) }))}
            className="max-w-48"
          />
        )}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={async () => downloadText('octofeed-export.json', await exportJson(), 'application/json')}>
          <Download aria-hidden="true" />
          {t('settingsUi.data.exportJson')}
        </Button>
        <Button variant="outline" onClick={async () => downloadText('octofeed-sources.opml', await exportOpml(), 'text/x-opml')}>
          <Download aria-hidden="true" />
          {t('settingsUi.data.exportOpml')}
        </Button>
      </div>
    </Section>
  )
}

const REPOSITORY_URL = 'https://github.com/Alexandredc/octofeed'

export function AboutSection() {
  const { t } = useI18n()
  return (
    <Section title={t('settings.sections.about')} description={t('settingsUi.about.description')}>
      <dl className="grid grid-cols-[8rem_1fr] gap-y-2 text-[13px]">
        <dt className="text-muted-foreground">{t('settingsUi.about.version')}</dt>
        <dd className="font-mono">0.1.0</dd>
        <dt className="text-muted-foreground">{t('settingsUi.about.license')}</dt>
        <dd>
          <a href={`${REPOSITORY_URL}/blob/main/LICENSE`} target="_blank" rel="noreferrer noopener" className="font-medium text-primary hover:underline">
            {t('settingsUi.about.licenseValue')}
          </a>
        </dd>
        <dt className="text-muted-foreground">{t('settingsUi.about.source')}</dt>
        <dd className="min-w-0">
          <a href={REPOSITORY_URL} target="_blank" rel="noreferrer noopener" className="break-all font-medium text-primary hover:underline">
            github.com/Alexandredc/octofeed
          </a>
        </dd>
      </dl>
    </Section>
  )
}
