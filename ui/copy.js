import { local } from '../locale/language.js'
import { isId, storedFigures } from '../spec.js'
import { parseInline, maxInlineLength } from './inline.js'
import { progressKey, readProgress, inlineScope, fenceIndex } from './progress.js'
import {
  quizGroup,
  correction,
  failedQuiz,
  omitQuizAnswers,
  quizPolicy,
  practiceParts,
} from './quiz-answers.js'
import { figureText } from './copy-text.js'

// Do not retain detached frames or build a global history of a user's answers.
const mounted = new WeakMap()
export function registerCopy(element, key, scope, read) {
  mounted.set(element, { key, scope, read })
  return () => mounted.delete(element)
}
const selector = '.vr-slot,.vr-fallback'
function parts(node) {
  return [...node.querySelectorAll(selector)].filter(
    (n) => mounted.has(n) && !n.closest('[data-vr-folded]'),
  )
}
function current(node) {
  return mounted.get(node)?.read() || local('（图表暂时不可用）', '(Chart temporarily unavailable)')
}

// Operate on cloned text fragments only. Never move the user's selection or
// clone an iframe's potentially very large srcdoc into a live document.
function selectedText(range) {
  const fragment = range.cloneContents()
  fragment
    .querySelectorAll(
      'button,input,textarea,select,script,style,iframe,[hidden],[data-vr-folded],.vr-reply-switch,[data-vr-quiz-hidden],[data-vr-practice-hidden],[aria-hidden=true],.vr-tool,.vr-source,.vr-progress',
    )
    .forEach((n) => n.remove())
  for (const n of fragment.querySelectorAll('br,p,div,h1,h2,h3,h4,h5,h6,li,pre,tr,blockquote'))
    n.after('\n')
  for (const n of fragment.querySelectorAll('td,th')) n.after('\t')
  return fragment.textContent.replace(/\n{3,}/g, '\n\n').trim()
}
function selectionCopy(event) {
  const selection = document.getSelection()
  if (
    event.defaultPrevented ||
    !event.clipboardData ||
    !selection ||
    selection.isCollapsed ||
    selection.rangeCount !== 1 ||
    event.target.closest?.('input,textarea,[contenteditable=true]')
  )
    return
  const range = selection.getRangeAt(0)
  const root = range.commonAncestorContainer
  if (!root.querySelectorAll || root.closest?.('.vr-slot,.vr-fallback,[contenteditable=true]')) return
  const figures = parts(root).filter((n) => range.intersectsNode(n))
  if (!figures.length) return
  const remainder = range.cloneRange()
  const pieces = []
  for (const n of figures) {
    if (!n.contains(range.startContainer)) {
      const text = remainder.cloneRange()
      text.setEndBefore(n)
      pieces.push(selectedText(text))
    }
    pieces.push(current(n))
    remainder.setStartAfter(n)
  }
  if (!figures.at(-1).contains(range.endContainer)) pieces.push(selectedText(remainder))
  event.clipboardData.setData('text/plain', pieces.filter(Boolean).join('\n\n'))
  event.preventDefault()
  event.stopImmediatePropagation()
}
export function installSelectionCopy() {
  const end = () => document.documentElement.removeAttribute('data-vr-selecting')
  const start = (e) => {
    if (
      e.button === 0 &&
      e.target.closest?.('[data-chat-node-key], [data-text-interaction-source]') &&
      !e.target.closest('input,textarea,button,[contenteditable=true],.vr-slot')
    )
      document.documentElement.setAttribute('data-vr-selecting', '')
  }
  const listeners = [
    [document, 'copy', selectionCopy],
    [document, 'pointerdown', start],
    [window, 'pointerup', end],
    [window, 'pointercancel', end],
    [window, 'blur', end],
  ]
  for (const [target, name, fn] of listeners) target.addEventListener(name, fn, true)
  return () => {
    end()
    for (const [target, name, fn] of listeners) target.removeEventListener(name, fn, true)
  }
}

