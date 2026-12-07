// The voices of the matinal on speech APIs: who hosts, and which columnist covers each topic.
import { CATEGORY_IDS } from '../db/types.ts'
import type { CategoryId, MatinalCast, MatinalVoice } from '../db/types.ts'

export type CastProvider = Exclude<MatinalVoice, 'system'>
export type VoiceTone =
  | 'warm' | 'bright' | 'calm' | 'clear' | 'deep' | 'even' | 'expressive' | 'firm' | 'friendly'
  | 'gentle' | 'informative' | 'lively' | 'mature' | 'smooth' | 'soft' | 'upbeat'

export interface CastVoice {
  /** The provider's voice id. */
  id: string
  /** The first name the voice goes by on air, the same every day. */
  name: string
  /** Azure voices speak one language: the en-US voice that reads in its place for an English matinal. */
  en?: string
  /** Azure speaking rate, for a voice that reads fast: `-10%`. */
  rate?: string
  gender: 'f' | 'm'
  tone: VoiceTone
}

export const CAST_VOICES: Record<CastProvider, readonly CastVoice[]> = {
  openai: [
    { id: 'coral', name: 'Camille', gender: 'f', tone: 'warm' },
    { id: 'ash', name: 'Hugo', gender: 'm', tone: 'clear' },
    { id: 'nova', name: 'Léa', gender: 'f', tone: 'bright' },
    { id: 'onyx', name: 'Marc', gender: 'm', tone: 'deep' },
    { id: 'sage', name: 'Inès', gender: 'f', tone: 'calm' },
    { id: 'echo', name: 'Théo', gender: 'm', tone: 'smooth' },
    { id: 'shimmer', name: 'Chloé', gender: 'f', tone: 'soft' },
    { id: 'verse', name: 'Lucas', gender: 'm', tone: 'expressive' },
    { id: 'alloy', name: 'Nina', gender: 'f', tone: 'even' },
    { id: 'ballad', name: 'Paul', gender: 'm', tone: 'gentle' },
    { id: 'fable', name: 'Tom', gender: 'm', tone: 'lively' },
  ],
  google: [
    { id: 'Kore', name: 'Camille', gender: 'f', tone: 'firm' },
    { id: 'Puck', name: 'Hugo', gender: 'm', tone: 'upbeat' },
    { id: 'Zephyr', name: 'Léa', gender: 'f', tone: 'bright' },
    { id: 'Charon', name: 'Marc', gender: 'm', tone: 'informative' },
    { id: 'Aoede', name: 'Clara', gender: 'f', tone: 'lively' },
    { id: 'Orus', name: 'Louis', gender: 'm', tone: 'firm' },
    { id: 'Leda', name: 'Inès', gender: 'f', tone: 'bright' },
    { id: 'Iapetus', name: 'Théo', gender: 'm', tone: 'clear' },
    { id: 'Despina', name: 'Chloé', gender: 'f', tone: 'smooth' },
    { id: 'Achird', name: 'Lucas', gender: 'm', tone: 'friendly' },
    { id: 'Sulafat', name: 'Nina', gender: 'f', tone: 'warm' },
    { id: 'Algieba', name: 'Paul', gender: 'm', tone: 'smooth' },
    { id: 'Achernar', name: 'Emma', gender: 'f', tone: 'soft' },
    { id: 'Schedar', name: 'Tom', gender: 'm', tone: 'even' },
    { id: 'Gacrux', name: 'Julie', gender: 'f', tone: 'mature' },
    { id: 'Fenrir', name: 'Adam', gender: 'm', tone: 'expressive' },
  ],
  // fr-FR voices and their en-US counterparts, from the Speech service's language support page.
  azure: [
    { id: 'fr-FR-DeniseNeural', en: 'en-US-AvaNeural', name: 'Denise', gender: 'f', tone: 'clear' },
    { id: 'fr-FR-HenriNeural', en: 'en-US-AndrewNeural', name: 'Henri', gender: 'm', tone: 'warm' },
    { id: 'fr-FR-VivienneMultilingualNeural', en: 'en-US-EmmaNeural', name: 'Vivienne', gender: 'f', tone: 'expressive', rate: '-8%' },
    { id: 'fr-FR-RemyMultilingualNeural', en: 'en-US-BrianNeural', name: 'Rémy', gender: 'm', tone: 'lively' },
    { id: 'fr-FR-LucienMultilingualNeural', en: 'en-US-ChristopherNeural', name: 'Lucien', gender: 'm', tone: 'calm' },
    { id: 'fr-FR-CelesteNeural', en: 'en-US-JennyNeural', name: 'Céleste', gender: 'f', tone: 'bright' },
    { id: 'fr-FR-CoralieNeural', en: 'en-US-AriaNeural', name: 'Coralie', gender: 'f', tone: 'friendly' },
    { id: 'fr-FR-JeromeNeural', en: 'en-US-DavisNeural', name: 'Jérôme', gender: 'm', tone: 'firm' },
    { id: 'fr-FR-BrigitteNeural', en: 'en-US-NancyNeural', name: 'Brigitte', gender: 'f', tone: 'mature' },
    { id: 'fr-FR-ClaudeNeural', en: 'en-US-GuyNeural', name: 'Claude', gender: 'm', tone: 'deep' },
    { id: 'fr-FR-JacquelineNeural', en: 'en-US-SaraNeural', name: 'Jacqueline', gender: 'f', tone: 'gentle' },
    { id: 'fr-FR-AlainNeural', en: 'en-US-EricNeural', name: 'Alain', gender: 'm', tone: 'informative' },
    { id: 'fr-FR-JosephineNeural', en: 'en-US-JaneNeural', name: 'Joséphine', gender: 'f', tone: 'soft' },
    { id: 'fr-FR-YvesNeural', en: 'en-US-SteffanNeural', name: 'Yves', gender: 'm', tone: 'even' },
    { id: 'fr-FR-YvetteNeural', en: 'en-US-MichelleNeural', name: 'Yvette', gender: 'f', tone: 'smooth' },
    { id: 'fr-FR-MauriceNeural', en: 'en-US-RogerNeural', name: 'Maurice', gender: 'm', tone: 'mature' },
  ],
}

