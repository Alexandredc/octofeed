// Where the matinal's audio lives: Vercel Blob when a store is linked (hosted, and the Mac with its token, so both
// play the same matinal), else a folder next to the local database.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { del, get, list, put } from '@vercel/blob'

export interface AudioStore {
  save(matinalId: string, file: string, data: Uint8Array, mimeType: string): Promise<void>
  read(matinalId: string, file: string): Promise<Uint8Array | null>
  remove(matinalId: string): Promise<void>
}

type Env = Record<string, string | undefined>

export function diskStore(root: string): AudioStore {
  return {
    async save(matinalId, file, data) {
      const folder = join(root, matinalId)
      await mkdir(folder, { recursive: true })
      await writeFile(join(folder, file), data)
    },
    async read(matinalId, file) {
      try {
        return new Uint8Array(await readFile(join(root, matinalId, file)))
      } catch {
        return null
      }
    },
    async remove(matinalId) {
      await rm(join(root, matinalId), { recursive: true, force: true })
    },
  }
}

const PREFIX = 'matinal'
/** Blob drops the files by itself after a day, in case the daily cleanup missed them. */
const TTL_DAYS = 1

/** Private blobs: only this server reads them, and serves them behind the sign-in. */
export function blobStore(): AudioStore {
  return {
    async save(matinalId, file, data, mimeType) {
      await put(`${PREFIX}/${matinalId}/${file}`, Buffer.from(data), {
        access: 'private',
        contentType: mimeType,
        addRandomSuffix: false,
        allowOverwrite: true,
        ttlDays: TTL_DAYS,
      })
    },
    async read(matinalId, file) {
      const result = await get(`${PREFIX}/${matinalId}/${file}`, { access: 'private' })
      if (!result) return null
      return new Uint8Array(await new Response(result.stream).arrayBuffer())
    },
    async remove(matinalId) {
      const { blobs } = await list({ prefix: `${PREFIX}/${matinalId}/` })
      if (blobs.length) await del(blobs.map((blob) => blob.url))
    },
  }
}

export function audioStore(root: string, env: Env = process.env): AudioStore {
  return env.BLOB_READ_WRITE_TOKEN ? blobStore() : diskStore(root)
}
