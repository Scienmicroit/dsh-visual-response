import { isId } from '../spec.js'
import { maxInlineLength } from './inline.js'

export const visualTags = ['dsh-visual', 'dsh-vis']
export const inlineCandidate = (raw) => /^(?:\{|\[\s*\{|"\s*\{)/.test(raw)

// An invalid or truncated payload has no trustworthy answer boundaries.
export function failedQuiz(raw) {
  return /\bquiz(?:set)?\b|\b(?:answer(?:s|Key)?|correct(?:Answer|Index)?|options|feedback|why|solution|explanation)\b[\\'"]*\s*[:：]|(?:答案|正确选项|解析)["']?\s*[:：]/i.test(
    raw,
  )
}

export function answerSource(parts, field = 'kind') {
  if (!Array.isArray(parts)) return ''
  return parts
    .filter((p) => p?.[field] === 'text')
    .map((p) => p.text)
    .join('')
}

// Scan actual Markdown boundaries before looking at payloads. Keep line
// positions so copying preserves prose and unrelated code examples.
export function scanFences(text, onProse) {
  const lines = text.split(/\r?\n/)
  const cards = []
  let open,
    markup = false
  for (let i = 0; i <= lines.length; i++) {
    const line = lines[i]
    if (!open) {
      if (line === undefined) break
      const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
      if (!match) {
        onProse?.(line)
        continue
      }
      const tag = match[2].trim()
      open = {
        at: i,
        mark: match[1],
        visual: visualTags.includes(tag),
        markup: /^(?:svg|html|xml|)$/i.test(tag),
      }
      continue
    }
    const end = line?.match(/^ {0,3}(`+|~+)[ \t]*$/)?.[1]
    if (line !== undefined && !end?.startsWith(open.mark)) {
      if (open.markup) {
        if (/^\s*<(?:svg|html|canvas|div)\b/i.test(line)) open.svg = true
        if (/<\/(?:svg|html|canvas|div)>\s*$/i.test(line)) open.closed = true
      }
      continue
    }
    if (open.visual) {
      const raw = lines
        .slice(open.at + 1, i)
        .join('\n')
        .trim()
      if (isId(raw) || inlineCandidate(raw) || raw.length > maxInlineLength || failedQuiz(raw))
        cards.push({ raw, start: open.at, end: i, closed: line !== undefined })
    }
    if (line === undefined) break
    if (open.markup && open.svg && open.closed) markup = true
    open = undefined
  }
  return { lines, cards, markup, incomplete: !!open }
}

export function visualBlocks(text, completeOnly = false) {
  if (!text.includes('dsh-vis')) return []
  return scanFences(text)
    .cards.filter((p) => !completeOnly || p.closed)
    .map((p) => p.raw)
}
