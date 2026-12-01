import { createServerFn } from '@tanstack/react-start'
import { getCookie } from '@tanstack/react-start/server'

import { DEFAULT_LOCALE, isLocale } from './messages'
import type { Locale } from './messages'

export const LOCALE_COOKIE = 'octofeed-locale'

/** Reads the interface language from its cookie; the Settings screen will write it. */
export const getLocale = createServerFn({ method: 'GET' }).handler(
  (): Locale => {
    const value = getCookie(LOCALE_COOKIE)
    return isLocale(value) ? value : DEFAULT_LOCALE
  },
)
