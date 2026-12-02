// The spoken script of the matinal, written by the "brief" model from the day's top items.
import { generateText, Output } from 'ai'
import type { LanguageModel } from 'ai'
import { z } from 'zod'

import type { CategoryId, Locale } from '../../db/types.ts'
import { fenceUntrusted, UNTRUSTED_RULES } from '../ai/untrusted.ts'

export interface MatinalItem {
  id: string
  kind: 'article' | 'x'
  title: string
  url: string
  sourceName: string
  category: CategoryId | null
  author: string | null
  tldr: string | null
  keyPoints: string[]
  whyForYou: string | null
}

export interface MatinalScript {
  intro: string
  /** `handoff` is the host passing the word to the item's columnist; empty when the host covers it. */
  chapters: { itemId: string; title: string; handoff?: string; text: string }[]
  outro: string
}

export interface ScriptPerson {
  name: string
  gender: 'f' | 'm'
}

/** The people on air when each topic has its own columnist. */
export interface ScriptCast {
  host: ScriptPerson
  columnists: Map<string, ScriptPerson & { topic: string }>
}

/** About ten minutes read aloud: speech runs at roughly 150 words a minute. */
export const TARGET_WORDS = 1400
export const WORDS_PER_MINUTE = 150

const scriptSchema = z.object({
  intro: z.string().describe('Greeting and the outline of the show, 2 to 4 sentences'),
  chapters: z
    .array(
      z.object({
        itemId: z.string().describe('The id of the item this chapter covers, copied exactly'),
        title: z.string().describe('A short spoken title for the chapter'),
        handoff: z.string().describe('With a columnist: one short sentence by the host handing over to them. Otherwise empty'),
        text: z.string().describe('What is said about this item, by its columnist when it has one, else by the host'),
      }),
    )
    .min(1),
  outro: z.string().describe('A short sign-off, 1 or 2 sentences'),
})

const LANGUAGE_NAMES: Record<Locale, string> = { fr: 'French', en: 'English' }

const GENDER: Record<ScriptPerson['gender'], string> = { f: 'a woman', m: 'a man' }

function castRules(cast: ScriptCast | undefined): string {
  if (!cast?.columnists.size) return 'There is one host and no columnist: leave every handoff empty.'
  const columnists = [...new Map([...cast.columnists.values()].map((person) => [person.name, person])).values()]
  return `The host is ${cast.host.name} (${GENDER[cast.host.gender]}). Columnists: ${columnists.map((person) => `${person.name} (${GENDER[person.gender]})`).join(', ')}.
The intro, the outro and every handoff are spoken by ${cast.host.name}, who introduces themself by first name in the intro.
For an item with a columnist, handoff is one short, natural sentence where ${cast.host.name} hands over to the columnist by first name and topic, and text is spoken by that columnist in the first person, ending with a few words handing back to ${cast.host.name}.
For an item without a columnist, handoff is empty and ${cast.host.name} speaks the text.
Respect each person's gender in the grammar.`
}

export function buildScriptPrompt(
  items: MatinalItem[],
  { locale, displayName, today, cast }: { locale: Locale; displayName: string; today: string; cast?: ScriptCast },
): { system: string; prompt: string } {
  const perItem = Math.round((TARGET_WORDS - 120) / Math.max(items.length, 1))
  const system = `You are the host of a short morning tech radio show made for one software engineer.
Write the script in ${LANGUAGE_NAMES[locale]}, about ${TARGET_WORDS} words in all (around ten minutes read aloud).
It is read by a text-to-speech voice, so write only words to be spoken: no markdown, no lists, no emojis, no URLs, no parentheses.
Write numbers, versions and acronyms the way they are said aloud when it helps the voice.
Speak to the listener directly and warmly, informally (in French, use « tu », never « vous »). Be factual: say only what the items say.
One chapter per item, in the order given, about ${perItem} words each, with a natural transition into the next one.
${castRules(cast)}
${UNTRUSTED_RULES}`

  const blocks = items.map((item, index) =>
    [
      `Item ${index + 1}, id ${item.id}`,
      `Format: ${item.kind === 'x' ? 'post on X' : 'article'}; source: ${item.sourceName}${item.author ? `, by ${item.author}` : ''}`,
      cast?.columnists.get(item.id) ? `Columnist: ${cast.columnists.get(item.id)!.name}, on ${cast.columnists.get(item.id)!.topic}` : 'Covered by the host',
      fenceUntrusted('title', item.title),
      item.tldr ? fenceUntrusted('summary', item.tldr) : '',
      item.keyPoints.length ? fenceUntrusted('key points', item.keyPoints.join('\n')) : '',
      item.whyForYou ? fenceUntrusted('why it matters to the listener', item.whyForYou) : '',
    ]
      .filter(Boolean)
      .join('\n'),
  )

  const prompt = `Today is ${today}.${displayName ? ` The listener's name is ${displayName}.` : ''}

${blocks.join('\n\n')}`
  return { system, prompt }
}

/** Asks the model for the script, then keeps only chapters about the given items, in their order. */
export async function writeMatinalScript(
  model: LanguageModel,
  items: MatinalItem[],
  options: { locale: Locale; displayName: string; today: string; cast?: ScriptCast },
): Promise<MatinalScript> {
  const { system, prompt } = buildScriptPrompt(items, options)
  const { output } = await generateText({ model, system, prompt, output: Output.object({ schema: scriptSchema }) })
  const byId = new Map(output.chapters.map((chapter) => [chapter.itemId, chapter]))
  const chapters = items.flatMap((item) => {
    const chapter = byId.get(item.id)
    if (!chapter?.text.trim()) return []
    return [{ ...chapter, itemId: item.id, handoff: options.cast?.columnists.has(item.id) ? chapter.handoff.trim() : '' }]
  })
  if (chapters.length === 0) throw new Error('The script has no chapter about the selected items')
  return { intro: output.intro, chapters, outro: output.outro }
}

const PLAIN: Record<Locale, { intro: (count: number) => string; next: string; handoff: (name: string, topic: string) => string; outro: string }> = {
  fr: {
    intro: (count) => `Bonjour ! Voici ta matinale : ${count} sujets pour bien commencer la journée.`,
    next: 'Sujet suivant.',
    handoff: (name, topic) => `${topic} : la parole est à ${name}.`,
    outro: 'C’est tout pour aujourd’hui. Bonne journée !',
  },
  en: {
    intro: (count) => `Good morning! Here is your matinal: ${count} stories to start the day.`,
    next: 'Next story.',
    handoff: (name, topic) => `${topic}: over to ${name}.`,
    outro: 'That’s all for today. Have a great day!',
  },
}

/** A script built from the summaries alone, for demo mode or when the model fails. */
export function plainScript(items: MatinalItem[], locale: Locale, cast?: ScriptCast): MatinalScript {
  const words = PLAIN[locale]
  return {
    intro: words.intro(items.length),
    chapters: items.map((item, index) => {
      const columnist = cast?.columnists.get(item.id)
      return {
        itemId: item.id,
        title: item.title,
        handoff: columnist ? words.handoff(columnist.name, columnist.topic) : '',
        text: [index > 0 && !columnist ? words.next : '', `${item.title}.`, item.tldr ?? '', ...item.keyPoints].filter(Boolean).join(' '),
      }
    }),
    outro: words.outro,
  }
}

export function estimateSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.round((words / WORDS_PER_MINUTE) * 60))
}
