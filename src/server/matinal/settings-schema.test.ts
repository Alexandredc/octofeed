import { describe, expect, it } from 'vitest'

import { matinalSettingsSchema } from './settings-schema.ts'

describe('matinalSettingsSchema', () => {
  it('accepts Azure as the voice, with its cast', () => {
    const matinal = {
      auto: true,
      voice: 'azure',
      cast: { azure: { host: 'fr-FR-DeniseNeural', perTopic: true, topics: { ia: 'fr-FR-VivienneMultilingualNeural' } } },
    }
    expect(matinalSettingsSchema.parse(matinal)).toEqual(matinal)
  })

  it('keeps profiles on Gemini valid', () => {
    expect(matinalSettingsSchema.safeParse({ auto: false, voice: 'google', cast: { google: { host: 'Kore', perTopic: false, topics: {} } } }).success).toBe(true)
  })

  it('refuses an unknown voice service', () => {
    expect(matinalSettingsSchema.safeParse({ auto: false, voice: 'polly' }).success).toBe(false)
  })
})
