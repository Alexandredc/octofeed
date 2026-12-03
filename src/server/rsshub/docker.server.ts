import { execFile } from 'node:child_process'

/**
 * Runs RSSHub in Docker for the X sources, so the user only pastes their X session token.
 * The token goes to Docker through the environment (never on the command line, never in the
 * database): the container keeps it, and pasting a new one recreates the container.
 */

export const RSSHUB_CONTAINER = 'octofeed-rsshub'
export const RSSHUB_IMAGE = 'diygod/rsshub'
export const RSSHUB_PORT = 1200
export const RSSHUB_URL = `http://localhost:${RSSHUB_PORT}`

/** X `auth_token` cookies are 40 hexadecimal characters. */
export const X_TOKEN_PATTERN = /^[0-9a-f]{40}$/i

/** Where Docker Desktop and Homebrew put the CLI on macOS, when the dev server's PATH lacks it. */
const EXTRA_PATHS = ['/usr/local/bin', '/opt/homebrew/bin', '/Applications/Docker.app/Contents/Resources/bin']

export interface DockerResult {
  stdout: string
}

export type DockerRunner = (args: string[], options?: { env?: Record<string, string>; timeoutMs?: number }) => Promise<DockerResult>

// No parameter property: scripts/relay.ts runs this file under Node, which only strips types.
export class DockerError extends Error {
  readonly code: 'not_installed' | 'not_running' | 'failed'

  constructor(code: 'not_installed' | 'not_running' | 'failed', message: string) {
    super(message)
    this.code = code
  }
}

export const runDocker: DockerRunner = (args, options = {}) =>
  new Promise((resolve, reject) => {
    const path = [process.env.PATH ?? '', ...EXTRA_PATHS].filter(Boolean).join(':')
    execFile(
      'docker',
      args,
      { env: { ...process.env, PATH: path, ...options.env }, timeout: options.timeoutMs ?? 30_000, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (!error) return resolve({ stdout: stdout.toString() })
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return reject(new DockerError('not_installed', 'Docker is not installed'))
        const detail = stderr.toString().trim() || error.message
        if (/Cannot connect to the Docker daemon|Is the docker daemon running|docker daemon is not running/i.test(detail)) {
          return reject(new DockerError('not_running', detail))
        }
        reject(new DockerError('failed', detail))
      },
    )
  })

export type RsshubState =
  | { docker: 'not_installed' | 'not_running' }
  | {
      docker: 'ok'
      /** State of Octofeed's own container, null when it does not exist. */
      container: string | null
      /** Another container already publishing the RSSHub port. */
      portTakenBy: { name: string; image: string } | null
      reachable: boolean
    }

export type Probe = (url: string, timeoutMs: number) => Promise<number | null>

export const probeUrl: Probe = async (url, timeoutMs) => {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
    return response.status
  } catch {
    return null
  }
}

async function dockerState(docker: DockerRunner): Promise<RsshubState['docker']> {
  try {
    await docker(['version', '--format', '{{.Server.Version}}'])
    return 'ok'
  } catch (error) {
    if (error instanceof DockerError && error.code !== 'failed') return error.code
    throw error
  }
}

export async function getRsshubState(docker: DockerRunner = runDocker, probe: Probe = probeUrl): Promise<RsshubState> {
  const state = await dockerState(docker)
  if (state !== 'ok') return { docker: state }

  const own = await docker(['ps', '-a', '--filter', `name=^${RSSHUB_CONTAINER}$`, '--format', '{{.State}}'])
  const onPort = await docker(['ps', '--filter', `publish=${RSSHUB_PORT}`, '--format', '{{.Names}}|{{.Image}}'])
  const other = onPort.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name = '', image = ''] = line.split('|')
      return { name, image }
    })
    .find((entry) => entry.name !== RSSHUB_CONTAINER)

  return {
    docker: 'ok',
    container: own.stdout.trim() || null,
    portTakenBy: other ?? null,
    reachable: (await probe(RSSHUB_URL, 3000)) !== null,
  }
}

export type InstallResult =
  | { ok: true; tokenAccepted: boolean | null }
  | { ok: false; error: 'demo' | 'invalid_token' | 'not_installed' | 'not_running' | 'port_taken' | 'not_ready' | 'failed'; detail?: string }

export interface InstallOptions {
  token: string
  /** Replace another RSSHub container that already uses the port (for example one started by hand). */
  replaceOther: boolean
  /** The hosted site's origin, when there is one (OCTOFEED_HOSTED_URL). */
  allowOrigin?: string | null
  docker?: DockerRunner
  probe?: Probe
  sleep?: (ms: number) => Promise<void>
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Pulls the image if needed, (re)creates the container with the token, waits until it answers. */
export async function installRsshub(options: InstallOptions): Promise<InstallResult> {
  const docker = options.docker ?? runDocker
  const probe = options.probe ?? probeUrl
  const sleep = options.sleep ?? wait
  const token = options.token.trim()
  if (!X_TOKEN_PATTERN.test(token)) return { ok: false, error: 'invalid_token' }

  try {
    const state = await getRsshubState(docker, async () => null)
    if (state.docker !== 'ok') return { ok: false, error: state.docker }

    if (state.portTakenBy) {
      // Only another RSSHub is ever removed, and only when the user agreed to it.
      const isRsshub = state.portTakenBy.image.split(':')[0]?.endsWith('rsshub') ?? false
      if (!options.replaceOther || !isRsshub) return { ok: false, error: 'port_taken', detail: state.portTakenBy.name }
      await docker(['rm', '-f', state.portTakenBy.name])
    }
    if (state.container) await docker(['rm', '-f', RSSHUB_CONTAINER])

    await docker(['pull', RSSHUB_IMAGE], { timeoutMs: 15 * 60_000 })
    // Once Octofeed is hosted, its pages read RSSHub from this Mac (the X relay): RSSHub must allow that origin.
    const allowOrigin = options.allowOrigin ?? null
    await docker(
      [
        'run', '-d',
        '--name', RSSHUB_CONTAINER,
        '--restart', 'unless-stopped',
        '-p', `127.0.0.1:${RSSHUB_PORT}:1200`,
        '-e', 'TWITTER_AUTH_TOKEN',
        ...(allowOrigin ? ['-e', 'ALLOW_ORIGIN'] : []),
        RSSHUB_IMAGE,
      ],
      { env: { TWITTER_AUTH_TOKEN: token, ...(allowOrigin && { ALLOW_ORIGIN: allowOrigin }) }, timeoutMs: 60_000 },
    )
  } catch (error) {
    if (error instanceof DockerError) return { ok: false, error: error.code === 'failed' ? 'failed' : error.code, detail: error.message }
    throw error
  }

  let ready = false
  for (let attempt = 0; attempt < 30 && !ready; attempt++) {
    if (attempt > 0) await sleep(2000)
    ready = (await probe(RSSHUB_URL, 3000)) !== null
  }
  if (!ready) return { ok: false, error: 'not_ready' }

  // One real X request tells whether X accepts the token.
  const status = await probe(`${RSSHUB_URL}/twitter/home_latest?limit=1`, 45_000)
  return { ok: true, tokenAccepted: status === null ? null : status < 400 }
}

export async function stopRsshub(docker: DockerRunner = runDocker): Promise<void> {
  await docker(['rm', '-f', RSSHUB_CONTAINER])
}
