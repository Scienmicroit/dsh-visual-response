import { lessonControls } from '../math.js'
// A compact local namespace for inline specs. Never use the digest for access control.
function digest(text) {
  let a = 0x811c9dc5,
    b = 0x9e3779b9
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 16777619)
    b = Math.imul(b ^ text.charCodeAt(i), 0x85ebca6b)
  }
  return (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36)
}
export function progressKey(scope, id, spec) {
  if (!id && !scope) return null
  return 'dsh-visual-response:1:' + (id || digest(scope + '\n' + JSON.stringify(spec)))
}
// Count only identical fences. A different card can mount, fail or be
// repaired without renumbering its neighbours. Never guess an absent owner.
export const fenceFingerprint = (raw) => digest(raw)
export function inlineScope(session, node, occurrence, raw) {
  return fenceScope(session, node, occurrence, fenceFingerprint(raw))
}
function fenceScope(session, node, occurrence, fingerprint) {
  return session && node && Number.isInteger(occurrence) && occurrence >= 0
    ? JSON.stringify([session, node, occurrence, fingerprint])
    : null
}
export function fenceIndex(slot) {
  const fence = slot.closest('[data-vr-fence]')
  const root = slot.closest('[data-chat-node-key]')
  if (!fence || !root) return -1
  const siblings = root.querySelectorAll('[data-vr-fence="' + fence.dataset.vrFence + '"]')
  return Array.prototype.indexOf.call(siblings, fence)
}
const namespace = 'dsh-visual-response:1:'
const object = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
function safeTree(v, depth = 0) {
  if (depth > 10) return false
  if (v === null || typeof v === 'string' || typeof v === 'boolean' || Number.isFinite(v)) return true
  if (typeof v !== 'object') return false
  return Object.entries(v).every(
    ([k, x]) => !['__proto__', 'constructor', 'prototype'].includes(k) && safeTree(x, depth + 1),
  )
}
export function validProgress(v) {
  return (
    object(v) &&
    object(v.state) &&
    (v.view === undefined || object(v.view)) &&
    (v.speed === undefined || [0.5, 1, 2, 4].includes(v.speed)) &&
    (v.total === undefined || (Number.isInteger(v.total) && v.total >= 0 && v.total <= 3600)) &&
    (v.frame === undefined ||
      (Number.isInteger(v.frame) &&
        v.frame >= 0 &&
        v.frame < (v.total === 0 ? 1 : (v.total ?? 3600)))) &&
    (v.savedAt === undefined || Number.isSafeInteger(v.savedAt)) &&
    Object.keys(v).every((k) => ['state', 'view', 'total', 'speed', 'frame', 'savedAt'].includes(k)) &&
    safeTree(v)
  )
}
function parse(raw) {
  if (raw && raw.length <= 12000) {
    try {
      const v = JSON.parse(raw)
      if (validProgress(v)) return v
    } catch {}
  }
}
// Keep at most 40 validated snapshots (under 1 MiB) until storage is writable.
// A failed reset leaves a tombstone so stale progress cannot reappear on remount.
const pendingWrites = new Map()
export function readProgress(key) {
  if (!key?.startsWith(namespace)) return
  let raw = pendingWrites.get(key)
  try {
    const db = localStorage
    if (raw === undefined) raw = db.getItem(key)
    else {
      const disk = parse(db.getItem(key))
      if (raw !== null && disk?.savedAt > parse(raw).savedAt) {
        pendingWrites.delete(key)
        raw = JSON.stringify(disk)
      } else saveProgress(key, raw === null ? undefined : parse(raw))
    }
  } catch {}
  const value = parse(raw)
  if (value) {
    delete value.savedAt
    return value
  }
}
let index, storage
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key.startsWith(namespace)) {
      index = undefined
      if (!e.key) pendingWrites.clear()
      else pendingWrites.delete(e.key)
    }
  })
function usage(db, refresh = false) {
  if (!refresh && index && db === storage) return index
  const rows = new Map()
  for (let i = 0; i < db.length; i++) {
    const k = db.key(i)
    if (!k?.startsWith(namespace)) continue
    const raw = db.getItem(k)
    if (raw) {
      const value = parse(raw)
      rows.set(k, { length: k.length + raw.length, time: value?.savedAt || 0, invalid: !value })
    }
  }
  storage = db
  index = rows
  return rows
}
export function progressUsage() {
  try {
    const rows = usage(localStorage, true)
    let count = 0,
      bytes = 0
    for (const row of rows.values()) {
      if (row.invalid) continue
      count++
      // Same UTF-16 key + value estimate used by the local retention limit.
      bytes += row.length * 2
    }
    return { count, bytes }
  } catch {
    return null
  }
}
export function saveProgress(key, value) {
  if (!key) return true
  if (!key.startsWith(namespace) || key.length > 256) return false
  const time = Date.now()
  let raw = null
  if (value !== undefined) {
    try {
      raw = JSON.stringify({ ...value, savedAt: time })
    } catch {
      return false
    }
    if (!parse(raw)) return false
  }
  pendingWrites.delete(key)
  try {
    const db = localStorage
    if (value === undefined) {
      db.removeItem(key)
      index?.delete(key)
      return true
    }
    const rows = usage(db)
    const oldest = () => [...rows].filter(([k]) => k !== key).sort((a, b) => a[1].time - b[1].time)
    // Origin-wide quota failures use memory. Never evict other cards to try a failed write.
    db.setItem(key, raw)
    rows.set(key, { length: key.length + raw.length, time })
    let used = 0
    for (const v of rows.values()) used += v.length
    if (used > 524288 || rows.size > 256)
      for (const [k, v] of oldest()) {
        db.removeItem(k)
        rows.delete(k)
        used -= v.length
        if (used <= 524288 && rows.size <= 256) break
      }
    return true
  } catch {
    index = undefined
    pendingWrites.set(key, raw)
    if (pendingWrites.size > 40) pendingWrites.delete(pendingWrites.keys().next().value)
    return false
  }
}

