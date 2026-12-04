import { Lightbulb } from 'lucide-react'
import type { ReactNode } from 'react'

import { CATEGORY_LABEL } from '@/components/items/category'
import type { ItemAction } from '@/db/types'
import { useI18n } from '@/i18n/i18n-provider'
import { translateList } from '@/i18n/messages'
import { cn } from '@/lib/utils'
import type { Insight, StatsView } from '@/server/stats.server'

const ACTION_ORDER: ItemAction[] = ['summary_enough', 'read_full', 'saved', 'skipped']
const ACTION_COLOR: Record<ItemAction, string> = {
  summary_enough: 'bg-primary',
  read_full: 'bg-logo-navy dark:bg-blue-300',
  saved: 'bg-[#93C5FD]',
  skipped: 'bg-border',
}
const HEAT = ['bg-muted', 'bg-[#DBEAFE]', 'bg-[#93C5FD]', 'bg-[#3B82F6]', 'bg-[#1D4ED8]']
const HOURS = Array.from({ length: 18 }, (_, index) => index + 5)

function Card({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-xl border border-border bg-card p-5', className)}>
      <h2 className="text-sm font-semibold">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Kpi({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-[-0.03em] tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </div>
  )
}

/**
 * Which bars carry their value above them: every day with a session on 7 days, on 30 days too
 * but not on phones where the bars are too narrow, and only the busiest day on 90 days.
 */
function dataLabel(day: StatsView['minutesPerDay'][number], index: number, stats: StatsView): 'all' | 'wide' | 'none' {
  if (day.minutes === null) return 'none'
  if (stats.days <= 7) return 'all'
  if (stats.days <= 30) return 'wide'
  const peak = stats.minutesPerDay.reduce(
    (best, other, otherIndex) => ((other.minutes ?? -1) > (stats.minutesPerDay[best]?.minutes ?? -1) ? otherIndex : best),
    0,
  )
  return index === peak ? 'all' : 'none'
}

function MinutesChart({ stats }: { stats: StatsView }) {
  const { t, locale } = useI18n()
  const budget = stats.kpis.chosenMinutes
  const max = Math.max(budget * 1.25, ...stats.minutesPerDay.map((day) => day.minutes ?? 0))
  const format = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' })
  return (
    <figure>
      <div className="relative mt-4 h-40" role="img" aria-label={t('statsUi.chartMinutes', { days: stats.days })}>
        <div
          aria-hidden="true"
          className="absolute inset-x-0 border-t border-dashed border-muted-foreground/50"
          style={{ bottom: `${(budget / max) * 100}%` }}
        />
        <div className="flex h-full items-end gap-[2px]">
          {stats.minutesPerDay.map((day, index) => {
            const last = index === stats.minutesPerDay.length - 1
            const height = day.minutes === null ? 3 : Math.max(3, (day.minutes / max) * 100)
            const label = dataLabel(day, index, stats)
            return (
              <span key={day.date} className="relative flex h-full flex-1 items-end">
                <span
                  title={
                    day.minutes === null
                      ? `${format.format(new Date(`${day.date}T12:00:00`))} : ${t('statsUi.noSession')}`
                      : t('statsUi.dayValue', { date: format.format(new Date(`${day.date}T12:00:00`)), minutes: day.minutes })
                  }
                  className={cn(
                    'w-full rounded-t-sm',
                    day.minutes === null ? 'bg-muted' : last ? 'bg-logo-navy dark:bg-blue-300' : 'bg-primary/80',
                  )}
                  style={{ height: `${height}%` }}
                />
                {label !== 'none' && (
                  <span
                    aria-hidden="true"
                    data-testid="minutes-label"
                    className={cn(
                      'pointer-events-none absolute inset-x-0 mb-1 text-center text-[11px] leading-none tabular-nums whitespace-nowrap',
                      last ? 'font-medium text-foreground' : 'text-muted-foreground',
                      label === 'wide' && 'max-sm:hidden',
                    )}
                    style={{ bottom: `${height}%` }}
                  >
                    {day.minutes}
                  </span>
                )}
              </span>
            )
          })}
        </div>
      </div>
      <figcaption className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
        <span aria-hidden="true" className="w-5 border-t border-dashed border-muted-foreground/60" />
        {t('statsUi.budgetLine')} · {t('statsUi.minutesShort', { n: budget })}
      </figcaption>
      <table className="sr-only">
        <tbody>
          {stats.minutesPerDay.map((day) => (
            <tr key={day.date}>
              <th scope="row">{day.date}</th>
              <td>{day.minutes === null ? t('statsUi.noSession') : t('statsUi.minutesShort', { n: day.minutes })}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

function ActionsBar({ actions }: { actions: StatsView['actions'] }) {
  const { locale, t } = useI18n()
  const labels = translateList(locale, 'stats.acts')
  const total = ACTION_ORDER.reduce((sum, action) => sum + actions[action], 0) || 1
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full" aria-hidden="true">
        {ACTION_ORDER.map((action) => (
          <span key={action} className={ACTION_COLOR[action]} style={{ width: `${(actions[action] / total) * 100}%` }} />
        ))}
      </div>
      <ul className="mt-4 grid gap-2 text-[13px] sm:grid-cols-2">
        {ACTION_ORDER.map((action, index) => (
          <li key={action} className="flex items-center gap-2">
            <span aria-hidden="true" className={cn('size-2.5 rounded-sm', ACTION_COLOR[action])} />
            <span className="flex-1">{labels[index]}</span>
            <span className="font-medium tabular-nums">{t('statsUi.percent', { n: Math.round((actions[action] / total) * 100) })}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-muted-foreground">{t('stats.actionsNote')}</p>
    </div>
  )
}

function Heatmap({ heatmap }: { heatmap: number[][] }) {
  const { t, locale } = useI18n()
  const days = translateList(locale, 'stats.days')
  const fullNames = translateList(locale, 'statsUi.weekdayNames')
  const max = Math.max(1, ...heatmap.flat())
  return (
    <div className="overflow-x-auto">
      <table aria-label={t('statsUi.heatmapLabel')} className="border-separate border-spacing-[3px] text-[11px] text-muted-foreground">
        <thead>
          <tr>
            <td />
            {HOURS.map((hour) => (
              <th key={hour} scope="col" className="w-5 text-center font-normal">
                {hour % 3 === 0 ? hour : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {heatmap.map((row, dayIndex) => (
            <tr key={dayIndex}>
              <th scope="row" className="pr-1 text-left font-normal">
                {days[dayIndex]}
              </th>
              {HOURS.map((hour) => {
                const count = row[hour] ?? 0
                const level = count === 0 ? 0 : Math.min(4, Math.ceil((count / max) * 4))
                return (
                  <td key={hour} className={cn('size-5 rounded-[4px]', HEAT[level])}>
                    <span className="sr-only">
                      {t('statsUi.heatmapCell', { day: fullNames[(dayIndex + 1) % 7] ?? '', hour, count })}
                    </span>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function insightText(insight: Insight, t: ReturnType<typeof useI18n>['t'], weekdays: string[]): { title: string; text: string } {
  switch (insight.kind) {
    case 'overflow':
      return {
        title: t('statsUi.insights.overflowTitle', { day: weekdays[insight.weekday] ?? '' }),
        text: t('statsUi.insights.overflowText', { minutes: insight.minutes }),
      }
    case 'skipped':
      return {
        title: t('statsUi.insights.skippedTitle', { source: insight.sourceName }),
        text: t('statsUi.insights.skippedText', { share: insight.share }),
      }
    case 'category':
      return {
        title: t('statsUi.insights.categoryTitle', { category: t(CATEGORY_LABEL[insight.category]) }),
        text: t('statsUi.insights.categoryText', { share: insight.share, average: insight.average }),
      }
    case 'streak':
      return {
        title: t('statsUi.insights.streakTitle'),
        text: t('statsUi.insights.streakText', { n: insight.days, best: insight.best }),
      }
  }
}

export function StatsScreen({ stats }: { stats: StatsView }) {
  const { t, locale } = useI18n()
  const weekdays = translateList(locale, 'statsUi.weekdayNames')
  const maxCategory = Math.max(1, ...stats.minutesByCategory.map((entry) => entry.minutes))
  const { kpis } = stats

  return (
    <main className="mx-auto max-w-[1280px] px-4 py-6 sm:px-8">
      <h1 className="text-2xl font-semibold tracking-[-0.025em]">{t('stats.title')}</h1>
      <p className="mt-1 text-muted-foreground">{t('stats.subtitle')}</p>

      {kpis.sessionsCompleted === 0 && <p className="mt-6 rounded-xl border border-border bg-card p-5 text-muted-foreground">{t('statsUi.empty')}</p>}

      <div className="mt-6 grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
        <Kpi
          label={t('stats.kSessions')}
          value={t('statsUi.sessionsValue', { done: kpis.sessionsCompleted, days: stats.days })}
          note={t('statsUi.streakValue', { n: kpis.streak })}
        />
        <Kpi
          label={t('stats.kAvg')}
          value={kpis.averageMinutes === null ? t('statsUi.none') : t('statsUi.avgValue', { n: kpis.averageMinutes })}
          note={t('statsUi.avgNote', { minutes: kpis.chosenMinutes })}
        />
        <Kpi
          label={t('stats.kItems')}
          value={kpis.itemsPerSession === null ? t('statsUi.none') : new Intl.NumberFormat(locale).format(kpis.itemsPerSession)}
          note={t('stats.kItemsNote')}
        />
        <Kpi
          label={t('stats.kJev')}
          value={kpis.jevTop3Share === null ? t('statsUi.none') : t('statsUi.jevValue', { n: kpis.jevTop3Share })}
          note={kpis.jevTop3Share === null ? t('statsUi.jevNone') : t('stats.kJevNote')}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card title={t('stats.minutesPerDay')}>
          <MinutesChart stats={stats} />
        </Card>
        <Card title={t('stats.whatYouDo')}>
          <ActionsBar actions={stats.actions} />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title={t('stats.when')}>
          <Heatmap heatmap={stats.heatmap} />
        </Card>
        <Card title={t('stats.byCat')}>
          <ul className="space-y-2.5">
            {stats.minutesByCategory.map((entry) => (
              <li key={entry.category} className="grid grid-cols-[8.5rem_1fr_4rem] items-center gap-3 text-[13px]">
                <span className="truncate">{t(CATEGORY_LABEL[entry.category])}</span>
                <span className="h-2 rounded-full bg-muted">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${(entry.minutes / maxCategory) * 100}%` }} />
                </span>
                <span className="text-right text-muted-foreground tabular-nums">{t('statsUi.minutesShort', { n: entry.minutes })}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card title={t('stats.bySource')}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-[13px]">
              <thead>
                <tr className="border-b border-border text-left text-[11px] tracking-wide text-muted-foreground uppercase">
                  <th scope="col" className="py-2 font-medium">{t('settingsUi.sources.name')}</th>
                  <th scope="col" className="py-2 text-right font-medium">{t('stats.received')}</th>
                  <th scope="col" className="py-2 text-right font-medium">{t('stats.handled')}</th>
                  <th scope="col" className="py-2 text-right font-medium">{t('stats.fullRead')}</th>
                  <th scope="col" className="py-2 text-right font-medium">{t('stats.avgScore')}</th>
                </tr>
              </thead>
              <tbody>
                {stats.sources.map((source) => (
                  <tr key={source.name} className="border-b border-border/60 last:border-0">
                    <th scope="row" className="py-2 text-left font-medium">{source.name}</th>
                    <td className="py-2 text-right tabular-nums">{source.received}</td>
                    <td className="py-2 text-right tabular-nums">{source.handled}</td>
                    <td className="py-2 text-right tabular-nums">{t('statsUi.percent', { n: source.fullReadShare })}</td>
                    <td className="py-2 text-right tabular-nums">{source.averageScore ?? t('statsUi.none')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title={t('stats.insights')}>
          {stats.insights.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">{t('statsUi.noInsights')}</p>
          ) : (
            <ul className="space-y-3">
              {stats.insights.map((insight) => {
                const { title, text } = insightText(insight, t, weekdays)
                return (
                  <li key={insight.kind} className="flex gap-3 rounded-lg border border-brand-border bg-brand-soft/60 p-3">
                    <Lightbulb className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                    <div>
                      <p className="text-[13px] font-semibold">{title}</p>
                      <p className="mt-0.5 text-[13px] text-muted-foreground">{text}</p>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>
    </main>
  )
}
