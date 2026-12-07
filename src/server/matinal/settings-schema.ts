// What the settings may save about the matinal: the voice, and who speaks on each speech API.
import { z } from 'zod'

const matinalCastSchema = z.object({
  host: z.string().min(1).max(40),
  perTopic: z.boolean(),
  topics: z.partialRecord(z.enum(['ia', 'cloud', 'data', 'secu', 'tooling', 'front', 'orga']), z.string().min(1).max(40)),
})

/** The voice of the matinal and its cast per speech API; profiles still on Gemini stay valid. */
export const matinalSettingsSchema = z.object({
  auto: z.boolean(),
  voice: z.enum(['system', 'openai', 'google', 'azure']),
  cast: z.partialRecord(z.enum(['openai', 'google', 'azure']), matinalCastSchema).optional(),
})
