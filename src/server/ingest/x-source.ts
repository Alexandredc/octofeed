// X accounts and lists are read through a self-hosted RSSHub instance.

export type XTarget = { kind: 'user' | 'list'; id: string } | { kind: 'home' }

/** The "Following" timeline of the account signed in to RSSHub. */
export const X_HOME_URL = 'https://x.com/home'

/** Recognises x.com / twitter.com account, list and home URLs, and bare @handles. */
export function parseXTarget(input: string): XTarget | null {
  const value = input.trim()
  const handle = /^@([A-Za-z0-9_]{1,15})$/.exec(value)
  if (handle?.[1]) return { kind: 'user', id: handle[1] }

  let url: URL
  try {
    url = new URL(value.includes('://') ? value : `https://${value}`)
  } catch {
    return null
  }
  if (!/^(www\.)?(x|twitter)\.com$/i.test(url.hostname)) return null

  const parts = url.pathname.split('/').filter(Boolean)
  if (parts.length === 1 && parts[0] === 'home') return { kind: 'home' }
  if (parts[0] === 'i' && parts[1] === 'lists' && parts[2]) return { kind: 'list', id: parts[2] }
  if (parts.length === 1 && parts[0] && /^[A-Za-z0-9_]{1,15}$/.test(parts[0])) {
    return { kind: 'user', id: parts[0] }
  }
  return null
}

export function rsshubFeedUrl(rsshubUrl: string, target: XTarget): string {
  const base = rsshubUrl.replace(/\/+$/, '')
  // home_latest = "Following", in chronological order (home would be the algorithmic "For you").
  if (target.kind === 'home') return `${base}/twitter/home_latest`
  return target.kind === 'list' ? `${base}/twitter/list/${target.id}` : `${base}/twitter/user/${target.id}`
}

export function canonicalXUrl(target: XTarget): string {
  if (target.kind === 'home') return X_HOME_URL
  return target.kind === 'list' ? `https://x.com/i/lists/${target.id}` : `https://x.com/${target.id}`
}

/** Reposts and replies, as RSSHub titles them. */
export function isRepostOrReply(title: string): boolean {
  return /^(RT\b|Re\b|@\w+)/i.test(title.trim())
}

/** "@handle" of a post, from its x.com/<handle>/status/<id> URL. */
export function handleFromPostUrl(url: string): string | null {
  const match = /^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status\//i.exec(url)
  return match?.[1] ? `@${match[1]}` : null
}
