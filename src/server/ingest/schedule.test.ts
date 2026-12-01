import { describe, expect, it } from 'vitest'

import { dayKey, isBriefSyncDue } from './schedule.ts'

const weekdays = { briefTime: '07:00', days: ['mon', 'tue', 'wed', 'thu', 'fri'] as const }

describe('isBriefSyncDue', () => {
  const tuesday = (h: number, m: number) => new Date(2026, 11, 1, h, m)

  it('starts 15 minutes before the brief time', () => {
    expect(isBriefSyncDue({ ...weekdays, days: [...weekdays.days] }, tuesday(6, 44), null)).toBe(false)
    expect(isBriefSyncDue({ ...weekdays, days: [...weekdays.days] }, tuesday(6, 45), null)).toBe(true)
  })

  it('runs once a day', () => {
    const now = tuesday(6, 50)
    expect(isBriefSyncDue({ ...weekdays, days: [...weekdays.days] }, now, dayKey(now))).toBe(false)
  })

  it('skips days that are not chosen and catches up for three hours only', () => {
    expect(isBriefSyncDue({ ...weekdays, days: ['mon'] }, tuesday(6, 50), null)).toBe(false)
    expect(isBriefSyncDue({ ...weekdays, days: [...weekdays.days] }, tuesday(9, 40), null)).toBe(true)
    expect(isBriefSyncDue({ ...weekdays, days: [...weekdays.days] }, tuesday(9, 45), null)).toBe(false)
  })
})
