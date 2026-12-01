// Summary, category and score of one item, by the "fast" model.
import { generateText, Output } from 'ai'
import type { LanguageModel } from 'ai'
import { z } from 'zod'

import { CATEGORY_IDS } from '../../db/types.ts'
import type { CategoryId, Locale, Topic } from '../../db/types.ts'
import { fenceUntrusted, UNTRUSTED_RULES } from './untrusted.ts'

const CATEGORY_HINTS: Record<CategoryId, string> = {
  ia: 'AI, LLMs, agents',
  cloud: 'cloud platforms, infrastructure, GCP',
  data: 'databases, data engineering, Postgres',
  secu: 'security, vulnerabilities, supply chain',
  tooling: 'developer tools, editors, CI, languages',
  front: 'front-end, browsers, CSS, UI',
  orga: 'engineering teams, management, hiring',
}

export const analysisSchema = z.object({
  title: z.string().describe('Short, informative title in the target language'),
  tldr: z.string().describe('One or two sentences: what the item says'),
  keyPoints: z.array(z.string()).min(2).max(4).describe('The essential points, one sentence each'),
  whyForYou: z.string().describe('One sentence: why it matters, or not, for this reader'),
  category: z.enum(CATEGORY_IDS as [CategoryId, ...CategoryId[]]),
  categoryConfidence: z.number().min(0).max(1),
  relevance: z.number().int().min(0).max(40).describe('Fit with the reader’s topics and context'),
  novelty: z.number().int().min(0).max(25).describe('New information versus well-known ideas'),
  signal: z.number().int().min(0).max(20).describe('Shares, debate, credibility of the source'),
  density: z.number().int().min(0).max(15).describe('Information per minute of reading'),
  conversationSummary: z
    .string()
    .optional()
    .describe('For X posts with replies only: one sentence on the conversation'),
})

export type ItemAnalysis = z.infer<typeof analysisSchema>

export interface AnalyzeItemInput {
  kind: 'article' | 'x'
  title: string
  url: string
  sourceName: string
  author: string | null
  content: string
  replies?: string[]
  profile: { context: string; topics: Topic[] }
  locale: Locale
}

const LANGUAGE_NAMES: Record<Locale, string> = { fr: 'French', en: 'English' }

export function buildAnalysisPrompt(input: AnalyzeItemInput): { system: string; prompt: string } {
  const priority = input.profile.topics.filter((t) => t.level === 'priority').map((t) => t.label)
  const followed = input.profile.topics.filter((t) => t.level === 'followed').map((t) => t.label)
  const categories = Object.entries(CATEGORY_HINTS)
    .map(([id, hint]) => `- ${id}: ${hint}`)
    .join('\n')

  const system = `You help a software engineer with a morning tech watch.
Summarise and score one item. Write title, tldr, keyPoints, whyForYou and conversationSummary in ${LANGUAGE_NAMES[input.locale]}, plain text, no markdown.
Be factual and concise. Score honestly: generic or promotional content gets low scores.
Address the reader directly and informally (in French, use « tu », never « vous »).
${UNTRUSTED_RULES}

Categories:
${categories}

Reader:
- Context: ${input.profile.context || 'not given'}
- Priority topics: ${priority.join(', ') || 'none'}
- Followed topics: ${followed.join(', ') || 'none'}`

  const parts = [
    `Format: ${input.kind === 'x' ? 'post on X' : 'article'}`,
    `Source: ${input.sourceName}${input.author ? ` (author ${input.author})` : ''}`,
    `URL: ${input.url}`,
    fenceUntrusted('title', input.title),
    fenceUntrusted('content', input.content.slice(0, 12_000)),
  ]
  if (input.replies?.length) {
    parts.push(fenceUntrusted('replies', input.replies.slice(0, 10).join('\n---\n')))
  }

  return { system, prompt: parts.join('\n\n') }
}

export async function analyzeItem(model: LanguageModel, input: AnalyzeItemInput): Promise<ItemAnalysis> {
  const { system, prompt } = buildAnalysisPrompt(input)
  const { output } = await generateText({
    model,
    system,
    prompt,
    output: Output.object({ schema: analysisSchema }),
  })
  return output
}
