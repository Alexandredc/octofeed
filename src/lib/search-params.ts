export const SESSION_MINUTES = [15, 30, 60] as const
export type SessionMinutes = (typeof SESSION_MINUTES)[number]
export const DEFAULT_SESSION_MINUTES: SessionMinutes = 30

export const STATS_DAYS = [7, 30, 90] as const
export type StatsDays = (typeof STATS_DAYS)[number]
export const DEFAULT_STATS_DAYS: StatsDays = 30

function pick<T extends number>(allowed: readonly T[], value: unknown): T | undefined {
  const parsed = typeof value === 'string' ? Number(value) : value
  return allowed.find((option) => option === parsed)
}

// Keys stay optional so links do not have to pass them; pages apply the default.
export interface MinutesSearch {
  minutes?: SessionMinutes
}

export function validateMinutesSearch(search: Record<string, unknown>): MinutesSearch {
  const minutes = pick(SESSION_MINUTES, search.minutes)
  return minutes === undefined ? {} : { minutes }
}

export interface DaysSearch {
  days?: StatsDays
}

export function validateDaysSearch(search: Record<string, unknown>): DaysSearch {
  const days = pick(STATS_DAYS, search.days)
  return days === undefined ? {} : { days }
}
