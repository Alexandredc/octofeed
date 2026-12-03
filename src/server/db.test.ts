import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { migrationsFolder } from './db.server.ts'

describe('migrationsFolder', () => {
  it('uses the drizzle folder when it is there', () => {
    expect(migrationsFolder()).toBe('drizzle')
  })

  it('writes the bundled migrations out when there is no folder, as on Vercel', () => {
    const folder = migrationsFolder({ '../../drizzle/0000_init.sql': 'CREATE TABLE t (id int);', '../../drizzle/meta/_journal.json': '{"entries":[]}' }, '/nonexistent')
    expect(readFileSync(join(folder, '0000_init.sql'), 'utf8')).toBe('CREATE TABLE t (id int);')
    expect(existsSync(join(folder, 'meta', '_journal.json'))).toBe(true)
  })
})
