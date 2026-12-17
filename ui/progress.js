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
export function readProgress(key) {
  if (!key) return
  try {
    const raw = localStorage.getItem(key)
    if (raw && raw.length <= 12000) return JSON.parse(raw)
  } catch {}
}
export function saveProgress(key, value) {
  if (!key) return
  try {
    if (value === undefined) localStorage.removeItem(key)
    else {
      const raw = JSON.stringify(value)
      if (raw.length <= 12000) localStorage.setItem(key, raw)
    }
  } catch {}
}

// Seed only the first visit to a revised version. Explicit new defaults win
// over remembered input. Subsequent visits are independent of the parent.
export function inheritProgress(parent, next, scope) {
  const before = parent.spec
  if (before.type !== next.type || next.static) return
  const old = readProgress(progressKey(scope, parent.fromInline ? null : parent.id, before))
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
