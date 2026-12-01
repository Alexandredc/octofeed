import { describe, expect, it } from 'vitest'

import { isLocale, messages, translate } from './messages'

function leafPaths(node: unknown, prefix = ''): string[] {
  if (node === null || typeof node !== 'object' || Array.isArray(node)) {
    return [prefix]
  }
  return Object.entries(node).flatMap(([key, value]) =>
    leafPaths(value, prefix ? `${prefix}.${key}` : key),
  )
}

describe('messages', () => {
  it('has the same keys in French and English', () => {
    expect(leafPaths(messages.en).sort()).toEqual(leafPaths(messages.fr).sort())
  })
})

describe('translate', () => {
  it('returns the label for the requested locale', () => {
    expect(translate('fr', 'nav.settings')).toBe('Réglages')
    expect(translate('en', 'nav.settings')).toBe('Settings')
  })

  it('interpolates parameters', () => {
    expect(translate('fr', 'app.minutesShort', { n: 30 })).toBe('30 min')
    expect(translate('en', 'app.daysShort', { n: 7 })).toBe('7 d')
  })

  it('leaves unknown placeholders untouched', () => {
    expect(translate('fr', 'app.minutesShort')).toBe('{n} min')
  })
})

describe('isLocale', () => {
  it('accepts only supported locales', () => {
    expect(isLocale('fr')).toBe(true)
    expect(isLocale('en')).toBe(true)
    expect(isLocale('de')).toBe(false)
    expect(isLocale(undefined)).toBe(false)
  })
})
