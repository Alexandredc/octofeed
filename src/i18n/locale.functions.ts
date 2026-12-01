import { createServerFn } from '@tanstack/react-start'
import { getCookie } from '@tanstack/react-start/server'

import { DEFAULT_LOCALE, isLocale } from './messages'
import type { Locale } from './messages'

export const LOCALE_COOKIE = 'octofeed-locale'

/**
 * Interface language from its cookie. A plain function for other server functions: calling a
 * server function from another one works in dev but is missing from the production manifest.
 */
export function readLocale(): Locale {
  const value = getCookie(LOCALE_COOKIE)
  return isLocale(value) ? value : DEFAULT_LOCALE
}

export const getLocale = createServerFn({ method: 'GET' }).handler((): Locale => readLocale())
