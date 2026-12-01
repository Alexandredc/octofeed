import { createServerFn } from '@tanstack/react-start'

import { readLocale } from '../i18n/locale.functions.ts'
import { getReadyDb, isDemoMode } from './db.server.ts'
import { triggerBackgroundSync } from './ingest/background.server.ts'
import { loadList } from './list.server.ts'

export const getList = createServerFn({ method: 'GET' }).handler(async () => {
  if (!isDemoMode()) triggerBackgroundSync()
  return loadList(await getReadyDb(), { uiLocale: readLocale(), now: new Date() })
})
