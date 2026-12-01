import type { RankerId } from '../../db/types.ts'
import { rulesRanker } from './rules-ranker.ts'
import type { RankInput, Ranker, RankResult } from './types.ts'

export interface PlannedSession extends RankResult {
  /** Ranker that produced the plan. */
  ranker: RankerId
  fellBackToRules: boolean
}

export interface FallbackOptions {
  /** When false, an error from the ranker is thrown instead of falling back. */
  fallbackToRules: boolean
  timeoutMs?: number
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Ranker timed out after ${timeoutMs} ms`)), timeoutMs)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

/** Runs the chosen ranker; on error or timeout, uses the fixed rules (spec 07). */
export async function planWithFallback(
  ranker: Ranker,
  input: RankInput,
  { fallbackToRules, timeoutMs = 15_000 }: FallbackOptions,
): Promise<PlannedSession> {
  if (ranker.id === 'rules') {
    return { ...(await rulesRanker.plan(input)), ranker: 'rules', fellBackToRules: false }
  }
  try {
    const result = await withTimeout(ranker.plan(input), timeoutMs)
    return { ...result, ranker: ranker.id, fellBackToRules: false }
  } catch (error) {
    if (!fallbackToRules) throw error
    console.warn(`[ranking] ${ranker.id} failed, falling back to rules:`, error)
    return { ...(await rulesRanker.plan(input)), ranker: 'rules', fellBackToRules: true }
  }
}
