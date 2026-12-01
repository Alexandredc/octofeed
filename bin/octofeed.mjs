#!/usr/bin/env node
// The `octofeed` command: start, demo, sync, update, build. Runs from the repository it lives in.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(realpathSync(fileURLToPath(import.meta.url))), '..')
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const ENV_FILE = join(ROOT, '.env')
const SERVER_ENTRY = join(ROOT, 'dist', 'server', 'server.js')
/** Away from the usual 3000/8080, so Octofeed does not clash with other dev servers. */
const DEFAULT_PORT = 8128

if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE)

const HELP = `Octofeed ${pkg.version} — your morning tech watch

Usage: octofeed [command] [options]

Commands:
  start         Start Octofeed (default). Builds it first if needed.
  demo          Start on demo data, without any external call.
  sync          One ingestion pass: due sources + AI analysis (for cron/launchd).
  update        Pull the latest version, install, migrate and rebuild.
  build         Rebuild the app.
  help          Show this help.

Options:
  --port <n>    Port to listen on (default 8128, or PORT in the environment or .env).
  --no-open     Do not open the browser.
  --version     Print the version.`

function fail(message) {
  console.error(`octofeed: ${message}`)
  process.exit(1)
}

function run(command, args, extraEnv = {}) {
  const result = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...extraEnv } })
  if (result.error) fail(`${command} could not start: ${result.error.message}`)
  if (result.status !== 0) process.exit(result.status ?? 1)
}

function node(script, args = [], extraEnv = {}) {
  const envFlag = existsSync(ENV_FILE) ? [`--env-file=${ENV_FILE}`] : []
  run(process.execPath, [...envFlag, join(ROOT, script), ...args], extraEnv)
}

/** Builds when there is no build yet, or when the sources changed since the last one. */
function needsBuild() {
  if (!existsSync(SERVER_ENTRY)) return true
  const built = statSync(SERVER_ENTRY).mtimeMs
  return ['package.json', 'pnpm-lock.yaml', 'src'].some((path) => newestMtime(join(ROOT, path)) > built)
}

function newestMtime(path) {
  if (!existsSync(path)) return 0
  const stats = statSync(path)
  if (!stats.isDirectory()) return stats.mtimeMs
  const out = spawnSync('find', [path, '-type', 'f', '-newer', SERVER_ENTRY, '-print', '-quit'], { encoding: 'utf8' })
  return out.stdout.trim() ? Infinity : 0
}

function build() {
  console.log('octofeed: building…')
  run('pnpm', ['run', '--silent', 'build'])
}

function openBrowser(url) {
  const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open'
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url]
  const child = spawn(opener, args, { stdio: 'ignore', detached: true })
  child.on('error', () => {})
  child.unref()
}

function start({ port, open, demo }) {
  if (needsBuild()) build()
  const extraEnv = { PORT: String(port) }
  if (demo) {
    node('scripts/db-setup.ts', ['--demo-only'])
    Object.assign(extraEnv, { DATABASE_URL: 'file:data/demo.db', OCTOFEED_DEMO: '1' })
  }
  const envFlag = existsSync(ENV_FILE) ? [`--env-file=${ENV_FILE}`] : []
  const server = spawn(process.execPath, [...envFlag, join(ROOT, 'scripts/serve.ts')], {
    cwd: ROOT,
    stdio: ['inherit', 'pipe', 'inherit'],
    env: { ...process.env, ...extraEnv },
  })
  let opened = false
  server.stdout.on('data', (chunk) => {
    process.stdout.write(chunk)
    if (open && !opened && String(chunk).includes('is running on')) {
      opened = true
      openBrowser(`http://localhost:${port}`)
    }
  })
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal))
  server.on('exit', (code) => process.exit(code ?? 0))
}

const args = process.argv.slice(2)
if (args.includes('--version') || args.includes('-v')) {
  console.log(pkg.version)
  process.exit(0)
}
const command = args.find((arg) => !arg.startsWith('-')) ?? 'start'
const portIndex = args.indexOf('--port')
const port = Number(portIndex >= 0 ? args[portIndex + 1] : (process.env.PORT ?? DEFAULT_PORT))
if (!Number.isInteger(port) || port <= 0 || port > 65535) fail('--port expects a number between 1 and 65535')
const open = !args.includes('--no-open')

switch (command) {
  case 'start':
    start({ port, open, demo: false })
    break
  case 'demo':
    start({ port, open, demo: true })
    break
  case 'sync':
    node('scripts/sync.ts')
    break
  case 'build':
    build()
    break
  case 'update':
    run('git', ['pull', '--ff-only'])
    run('pnpm', ['install', '--frozen-lockfile'])
    node('scripts/db-setup.ts')
    build()
    console.log('octofeed: up to date.')
    break
  case 'help':
    console.log(HELP)
    break
  default:
    console.error(`octofeed: unknown command "${command}"\n`)
    console.log(HELP)
    process.exit(1)
}
