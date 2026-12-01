// Runs the AI source discovery with the user's CLI, at most one pass at a time.
import { getLanguageModel } from '../ai/model.ts'
import { getReadyDb, isDemoMode } from '../db.server.ts'
import { getProfile } from '../items.server.ts'
import { askForSuggestions, findSuggestions, suggestionsDue } from './suggest.ts'

let running: Promise<number> | null = null

export function suggestionsRunning(): boolean {
  return running !== null
}

export function runSuggestionsNow(): Promise<number> {
  if (isDemoMode()) return Promise.resolve(0)
  if (running) return running
  running = (async () => {
    try {
      const db = await getReadyDb()
      const profileRow = await getProfile(db)
      const model = getLanguageModel(profileRow?.ai.provider ?? 'claude-code', profileRow?.ai.briefModel ?? 'sonnet')
      return await findSuggestions(db, {
        ask: (context) => askForSuggestions(model, context),
        locale: profileRow?.uiLocale ?? 'fr',
      })
    } finally {
      running = null
    }
  })()
  return running
}

/** Weekly pass in the background, once the user has finished onboarding. */
export async function maybeRunWeeklySuggestions(): Promise<void> {
  if (isDemoMode() || running) return
  const profileRow = await getProfile(await getReadyDb())
  if (!profileRow?.onboardedAt || !suggestionsDue(profileRow.lastSuggestionsAt, new Date())) return
  await runSuggestionsNow()
}
