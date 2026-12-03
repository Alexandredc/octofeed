// Serves a chapter's audio with byte ranges: browsers need them to seek in an <audio> element.

/** The first range of a `Range: bytes=…` header, clamped to the file; null when absent or unusable. */
export function parseRange(header: string | null, size: number): { start: number; end: number } | null {
  const match = header ? /^bytes=(\d*)-(\d*)/.exec(header.trim()) : null
  if (!match || size === 0) return null
  const [, from = '', to = ''] = match
  if (from === '' && to === '') return null
  let start: number
  let end: number
  if (from === '') {
    start = Math.max(0, size - Number(to))
    end = size - 1
  } else {
    start = Number(from)
    end = to === '' ? size - 1 : Math.min(Number(to), size - 1)
  }
  return start <= end && start < size ? { start, end } : null
}

export function audioResponse(data: Uint8Array, mimeType: string, rangeHeader: string | null): Response {
  const size = data.byteLength
  const headers = { 'Content-Type': mimeType, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=86400' }
  const range = parseRange(rangeHeader, size)
  if (rangeHeader && !range) {
    return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } })
  }
  if (range) {
    return new Response(Buffer.from(data.subarray(range.start, range.end + 1)), {
      status: 206,
      headers: { ...headers, 'Content-Range': `bytes ${range.start}-${range.end}/${size}`, 'Content-Length': String(range.end - range.start + 1) },
    })
  }
  return new Response(Buffer.from(data), { headers: { ...headers, 'Content-Length': String(size) } })
}
