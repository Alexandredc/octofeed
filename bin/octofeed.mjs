#!/usr/bin/env node
// The `octofeed` command: start, demo, sync, update, build. Runs from the repository it lives in.
import { spawn, spawnSync } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = join(dirname(realpathSync(fileURLToPath(import.meta.url))), '..')
const daemon = await import(pathToFileURL(join(ROOT, 'scripts', 'daemon.ts')).href)
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const ENV_FILE = join(ROOT, '.env')
const SERVER_ENTRY = join(ROOT, 'dist', 'server', 'server.js')
const PID_FILE = join(ROOT, 'data', 'octofeed.pid')
const LOG_FILE = join(ROOT, 'data', 'octofeed.log')
/** Away from the usual 3000/8080, so Octofeed does not clash with other dev servers. */
const DEFAULT_PORT = 8128

if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE)

const HELP = `Octofeed ${pkg.version} — your morning tech watch

Usage: octofeed [command] [options]

Commands:
  start         Start Octofeed in the background (default). Builds it first if needed.
  demo          Same, on demo data, without any external call.
  stop          Stop the background server.
  restart       Rebuild, then stop and start again on the new build.
  status        Is it running, on which port, since when.
  logs          Show the server log (-f to follow it).
  sync          One ingestion pass: due sources + AI analysis (for cron/launchd).
  relay         X for the hosted Octofeed: RSSHub on this Mac, open to the hosted site
                (relay start | status | stop; --origin <url>, --replace).
  update        Pull the latest version, install, migrate and rebuild.
  build         Rebuild the app.
  help          Show this help.

Options:
  --port <n>    Port to listen on (default 8128, or PORT in the environment or .env).
  --no-open     Do not open the browser.
  --foreground  Keep the server attached to the terminal (Ctrl+C stops it).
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
  return ['package.json', 'pnpm-lock.yaml', 'vite.config.ts', 'public', 'src'].some((path) => newestMtime(join(ROOT, path)) > built)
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

function serverEnv({ port, demo }) {
  const extraEnv = { PORT: String(port) }
  if (demo) {
    node('scripts/db-setup.ts', ['--demo-only'])
    Object.assign(extraEnv, { DATABASE_URL: 'file:data/demo.db', OCTOFEED_DEMO: '1' })
  }
  return { ...process.env, ...extraEnv }
}

function url(port) {
  return `http://localhost:${port}`
}

async function start({ port, open, demo, foreground }) {
  const running = daemon.runningServer(PID_FILE)
  if (running) {
    console.log(`octofeed: already running on ${url(running.port)}${running.demo ? ' (demo)' : ''}. Use \`octofeed restart\` to restart it.`)
    if (open) openBrowser(url(running.port))
    return
  }
  if (await daemon.answers(port)) fail(`port ${port} is already in use by another program. Try \`octofeed --port <another port>\`.`)
  if (needsBuild()) build()
  const env = serverEnv({ port, demo })

  if (foreground) {
    const server = spawn(process.execPath, [join(ROOT, 'scripts/serve.ts')], { cwd: ROOT, stdio: ['inherit', 'pipe', 'inherit'], env })
    let opened = false
    server.stdout.on('data', (chunk) => {
      process.stdout.write(chunk)
      if (open && !opened && String(chunk).includes('is running on')) {
        opened = true
        openBrowser(url(port))
      }
    })
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal))
    server.on('exit', (code) => process.exit(code ?? 0))
    return
  }

  mkdirSync(join(ROOT, 'data'), { recursive: true })
  const log = openSync(LOG_FILE, 'a')
  const server = spawn(process.execPath, [join(ROOT, 'scripts/serve.ts')], { cwd: ROOT, stdio: ['ignore', log, log], env, detached: true })
  closeSync(log)
  let exited = false
  server.on('exit', () => {
    exited = true
  })
  daemon.writeRecord(PID_FILE, { pid: server.pid, port, demo, startedAt: new Date().toISOString() })

  const up = await daemon.waitUntil(async () => exited || (await daemon.answers(port)), 60_000)
  // A crash right after listening (or another program grabbing the port) shows up a moment later.
  await new Promise((resolve) => setTimeout(resolve, 400))
  if (exited || !up || !daemon.isOurServer(server.pid)) {
    daemon.removeRecord(PID_FILE)
    if (!exited) server.kill('SIGTERM')
    console.error('octofeed: the server did not start. Last lines of the log:')
    console.error(tail(LOG_FILE, 15))
    process.exit(1)
  }
  server.unref()
  console.log(`octofeed: running in the background on ${url(port)}${demo ? ' (demo)' : ''}. Stop it with \`octofeed stop\`.`)
  if (open) openBrowser(url(port))
}

