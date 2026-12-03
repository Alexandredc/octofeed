import { beforeEach, describe, expect, it, vi } from 'vitest'

const blobs = new Map<string, { data: Buffer; contentType: string; access: string; ttlDays?: number }>()
vi.mock('@vercel/blob', () => ({
  put: vi.fn(async (pathname: string, data: Buffer, options: { access: string; contentType: string; ttlDays?: number }) => {
    blobs.set(pathname, { data, contentType: options.contentType, access: options.access, ttlDays: options.ttlDays })
    return { url: `https://blob.example/${pathname}`, pathname }
  }),
  get: vi.fn(async (pathname: string, options: { access: string }) => {
    const blob = blobs.get(pathname)
    if (!blob || options.access !== 'private') return null
    return { stream: new Response(new Uint8Array(blob.data)).body }
  }),
  list: vi.fn(async ({ prefix }: { prefix: string }) => ({
    blobs: [...blobs.keys()].filter((key) => key.startsWith(prefix)).map((key) => ({ url: `https://blob.example/${key}`, pathname: key })),
  })),
  del: vi.fn(async (urls: string[]) => {
    for (const url of urls) blobs.delete(url.replace('https://blob.example/', ''))
  }),
}))

const { audioStore, blobStore, diskStore } = await import('./audio-store.ts')

beforeEach(() => blobs.clear())

describe('audioStore', () => {
  it('uses Blob when a store token is set, the disk otherwise', () => {
    expect(audioStore('/tmp/x', { BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_x' })).not.toEqual(diskStore('/tmp/x'))
    expect(Object.keys(audioStore('/tmp/x', {}))).toEqual(['save', 'read', 'remove'])
  })
})

describe('blobStore', () => {
  it('keeps each chapter private, expiring after a day, and removes a whole matinal', async () => {
    const store = blobStore()
    await store.save('m1', '0.wav', new TextEncoder().encode('intro'), 'audio/wav')
    await store.save('m1', '1.wav', new TextEncoder().encode('chapter'), 'audio/wav')
    await store.save('m2', '0.wav', new TextEncoder().encode('other'), 'audio/wav')
    expect(blobs.get('matinal/m1/0.wav')).toMatchObject({ access: 'private', contentType: 'audio/wav', ttlDays: 1 })
    expect(new TextDecoder().decode((await store.read('m1', '1.wav'))!)).toBe('chapter')
    expect(await store.read('m1', '9.wav')).toBeNull()

    await store.remove('m1')
    expect([...blobs.keys()]).toEqual(['matinal/m2/0.wav'])
  })
})
