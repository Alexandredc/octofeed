// One full ingestion pass: due sources, then sorting the new items, then the next summaries.
import { TypeSafeClient } from '@typesafe-ai/sdk'
import { eq } from 'drizzle-orm'

import type { Db } from '../../db/client.ts'
import { profile } from '../../db/schema.ts'
import type { ProfileRow, SourceRow } from '../../db/schema.ts'
import { summarizeItem } from '../ai/analyze-item.ts'
import { getLanguageModel } from '../ai/model.ts'
import { getApiKey } from '../secrets/api-keys.server.ts'
import type { Fetcher } from './discover.ts'
import { fillSummaryQueue } from './summaries.ts'
import type { Summarize } from './summaries.ts'
import { dueSources, syncSources } from './sync.ts'
import { cliTriage, jevTriage, triagePending } from './triage.ts'
import type { Triage } from './triage.ts'

export interface IngestOptions {
  fetcher?: Fetcher
  now?: Date
  /** Sources to sync; defaults to the due ones. */
  only?: SourceRow[]
  /** Swappable in tests; by default Jev when a key is set, else the AI CLI. */
  triage?: { jev: Triage | null; cli: Triage }
  summarize?: Summarize
}

export interface IngestReport {
  synced: number
  added: number
  errors: number
  /** Items sorted (scored, categorised, filtered) in this pass. */
  analyzed: number
}

/** The fast CLI model of the settings, for the fallback sort and the summaries. */
function fastModel(profileRow: ProfileRow | undefined) {
  return getLanguageModel(profileRow?.ai.provider ?? 'claude-code', profileRow?.ai.fastModel ?? 'haiku')
}

/** Jev when a key is saved or in `.env`, the AI CLI otherwise. */
export async function triageFor(db: Db, profileRow: ProfileRow | undefined): Promise<{ jev: Triage | null; cli: Triage }> {
  const apiKey = await getApiKey(db, 'jev')
  return {
    jev: apiKey ? jevTriage(new TypeSafeClient({ apiKey, defaultModel: 'jev-latest' })) : null,
    cli: cliTriage(fastModel(profileRow)),
  }
}

export function summarizerFor(profileRow: ProfileRow | undefined): Summarize {
  const model = fastModel(profileRow)
  return (input) => summarizeItem(model, input)
}

export async function runIngestion(db: Db, options: IngestOptions = {}): Promise<IngestReport> {
  const now = options.now ?? new Date()
  const [profileRow] = await db.select().from(profile).where(eq(profile.id, 1))
  const rsshubUrl = process.env.RSSHUB_URL ?? profileRow?.x.rsshubUrl ?? 'http://localhost:1200'

  const list = options.only ?? (await dueSources(db, now))
  const results = await syncSources(db, list, { fetcher: options.fetcher ?? fetch, rsshubUrl, now })

  const analyzed = await triagePending(db, options.triage ?? (await triageFor(db, profileRow)))
  await fillSummaryQueue(db, options.summarize ?? summarizerFor(profileRow), now).catch((error: unknown) =>
    console.error('[summaries] could not fill the queue:', error),
  )

  return {
    synced: results.length,
    added: results.reduce((sum, result) => sum + result.added, 0),
    errors: results.filter((result) => result.error).length,
    analyzed,
  }
}
