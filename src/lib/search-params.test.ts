import { describe, expect, it } from 'vitest'

import { validateDaysSearch, validateMinutesSearch } from './search-params'

describe('validateMinutesSearch', () => {
  it('keeps an allowed duration, from a number or a string', () => {
    expect(validateMinutesSearch({ minutes: 15 })).toEqual({ minutes: 15 })
    expect(validateMinutesSearch({ minutes: '60' })).toEqual({ minutes: 60 })
  })

  it('drops a missing or invalid duration', () => {
    expect(validateMinutesSearch({})).toEqual({})
    expect(validateMinutesSearch({ minutes: 45 })).toEqual({})
    expect(validateMinutesSearch({ minutes: 'abc' })).toEqual({})
  })
})

describe('validateDaysSearch', () => {
  it('keeps an allowed period and drops any other value', () => {
    expect(validateDaysSearch({ days: '7' })).toEqual({ days: 7 })
    expect(validateDaysSearch({ days: 365 })).toEqual({})
  })
})