// Skip fenced examples (including longer fences), preserve ordinary Markdown
// verbatim and replace only the same two language tags handled by Fence.
export function answerParts(text, missing = '') {
  const tokens = [],
    lines = text.split(/\r?\n/)
  let open,
    start = 0
  for (let i = 0; i < lines.length; i++) {
    if (!open) {
      const m = lines[i].match(/^ {0,3}(`{3,}|~{3,})(.*)$/)
      if (m) open = { at: i, mark: m[1], visual: /^dsh-vis(?:ual)?$/.test(m[2].trim()) }
      continue
    }
    const close = lines[i].trim()
    if (!close.startsWith(open.mark) || !/^(`+|~+)$/.test(close)) continue
    if (open.visual) {
      const raw = lines
        .slice(open.at + 1, i)
        .join('\n')
        .trim()
      if (isId(raw) || raw.startsWith('{') || raw.length > maxInlineLength || failedQuiz(raw)) {
        if (start < open.at) tokens.push(lines.slice(start, open.at).join('\n'))
        tokens.push({ raw })
        start = i + 1
      }
    }
    open = undefined
  }
  if (start < lines.length) tokens.push(lines.slice(start).join('\n'))
  for (const raw of missing.split(',').filter(isId)) tokens.push({ raw })
  return tokens
}

export function replyParts(blocks, missing) {
  return answerParts(
    (blocks || [])
      .filter((b) => b.kind === 'text')
      .map((b) => b.text)
      .join(''),
    missing,
  )
}

// Only splice a standalone, valid replacement into one unambiguous failed slot.
// A full second answer still uses the regular reply switch.
export function repairParts(previous, tokens) {
  if (!previous) return
  const parts = tokens.filter((p) => typeof p !== 'string' || p.trim())
  if (parts.length !== 1 || !parts[0].raw?.startsWith('{')) return
  const original = replyParts(previous)
  const failed = original.filter((part) => {
    if (!part.raw?.startsWith('{')) return false
    try {
      parseInline(part.raw)
      return false
    } catch {
      return true
    }
  })
  if (failed.length !== 1) return
  try {
    parseInline(parts[0].raw)
  } catch {
    return null
  }
  return { raw: parts[0].raw, tokens: original.map((p) => (p === failed[0] ? parts[0] : p)) }
}

export function unavailable(raw) {
  if (failedQuiz(raw))
    return local(
      '题卡未能加载，为避免提前显示答案，已隐藏源码。',
      'Quiz unavailable. Source hidden to avoid revealing answers.',
    )
  if (raw.length <= maxInlineLength && raw.startsWith('{')) {
    try {
      const { title, description } = JSON.parse(raw)
      const labels = [title, description]
        .filter((x) => typeof x === 'string' && x.trim())
        .map((x) => x.slice(0, 600))
      if (labels.length) return labels.join('\n')
    } catch {}
  }
  return local('（图表暂时不可用）', '(Chart temporarily unavailable)')
}
async function offlineText(raw, scope, loadRecord) {
  function describe(spec, id, owner = scope) {
    const progress = readProgress(progressKey(owner, id, spec))
    return { text: figureText(spec, progress), policy: quizPolicy(spec), group: quizGroup(spec) }
  }
  try {
    if (!isId(raw)) return describe(parseInline(raw))
    const record = await loadRecord(raw)
    if (record.id !== raw) return { text: unavailable(raw) }
    const group = storedFigures(record.spec)
    if (group) {
      const parts = group.map((spec, i) => describe(spec, null, scope + '/' + raw + '/' + i))
      return {
        text: [record.spec.title, record.spec.description, ...parts.map((p) => p.text)]
          .filter(Boolean)
          .join('\n\n'),
        policy: parts.find((p) => p.policy)?.policy,
      }
    }
    return describe(record.spec, raw)
  } catch {
    return { text: unavailable(raw), policy: failedQuiz(raw) ? 'end' : undefined }
  }
}
export async function answerText(tokens, scope, keys, loadRecord, tail) {
  const visible = new Map()
  for (const slot of parts(document)) {
    const entry = mounted.get(slot)
    const owner = slot.closest('[data-chat-node-key]')?.dataset.chatNodeKey
    // Tool figures omitted from the prose are mounted in the turn tail,
    // outside the assistant step. Keep their live calculated values.
    if (
      entry.scope !== scope ||
      !entry.key ||
      (isId(entry.key)
        ? !keys.includes(owner) && !tail?.contains(slot)
        : !owner || owner !== keys.at(-1))
    )
      continue
    if (!visible.has(entry.key)) visible.set(entry.key, [])
    const list = visible.get(entry.key)
    const index = isId(entry.key) ? list.length : fenceIndex(slot)
    if (index >= 0)
      list[index] = {
        text: current(slot),
        policy: slot.dataset?.vrQuiz,
        group: slot.closest('[data-vr-group]')?.dataset?.vrGroup,
      }
  }
  const occurrences = new Map()
  const reads = new Map()
  const result = await Promise.all(
    tokens.map((part) => {
      if (typeof part === 'string') return part
      const { raw } = part
      const i = occurrences.get(raw) || 0
      occurrences.set(raw, i + 1)
      const shown = visible.get(raw)?.[i]
      if (shown) return shown
      if (!isId(raw)) return offlineText(raw, inlineScope(scope, keys.at(-1), i, raw), loadRecord)
      if (!reads.has(raw)) reads.set(raw, offlineText(raw, scope, loadRecord))
      return reads.get(raw)
    }),
  )
  return result
    .map((part, i) => {
      if (typeof part !== 'string') {
        if (
          part.group &&
          result[i + 2]?.group === part.group &&
          typeof result[i + 1] === 'string' &&
          correction.test(result[i + 1])
        )
          return ''
        return part.text
      }
      if (result[i - 1]?.group && correction.test(part)) return ''
      const policy = result[i - 1]?.policy
      return policy === 'end' ? '' : policy ? omitQuizAnswers(part) : part
    })
    .join('\n')
}

// DSH's turnTail slot is adjacent to its native actions. Leave other turns,
// user messages, tool previews and code-block copy buttons entirely alone.
export function bindAnswerCopy(
  marker,
  turn,
  tokens,
  scope,
  keys,
  loadRecord,
  feedback,
  previous,
  practice,
) {
  const tail = marker.closest('[data-turn-tail]')
  if (!tail || tail.dataset.turnTail !== String(turn)) return
  const patch = repairParts(previous, tokens)
  let timer
  const click = async (e) => {
    const button = tail.querySelector(':scope > [data-clock="end"] button[aria-label]')
    if (
      !button?.contains(e.target) ||
      !/^(复制|Copy|コピー|Copiar|Copier|Kopieren|Копировать)$/i.test(button.getAttribute('aria-label'))
    )
      return
    const original =
      previous && tail.querySelector('.vr-reply-switch[data-vr-attempt="1"]:not([hidden])')
    if (!practice && !original && !tokens.some((p) => typeof p !== 'string')) return
    e.preventDefault()
    e.stopPropagation()
    clearTimeout(timer)
    const parts = original ? replyParts(previous) : (patch?.tokens ?? tokens)
    const text = await answerText(
      practice ? practiceParts(parts) : parts,
      scope,
      original || patch ? keys.slice(0, -1) : keys,
      loadRecord,
      tail,
    )
    if (!marker.isConnected) return
    try {
      await navigator.clipboard.writeText(text)
      feedback(local('已复制图文', 'Copied text and visuals'))
      timer = setTimeout(() => feedback(''), 1400)
    } catch {
      feedback(local('请选中回答后手动复制', 'Select the reply and copy it manually'))
    }
  }
  tail.addEventListener('click', click, true)
  return () => {
    clearTimeout(timer)
    tail.removeEventListener('click', click, true)
  }
}
