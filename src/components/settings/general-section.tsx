import { useRouter } from '@tanstack/react-router'

import { SegmentedControl } from '@/components/ui/segmented-control'
import { Input } from '@/components/ui/input'
import type { ProfileRow } from '@/db/schema'
import type { Weekday } from '@/db/types'
import { Select } from '@/components/ui/select'
import { Toggle } from '@/components/ui/toggle'
import { useI18n } from '@/i18n/i18n-provider'
import { setUiPreferences } from '@/i18n/preferences.functions'
import type { Theme } from '@/i18n/preferences.functions'
import { Field, Section } from './fields'
import type { ProfileUpdate } from './use-profile'

export const WEEKDAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

export function DaysPicker({ value, onChange, label }: { value: Weekday[]; onChange: (days: Weekday[]) => void; label: string }) {
  const { t } = useI18n()
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {WEEKDAYS.map((day) => {
        const on = value.includes(day)
        return (
          <Toggle
            key={day}
            pressed={on}
            onPressedChange={() => onChange(on ? value.filter((d) => d !== day) : WEEKDAYS.filter((d) => d === day || value.includes(d)))}
            className="h-9 min-w-11 px-2 text-[13px]"
          >
            {t(`settingsUi.weekdays.${day}`)}
          </Toggle>
        )
      })}
    </div>
  )
}

export function GeneralSection({
  profile,
  save,
  theme,
}: {
  profile: ProfileRow
  save: (patch: ProfileUpdate) => Promise<void>
  theme: Theme
}) {
  const { t } = useI18n()
  const router = useRouter()

  async function changeTheme(next: Theme) {
    await setUiPreferences({ data: { theme: next } })
    const root = document.documentElement
    root.dataset.theme = next
    root.classList.toggle('dark', next === 'dark' || (next === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches))
    await router.invalidate()
  }

  async function changeLocale(next: 'fr' | 'en') {
    await save({ uiLocale: next })
    await router.invalidate()
  }

  return (
    <Section title={t('settings.sections.general')}>
      <Field label={t('settingsUi.general.defaultLength')}>
        {() => (
          <SegmentedControl
            aria-label={t('settingsUi.general.defaultLength')}
            value={profile.defaultMinutes}
            onValueChange={(minutes) => void save({ defaultMinutes: minutes })}
            options={[15, 30, 60].map((n) => ({ value: n as 15 | 30 | 60, label: t('app.minutesShort', { n }) }))}
          />
        )}
      </Field>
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
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t('settings.uiLanguage')}>
          {({ id }) => (
            <Select
              id={id}
              value={profile.uiLocale}
              onChange={(value) => void changeLocale(value)}
              options={[
                { value: 'fr', label: 'Français' },
                { value: 'en', label: 'English' },
              ]}
            />
          )}
        </Field>
        <Field label={t('settings.summaryLanguage')}>
          {({ id }) => (
            <Select
              id={id}
              value={profile.summaryLocale}
              onChange={(value) => void save({ summaryLocale: value })}
              options={(['same', 'fr', 'en', 'original'] as const).map((value) => ({
                value,
                label: t(`settingsUi.general.summaryOptions.${value}`),
              }))}
            />
          )}
        </Field>
      </div>
      <Field label={t('settingsUi.general.theme')}>
        {() => (
          <SegmentedControl
            aria-label={t('settingsUi.general.theme')}
            value={theme}
            onValueChange={(next) => void changeTheme(next)}
            options={(['system', 'light', 'dark'] as const).map((value) => ({ value, label: t(`settingsUi.general.themes.${value}`) }))}
          />
        )}
      </Field>
    </Section>
  )
}
