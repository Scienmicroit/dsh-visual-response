import { validate } from '../spec.js'

// The fence carries data only. Custom programs and versioned edits remain
// explicit tool calls. Both paths use the same validators and isolated frames.
const inlineKinds = new Set([
  'board',
  'drawing',
  'lesson',
  'chart',
  'function',
  'diagram',
  'svg',
  'formula',
  'surface',
])
export const maxInlineLength = 80000

function checkMath(expr, names) {
  // Admit arithmetic, named parameters and Math functions, not JS statements
  // or property traversal. QuickJS still enforces execution limits.
  const token =
    /\s+|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|Math\.([A-Za-z0-9_]+)|[a-zA-Z]\w*|\*\*|[()+\-*/%,]/iy
  if (expr.length > 1200 || /\/[/\*]|\+\+|--/.test(expr)) throw Error('请使用简短的数学表达式')
  while (token.lastIndex < expr.length) {
    const m = token.exec(expr)
    if (
      !m ||
      (m[1]
        ? !m[0].startsWith('Math.') || !Object.hasOwn(Math, m[1]) || m[1] === 'random'
        : /^[A-Za-z]/.test(m[0]) && !names.has(m[0]))
    )
      throw Error('函数只允许坐标、已声明的滑块和 Math 数学表达式')
  }
}

export function inlineSpec(input) {
  if (!inlineKinds.has(input?.type) || Object.hasOwn(input, 'previous'))
    throw Error('正文仅支持内置图形，自定义程序和版本修订请用 visualize')
  const spec = { ...input }
  // Some model responses group plot options with the series. Normalize
  // only known options, leaving the input unchanged and validating below.
  if (spec.type === 'function' || spec.type === 'chart') {
    const plotData = typeof spec.content === 'string' ? JSON.parse(spec.content) : spec.content
    if (
      plotData &&
      !Array.isArray(plotData) &&
      typeof plotData === 'object' &&
      (Object.hasOwn(plotData, 'controls') || Object.hasOwn(plotData, 'static'))
    ) {
      const content = { ...plotData }
      for (const key of ['controls', 'static']) {
        if (!Object.hasOwn(content, key)) continue
        if (Object.hasOwn(spec, key) && JSON.stringify(spec[key]) !== JSON.stringify(content[key]))
          throw Error('顶层与图形内容中的 ' + key + ' 设置冲突')
        spec[key] = content[key]
        delete content[key]
      }
      spec.content = content
    }
  }
  const plot =
    spec.type === 'board' ||
    spec.type === 'drawing' ||
    spec.type === 'lesson' ||
    spec.type === 'chart' ||
    spec.type === 'function'
  if (plot && typeof spec.content === 'object') spec.content = JSON.stringify(spec.content)
  validate(spec)
  if (spec.type === 'function' || spec.type === 'surface') {
    const names = new Set(['x', ...(spec.controls || []).map((c) => c.key)])
    if (spec.type === 'surface') {
      names.add('y')
      checkMath(spec.content, names)
    } else {
      for (const curve of JSON.parse(spec.content).curves) checkMath(curve.expr, names)
    }
  }
  return spec
}

