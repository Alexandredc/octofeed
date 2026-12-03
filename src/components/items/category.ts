import type { CategoryId } from '@/db/types'
import type { TranslationKey } from '@/i18n/messages'

export const CATEGORY_LABEL: Record<CategoryId, TranslationKey> = {
  ia: 'categories.ia',
  cloud: 'categories.cloud',
  data: 'categories.data',
  secu: 'categories.secu',
  tooling: 'categories.tooling',
  front: 'categories.front',
  orga: 'categories.orga',
}

/** Tinted text colour per category (session cards only). */
export const CATEGORY_TEXT: Record<CategoryId, string> = {
  ia: 'text-cat-ai-fg',
  cloud: 'text-cat-cloud-fg',
  data: 'text-cat-data-fg',
  secu: 'text-cat-security-fg',
  tooling: 'text-cat-tooling-fg',
  front: 'text-cat-frontend-fg',
  orga: 'text-cat-team-fg',
}

export const CATEGORY_PILL: Record<CategoryId, string> = {
  ia: 'bg-cat-ai-bg text-cat-ai-fg',
  cloud: 'bg-cat-cloud-bg text-cat-cloud-fg',
  data: 'bg-cat-data-bg text-cat-data-fg',
  secu: 'bg-cat-security-bg text-cat-security-fg',
  tooling: 'bg-cat-tooling-bg text-cat-tooling-fg',
  front: 'bg-cat-frontend-bg text-cat-frontend-fg',
  orga: 'bg-cat-team-bg text-cat-team-fg',
}

/** Colour dot per category, in the list's filter menus. */
export const CATEGORY_DOT: Record<CategoryId, string> = {
  ia: 'bg-cat-ai-fg',
  cloud: 'bg-cat-cloud-fg',
  data: 'bg-cat-data-fg',
  secu: 'bg-cat-security-fg',
  tooling: 'bg-cat-tooling-fg',
  front: 'bg-cat-frontend-fg',
  orga: 'bg-cat-team-fg',
}
