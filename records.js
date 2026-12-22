import { constants } from 'node:fs'
import { mkdir, open, link, unlink, opendir, lstat } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { gzip, gunzip } from 'node:zlib'
import { promisify } from 'node:util'
import { setImmediate as yieldTurn } from 'node:timers/promises'
const compress = promisify(gzip),
  expand = promisify(gunzip)
import { join } from 'node:path'
import { isId, storedFigures } from './spec.js'
import { visualBlocks } from './repair.js'
import { parseInline } from './ui/inline.js'

// Includes UTF-8, JSON escaping and previously supported archived groups.
export const maxRecordBytes = 2 * 1024 * 1024
const hash = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex')
export function recordError(code) {
  return Object.assign(Error('Visual record unavailable (' + code + ')'), { code })
}
function validateRecord(record, id) {
  if (
    !record ||
    record.id !== id ||
    !Number.isSafeInteger(record.version) ||
    record.version < 1 ||
    (record.session !== undefined &&
      (typeof record.session !== 'string' || !record.session.trim() || record.session.length > 512)) ||
    (record.fromInline !== undefined && typeof record.fromInline !== 'boolean') ||
    (record.version === 1) !== !record.spec?.previous ||
    record.spec?.previous === id ||
    (record.fromInline && record.version !== 1)
  )
    throw recordError('metadata')
  try {
    storedFigures(record.spec)
  } catch {
    throw recordError('schema')
  }
}
export async function readRecord(root, id) {
  if (!isId(id)) throw recordError('invalidId')
  const path = join(root, id + '.json')
  try {
    return decode(await bytesOf(path), id)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  try {
    return decode(await bytesOf(path + '.gz', true), id)
  } catch (e) {
    // A concurrent restore publishes the plain file before unlinking the archive.
    if (e.code !== 'ENOENT') throw e
    return decode(await bytesOf(path), id)
  }
}
async function bytesOf(path, packed = false) {
  const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW)
  try {
    const info = await file.stat()
    if (!info.isFile() || !info.size || info.size > maxRecordBytes) throw recordError('size')
    const bytes = Buffer.alloc(info.size + 1)
    let n = 0
    while (n < bytes.length) {
      const { bytesRead } = await file.read(bytes, n, bytes.length - n, n)
      if (!bytesRead) break
      n += bytesRead
    }
    if (n !== info.size) throw recordError('changed')
    const data = bytes.subarray(0, n)
    if (!packed) return data
    try {
      return await expand(data, { maxOutputLength: maxRecordBytes })
    } catch {
      throw recordError('archive')
    }
  } finally {
    await file.close()
  }
}
function decode(bytes, id, recovery = false) {
  let raw
  try {
    raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    throw recordError('json')
  }
  if (!raw || typeof raw !== 'object') throw recordError('metadata')
  const { checksum, ...record } = raw
  if ((recovery || checksum !== undefined) && checksum !== hash(record)) throw recordError('checksum')
  validateRecord(record, id)
  return record
}
export async function writeRecord(root, record, signal) {
  signal?.throwIfAborted()
  if (!isId(record.id)) throw recordError('invalidId')
  validateRecord(record, record.id)
  const raw = JSON.stringify({ ...record, checksum: hash(record) })
  if (Buffer.byteLength(raw) > maxRecordBytes) throw recordError('size')
  await mkdir(root, { recursive: true, mode: 0o700 })
  await publish(root, join(root, record.id + '.json'), raw, signal)
  return raw
}

// Presentation metadata survives replay without echoing the figure to the model.
// Limit the uncompressed payload too. Inline revision ancestors have no tool event.
const maxSnapshot = 8192
export async function protectRecord(root, record, raw) {
  const bytes = await compress(raw)
  const snapshot = bytes.toString('base64')
  if (!record.fromInline && Buffer.byteLength(raw) <= maxSnapshot && snapshot.length <= maxSnapshot)
    return snapshot
  if (bytes.length <= maxRecordBytes) await publish(root, join(root, record.id + '.recovery.gz'), bytes)
}

async function sessionEvents(ctx, id) {
  if (!id || !/^[\w.:-]{1,512}$/.test(id) || id === '.' || id === '..') return []
  const live = ctx.get('sessions')?.get(id)
  return live
    ? live.surface.nodes.map((seq) => live.eventAt(seq))
    : (await ctx.get('sessionQuery').readSurface(id)).events
}

