import en from './en.json'
import fr from './fr.json'

export const LOCALES = ['fr', 'en'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'fr'

export type Messages = typeof fr

export const messages: Record<Locale, Messages> = { fr, en }

/** Dotted paths of every string leaf, e.g. "nav.session". */
export type TranslationKey = StringLeafPaths<Messages>

type StringLeafPaths<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefix}${K}`
    : T[K] extends readonly unknown[]
      ? never
      : T[K] extends object
        ? StringLeafPaths<T[K], `${Prefix}${K}.`>
        : never
}[keyof T & string]

export type TranslationParams = Record<string, string | number>

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value)
}

function lookup(source: unknown, key: string): string | undefined {
  let node: unknown = source
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object') return undefined
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === 'string' ? node : undefined
}

/** Translates a key, falling back to French then to the key itself. */
export function translate(
  locale: Locale,
  key: TranslationKey,
  params?: TranslationParams,
): string {
  const template =
    lookup(messages[locale], key) ?? lookup(messages[DEFAULT_LOCALE], key) ?? key
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  )
}

/** Dotted paths of every string-list leaf, e.g. "onboarding.topicsDefault". */
export type TranslationListKey = StringListPaths<Messages>

type StringListPaths<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends readonly string[]
    ? `${Prefix}${K}`
    : T[K] extends readonly unknown[]
      ? never
      : T[K] extends object
        ? StringListPaths<T[K], `${Prefix}${K}.`>
        : never
}[keyof T & string]

export function translateList(locale: Locale, key: TranslationListKey): string[] {
  let node: unknown = messages[locale]
  for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part]
  return Array.isArray(node) ? node.filter((value): value is string => typeof value === 'string') : []
}
