import { describe, expect, it } from 'vitest'

import { accessFor, authConfig, isSession, readCookie, readToken, sessionToken, signToken } from './tokens.ts'

const SECRET = 'x'.repeat(40)

describe('authConfig', () => {
  it('stays off without OCTOFEED_ORIGIN, as on the Mac', () => {
    expect(authConfig({})).toBeNull()
  })

  it('needs a long session secret once on', () => {
    expect(() => authConfig({ OCTOFEED_ORIGIN: 'https://octofeed.vercel.app', OCTOFEED_SESSION_SECRET: 'short' })).toThrow('OCTOFEED_SESSION_SECRET')
    expect(authConfig({ OCTOFEED_ORIGIN: 'https://octofeed.vercel.app/', OCTOFEED_SESSION_SECRET: SECRET, OCTOFEED_SETUP_CODE: ' 1234 ' })).toEqual({
      origin: 'https://octofeed.vercel.app',
      rpID: 'octofeed.vercel.app',
      secret: SECRET,
      setupCode: '1234',
    })
  })
})

describe('signed tokens', () => {
  it('reads back a session until it expires', () => {
    const token = sessionToken(SECRET, 1_000)
    expect(isSession(token, SECRET, 2_000)).toBe(true)
    expect(isSession(token, SECRET, 1_000 + 31 * 86_400_000)).toBe(false)
  })

  it('refuses a token signed with another secret or changed', () => {
    const token = signToken({ kind: 'session', exp: Date.now() + 60_000 }, SECRET)
    expect(readToken(token, 'y'.repeat(40))).toBeNull()
    const [body, mac] = token.split('.')
    const forged = Buffer.from(JSON.stringify({ kind: 'session', exp: Date.now() + 9e12 })).toString('base64url')
    expect(readToken(`${forged}.${mac}`, SECRET)).toBeNull()
    expect(readToken(`${body}.`, SECRET)).toBeNull()
    expect(readToken('garbage', SECRET)).toBeNull()
  })

  it('keeps a challenge apart from a session', () => {
    const token = signToken({ kind: 'challenge', challenge: 'abc', purpose: 'login', exp: Date.now() + 60_000 }, SECRET)
    expect(isSession(token, SECRET)).toBe(false)
    expect(readToken(token, SECRET)).toMatchObject({ kind: 'challenge', challenge: 'abc' })
  })

  it('reads a cookie from the header', () => {
    expect(readCookie('theme=dark; octofeed_session=a.b%3D', 'octofeed_session')).toBe('a.b=')
    expect(readCookie(null, 'octofeed_session')).toBeNull()
  })
})

describe('accessFor', () => {
  it('lets a signed-in visitor through', () => {
    expect(accessFor({ signedIn: true, handlerType: 'serverFn', pathname: '/_serverFn/x' })).toBe('allow')
  })

  it('opens only the public server functions before signing in', () => {
    expect(accessFor({ signedIn: false, handlerType: 'serverFn', pathname: '/_serverFn/a', publicFunction: true })).toBe('allow')
    expect(accessFor({ signedIn: false, handlerType: 'serverFn', pathname: '/_serverFn/c', publicFunction: false })).toBe('unauthorized')
    expect(accessFor({ signedIn: false, handlerType: 'serverFn', pathname: '/_serverFn/d' })).toBe('unauthorized')
  })

  it('sends pages to the sign-in, except the sign-in itself and the cron', () => {
    expect(accessFor({ signedIn: false, handlerType: 'router', pathname: '/list' })).toBe('redirect')
    expect(accessFor({ signedIn: false, handlerType: 'router', pathname: '/login' })).toBe('allow')
    expect(accessFor({ signedIn: false, handlerType: 'router', pathname: '/api/cron/ingest' })).toBe('allow')
    expect(accessFor({ signedIn: false, handlerType: 'router', pathname: '/api/matinal/1/0' })).toBe('redirect')
  })
})
