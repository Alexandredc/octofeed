// Production server for the built app: static files from dist/client, everything else to the
// TanStack Start handler in dist/server/server.js. Listens on 127.0.0.1 only.
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, join, normalize, resolve } from 'node:path'
import { Readable } from 'node:stream'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(import.meta.dirname, '..')
const CLIENT_DIR = join(ROOT, 'dist', 'client')
const SERVER_ENTRY = join(ROOT, 'dist', 'server', 'server.js')

const MIME: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
}

/** A file under dist/client for this path, or null; never escapes the folder. */
export function staticFile(pathname: string, clientDir = CLIENT_DIR): string | null {
  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return null
  }
  const file = normalize(join(clientDir, decoded))
  if (!file.startsWith(clientDir + '/') || !existsSync(file) || !statSync(file).isFile()) return null
  return file
}

function toRequest(req: IncomingMessage, port: number): Request {
  const headers = new Headers()
  for (const [name, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) for (const entry of value) headers.append(name, entry)
    else if (value !== undefined) headers.set(name, value)
  }
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
  return new Request(`http://localhost:${port}${req.url ?? '/'}`, {
    method: req.method,
    headers,
    body: hasBody ? (Readable.toWeb(req) as ReadableStream) : undefined,
    // @ts-expect-error Node needs duplex for streamed request bodies.
    duplex: hasBody ? 'half' : undefined,
  })
}

async function sendResponse(res: ServerResponse, response: Response) {
  const headers: Record<string, string | string[]> = {}
  response.headers.forEach((value, name) => {
    if (name !== 'set-cookie') headers[name] = value
  })
  const cookies = response.headers.getSetCookie()
  if (cookies.length) headers['set-cookie'] = cookies
  res.writeHead(response.status, response.statusText, headers)
  if (!response.body) return res.end()
  Readable.fromWeb(response.body as never).pipe(res)
}

type Entry = { fetch: (request: Request) => Promise<Response> }

/** Starts the morning scheduler inside the app right away, instead of on the first page load. */
export async function startBackgroundJobs(entry: Entry, port: number): Promise<void> {
  try {
    const response = await entry.fetch(new Request(`http://localhost:${port}/api/scheduler`, { method: 'POST' }))
    if (!response.ok) console.error(`[octofeed] the scheduler did not start (HTTP ${response.status})`)
  } catch (error) {
    console.error('[octofeed] the scheduler did not start:', error)
  }
}

export async function startServer(port: number): Promise<void> {
  if (!existsSync(SERVER_ENTRY)) throw new Error('No build found: run `octofeed build` first.')
  const entry = (await import(pathToFileURL(SERVER_ENTRY).href)).default as Entry

  const server = createServer(async (req, res) => {
    try {
      const pathname = new URL(req.url ?? '/', 'http://localhost').pathname
      const file = req.method === 'GET' || req.method === 'HEAD' ? staticFile(pathname) : null
      if (file) {
        res.writeHead(200, {
          'content-type': MIME[extname(file)] ?? 'application/octet-stream',
          'cache-control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
        })
        if (req.method === 'HEAD') return res.end()
        return createReadStream(file).pipe(res)
      }
      await sendResponse(res, await entry.fetch(toRequest(req, port)))
    } catch (error) {
      console.error('[octofeed] request failed:', error)
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
      res.end('Internal error')
    }
  })

  await new Promise<void>((resolveListen, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => resolveListen())
  })
  console.log(`Octofeed is running on http://localhost:${port}`)
  await startBackgroundJobs(entry, port)

  // `octofeed stop` sends SIGTERM: finish the requests in flight, then exit.
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      server.close(() => process.exit(0))
      server.closeAllConnections()
      setTimeout(() => process.exit(0), 3000).unref()
    })
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.chdir(ROOT)
  await startServer(Number(process.env.PORT ?? 8128))
}