// Compare only restorable input. Axis extents and frame counts can change
// on layout or rendering alone. Keep the full snapshot for copy and replay.
function progressSignature({ state, frame, speed, view }) {
  const { visibleX, ...controls } = view ?? {}
  return JSON.stringify([state, frame, speed, controls])
}

// Each mounted frame publishes its defaults or restored state before it is
// ready. Use that first snapshot as a baseline without touching storage.
export function progressWriter(key, warn) {
  let timer, pending, last
  function flush() {
    clearTimeout(timer)
    timer = undefined
    if (!pending) return
    const value = pending
    pending = undefined
    const raw = progressSignature(value)
    if (last === raw) return
    if (saveProgress(key, value) === false) {
      last = null
      warn?.(pendingWrites.has(key))
    } else last = raw
  }
  return {
    write(value, moving) {
      if (last === undefined && !pending && !moving) {
        last = progressSignature(value)
        return
      }
      pending = value
      if (!moving) flush()
      else timer ??= setTimeout(flush, 1500)
    },
    flush,
    cancel() {
      clearTimeout(timer)
      pending = undefined
      timer = undefined
      last = undefined
    },
  }
}
// The host assigns an ID to an inline figure only when it is revised.
// Resolve the original by its validated definition within this session.
// A missing or ambiguous origin must never inherit another card's answers.
export function inlineOrigin(scope, spec, root = document) {
  if (!scope || (spec.type === 'lesson' && ['quiz', 'quizSet'].includes(JSON.parse(spec.content).kind)))
    return
  const source = progressKey(scope, null, spec)
  const matches = root.querySelectorAll('[data-vr-source="' + source + '"]')
  if (matches.length !== 1) return
  const fence = matches[0]
  const owner = fence.closest('[data-chat-node-key]')?.dataset.chatNodeKey
  const origin = fenceScope(scope, owner, fenceIndex(fence), fence.dataset.vrFence)
  return readProgress(progressKey(origin, null, spec))
}
// Seed only the first visit to a revised version. Explicit new defaults win
// over remembered input. Subsequent visits are independent of the parent.
export function inheritProgress(parent, next, scope) {
  const before = parent.spec
  if (before.type !== next.type || next.static) return
  const old =
    readProgress(progressKey(scope, parent.id, before)) ??
    (parent.fromInline ? inlineOrigin(scope, before) : undefined)
  if (!old?.state) return
  const state = {}
  for (const c of next.controls || []) {
    const previous = before.controls?.find((p) => p.key === c.key)
    if (previous?.value === c.value && Number.isFinite(old.state[c.key])) state[c.key] = old.state[c.key]
  }
  if (next.type === 'board' && before.content === next.content) return old
  if (next.type === 'lesson') {
    const a = JSON.parse(before.content),
      b = JSON.parse(next.content)
    if (a.kind !== b.kind) return
    const defaults = lessonControls(a)
    for (const { key, value } of lessonControls(b)) {
      if (defaults.find((c) => c.key === key)?.value === value && Number.isFinite(old.state[key]))
        state[key] = old.state[key]
    }
    if (before.content === next.content)
      for (const k of [
        'ops',
        'order',
        'start',
        'policy',
        'quantum',
        'slots',
        'forwarding',
        'done',
        'weights',
        'amounts',
      ])
        if (old.state[k] !== undefined) state[k] = old.state[k]
    if (b.kind === 'quizSet' && before.content === next.content) return old
    if (b.kind === 'quiz' && before.content === next.content)
      for (const k of ['choice', 'tries', 'hintOpen', 'reveal'])
        if (old.state[k] !== undefined) state[k] = old.state[k]
  }
  const sameInput = JSON.stringify(before.numbers) === JSON.stringify(next.numbers)
  if (sameInput && next.numbers) state.numbers = old.state.numbers
  if (!sameInput || before.content !== next.content || before.frames !== next.frames)
    return { state, speed: old.speed }
  return { ...old, state }
}
