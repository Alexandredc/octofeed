import { describe, expect, it, vi } from 'vitest'

import { DockerError, getRsshubState, installRsshub, RSSHUB_CONTAINER } from './docker.server.ts'
import type { DockerRunner, Probe } from './docker.server.ts'

const TOKEN = 'a'.repeat(40)

/** Fake Docker CLI: answers `ps` from the given containers and records every call. */
function fakeDocker(containers: { name: string; image: string; state: string; port?: boolean }[] = []) {
  const calls: { args: string[]; env?: Record<string, string> }[] = []
  const docker = vi.fn<DockerRunner>(async (args, options) => {
    calls.push({ args, env: options?.env })
    if (args[0] === 'ps' && args.includes('-a')) {
      return { stdout: containers.filter((c) => c.name === RSSHUB_CONTAINER).map((c) => c.state).join('\n') }
    }
    if (args[0] === 'ps') {
      return { stdout: containers.filter((c) => c.port).map((c) => `${c.name}|${c.image}`).join('\n') }
    }
    return { stdout: '' }
  })
  return { docker, calls }
}

const up: Probe = async () => 200

describe('getRsshubState', () => {
  it('reports a Docker that is not running', async () => {
    const docker: DockerRunner = async () => {
      throw new DockerError('not_running', 'Cannot connect to the Docker daemon')
    }
    expect(await getRsshubState(docker, up)).toEqual({ docker: 'not_running' })
  })

  it('reports another container on the RSSHub port', async () => {
    const { docker } = fakeDocker([{ name: 'rsshub', image: 'diygod/rsshub', state: 'running', port: true }])
    expect(await getRsshubState(docker, up)).toEqual({
      docker: 'ok',
      container: null,
      portTakenBy: { name: 'rsshub', image: 'diygod/rsshub' },
      reachable: true,
    })
  })
})

describe('installRsshub', () => {
  it('rejects anything that is not an auth_token without calling Docker', async () => {
    const { docker } = fakeDocker()
    expect(await installRsshub({ token: 'not a token', replaceOther: false, docker, probe: up })).toEqual({
      ok: false,
      error: 'invalid_token',
    })
    expect(docker).not.toHaveBeenCalled()
  })

  it('runs the container on localhost with the token in the environment only', async () => {
    const { docker, calls } = fakeDocker()
    const result = await installRsshub({ token: ` ${TOKEN} `, replaceOther: false, docker, probe: up, sleep: async () => {} })

    expect(result).toEqual({ ok: true, tokenAccepted: true })
    const run = calls.find((call) => call.args[0] === 'run')!
    expect(run.args).toContain('127.0.0.1:1200:1200')
    expect(run.args.join(' ')).not.toContain(TOKEN)
    expect(run.env).toEqual({ TWITTER_AUTH_TOKEN: TOKEN })
  })

  it('replaces another RSSHub only when asked', async () => {
    const containers = [{ name: 'rsshub', image: 'diygod/rsshub', state: 'running', port: true }]
    const refused = fakeDocker(containers)
    expect(await installRsshub({ token: TOKEN, replaceOther: false, docker: refused.docker, probe: up })).toEqual({
      ok: false,
      error: 'port_taken',
      detail: 'rsshub',
    })

    const agreed = fakeDocker(containers)
    await installRsshub({ token: TOKEN, replaceOther: true, docker: agreed.docker, probe: up, sleep: async () => {} })
    expect(agreed.calls.map((call) => call.args.join(' '))).toContain('rm -f rsshub')
  })

  it('never removes a container that is not RSSHub', async () => {
    const { docker, calls } = fakeDocker([{ name: 'my-api', image: 'node:22', state: 'running', port: true }])
    const result = await installRsshub({ token: TOKEN, replaceOther: true, docker, probe: up })
    expect(result).toMatchObject({ ok: false, error: 'port_taken' })
    expect(calls.some((call) => call.args[0] === 'rm')).toBe(false)
  })

  it('says when X refuses the token', async () => {
    const { docker } = fakeDocker()
    const probe: Probe = async (url) => (url.includes('/twitter/') ? 503 : 200)
    expect(await installRsshub({ token: TOKEN, replaceOther: false, docker, probe, sleep: async () => {} })).toEqual({
      ok: true,
      tokenAccepted: false,
    })
  })
})
