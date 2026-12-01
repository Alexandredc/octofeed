import { createServerFn } from '@tanstack/react-start'
import { getCookie, setCookie } from '@tanstack/react-start/server'
import { z } from 'zod'

import { DEFAULT_LOCALE, isLocale } from './messages'
import type { Locale } from './messages'
import { LOCALE_COOKIE } from './locale.functions'

export const THEME_COOKIE = 'octofeed-theme'
export const THEMES = ['system', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

const ONE_YEAR = 60 * 60 * 24 * 365

export interface UiPreferences {
  locale: Locale
  theme: Theme
}

export const getUiPreferences = createServerFn({ method: 'GET' }).handler((): UiPreferences => {
  const locale = getCookie(LOCALE_COOKIE)
  const theme = getCookie(THEME_COOKIE)
  return {
    locale: isLocale(locale) ? locale : DEFAULT_LOCALE,
    theme: (THEMES as readonly string[]).includes(theme ?? '') ? (theme as Theme) : 'system',
  }
})

export const setUiPreferences = createServerFn({ method: 'POST' })
  .validator(z.object({ locale: z.enum(['fr', 'en']).optional(), theme: z.enum(THEMES).optional() }))
  .handler(({ data }) => {
    const options = { path: '/', maxAge: ONE_YEAR, sameSite: 'lax' as const }
    if (data.locale) setCookie(LOCALE_COOKIE, data.locale, options)
    if (data.theme) setCookie(THEME_COOKIE, data.theme, options)
  })
