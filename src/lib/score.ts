import type { ScoreWeights } from '../db/types.ts'

/** Scale of each criterion as the AI scores it (spec 00). */
export const CRITERIA_MAX: ScoreWeights = { relevance: 40, novelty: 25, signal: 20, density: 15 }

export const CRITERIA = ['relevance', 'novelty', 'signal', 'density'] as const

/** Score /100 from the AI breakdown, with the user's weights (normalised to 100). */
export function computeScore(breakdown: ScoreWeights, weights: ScoreWeights): number {
  const total = CRITERIA.reduce((sum, key) => sum + Math.max(0, weights[key]), 0) || 100
  const raw = CRITERIA.reduce((sum, key) => {
    const ratio = Math.min(1, Math.max(0, breakdown[key] / CRITERIA_MAX[key]))
    return sum + ratio * Math.max(0, weights[key])
  }, 0)
  return Math.round((raw / total) * 100)
}

export type ScoreTier = 'high' | 'mid' | 'low'

/** ≥ 80 green, 50–79 amber, < 50 grey. */
export function scoreTier(score: number): ScoreTier {
  if (score >= 80) return 'high'
  if (score >= 50) return 'mid'
  return 'low'
}
