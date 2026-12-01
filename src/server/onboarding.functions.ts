import { createServerFn } from '@tanstack/react-start'

import { sources } from '../db/schema.ts'
import { getLocale } from '../i18n/locale.functions.ts'
import { isCliAvailable } from './ai/model.ts'
import { getReadyDb } from './db.server.ts'
import { triggerBackgroundSync } from './ingest/background.server.ts'
import { getProfile } from './items.server.ts'
import { ensureProfile, updateProfile } from './settings.server.ts'

/** True until the onboarding has been completed (or skipped) once. */
export const needsOnboarding = createServerFn({ method: 'GET' }).handler(async () => {
  const profileRow = await getProfile(await getReadyDb())
  return !profileRow?.onboardedAt
})

export const getOnboarding = createServerFn({ method: 'GET' }).handler(async () => {
  const db = await getReadyDb()
  const [profileRow, sourceList, claude, codex] = await Promise.all([
    ensureProfile(db, await getLocale()),
    db.select().from(sources),
    isCliAvailable('claude-code'),
    isCliAvailable('codex'),
  ])
  return { profile: profileRow, sources: sourceList, detected: { 'claude-code': claude, codex } }
})

export const completeOnboarding = createServerFn({ method: 'POST' }).handler(async () => {
  await updateProfile(await getReadyDb(), { onboardedAt: new Date().toISOString() })
  triggerBackgroundSync()
})
