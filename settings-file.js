// Shared by synchronous tool discovery and the desktop settings routes.
// Only a missing file inherits defaults. Empty, corrupt or unreadable files
// must never silently re-enable a capability.
import { randomUUID } from 'node:crypto'
import { openSync, closeSync, constants, readSync, fstatSync, statSync } from 'node:fs'
import { mkdir, writeFile, rename, unlink } from 'node:fs/promises'
import { dirname } from 'node:path'

const limit = 4096
// Verify the identity before reuse, even for permissions. Another process
// may replace a file between requests. Never cache absence or read errors.
const cache = new Map()
function stamp(info) {
  if (!info.isFile() || info.size > limit) throw Error('Invalid setting file')
  return [info.dev, info.ino, info.size, info.mtimeMs, info.ctimeMs].join(':')
}
export function readSetting(file) {
  const entry = cache.get(file)
  if (entry && entry.expires > Date.now() && stamp(statSync(file)) === entry.stamp) return entry.text
  cache.delete(file)
  let fd
  try {
    fd = openSync(file, constants.O_RDONLY | constants.O_NONBLOCK)
    const info = fstatSync(fd),
      size = info.size
    const identity = stamp(info)
    const bytes = Buffer.allocUnsafe(size + 1)
    const n = readSync(fd, bytes, 0, bytes.length, 0)
    if (n !== size) throw Error('Setting changed while reading')
    const text = bytes.toString('utf8', 0, n).trim()
    if (cache.size >= 128) cache.delete(cache.keys().next().value)
    cache.set(file, { text, stamp: identity, expires: Date.now() + 1500 })
    return text
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}

export async function writeSetting(file, value) {
  if (value === null) {
    try {
      await unlink(file)
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
  } else {
    await mkdir(dirname(file), { recursive: true, mode: 0o700 })
    const tmp = file + '.' + randomUUID()
    try {
      await writeFile(tmp, value, { flag: 'wx', mode: 0o600 })
      await rename(tmp, file)
    } finally {
      await unlink(tmp).catch(() => {})
    }
  }
  cache.delete(file)
  let stored
  try {
    stored = readSetting(file)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
    stored = null
  }
  if (stored !== value) throw Error('Could not confirm setting')
}