async function stop({ quiet = false } = {}) {
  const running = daemon.runningServer(PID_FILE)
  if (!running) {
    if (!quiet) console.log('octofeed: not running.')
    return
  }
  process.kill(running.pid, 'SIGTERM')
  const gone = await daemon.waitUntil(() => !daemon.isOurServer(running.pid), 5000)
  if (!gone) process.kill(running.pid, 'SIGKILL')
  daemon.removeRecord(PID_FILE)
  if (!quiet) console.log('octofeed: stopped.')
}

function status() {
  const running = daemon.runningServer(PID_FILE)
  if (!running) {
    console.log('octofeed: not running.')
    process.exitCode = 3
    return
  }
  console.log(`octofeed: running on ${url(running.port)}${running.demo ? ' (demo)' : ''}, for ${daemon.uptime(running.startedAt)} (pid ${running.pid}).`)
}

function tail(file, lines) {
  if (!existsSync(file)) return '(no log yet)'
  return readFileSync(file, 'utf8').trimEnd().split('\n').slice(-lines).join('\n')
}

function logs(follow) {
  if (!existsSync(LOG_FILE)) {
    console.log('octofeed: no log yet.')
    return
  }
  if (!follow) {
    console.log(tail(LOG_FILE, 50))
    return
  }
  const child = spawn('tail', ['-n', '50', '-f', LOG_FILE], { stdio: 'inherit' })
  process.on('SIGINT', () => child.kill('SIGINT'))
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
const foreground = args.includes('--foreground')

switch (command) {
  case 'start':
    await start({ port, open, demo: false, foreground })
    break
  case 'demo':
    await start({ port, open, demo: true, foreground })
    break
  case 'relay':
    // Everything after "relay" goes to the relay script (start, status, stop and their options).
    node('scripts/relay.ts', args.slice(args.indexOf('relay') + 1))
    break
  case 'stop':
    await stop()
    break
  case 'restart': {
    const previous = daemon.runningServer(PID_FILE)
    // Built before stopping: the server keeps answering meanwhile, and a failed build leaves it running.
    build()
    await stop({ quiet: true })
    await start({
      port: portIndex >= 0 || process.env.PORT ? port : (previous?.port ?? port),
      open: false,
      demo: args.includes('--demo') || (previous?.demo ?? false),
      foreground,
    })
    break
  }
  case 'status':
    status()
    break
  case 'logs':
    logs(args.includes('-f') || args.includes('--follow'))
    break
  case 'sync':
    node('scripts/sync.ts')
    break
  case 'build':
    build()
    break
  case 'update': {
    const previous = daemon.runningServer(PID_FILE)
    run('git', ['pull', '--ff-only'])
    run('pnpm', ['install', '--frozen-lockfile'])
    node('scripts/db-setup.ts')
    build()
    console.log('octofeed: up to date.')
    if (previous) {
      await stop({ quiet: true })
      await start({ port: previous.port, open: false, demo: previous.demo, foreground: false })
    }
    break
  }
  case 'help':
    console.log(HELP)
    break
  default:
    console.error(`octofeed: unknown command "${command}"\n`)
    console.log(HELP)
    process.exit(1)
}