/** Seven distinct columnists by default, none of them the host. */
const DEFAULT_TOPICS: Record<CastProvider, Record<CategoryId, string>> = {
  openai: { ia: 'nova', cloud: 'ash', data: 'sage', secu: 'onyx', tooling: 'echo', front: 'shimmer', orga: 'verse' },
  google: { ia: 'Zephyr', cloud: 'Orus', data: 'Leda', secu: 'Charon', tooling: 'Iapetus', front: 'Despina', orga: 'Achird' },
  azure: {
    ia: 'fr-FR-VivienneMultilingualNeural',
    cloud: 'fr-FR-HenriNeural',
    data: 'fr-FR-CelesteNeural',
    secu: 'fr-FR-JeromeNeural',
    tooling: 'fr-FR-RemyMultilingualNeural',
    front: 'fr-FR-CoralieNeural',
    orga: 'fr-FR-LucienMultilingualNeural',
  },
}

export function defaultCast(provider: CastProvider): MatinalCast {
  return { host: CAST_VOICES[provider][0]!.id, perTopic: false, topics: { ...DEFAULT_TOPICS[provider] } }
}

export function castVoice(provider: CastProvider, id: string | undefined): CastVoice | null {
  return CAST_VOICES[provider].find((voice) => voice.id === id) ?? null
}

/** The saved cast with unknown voices replaced by the defaults, so a renamed voice never breaks the show. */
export function resolveCast(provider: CastProvider, saved: MatinalCast | undefined): { host: CastVoice; perTopic: boolean; topics: Record<CategoryId, CastVoice> } {
  const fallback = defaultCast(provider)
  const host = castVoice(provider, saved?.host) ?? castVoice(provider, fallback.host)!
  const topics = Object.fromEntries(
    CATEGORY_IDS.map((category) => [
      category,
      castVoice(provider, saved?.topics[category]) ?? castVoice(provider, fallback.topics[category])!,
    ]),
  ) as Record<CategoryId, CastVoice>
  return { host, perTopic: saved?.perTopic ?? false, topics }
}
