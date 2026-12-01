import { createContext, useCallback, useContext, useMemo } from 'react'
import type { Context, ReactNode } from 'react'

import { DEFAULT_LOCALE, isLocale, translate } from './messages'
import type { Locale, TranslationKey, TranslationParams } from './messages'

interface I18nContextValue {
  locale: Locale
  t: (key: TranslationKey, params?: TranslationParams) => string
}

const CONTEXT_KEY = Symbol.for('octofeed.i18n-context')
const store = globalThis as typeof globalThis & { [CONTEXT_KEY]?: Context<I18nContextValue | null> }

// One context for the whole page: a hot reload of this module must not create a second
// one, or components loaded after the reload would no longer see the provider.
const I18nContext = (store[CONTEXT_KEY] ??= createContext<I18nContextValue | null>(null))

function contextFor(locale: Locale): I18nContextValue {
  return { locale, t: (key, params) => translate(locale, key, params) }
}

export function I18nProvider({
  locale,
  children,
}: {
  locale: Locale
  children: ReactNode
}) {
  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams) =>
      translate(locale, key, params),
    [locale],
  )
  const value = useMemo(() => ({ locale, t }), [locale, t])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

/** Page language when no provider is reachable (error screens rendered outside the app tree). */
function fallbackLocale(): Locale {
  const lang = typeof document === 'undefined' ? undefined : document.documentElement.lang
  return isLocale(lang) ? lang : DEFAULT_LOCALE
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext)
  // Never throw here: this hook also runs in error components, and throwing there
  // would hide the error being reported.
  return context ?? contextFor(fallbackLocale())
}
