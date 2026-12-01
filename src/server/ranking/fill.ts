import type { RankableItem, RankResult } from './types.ts'

const WEIGHT_BONUS = { boost: 10, normal: 0, reduce: -10 } as const

/** Score once the source weight is applied (boost +10, reduce -10), kept within 0–100. */
export function weightedScore(item: RankableItem): number {
  return Math.max(0, Math.min(100, item.score + WEIGHT_BONUS[item.sourceWeight]))
}

/**
 * Walks the items in the given order and keeps each one that still fits in the
 * remaining time. A long item that does not fit lets shorter ones after it in.
 */
export function fillSession(
  ordered: RankableItem[],
  minutes: number,
  reasonFor: (item: RankableItem, position: number) => string,
): RankResult {
  const itemIds: string[] = []
  const reasons: Record<string, string> = {}
  let remaining = minutes
  let deferredCount = 0

  for (const item of ordered) {
    const length = Math.max(1, item.readingMinutes)
    if (length <= remaining) {
      itemIds.push(item.id)
      reasons[item.id] = reasonFor(item, itemIds.length)
      remaining -= length
    } else {
      deferredCount += 1
    }
  }

  return { itemIds, reasons, deferredCount }
}
