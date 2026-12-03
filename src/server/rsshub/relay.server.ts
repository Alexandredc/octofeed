// The Mac side of the X relay: RSSHub in Docker, answering the hosted Octofeed's pages (CORS),
// which fetch the X feeds from http://localhost and hand them to the server.
import { DockerError, probeUrl, RSSHUB_CONTAINER, RSSHUB_IMAGE, RSSHUB_PORT, RSSHUB_URL, runDocker } from './docker.server.ts'
import type { DockerRunner, Probe } from './docker.server.ts'

/** The hosted site's origin, the only one RSSHub answers to besides itself. */
export function hostedOrigin(value: string | undefined): string | null {
  if (!value?.trim()) return null
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' || url.hostname === 'localhost' ? url.origin : null
  } catch {
    return null
  }
}

interface Container {
  name: string
  image: string
  running: boolean
  env: Record<string, string>
}

async function inspect(docker: DockerRunner, name: string): Promise<Container | null> {
  try {
    const { stdout } = await docker(['inspect', name, '--format', '{{json .}}'])
    const data = JSON.parse(stdout) as { Name: string; Config: { Image: string; Env: string[] | null }; State: { Running: boolean } }
    const env: Record<string, string> = {}
    for (const entry of data.Config.Env ?? []) {
      const at = entry.indexOf('=')
      if (at > 0) env[entry.slice(0, at)] = entry.slice(at + 1)
    }
    return { name: data.Name.replace(/^\//, ''), image: data.Config.Image, running: data.State.Running, env }
  } catch {
    return null
  }
}

/** Octofeed's container, else another RSSHub container publishing the port (one started by hand). */
async function findRsshub(docker: DockerRunner): Promise<{ own: Container | null; other: Container | null }> {
  const own = await inspect(docker, RSSHUB_CONTAINER)
  const { stdout } = await docker(['ps', '-a', '--filter', `publish=${RSSHUB_PORT}`, '--format', '{{.Names}}'])
  const otherName = stdout
    .split('\n')
    .map((line) => line.trim())
    .find((name) => name && name !== RSSHUB_CONTAINER)
  return { own, other: otherName ? await inspect(docker, otherName) : null }
}

const isRsshubImage = (image: string) => image.split(':')[0]?.endsWith('rsshub') ?? false

export type CorsCheck = (origin: string) => Promise<string | null>

/** The Access-Control-Allow-Origin RSSHub sends back to a page of `origin`. */
export const checkCors: CorsCheck = async (origin) => {
  try {
    const response = await fetch(`${RSSHUB_URL}/`, { headers: { Origin: origin }, signal: AbortSignal.timeout(5000) })
    return response.headers.get('access-control-allow-origin')
  } catch {
    return null
  }
}

export interface RelayStatus {
  docker: 'ok' | 'not_installed' | 'not_running'
  container: { name: string; running: boolean; allowOrigin: string | null; hasToken: boolean } | null
  /** What RSSHub answers to the hosted site: equal to the origin when the relay can work. */
  corsAnswer: string | null
}

export async function relayStatus(origin: string | null, deps: { docker?: DockerRunner; cors?: CorsCheck } = {}): Promise<RelayStatus> {
  const docker = deps.docker ?? runDocker
  try {
    await docker(['version', '--format', '{{.Server.Version}}'])
  } catch (error) {
    if (error instanceof DockerError && error.code !== 'failed') return { docker: error.code, container: null, corsAnswer: null }
    throw error
  }
  const { own, other } = await findRsshub(docker)
  const found = own ?? (other && isRsshubImage(other.image) ? other : null)
  return {
    docker: 'ok',
    container: found
      ? { name: found.name, running: found.running, allowOrigin: found.env.ALLOW_ORIGIN ?? null, hasToken: Boolean(found.env.TWITTER_AUTH_TOKEN) }
      : null,
    corsAnswer: origin && found?.running ? await (deps.cors ?? checkCors)(origin) : null,
  }
}

export type StartResult =
  | { ok: true; recreated: boolean }
  | { ok: false; error: 'not_installed' | 'not_running' | 'no_token' | 'port_taken' | 'not_ready' | 'cors' | 'failed'; detail?: string }

export interface StartOptions {
  origin: string
  /** Replace another RSSHub container that holds the port, such as one started by hand. */
  replace: boolean
  /** Used when no container holds a token yet. */
  token?: string
  docker?: DockerRunner
  probe?: Probe
  cors?: CorsCheck
  sleep?: (ms: number) => Promise<void>
}

/**
 * Makes sure RSSHub runs, answers `origin`, and restarts with Docker. An existing container keeps its X token:
 * it moves to the new one through the environment, never on the command line, and is never printed.
 */
export async function startRelay(options: StartOptions): Promise<StartResult> {
  const docker = options.docker ?? runDocker
  const probe = options.probe ?? probeUrl
  const cors = options.cors ?? checkCors
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))
  let recreated = false

  try {
    await docker(['version', '--format', '{{.Server.Version}}'])
    const { own, other } = await findRsshub(docker)

    if (own && own.env.ALLOW_ORIGIN === options.origin && !other) {
      if (!own.running) await docker(['start', RSSHUB_CONTAINER])
    } else {
      const token = own?.env.TWITTER_AUTH_TOKEN ?? (other && isRsshubImage(other.image) ? other.env.TWITTER_AUTH_TOKEN : undefined) ?? options.token
      if (!token) return { ok: false, error: 'no_token' }
      if (other) {
        if (!options.replace || !isRsshubImage(other.image)) return { ok: false, error: 'port_taken', detail: other.name }
        await docker(['rm', '-f', other.name])
      }
      if (own) await docker(['rm', '-f', RSSHUB_CONTAINER])
      await docker(
        [
          'run', '-d',
          '--name', RSSHUB_CONTAINER,
          '--restart', 'unless-stopped',
          '-p', `127.0.0.1:${RSSHUB_PORT}:1200`,
          '-e', 'TWITTER_AUTH_TOKEN',
          '-e', 'ALLOW_ORIGIN',
          RSSHUB_IMAGE,
        ],
        { env: { TWITTER_AUTH_TOKEN: token, ALLOW_ORIGIN: options.origin }, timeoutMs: 15 * 60_000 },
      )
      recreated = true
    }
  } catch (error) {
    if (error instanceof DockerError) return { ok: false, error: error.code, detail: error.message }
    throw error
  }

  let ready = false
  for (let attempt = 0; attempt < 30 && !ready; attempt++) {
    if (attempt > 0) await sleep(2000)
    ready = (await probe(RSSHUB_URL, 3000)) !== null
  }
  if (!ready) return { ok: false, error: 'not_ready' }
  const answer = await cors(options.origin)
  if (answer !== options.origin) return { ok: false, error: 'cors', detail: answer ?? 'no header' }
  return { ok: true, recreated }
}

export async function stopRelay(docker: DockerRunner = runDocker): Promise<void> {
  await docker(['stop', RSSHUB_CONTAINER])
}
