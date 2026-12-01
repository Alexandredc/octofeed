// Background server bookkeeping for the `octofeed` command: a PID file in data/, a log file, a health check.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

export interface ServerRecord {
  pid: number
  port: number
  demo: boolean
  startedAt: string
}

export function readRecord(file: string): ServerRecord | null {
  if (!existsSync(file)) return null
  try {
    const record = JSON.parse(readFileSync(file, 'utf8')) as Partial<ServerRecord>
    if (!Number.isInteger(record.pid) || !Number.isInteger(record.port)) return null
    return { pid: record.pid!, port: record.port!, demo: record.demo === true, startedAt: record.startedAt ?? '' }
  } catch {
    return null
  }
}

export function writeRecord(file: string, record: ServerRecord): void {
  writeFileSync(file, JSON.stringify(record), { mode: 0o600 })
}

export function removeRecord(file: string): void {
  rmSync(file, { force: true })
}

/** True when the PID is alive and is still our server, not a process that reused the number. */
export function isOurServer(pid: number, commandOf: (pid: number) => string | null = processCommand): boolean {
  try {
    process.kill(pid, 0)
  } catch {
    // Gone, or owned by another user (EPERM): not our server either way.
    return false
  }
  return commandOf(pid)?.includes('scripts/serve.ts') ?? false
}

function processCommand(pid: number): string | null {
  try {
    return execFileSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' }).trim()
  } catch {
    return null
  }
}

/** The running server, or null; a stale PID file is cleaned up on the way. */
export function runningServer(file: string, check: (pid: number) => boolean = isOurServer): ServerRecord | null {
  const record = readRecord(file)
  if (!record) return null
  if (check(record.pid)) return record
  removeRecord(file)
  return null
}

export async function waitUntil(test: () => Promise<boolean> | boolean, timeoutMs: number, stepMs = 250): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await test()) return true
    await new Promise((resolve) => setTimeout(resolve, stepMs))
  }
  return test()
}

export async function answers(port: number): Promise<boolean> {
  try {
    await fetch(`http://127.0.0.1:${port}/`, { redirect: 'manual', signal: AbortSignal.timeout(2000) })
    return true
  } catch {
    return false
  }
}

export function uptime(startedAt: string, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(startedAt)) / 1000))
  if (Number.isNaN(seconds)) return '?'
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  return hours > 0 ? `${hours} h ${minutes} min` : minutes > 0 ? `${minutes} min` : `${seconds} s`
}
