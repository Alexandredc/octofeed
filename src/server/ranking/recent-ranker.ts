import { translate } from '../../i18n/messages.ts'
import { fillSession } from './fill.ts'
import type { RankInput, Ranker, RankResult } from './types.ts'

/** Most recent first, regardless of the score. */
export const recentRanker: Ranker = {
  id: 'recent',
  async plan({ items, minutes, locale }: RankInput): Promise<RankResult> {
    const ordered = [...items].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    return fillSession(ordered, minutes, () => translate(locale, 'ranking.recent'))
  },
}
