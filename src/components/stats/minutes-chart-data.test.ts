import { describe, expect, it } from 'vitest'

import { bucketMinutes, granularitiesFor, tickIndexes, yScale } from './minutes-chart-data'

const days = (minutes: (number | null)[], from = '2026-11-28') =>
  minutes.map((value, index) => {
    const date = new Date(`${from}T12:00:00`)
    date.setDate(date.getDate() + index)
    const pad = (n: number) => String(n).padStart(2, '0')
    return { date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`, minutes: value }
  })

describe('bucketMinutes', () => {
  it('keeps one bucket per day', () => {
    expect(bucketMinutes(days([20, null]), 'day')).toEqual([
      { start: '2026-11-28', end: '2026-11-28', value: 20, total: 20, activeDays: 1, days: 1 },
      { start: '2026-11-29', end: '2026-11-29', value: null, total: 0, activeDays: 0, days: 1 },
    ])
  })

  it('averages weeks from Monday over the days with a session', () => {
    // Saturday 28 Nov to Thursday 3 Dec: a partial week, then Monday 30 Nov onwards.
    const buckets = bucketMinutes(days([10, 20, 30, null, 15, null]), 'week')
    expect(buckets).toEqual([
      { start: '2026-11-28', end: '2026-11-29', value: 15, total: 30, activeDays: 2, days: 2 },
      { start: '2026-11-30', end: '2026-12-03', value: 23, total: 45, activeDays: 2, days: 4 },
    ])
  })

  it('splits months on the calendar and leaves empty months without a value', () => {
    const buckets = bucketMinutes(days([null, null, null, 40, 20]), 'month')
    expect(buckets.map(({ start, value, activeDays, days: count }) => ({ start, value, activeDays, count }))).toEqual([
      { start: '2026-11-28', value: null, activeDays: 0, count: 3 },
      { start: '2026-12-01', value: 30, activeDays: 2, count: 2 },
    ])
  })
})

describe('granularitiesFor', () => {
  it('offers week from 30 days and month from 90 days', () => {
    expect(granularitiesFor(7)).toEqual(['day'])
    expect(granularitiesFor(30)).toEqual(['day', 'week'])
    expect(granularitiesFor(90)).toEqual(['day', 'week', 'month'])
  })
})

describe('yScale', () => {
  it('rounds the top of the axis to a whole step', () => {
    expect(yScale(30)).toEqual({ max: 30, ticks: [0, 10, 20, 30] })
    expect(yScale(52)).toEqual({ max: 60, ticks: [0, 20, 40, 60] })
    expect(yScale(0)).toEqual({ max: 5, ticks: [0, 5] })
  })
})

describe('tickIndexes', () => {
  it('always labels the latest bucket and spaces the others evenly', () => {
    expect(tickIndexes(30, 6)).toEqual([4, 9, 14, 19, 24, 29])
    expect(tickIndexes(3, 10)).toEqual([0, 1, 2])
  })
})
