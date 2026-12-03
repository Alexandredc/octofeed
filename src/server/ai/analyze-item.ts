// The AI CLI's two jobs on an item: sort it (score, category, topic) when Jev is not set up,
// and summarise it for reading.
import { generateText, Output } from 'ai'
import type { LanguageModel } from 'ai'
import { z } from 'zod'

import { CATEGORY_IDS } from '../../db/types.ts'
import type { CategoryId, Locale, Topic } from '../../db/types.ts'
import { fenceUntrusted, UNTRUSTED_RULES } from './untrusted.ts'

export const CATEGORY_HINTS: Record<CategoryId, string> = {
  ia: 'AI, LLMs, agents',
  cloud: 'cloud platforms, infrastructure, GCP',
  data: 'databases, data engineering, Postgres',
  secu: 'security, vulnerabilities, supply chain',
  tooling: 'developer tools, editors, CI, languages',
  front: 'front-end, browsers, CSS, UI',
  orga: 'engineering teams, management, hiring',
}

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

function readerBlock(profile: AnalyzeItemInput['profile']): string {
  const priority = profile.topics.filter((t) => t.level === 'priority').map((t) => t.label)
  const followed = profile.topics.filter((t) => t.level === 'followed').map((t) => t.label)
  return `Reader:
- Context: ${profile.context || 'not given'}
- Priority topics: ${priority.join(', ') || 'none'}
- Followed topics: ${followed.join(', ') || 'none'}`
}

function itemBlock(input: AnalyzeItemInput, maxContent: number): string {
  const parts = [
    `Format: ${input.kind === 'x' ? 'post on X' : 'article'}`,
    `Source: ${input.sourceName}${input.author ? ` (author ${input.author})` : ''}`,
    `URL: ${input.url}`,
    fenceUntrusted('title', input.title),
    fenceUntrusted('content', input.content.slice(0, maxContent)),
  ]
  if (input.replies?.length) parts.push(fenceUntrusted('replies', input.replies.slice(0, 10).join('\n---\n')))
  return parts.join('\n\n')
}

export const summarySchema = z.object({
  title: z.string().describe('Short, informative title in the target language'),
  tldr: z.string().describe('One or two sentences: what the item says'),
  keyPoints: z.array(z.string()).min(2).max(4).describe('The essential points, one sentence each'),
  whyForYou: z.string().describe('One sentence: why it matters, or not, for this reader'),
})

export type ItemSummary = z.infer<typeof summarySchema>

export function buildSummaryPrompt(input: AnalyzeItemInput): { system: string; prompt: string } {
  const system = `You help a software engineer with a morning tech watch.
Summarise one item. Write title, tldr, keyPoints and whyForYou in ${LANGUAGE_NAMES[input.locale]}, plain text, no markdown.
Be factual and concise. Address the reader directly and informally (in French, use « tu », never « vous »).
${UNTRUSTED_RULES}

${readerBlock(input.profile)}`
  return { system, prompt: itemBlock(input, 12_000) }
}

export async function summarizeItem(model: LanguageModel, input: AnalyzeItemInput): Promise<ItemSummary> {
  const { system, prompt } = buildSummaryPrompt(input)
  const { output } = await generateText({ model, system, prompt, output: Output.object({ schema: summarySchema }) })
  return output
}

const NO_TOPIC = 'none'

export function triageSchema(topics: Topic[]) {
  const labels = topics.map((topic) => topic.label)
  return z.object({
    category: z.enum(CATEGORY_IDS as [CategoryId, ...CategoryId[]]),
    categoryConfidence: z.number().min(0).max(1),
    topic: z.enum([NO_TOPIC, ...labels] as [string, ...string[]]).describe(`The reader's topic the item is about, or "${NO_TOPIC}"`),
    topicConfidence: z.number().min(0).max(1),
    relevance: z.number().int().min(0).max(40).describe('Fit with the reader’s topics and context'),
    novelty: z.number().int().min(0).max(25).describe('New information versus well-known ideas'),
    signal: z.number().int().min(0).max(20).describe('Concrete substance versus hype or marketing'),
    density: z.number().int().min(0).max(15).describe('Information per minute of reading'),
  })
}

export type ItemTriage = z.infer<ReturnType<typeof triageSchema>>

export function buildTriagePrompt(input: AnalyzeItemInput): { system: string; prompt: string } {
  const categories = Object.entries(CATEGORY_HINTS)
    .map(([id, hint]) => `- ${id}: ${hint}`)
    .join('\n')
  const system = `You help a software engineer with a morning tech watch.
Sort one item: its category, the reader's topic it is about ("${NO_TOPIC}" when it matches none), and its score.
Score honestly: generic or promotional content gets low scores.
${UNTRUSTED_RULES}

Categories:
${categories}

${readerBlock(input.profile)}`
  return { system, prompt: itemBlock(input, 3_000) }
}

export async function triageWithModel(model: LanguageModel, input: AnalyzeItemInput): Promise<ItemTriage> {
  const { system, prompt } = buildTriagePrompt(input)
  const { output } = await generateText({ model, system, prompt, output: Output.object({ schema: triageSchema(input.profile.topics) }) })
  return output
}
