import { describe, expect, it, vi } from 'vitest'

import type { DockerRunner } from './docker.server.ts'
import { hostedOrigin, relayStatus, startRelay } from './relay.server.ts'

const ORIGIN = 'https://feed.example.com'

interface FakeContainer {
  image: string
  running: boolean
  env: string[]
  port?: boolean
}

/** A fake `docker` CLI over a set of containers; records the calls, with the environment they got. */
function fakeDocker(containers: Record<string, FakeContainer>) {
  const calls: { args: string[]; env?: Record<string, string> }[] = []
  const docker: DockerRunner = async (args, options) => {
    calls.push({ args, env: options?.env })
    const [command, name] = args
    if (command === 'version') return { stdout: '27.0' }
    if (command === 'inspect') {
      const container = containers[name!]
      if (!container) throw new Error('No such object')
      return { stdout: JSON.stringify({ Name: `/${name}`, Config: { Image: container.image, Env: container.env }, State: { Running: container.running } }) }
    }
    if (command === 'ps') return { stdout: Object.entries(containers).filter(([, c]) => c.port).map(([n]) => n).join('\n') }
    if (command === 'rm') delete containers[args[2]!]
    if (command === 'run') containers['octofeed-rsshub'] = { image: 'diygod/rsshub', running: true, port: true, env: ['TWITTER_AUTH_TOKEN=x', `ALLOW_ORIGIN=${options?.env?.ALLOW_ORIGIN}`] }
    return { stdout: '' }
  }
  return { docker, calls }
}

const ready = async () => 200
const corsOk = async (origin: string) => origin

describe('hostedOrigin', () => {
  it('keeps the origin of an https address only', () => {
    expect(hostedOrigin('https://feed.example.com/session')).toBe(ORIGIN)
    expect(hostedOrigin('http://feed.example.com')).toBeNull()
    expect(hostedOrigin('not a url')).toBeNull()
    expect(hostedOrigin(undefined)).toBeNull()
  })
})

describe('startRelay', () => {
  it('replaces a hand-started RSSHub, keeping its X token out of the command line', async () => {
    const { docker, calls } = fakeDocker({ rsshub: { image: 'diygod/rsshub', running: true, port: true, env: ['PATH=/bin', 'TWITTER_AUTH_TOKEN=abc123'] } })
    expect(await startRelay({ origin: ORIGIN, replace: false, docker, probe: ready, cors: corsOk, sleep: async () => {} })).toEqual({
      ok: false,
      error: 'port_taken',
      detail: 'rsshub',
    })

    const result = await startRelay({ origin: ORIGIN, replace: true, docker, probe: ready, cors: corsOk, sleep: async () => {} })
    expect(result).toEqual({ ok: true, recreated: true })
    const run = calls.find((call) => call.args[0] === 'run')!
    expect(run.args).toEqual(expect.arrayContaining(['--restart', 'unless-stopped', '-p', '127.0.0.1:1200:1200', '-e', 'TWITTER_AUTH_TOKEN', '-e', 'ALLOW_ORIGIN']))
    expect(run.args.join(' ')).not.toContain('abc123')
    expect(run.env).toEqual({ TWITTER_AUTH_TOKEN: 'abc123', ALLOW_ORIGIN: ORIGIN })
    expect(calls.some((call) => call.args.join(' ') === 'rm -f rsshub')).toBe(true)
  })

  it('leaves a container that already answers the site as it is, starting it if stopped', async () => {
    const { docker, calls } = fakeDocker({
      'octofeed-rsshub': { image: 'diygod/rsshub', running: false, port: true, env: ['TWITTER_AUTH_TOKEN=abc', `ALLOW_ORIGIN=${ORIGIN}`] },
    })
    expect(await startRelay({ origin: ORIGIN, replace: false, docker, probe: ready, cors: corsOk, sleep: async () => {} })).toEqual({ ok: true, recreated: false })
    expect(calls.map((call) => call.args[0])).not.toContain('run')
    expect(calls.some((call) => call.args.join(' ') === 'start octofeed-rsshub')).toBe(true)
  })

  it('needs an X token when there is no container to take it from', async () => {
    const { docker } = fakeDocker({})
    expect(await startRelay({ origin: ORIGIN, replace: false, docker, probe: ready, cors: corsOk })).toEqual({ ok: false, error: 'no_token' })
  })

  it('says so when RSSHub does not answer the site', async () => {
    const { docker } = fakeDocker({})
    const result = await startRelay({ origin: ORIGIN, replace: false, token: 'abc', docker, probe: ready, cors: async () => 'localhost:1200', sleep: async () => {} })
    expect(result).toEqual({ ok: false, error: 'cors', detail: 'localhost:1200' })
  })
})

describe('relayStatus', () => {
  it('reports the container, its token and what it answers the site, without the token itself', async () => {
    const { docker } = fakeDocker({ rsshub: { image: 'diygod/rsshub:latest', running: true, port: true, env: ['TWITTER_AUTH_TOKEN=secret'] } })
    const cors = vi.fn(async () => 'localhost:1200')
    const state = await relayStatus(ORIGIN, { docker, cors })
    expect(state).toEqual({ docker: 'ok', container: { name: 'rsshub', running: true, allowOrigin: null, hasToken: true }, corsAnswer: 'localhost:1200' })
    expect(JSON.stringify(state)).not.toContain('secret')
  })
})
