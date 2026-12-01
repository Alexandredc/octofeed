// One full ingestion pass: due sources, then AI analysis of new items.
import { eq } from 'drizzle-orm'

import type { Db } from '../../db/client.ts'
import { profile } from '../../db/schema.ts'
import { getLanguageModel } from '../ai/model.ts'
import { analyzePending, analyzerFor } from './analyze.ts'
import type { Analyze } from './analyze.ts'
import type { Fetcher } from './discover.ts'
import { dueSources, syncSources } from './sync.ts'
import type { SourceRow } from '../../db/schema.ts'

export interface IngestOptions {
  fetcher?: Fetcher
  now?: Date
  /** Sources to sync; defaults to the due ones. */
  only?: SourceRow[]
  analyze?: Analyze
  analyzeLimit?: number
}

export interface IngestReport {
  synced: number
  added: number
  errors: number
  analyzed: number
}

export async function runIngestion(db: Db, options: IngestOptions = {}): Promise<IngestReport> {
  const now = options.now ?? new Date()
  const [profileRow] = await db.select().from(profile).where(eq(profile.id, 1))
  const rsshubUrl = process.env.RSSHUB_URL ?? profileRow?.x.rsshubUrl ?? 'http://localhost:1200'

  const list = options.only ?? (await dueSources(db, now))
  const results = await syncSources(db, list, { fetcher: options.fetcher ?? fetch, rsshubUrl, now })

  const analyze =
    options.analyze ??
    analyzerFor(getLanguageModel(profileRow?.ai.provider ?? 'claude-code', profileRow?.ai.fastModel ?? 'haiku'))
  const analyzed = await analyzePending(db, { analyze, limit: options.analyzeLimit })

  return {
    synced: results.length,
    added: results.reduce((sum, result) => sum + result.added, 0),
    errors: results.filter((result) => result.error).length,
    analyzed,
  }
}
