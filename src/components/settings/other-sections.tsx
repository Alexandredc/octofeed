import { useRouter } from '@tanstack/react-router'
import { Download } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { ProfileRow } from '@/db/schema'
import { Select } from '@/components/ui/select'
import { useI18n } from '@/i18n/i18n-provider'
import { downloadText } from '@/lib/download'
import { exportJson, exportOpml } from '@/server/settings.functions'
import { Field, Section } from './fields'
import { DaysPicker } from './general-section'
import type { ProfileUpdate } from './use-profile'

export function BriefSection({ profile, save }: { profile: ProfileRow; save: (patch: ProfileUpdate) => Promise<void> }) {
  const { t } = useI18n()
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

export function AboutSection() {
  const { t } = useI18n()
  return (
    <Section title={t('settings.sections.about')} description={t('settingsUi.about.description')}>
      <dl className="grid grid-cols-[8rem_1fr] gap-y-2 text-[13px]">
        <dt className="text-muted-foreground">{t('settingsUi.about.version')}</dt>
        <dd className="font-mono">0.1.0</dd>
        <dt className="text-muted-foreground">{t('settingsUi.about.license')}</dt>
        <dd>{t('settingsUi.about.licenseValue')}</dd>
      </dl>
    </Section>
  )
}
