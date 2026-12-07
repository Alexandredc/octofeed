import { describe, expect, it } from 'vitest'

import { apiKeyStatuses, azureSpeechRegion, getApiKey, parseBackupKeys, voiceKeys, voiceKeySecrets } from './api-keys.server.ts'

describe('API keys from the environment', () => {
  it('reads each key from its variable, trimmed, and says which are set', () => {
    const env = { TYPESAFE_API_KEY: ' tsk_1234 ', AI_GATEWAY_API_KEY: '' }
    expect(getApiKey('jev', env)).toBe('tsk_1234')
    expect(getApiKey('gateway', env)).toBeNull()
    expect(apiKeyStatuses(env).slice(0, 2)).toEqual([
      { provider: 'jev', envVar: 'TYPESAFE_API_KEY', set: true, hint: '1234' },
      { provider: 'gateway', envVar: 'AI_GATEWAY_API_KEY', set: false, hint: null },
    ])
  })
})

describe('voice keys', () => {
  it('reads named backups in order, keys ending with = included', () => {
    expect(parseBackupKeys(' Perso=AIza-1 , Pro=abc== ,raw-key,')).toEqual([
      { label: 'Perso', secret: 'AIza-1' },
      { label: 'Pro', secret: 'abc==' },
      { label: null, secret: 'raw-key' },
    ])
    expect(parseBackupKeys(undefined)).toEqual([])
  })

  it('tries the main key first, then the backups, without showing the keys', () => {
    const env = { GOOGLE_GENERATIVE_AI_API_KEY: 'AIza-main-0001', GOOGLE_VOICE_BACKUP_KEYS: 'Perso=AIza-0002,Pro=AIza-0003' }
    expect(voiceKeySecrets('google', env)).toEqual(['AIza-main-0001', 'AIza-0002', 'AIza-0003'])
    expect(voiceKeys('google', env)).toEqual([
      { id: 'main', label: null, hint: '0001', envVar: 'GOOGLE_GENERATIVE_AI_API_KEY' },
      { id: 'backup-1', label: 'Perso', hint: '0002', envVar: 'GOOGLE_VOICE_BACKUP_KEYS' },
      { id: 'backup-2', label: 'Pro', hint: '0003', envVar: 'GOOGLE_VOICE_BACKUP_KEYS' },
    ])
    expect(voiceKeys('openai', env)).toEqual([])
  })

  it('reads Azure Speech from its own variables, apart from the Gemini key', () => {
    const env = { AZURE_SPEECH_KEY: 'az-main-1111', AZURE_VOICE_BACKUP_KEYS: 'Perso=az-2222', GOOGLE_GENERATIVE_AI_API_KEY: 'AIza-0001' }
    expect(voiceKeySecrets('azure', env)).toEqual(['az-main-1111', 'az-2222'])
    expect(voiceKeys('azure', env)[0]).toEqual({ id: 'main', label: null, hint: '1111', envVar: 'AZURE_SPEECH_KEY' })
    expect(voiceKeySecrets('google', env)).toEqual(['AIza-0001'])
  })

  it('reads the Azure region, France Central by default', () => {
    expect(azureSpeechRegion({})).toBe('francecentral')
    expect(azureSpeechRegion({ AZURE_SPEECH_REGION: ' WestEurope ' })).toBe('westeurope')
  })
})
