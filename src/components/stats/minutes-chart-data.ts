import type { StatsView } from '@/server/stats.server'

export type Granularity = 'day' | 'week' | 'month'

export interface MinutesBucket {
  /** First day of the bucket inside the period, YYYY-MM-DD. */
  start: string
  /** Last day of the bucket inside the period, YYYY-MM-DD. */
  end: string
  /** Minutes on that day, or the average over the days with a session; null without any session. */
  value: number | null
  total: number
  activeDays: number
  days: number
}

/** Week and month are only offered when they give more than a couple of bars. */
export function granularitiesFor(days: number): Granularity[] {
  if (days <= 7) return ['day']
  if (days <= 30) return ['day', 'week']
  return ['day', 'week', 'month']
}

export function parseDay(date: string): Date {
  return new Date(`${date}T12:00:00`)
}

function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function bucketKey(date: string, granularity: Granularity): string {
  if (granularity === 'day') return date
  if (granularity === 'month') return date.slice(0, 7)
  const day = parseDay(date)
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7))
  return dayKey(day)
}

export function bucketMinutes(minutesPerDay: StatsView['minutesPerDay'], granularity: Granularity): MinutesBucket[] {
  const buckets: (MinutesBucket & { key: string })[] = []
  for (const day of minutesPerDay) {
    const key = bucketKey(day.date, granularity)
    let bucket = buckets.at(-1)
    if (bucket?.key !== key) {
      bucket = { key, start: day.date, end: day.date, value: null, total: 0, activeDays: 0, days: 0 }
      buckets.push(bucket)
    }
    bucket.end = day.date
    bucket.days += 1
    if (day.minutes !== null) {
      bucket.total += day.minutes
      bucket.activeDays += 1
    }
  }
  return buckets.map(({ key: _key, ...bucket }) => ({
    ...bucket,
    value: bucket.activeDays === 0 ? null : Math.round(bucket.total / bucket.activeDays),
  }))
}

/** Round axis top and step (5, 10, 15, 20, 30, 60…) so the grid reads in whole minutes. */
export function yScale(maxValue: number): { max: number; ticks: number[] } {
  const target = Math.max(maxValue, 5) / 3
  const step = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240].find((candidate) => candidate >= target) ?? Math.ceil(target / 60) * 60
  const max = Math.ceil(Math.max(maxValue, 1) / step) * step
  return { max, ticks: Array.from({ length: max / step + 1 }, (_, index) => index * step) }
}

/** Indexes of the buckets that get a date under them, counted back from the latest one. */
export function tickIndexes(count: number, maxTicks: number): number[] {
  const step = Math.max(1, Math.ceil(count / Math.max(1, maxTicks)))
  const indexes: number[] = []
  for (let index = count - 1; index >= 0; index -= step) indexes.unshift(index)
  return indexes
}
