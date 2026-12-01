import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { isOurServer, readRecord, runningServer, uptime, writeRecord } from './daemon.ts'

const file = () => join(mkdtempSync(join(tmpdir(), 'octofeed-pid-')), 'octofeed.pid')

describe('server record', () => {
  it('round-trips and ignores a corrupt file', () => {
    const path = file()
    writeRecord(path, { pid: 123, port: 8128, demo: false, startedAt: '2026-12-01T08:00:00.000Z' })
    expect(readRecord(path)).toEqual({ pid: 123, port: 8128, demo: false, startedAt: '2026-12-01T08:00:00.000Z' })
    writeFileSync(path, 'not json')
    expect(readRecord(path)).toBeNull()
  })

  it('drops a stale record whose process is gone', () => {
    const path = file()
    writeRecord(path, { pid: 123, port: 8128, demo: true, startedAt: '' })
    expect(runningServer(path, () => true)?.demo).toBe(true)
    expect(runningServer(path, () => false)).toBeNull()
    expect(readRecord(path)).toBeNull()
  })

  it('only recognises our own server process', () => {
    expect(isOurServer(process.pid, () => 'node /x/octofeed/scripts/serve.ts')).toBe(true)
    expect(isOurServer(process.pid, () => 'node something-else.js')).toBe(false)
    expect(isOurServer(2 ** 22 + 12345, () => 'node scripts/serve.ts')).toBe(false)
  })
})

describe('uptime', () => {
  it('reads like a duration', () => {
    const start = '2026-12-01T08:00:00.000Z'
    expect(uptime(start, Date.parse(start) + 42_000)).toBe('42 s')
    expect(uptime(start, Date.parse(start) + 5 * 60_000)).toBe('5 min')
    expect(uptime(start, Date.parse(start) + 125 * 60_000)).toBe('2 h 5 min')
  })
})