// Only repair unambiguous punctuation. Do not parse JavaScript, coerce
// scalar values or try to complete a partially streamed field.
function punctuation(raw) {
  let quoted = false,
    out = ''
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i]
    if (quoted && c === '\\') {
      out += raw.slice(i, i + 2)
      i++
      continue
    }
    if (c === '"') quoted = !quoted
    if (quoted && (c === '\r' || c === '\n' || c === '\t')) {
      out += JSON.stringify(c).slice(1, -1)
      continue
    }
    if (!quoted && c === ',') {
      let j = i + 1
      while (j < raw.length && /\s/.test(raw[j])) j++
      if (raw[j] === '}' || raw[j] === ']') continue
    }
    out += c
  }
  try {
    return JSON.parse(out)
  } catch {
    if (out.trimStart().startsWith('{') && /[}\]"]\s*$/.test(out)) return JSON.parse(out + '}')
    throw Error()
  }
}
export function parseInline(raw) {
  if (raw.length > maxInlineLength) throw Error('图形过大，请拆分图形')
  let input
  try {
    input = JSON.parse(raw)
  } catch {
    // A completed fence can lose its final wrapper brace. Accept only one
    // missing closing brace after a closed value, never invent partial data.
    // The entire result must pass JSON.parse and normal schema validation.
    try {
      input = punctuation(raw)
    } catch {
      throw Error('图形 JSON 不完整或格式错误')
    }
  }
  if (input?.type === 'lesson') {
    const lesson = typeof input.content === 'string' ? JSON.parse(input.content) : input.content
    // A pair of generic comments cannot be mapped safely onto e.g. four
    // choices. Keep the common explanation and validate the rest as usual.
    if (
      lesson?.kind === 'quiz' &&
      Array.isArray(lesson.options) &&
      Array.isArray(lesson.feedback) &&
      lesson.feedback.length !== lesson.options.length &&
      lesson.feedback.length <= 8 &&
      lesson.feedback.every((x) => typeof x === 'string' && x.length <= 500)
    ) {
      delete lesson.feedback
      input.content = lesson
    }
  }
  try {
    return inlineSpec(input)
  } catch (error) {
    // An independent series can be omitted visibly. Never fill gaps with
    // guessed zeroes, change the axis, drop categories or reindex a pie.
    const field = input?.type === 'chart' ? 'series' : input?.type === 'function' ? 'curves' : null
    if (!field) throw error
    const p = typeof input.content === 'string' ? JSON.parse(input.content) : input.content
    const list = p?.[field]
    if (
      !Array.isArray(list) ||
      list.length < 2 ||
      list.length > (field === 'series' ? 16 : 8) ||
      p.kind === 'pie'
    )
      throw error
    const omitted = []
    const kept = list.filter((line, i) => {
      try {
        inlineSpec({ ...input, content: { ...p, [field]: [line] } })
        return true
      } catch {
        omitted.push(i + 1)
        return false
      }
    })
    if (!kept.length || !omitted.length) throw error
    const note = '部分图形未显示。第 ' + omitted.join('、') + ' 组数据或表达式无效。'
    const description = note + (input.description ? ' ' + input.description : '')
    return inlineSpec({ ...input, description, content: { ...p, [field]: kept } })
  }
}

// A preview is always rebuilt from the latest prefix. Only close an SVG
// *after* an element, or an array *after* a complete series. Never guess a
// number, evaluate a partial expression or persist a provisional spec.
export function svgDraft(title, content) {
  const end = content.lastIndexOf('>')
  if (end < 0 || content.length > 64000) return
  const prefix = content.slice(0, end + 1)
  if (!/<(rect|circle|line|path|text|ellipse|polygon|polyline)\b/i.test(prefix)) return
  try {
    return inlineSpec({
      type: 'svg',
      title,
      content: prefix.endsWith('</svg>') ? prefix : prefix + '</svg>',
    })
  } catch {
    return
  }
}

export function draftSpec(raw) {
  if (!raw.startsWith('{') || raw.length > maxInlineLength) return
  let quoted = false,
    escape = false,
    start = 0,
    lastSeries = 0
  const stack = []
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i]
    if (quoted) {
      if (escape) escape = false
      else if (c === '\\') escape = true
      else if (c === '"') quoted = false
      continue
    }
    if (c === '"') {
      quoted = true
      start = i
    } else if (c === '{' || c === '[') {
      stack.push(c)
      if (stack.length > 12) return
    } else if (c === '}' || c === ']') {
      if (stack.pop() !== (c === '}' ? '{' : '[')) return
      if (c === '}' && stack.join('') === '{{[') lastSeries = i + 1
    }
  }
  try {
    if (quoted && stack.length === 1 && /"content"\s*:\s*$/.test(raw.slice(0, start))) {
      const end = raw.lastIndexOf('>')
      if (end > start) {
        const partial = JSON.parse(raw.slice(0, end + 1) + '"}')
        if (partial.type === 'svg') return svgDraft(partial.title, partial.content)
      }
    }
    if (lastSeries) {
      const partial = JSON.parse(raw.slice(0, lastSeries) + ']}}')
      if (['chart', 'function'].includes(partial.type)) return inlineSpec(partial)
    }
  } catch {
    return
  }
}
