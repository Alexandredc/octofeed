// The chosen AI model orders the items itself (spec 07, "llm").
import { generateText, Output } from 'ai'
import type { LanguageModel } from 'ai'
import { z } from 'zod'

import { fenceUntrusted, UNTRUSTED_RULES } from '../ai/untrusted.ts'
import { fillSession } from './fill.ts'
import type { RankInput, Ranker, RankResult } from './types.ts'

const orderSchema = z.object({
  order: z.array(z.object({ id: z.string(), reason: z.string() })),
})

export function createLlmRanker(model: LanguageModel): Ranker {
  return {
    id: 'llm',
    async plan({ items, minutes, profile, locale }: RankInput): Promise<RankResult> {
      const list = items.map((item) => ({
        id: item.id,
        title: item.title,
        summary: item.tldr,
        category: item.category,
        minutes: item.readingMinutes,
        score: item.score,
      }))
      const { output } = await generateText({
        model,
        system: `You order a morning tech-watch session for one reader: urgent items first, then what fits their priority topics, long reads at the end.
Return every id once, with a reason of at most eight words in ${locale === 'fr' ? 'French' : 'English'}.
${UNTRUSTED_RULES}`,
        prompt: `Reader context: ${profile.context || 'not given'}
Priority topics: ${profile.topics.filter((t) => t.level === 'priority').map((t) => t.label).join(', ') || 'none'}
Followed topics: ${profile.topics.filter((t) => t.level === 'followed').map((t) => t.label).join(', ') || 'none'}
Session length: ${minutes} minutes

${fenceUntrusted('items', JSON.stringify(list))}`,
        output: Output.object({ schema: orderSchema }),
      })

      const byId = new Map(items.map((item) => [item.id, item]))
      const reasons = new Map<string, string>()
      const ordered = []
      for (const entry of output.order) {
        const item = byId.get(entry.id)
        if (item && !reasons.has(entry.id)) {
          ordered.push(item)
          reasons.set(entry.id, entry.reason)
        }
      }
      // Items the model forgot go last, by score.
      const missing = items.filter((item) => !reasons.has(item.id)).sort((a, b) => b.score - a.score)
      return fillSession([...ordered, ...missing], minutes, (item) => reasons.get(item.id) ?? `${item.score}/100`)
    },
  }
}
