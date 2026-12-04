import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'

import { SegmentedControl } from '@/components/ui/segmented-control'
import { useI18n } from '@/i18n/i18n-provider'
import { cn } from '@/lib/utils'
import type { StatsView } from '@/server/stats.server'
import { bucketMinutes, granularitiesFor, parseDay, tickIndexes, yScale } from './minutes-chart-data'
import type { Granularity, MinutesBucket } from './minutes-chart-data'

const MIN_LABEL_SLOT = 18
const MIN_TICK_SPACING = 64

function usePlotWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}

export function MinutesChart({ stats }: { stats: StatsView }) {
  const { t, locale } = useI18n()
  const options = granularitiesFor(stats.days)
  const [picked, setPicked] = useState<Granularity>('day')
  const granularity = options.includes(picked) ? picked : 'day'
  const buckets = bucketMinutes(stats.minutesPerDay, granularity)
  const budget = stats.kpis.chosenMinutes
  const scale = yScale(Math.max(budget, ...buckets.map((bucket) => bucket.value ?? 0)))
  const [active, setActive] = useState<number | null>(null)
  const { ref: plotRef, width } = usePlotWidth()

  const dayFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' })
  const longDayFormat = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' })
  const spansYears = stats.minutesPerDay[0]?.date.slice(0, 4) !== stats.minutesPerDay.at(-1)?.date.slice(0, 4)
  const monthFormat = new Intl.DateTimeFormat(locale, { month: 'short', ...(spansYears ? { year: '2-digit' } : {}) })
  const longMonthFormat = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })

  const tick = (bucket: MinutesBucket) => (granularity === 'month' ? monthFormat : dayFormat).format(parseDay(bucket.start))
  const heading = (bucket: MinutesBucket) => {
    if (granularity === 'day') return longDayFormat.format(parseDay(bucket.start))
    if (granularity === 'month') return longMonthFormat.format(parseDay(bucket.start))
    return dayFormat.formatRange(parseDay(bucket.start), parseDay(bucket.end))
  }
  const valueText = (bucket: MinutesBucket) => {
    if (bucket.value === null) return t('statsUi.chart.none')
    return granularity === 'day'
      ? t('statsUi.minutesShort', { n: bucket.value })
      : t('statsUi.chart.average', { n: bucket.value })
  }

  const slot = width > 0 ? width / buckets.length : 0
  const labelsFitAll = width > 0 ? slot >= MIN_LABEL_SLOT : buckets.length <= 14
  const peak = buckets.reduce((best, bucket, index) => ((bucket.value ?? -1) > (buckets[best]?.value ?? -1) ? index : best), 0)
  const last = buckets.length - 1
  const ticks = new Set(tickIndexes(buckets.length, width > 0 ? Math.floor(width / MIN_TICK_SPACING) : 7))
  const activeBucket = active === null ? undefined : buckets[active]
  const heightOf = (bucket: MinutesBucket) => (bucket.value === null ? 0 : (bucket.value / scale.max) * 100)

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = {
      ArrowLeft: (active ?? last + 1) - 1,
      ArrowRight: (active ?? -1) + 1,
      Home: 0,
      End: last,
    }
    const next = moves[event.key]
    if (next === undefined) return
    event.preventDefault()
    setActive(Math.min(last, Math.max(0, next)))
  }

  return (
    <figure>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">{t(`statsUi.chart.title.${granularity}`)}</h2>
        {options.length > 1 && (
          <SegmentedControl
            aria-label={t('statsUi.chart.groupBy')}
            options={options.map((value) => ({ value, label: t(`statsUi.chart.${value}`) }))}
            value={granularity}
            onValueChange={(next) => {
              setPicked(next)
              setActive(null)
            }}
          />
        )}
      </div>

      <div className="mt-6 grid grid-cols-[auto_1fr] gap-x-2">
        <div aria-hidden="true" className="relative h-44 w-6 text-right text-[11px] text-muted-foreground tabular-nums">
          {scale.ticks.map((value) => (
            <span key={value} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${(value / scale.max) * 100}%` }}>
              {value}
            </span>
          ))}
        </div>

        <div
          ref={plotRef}
          role="group"
          aria-label={t('statsUi.chart.label', { days: stats.days })}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onFocus={() => setActive((current) => current ?? last)}
          onBlur={() => setActive(null)}
          onPointerLeave={(event) => {
            if (event.pointerType === 'mouse') setActive(null)
          }}
          className="relative h-44 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <div aria-hidden="true">
            {scale.ticks.map((value) => (
              <span
                key={value}
                className={cn('absolute inset-x-0 border-t', value === 0 ? 'border-border' : 'border-border/60')}
                style={{ bottom: `${(value / scale.max) * 100}%` }}
              />
            ))}
            <span
              className="absolute inset-x-0 border-t border-dashed border-muted-foreground/70"
              style={{ bottom: `${(budget / scale.max) * 100}%` }}
            />
          </div>

          <div aria-hidden="true" className="absolute inset-0 flex">
            {buckets.map((bucket, index) => {
              const height = heightOf(bucket)
              const isActive = active === index
              const showLabel = bucket.value !== null && (labelsFitAll || index === peak || index === last || isActive)
              return (
                <div
                  key={bucket.start}
                  data-testid="minutes-bar"
                  onPointerEnter={() => setActive(index)}
                  onPointerDown={() => setActive(index)}
                  className={cn('relative flex h-full flex-1 justify-center', isActive && 'bg-muted/70')}
                >
                  {bucket.value === null ? (
                    <span className="absolute bottom-0 h-[3px] w-[70%] max-w-6 rounded-full bg-muted" />
                  ) : (
                    <span
                      className={cn(
                        'absolute bottom-0 w-[70%] max-w-6 rounded-t-[4px] transition-opacity duration-150',
                        index === last ? 'bg-logo-navy dark:bg-blue-300' : 'bg-primary/80',
                        active !== null && !isActive && 'opacity-45',
                      )}
                      style={{ height: `${height}%` }}
                    />
                  )}
                  {showLabel && (
                    <span
                      data-testid="minutes-label"
                      className={cn(
                        'pointer-events-none absolute mb-1 text-[11px] leading-none whitespace-nowrap tabular-nums',
                        isActive || index === last ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground',
                      )}
                      style={{ bottom: `${height}%` }}
                    >
                      {bucket.value}
                    </span>
                  )}
                </div>
              )
            })}
          </div>

          {activeBucket && active !== null && (
            <div
              data-testid="minutes-tooltip"
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute top-0 z-10 w-max max-w-56 rounded-md bg-foreground px-3 py-2 text-xs text-background',
                active >= buckets.length / 2 && '-translate-x-full',
              )}
              style={{
                left:
                  active < buckets.length / 2
                    ? `calc(${((active + 1) / buckets.length) * 100}% + 0.5rem)`
                    : `calc(${(active / buckets.length) * 100}% - 0.5rem)`,
              }}
            >
              <p className="font-semibold tabular-nums">{valueText(activeBucket)}</p>
              <p className="mt-0.5 opacity-75 first-letter:uppercase">{heading(activeBucket)}</p>
              {granularity !== 'day' && (
                <p className="mt-1 opacity-75 tabular-nums">
                  {t('statsUi.chart.total', { n: activeBucket.total })} · {t('statsUi.chart.activeDays', { active: activeBucket.activeDays, days: activeBucket.days })}
                </p>
              )}
            </div>
          )}
        </div>

        <div aria-hidden="true" className="col-start-2 flex pt-2 text-[11px] text-muted-foreground tabular-nums">
          {buckets.map((bucket, index) => (
            <span key={bucket.start} className="relative h-3 flex-1">
              {ticks.has(index) && (
                <span className={cn('absolute top-0 whitespace-nowrap', index === last && slot < MIN_TICK_SPACING ? 'right-0' : 'left-1/2 -translate-x-1/2')}>
                  {tick(bucket)}
                </span>
              )}
            </span>
          ))}
        </div>
      </div>

      <p aria-live="polite" className="sr-only">
        {activeBucket ? t('statsUi.chart.readout', { date: heading(activeBucket), value: valueText(activeBucket) }) : ''}
      </p>

      <figcaption className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="w-5 border-t border-dashed border-muted-foreground/70" />
          {t('statsUi.budgetLine')} · {t('statsUi.minutesShort', { n: budget })}
        </span>
        {granularity !== 'day' && <span>{t('statsUi.chart.averageNote')}</span>}
      </figcaption>

      <table className="sr-only">
        <tbody>
          {buckets.map((bucket) => (
            <tr key={bucket.start}>
              <th scope="row">{heading(bucket)}</th>
              <td>{valueText(bucket)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
