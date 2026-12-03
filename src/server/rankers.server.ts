import { TypeSafeClient } from '@typesafe-ai/sdk'

import type { Db } from '../db/client.ts'
import type { ProfileRow } from '../db/schema.ts'
import type { RankerId } from '../db/types.ts'
import { resolveModel } from './ai/model.ts'
import { defaultApiModel, isApiRanker } from './ranking/api-models.ts'
import { createApiRanker } from './ranking/api-ranker.ts'
import { createJevAssess, createJevRanker } from './ranking/jev-ranker.ts'
import { createLlmRanker } from './ranking/llm-ranker.ts'
import { recentRanker } from './ranking/recent-ranker.ts'
import { rulesRanker } from './ranking/rules-ranker.ts'
import type { Ranker } from './ranking/types.ts'
import { getApiKey } from './secrets/api-keys.server.ts'

/**
 * The ranker chosen in the settings. In demo mode, nothing leaves the machine.
 * Keys are read when the session is planned, from the settings first, then `.env`.
 */
export function rankerFor(db: Db, profileRow: ProfileRow | undefined, demo: boolean): Ranker {
  const id: RankerId = profileRow?.ranker ?? 'rules'
  if (demo && id !== 'rules' && id !== 'recent') return rulesRanker
  if (isApiRanker(id)) {
    return createApiRanker(id, profileRow?.rankerModels[id] ?? defaultApiModel(id), async () => getApiKey(id))
  }
  switch (id) {
    case 'jev':
      return {
        id: 'jev',
        async plan(input) {
          const apiKey = getApiKey('jev')
          if (!apiKey) throw new Error('No Jev API key')
          return createJevRanker(createJevAssess(new TypeSafeClient({ apiKey, defaultModel: 'jev-latest' }))).plan(input)
        },
      }
    case 'llm':
      return {
        id: 'llm',
        async plan(input) {
          return createLlmRanker(await resolveModel(db, profileRow?.ai, 'brief')).plan(input)
        },
      }
    case 'recent':
      return recentRanker
    default:
      return rulesRanker
  }
}
