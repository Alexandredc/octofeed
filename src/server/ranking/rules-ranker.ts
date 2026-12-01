import { translate } from '../../i18n/messages.ts'
import { fillSession, weightedScore } from './fill.ts'
import type { RankInput, Ranker, RankResult } from './types.ts'

/** Fallback ranker: highest weighted score first, then greedy fill. No network call. */
export const rulesRanker: Ranker = {
  id: 'rules',
  async plan({ items, minutes, locale }: RankInput): Promise<RankResult> {
    const ordered = [...items].sort(
      (a, b) => weightedScore(b) - weightedScore(a) || b.publishedAt.localeCompare(a.publishedAt),
    )
    return fillSession(ordered, minutes, (item) =>
      translate(
        locale,
        item.sourceWeight === 'boost' ? 'ranking.rulesBoosted' : 'ranking.rules',
        { score: weightedScore(item) },
      ),
    )
  },
}
