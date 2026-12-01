import type { Weekday } from '../../db/types.ts'

const WEEKDAYS: Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

/**
 * True when the morning sync should run now: on a chosen day, from 15 minutes
 * before the brief time, and not yet done today.
 */
export function isBriefSyncDue(
  { briefTime, days }: { briefTime: string; days: Weekday[] },
  now: Date,
  lastBriefSyncDay: string | null,
): boolean {
  const today = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`
  if (lastBriefSyncDay === today) return false
  if (!days.includes(WEEKDAYS[now.getDay()] as Weekday)) return false
  const [hours, minutes] = briefTime.split(':').map(Number)
  if (hours === undefined || minutes === undefined || Number.isNaN(hours) || Number.isNaN(minutes)) return false
  const start = hours * 60 + minutes - 15
  const current = now.getHours() * 60 + now.getMinutes()
  // Catch up within three hours if the app was closed at the right moment.
  return current >= start && current < start + 180
}

export function dayKey(now: Date): string {
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`
}
