const prefix = 'data:image/png;base64,'
const limit = 16 * 1024 * 1024
export function pngBlob(data) {
  if (
    typeof data !== 'string' ||
    !data.startsWith(prefix) ||
    data.length > prefix.length + 4 * Math.ceil(limit / 3)
  )
    throw Error('PNG size or format')
  const raw = atob(data.slice(prefix.length))
  if (raw.length < 33 || raw.length > limit || !raw.startsWith('\x89PNG\r\n\x1a\n\0\0\0\rIHDR'))
    throw Error('PNG header')
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0))
  const header = new DataView(bytes.buffer)
  for (const index of [16, 20]) {
    const n = header.getUint32(index)
    if (!n || n > 4096) throw Error('PNG dimensions')
  }
  return new Blob([bytes], { type: 'image/png' })
}
