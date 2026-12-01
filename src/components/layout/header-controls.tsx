import { SegmentedControl } from '@/components/ui/segmented-control'
import { useI18n } from '@/i18n/i18n-provider'
import { SESSION_MINUTES, STATS_DAYS } from '@/lib/search-params'
import type { SessionMinutes, StatsDays } from '@/lib/search-params'

export function SessionLengthControl({
  value,
  onValueChange,
}: {
  value: SessionMinutes
  onValueChange: (value: SessionMinutes) => void
}) {
  const { t } = useI18n()
  return (
    <SegmentedControl
      aria-label={t('app.sessionLength')}
      value={value}
      onValueChange={onValueChange}
      options={SESSION_MINUTES.map((n) => ({
        value: n,
        label: t('app.minutesShort', { n }),
      }))}
    />
  )
}

export function StatsPeriodControl({
  value,
  onValueChange,
}: {
  value: StatsDays
  onValueChange: (value: StatsDays) => void
}) {
  const { t } = useI18n()
  return (
    <SegmentedControl
      aria-label={t('app.statsPeriod')}
      value={value}
      onValueChange={onValueChange}
      options={STATS_DAYS.map((n) => ({
        value: n,
        label: t('app.daysShort', { n }),
      }))}
    />
  )
}