// Read through a verified copy. Never overwrite a damaged original or turn a
// stale session reference into a new file on disk.
export async function recoverRecord(root, id, ctx, session) {
  if (!isId(id)) throw recordError('invalidId')
  try {
    return readBackup(await bytesOf(join(root, id + '.recovery.gz'), true))
  } catch (err) {
    if (err.code !== 'ENOENT') throw err
  }
  const events = await sessionEvents(ctx, session)
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]
    if (e?.type !== 'tool/result' || e.data?.message?.isError || e.data?.meta?.id !== id) continue
    const snapshot = e.data.meta.snapshot
    if (typeof snapshot !== 'string' || snapshot.length > maxSnapshot) continue
    return readBackup(await expand(Buffer.from(snapshot, 'base64'), { maxOutputLength: maxSnapshot }))
  }
  throw recordError('missing')
  function readBackup(bytes) {
    const record = decode(bytes, id, true)
    if (!session || record.session !== session) throw recordError('metadata')
    return { ...record, recovered: true }
  }
}
async function publish(root, target, raw, signal) {
  const temp = join(root, '.visual-' + randomUUID() + '.tmp')
  const file = await open(temp, 'wx', 0o600)
  try {
    try {
      await file.writeFile(raw, { signal })
      await file.sync()
    } finally {
      await file.close()
    }
    signal?.throwIfAborted()
    // Publish the finished inode atomically without replacing an existing id.
    await link(temp, target)
  } finally {
    await unlink(temp).catch(() => {})
  }
}

// User-initiated maintenance only. Never infer that a historical card is
// orphaned from its age or from an unloaded conversation.
async function convert(root, path, packed, bytes, info) {
  const dest = packed ? path.slice(0, -3) : path + '.gz'
  const output = packed ? bytes : await compress(bytes)
  if (!packed && output.length >= bytes.length) return
  try {
    await publish(root, dest, output)
  } catch (e) {
    if (e.code !== 'EEXIST') throw e
  }
  if (!(await bytesOf(dest, !packed)).equals(bytes)) throw recordError('conflict')
  const after = await lstat(path)
  if (info.ino !== after.ino || info.mtimeMs !== after.mtimeMs || info.size !== after.size)
    throw recordError('changed')
  await unlink(path)
}
export async function inspectStorage(root, action = 'stats') {
  const result = { records: 0, packed: 0, bytes: 0, invalid: 0, temporary: 0, skipped: 0 }
  let dir
  try {
    dir = await opendir(root)
  } catch (e) {
    if (e.code === 'ENOENT') return result
    throw e
  }
  for await (const { name } of dir) {
    const match = /^([a-f0-9]{32})\.json(\.gz)?$/.exec(name)
    const backup = /^[a-f0-9]{32}\.recovery\.gz$/.test(name)
    if (!match && !backup && !/^\.visual-[0-9a-f-]{36}\.tmp$/.test(name)) continue
    const path = join(root, name)
    try {
      const info = await lstat(path)
      if (!info.isFile()) continue
      if (backup) {
        result.bytes += info.size
        result.backupBytes = (result.backupBytes || 0) + info.size
        continue
      }
      if (!match) {
        if (Date.now() - info.mtimeMs > 86400000) {
          result.temporary++
          if (action === 'compact') await unlink(path)
        }
        continue
      }
      const packed = !!match[2]
      result.bytes += info.size
      result.records++
      if (packed) result.packed++
      let bytes
      try {
        bytes = await bytesOf(path, packed)
        decode(bytes, match[1])
      } catch {
        result.invalid++
        continue
      }
      if ((action === 'compact' && !packed) || (action === 'restore' && packed))
        await convert(root, path, packed, bytes, info)
    } catch {
      result.skipped++
    }
  }
  if (action !== 'stats') {
    const after = await inspectStorage(root)
    after.skipped += result.skipped
    return after
  }
  return result
}
// Inspect just the selected branch. A cold session can be read without activating its agent.
async function inlineUsage(ctx, id) {
  if (!id || !/^[\w.:-]{1,512}$/.test(id) || id === '.' || id === '..') return null
  const events = await sessionEvents(ctx, id)
  return countInline(events)
}

