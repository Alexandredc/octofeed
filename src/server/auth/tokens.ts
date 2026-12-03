// Signed, self-contained tokens for the session and the passkey challenge: nothing kept on the server,
// which suits serverless functions. Format: base64url(JSON payload).base64url(HMAC-SHA256).
import { createHmac, timingSafeEqual } from 'node:crypto'

type Env = Record<string, string | undefined>

export const SESSION_COOKIE = 'octofeed_session'
export const CHALLENGE_COOKIE = 'octofeed_challenge'
export const SESSION_DAYS = 30
export const CHALLENGE_MINUTES = 5

export interface AuthConfig {
  origin: string
  rpID: string
  secret: string
  /** Lets the first passkey be created; once one exists, only a signed-in visitor can add more. */
  setupCode: string | null
}

/**
 * Sign-in is on only where `OCTOFEED_ORIGIN` is set, that is once hosted. On the Mac, the server
 * listens on 127.0.0.1 and needs none.
 */
export function authConfig(env: Env = process.env): AuthConfig | null {
  const origin = env.OCTOFEED_ORIGIN?.trim().replace(/\/+$/, '')
  if (!origin) return null
  const secret = env.OCTOFEED_SESSION_SECRET?.trim() ?? ''
  if (secret.length < 32) throw new Error('OCTOFEED_SESSION_SECRET must be set, 32 characters or more, when OCTOFEED_ORIGIN is')
  return { origin, rpID: new URL(origin).hostname, secret, setupCode: env.OCTOFEED_SETUP_CODE?.trim() || null }
}

type Payload = { kind: 'session'; exp: number } | { kind: 'challenge'; challenge: string; purpose: 'register' | 'login'; exp: number }

const sign = (body: string, secret: string) => createHmac('sha256', secret).update(body).digest('base64url')

export function signToken(payload: Payload, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${body}.${sign(body, secret)}`
}

export function readToken(token: string | null | undefined, secret: string, now: number = Date.now()): Payload | null {
  if (!token) return null
  const [body, mac] = token.split('.')
  if (!body || !mac) return null
  const expected = Buffer.from(sign(body, secret))
  const given = Buffer.from(mac)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Payload
    return typeof payload.exp === 'number' && payload.exp > now ? payload : null
  } catch {
    return null
  }
}

export function sessionToken(secret: string, now: number = Date.now()): string {
  return signToken({ kind: 'session', exp: now + SESSION_DAYS * 86_400_000 }, secret)
}

export function isSession(token: string | null | undefined, secret: string, now?: number): boolean {
  return readToken(token, secret, now)?.kind === 'session'
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null
  for (const part of header.split(';')) {
    const at = part.indexOf('=')
    if (at > 0 && part.slice(0, at).trim() === name) return decodeURIComponent(part.slice(at + 1).trim())
  }
  return null
}

export type Access = 'allow' | 'redirect' | 'unauthorized'

/** What the request middleware does with a request, once hosted. */
export function accessFor(request: { signedIn: boolean; handlerType: 'serverFn' | 'router'; pathname: string; publicFunction?: boolean }): Access {
  if (request.signedIn) return 'allow'
  if (request.handlerType === 'serverFn') return request.publicFunction ? 'allow' : 'unauthorized'
  // The cron route checks its own secret.
  if (request.pathname === '/login' || request.pathname.startsWith('/api/cron/')) return 'allow'
  return 'redirect'
}
