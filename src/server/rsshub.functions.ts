import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

import { getProfile } from './items.server.ts'
import { getReadyDb, isDemoMode } from './db.server.ts'
import { getRsshubState, installRsshub, RSSHUB_URL, stopRsshub } from './rsshub/docker.server.ts'
import type { InstallResult, RsshubState } from './rsshub/docker.server.ts'
import { updateProfile } from './settings.server.ts'
import { hostedOrigin } from './rsshub/relay.server.ts'

export const getRsshubStatus = createServerFn({ method: 'GET' }).handler(async (): Promise<RsshubState | { docker: 'demo' }> => {
  if (isDemoMode()) return { docker: 'demo' }
  return getRsshubState()
})

/** Starts RSSHub in Docker with the pasted X token, then points the X sources at it. */
export const setupRsshub = createServerFn({ method: 'POST' })
  .validator(z.object({ token: z.string().max(200), replaceOther: z.boolean() }))
  .handler(async ({ data }): Promise<InstallResult> => {
    if (isDemoMode()) return { ok: false, error: 'demo' }
    const result = await installRsshub({ token: data.token, replaceOther: data.replaceOther, allowOrigin: hostedOrigin(process.env.OCTOFEED_HOSTED_URL) })
    if (result.ok) {
      const db = await getReadyDb()
      const profile = await getProfile(db)
      await updateProfile(db, { x: { lists: profile?.x.lists ?? [], ...profile?.x, mode: 'rsshub', rsshubUrl: RSSHUB_URL } })
    }
    return result
  })

export const removeRsshub = createServerFn({ method: 'POST' }).handler(async () => {
  if (isDemoMode()) return
  await stopRsshub()
})