function countInline(events, shared, inherited = 0) {
  let count = 0,
    bytes = 0
  const seen = new Set()
  for (const event of events) {
    if (event?.type !== 'assistant/message' || event.data.interrupted || seen.has(event.seq)) continue
    seen.add(event.seq)
    const text = event.data.message.content
      .filter((c) => c.type === 'text')
      .map((c) => c.text)
      .join('')
    if (!text.includes('dsh-vis')) continue
    if (shared) {
      // Ordinary forks can omit the parent id. A copied event keeps its seq, time and text.
      // Never merge two independently authored replies, even if they are identical.
      const key = hash([event.seq, event.time, text])
      const copy = event.seq < inherited
      const prior = shared.get(key)
      if (copy && prior) continue
      shared.set(key, copy ? 'copy' : 'original')
      if (prior === 'copy') continue
    }
    for (const raw of visualBlocks(text, true)) {
      if (isId(raw)) continue
      try {
        parseInline(raw)
      } catch {
        continue
      }
      count++
      bytes += Buffer.byteLength(raw)
    }
  }
  return { count, bytes }
}

// The current model surface omits earlier replies after context compaction.
async function historyUsage(query, id, shared, signal) {
  if (!query.observeSession) {
    const log = await query.readSession(id)
    return countInline(log.events, shared, log.inheritedEventCount)
  }
  const view = await query.observeSession(id, { projectionMode: 'none', signal })
  try {
    const events = await view.data.readEvents(0, view.cursor + 1)
    return countInline(events, shared, view.inheritedEventCount)
  } finally {
    view[Symbol.dispose]()
  }
}

async function scanHistory(query, signal, send) {
  const catalog = await query.listSessions(signal)
  const sessions = new Map(catalog.map(({ header, formatStatus }) => [header.id, formatStatus]))
  const shared = new Map()
  const stats = { total: sessions.size, checked: 0, skipped: 0, count: 0, bytes: 0 }
  send(stats)
  let last = Date.now()
  for (const [id, format] of sessions) {
    signal.throwIfAborted()
    try {
      // A read can trigger migration of old formats. Leave those sessions untouched.
      if (format === 'migration-required') stats.skipped++
      else {
        const usage = await historyUsage(query, id, shared, signal)
        stats.count += usage.count
        stats.bytes += usage.bytes
      }
    } catch {
      signal.throwIfAborted()
      stats.skipped++
    }
    stats.checked++
    if (Date.now() - last >= 100) {
      send(stats)
      last = Date.now()
    }
    await yieldTurn()
  }
  signal.throwIfAborted()
  send({ ...stats, done: true })
}

export function storageRoute(root, ctx) {
  let running = false
  let scanning = false
  return async (req) => {
    if (running) return new Response(null, { status: 409 })
    let action = 'stats'
    if (req.method !== 'GET') {
      if (
        req.method !== 'POST' ||
        req.headers.get('x-dsh-visual') !== 'storage' ||
        req.headers.get('content-type') !== 'application/json'
      )
        return new Response(null, { status: 403 })
      const raw = await req.text()
      if (raw.length > 100) return new Response(null, { status: 413 })
      try {
        action = JSON.parse(raw).action
      } catch {
        return new Response(null, { status: 400 })
      }
      if (action === 'history') {
        if (scanning) return new Response(null, { status: 409 })
        const query = ctx?.get('sessionQuery')
        if (
          !query?.listSessions ||
          !(query.observeSession || query.readSession) ||
          !ctx.get('sessionPersistence')
        )
          return new Response(null, { status: 503 })
        const stop = new AbortController()
        const signal = AbortSignal.any([req.signal, stop.signal])
        scanning = true
        const stream = new ReadableStream({
          async start(controller) {
            const send = (row) => controller.enqueue(Buffer.from(JSON.stringify(row) + '\n'))
            try {
              await scanHistory(query, signal, send)
              controller.close()
            } catch {
              if (!stop.signal.aborted) controller.close()
            } finally {
              scanning = false
            }
          },
          cancel: () => stop.abort(),
        })
        return new Response(stream, {
          headers: { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' },
        })
      }
      if (!['compact', 'restore'].includes(action)) return new Response(null, { status: 400 })
    }
    if (running) return new Response(null, { status: 409 })
    running = true
    try {
      const stats = await inspectStorage(root, action)
      const id = req.headers.get('x-dsh-visual-session')
      if (id) stats.inline = await inlineUsage(ctx, id).catch(() => null)
      return Response.json(stats, {
        headers: { 'cache-control': 'no-store' },
      })
    } catch {
      return new Response(null, { status: 503 })
    } finally {
      running = false
    }
  }
}
