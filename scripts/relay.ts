// `octofeed relay`: the Mac side of the X relay for the hosted Octofeed. RSSHub runs in Docker and answers
// the hosted site's pages, which fetch the X feeds from http://localhost while they are open on this Mac.
import { spawn } from 'node:child_process'

import { RSSHUB_URL } from '../src/server/rsshub/docker.server.ts'
import { hostedOrigin, relayStatus, startRelay, stopRelay } from '../src/server/rsshub/relay.server.ts'

const args = process.argv.slice(2)
const sub = args.find((arg) => !arg.startsWith('-')) ?? 'start'
const originFlag = args.indexOf('--origin')
const origin = hostedOrigin(originFlag >= 0 ? args[originFlag + 1] : process.env.OCTOFEED_HOSTED_URL)

function fail(message: string): never {
  console.error(`octofeed relay: ${message}`)
  process.exit(1)
}

const DOCKER = {
  not_installed: 'Docker is not installed. Install Docker Desktop or OrbStack, then try again.',
  not_running: 'Docker is not running. Start Docker Desktop or OrbStack, then try again.',
}

switch (sub) {
  case 'start': {
    if (!origin) fail('set OCTOFEED_HOSTED_URL in .env (for example https://feed.example.com), or pass --origin <url>.')
    console.log(`octofeed relay: starting RSSHub for ${origin}…`)
    const result = await startRelay({ origin, replace: args.includes('--replace'), token: process.env.TWITTER_AUTH_TOKEN })
    if (!result.ok) {
      if (result.error === 'not_installed' || result.error === 'not_running') fail(DOCKER[result.error])
      if (result.error === 'no_token') fail('no X token yet: set it up once in Settings › Sources › X, or put TWITTER_AUTH_TOKEN in .env.')
      if (result.error === 'port_taken')
        fail(`another container, "${result.detail}", holds port 1200. Run \`octofeed relay start --replace\` to replace it (its X token is kept).`)
      if (result.error === 'not_ready') fail(`RSSHub did not answer on ${RSSHUB_URL}. Check \`docker logs octofeed-rsshub\`.`)
      if (result.error === 'cors') fail(`RSSHub answers "${result.detail}" instead of ${origin}: the hosted pages could not read it.`)
      fail(result.detail ?? 'Docker failed.')
    }
    console.log(`octofeed relay: RSSHub ${result.recreated ? 'set up' : 'already running'} on ${RSSHUB_URL}, open to ${origin}. It restarts with Docker.`)
    console.log('octofeed relay: X now updates whenever Octofeed is open in a browser on this Mac (Chrome or Firefox; Safari blocks it).')
    if (!args.includes('--no-open')) spawn('open', [`${origin}/session`], { stdio: 'ignore', detached: true }).unref()
    break
  }
  case 'status': {
    const state = await relayStatus(origin)
    if (state.docker !== 'ok') fail(DOCKER[state.docker])
    if (!state.container) {
      console.log('octofeed relay: no RSSHub container. Run `octofeed relay start`.')
      process.exitCode = 3
      break
    }
    const { container } = state
    console.log(`RSSHub        ${container.name}, ${container.running ? 'running' : 'stopped'} on ${RSSHUB_URL}`)
    console.log(`X token       ${container.hasToken ? 'set' : 'missing'}`)
    console.log(`Open to       ${container.allowOrigin ?? '(this machine only)'}`)
    if (origin) console.log(`Hosted site   ${origin}: ${state.corsAnswer === origin ? 'can read RSSHub' : 'cannot read RSSHub yet, run `octofeed relay start`'}`)
    if (!container.running || (origin && state.corsAnswer !== origin)) process.exitCode = 3
    break
  }
  case 'stop':
    await stopRelay().catch((error: unknown) => fail(error instanceof Error ? error.message : String(error)))
    console.log('octofeed relay: RSSHub stopped. `octofeed relay start` brings it back.')
    break
  default:
    fail(`unknown command "${sub}". Use start, status or stop.`)
}
