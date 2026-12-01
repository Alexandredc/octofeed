import { createClient } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'

import * as schema from './schema.ts'

export const DEFAULT_DATABASE_URL = 'file:data/octofeed.db'

export function createDb(url: string = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL) {
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN })
  return drizzle({ client, schema })
}

export type Db = ReturnType<typeof createDb>

let instance: Db | undefined

/** Shared connection for the server; created on first use. */
export function getDb(): Db {
  instance ??= createDb()
  return instance
}
