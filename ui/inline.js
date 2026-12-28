import { local } from '../locale/language.js'
import { validate, chartKinds, lessonKinds, unwrapQuiz } from '../spec.js'
import { ExpressionError, plotPowers } from '../math.js'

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

// Only rewrite complete calls in an arithmetic expression. A slider may
// itself be called "exp", and a display label can contain arbitrary text.
const shorthand = new Set(
  'abs acos acosh asin asinh atan atan2 atanh cbrt ceil cos cosh exp expm1 floor hypot log log10 log1p log2 max min pow round sign sin sinh sqrt tan tanh trunc'.split(
    ' ',
  ),
)
function normalizeMath(expr, names, referenced) {
  // Admit arithmetic, named parameters and Math functions, not JS statements
  // or property traversal. QuickJS still enforces execution limits.
  const token =
    /\s+|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|Math\.([A-Za-z0-9_]+)|[a-zA-Z]\w*|π|\*\*|[()+\-*/%,]/iy
  expr = expr.replaceAll('−', '-')
  if (expr.length > 1200 || /\/[/\*]|\+\+|--/.test(expr))
    throw new ExpressionError(
      local(
        '请使用简短的数学表达式，省略注释和自增、自减运算。',
        'Use a short math expression without comments or increment and decrement operators.',
      ),
    )
  if (expr.includes('^') || (expr.includes('**') && /(?:^|[(,*/%+-])\s*[+-]/.test(expr)))
    expr = plotPowers(expr, names, shorthand)
  let result = ''
  while (token.lastIndex < expr.length) {
    const m = token.exec(expr)
    const name = m?.[0]
    // Use the same constant as calculus lessons, without replacing a slider
    // named pi or a substring of a longer identifier.
    if ((name === 'pi' || name === 'PI' || name === 'π') && !names.has(name)) {
      if (/[\w.)π]\s*$/.test(result) || /^\s*[\w.(π]/.test(expr.slice(token.lastIndex)))
        throw new ExpressionError(
          local(
            'π 是常量，乘法请显式写 *，例如 2*pi*x。',
            'π is a constant. Write multiplication explicitly, e.g. 2*pi*x.',
          ),
        )
      result += 'Math.PI'
      continue
    }
    if (
      m &&
      !names.has(name) &&
      (shorthand.has(name) || name === 'ln') &&
      /^\s*\(/.test(expr.slice(token.lastIndex))
    ) {
      result += 'Math.' + (name === 'ln' ? 'log' : name)
      continue
    }
    if (
      !m ||
      (m[1]
        ? !m[0].startsWith('Math.') || !Object.hasOwn(Math, m[1]) || m[1] === 'random'
        : /^[A-Za-z]/.test(m[0]) && !names.has(m[0]))
    )
      throw new ExpressionError(
        local(
          '请检查变量和函数名。仅支持坐标、已声明的滑块和常用数学函数，如 exp(-x)。',
          'Check variable and function names. Use coordinates, declared sliders and common functions such as exp(-x).',
        ),
      )
    if (names.has(name)) referenced?.add(name)
    result += name
  }
  if (result.length > 1200)
    throw new ExpressionError(
      local(
        '展开函数名后，表达式不能超过 1200 个字符。',
        'The expanded expression exceeds 1,200 characters.',
      ),
    )
  return result
}

// Called after schema validation. Keep the original JSON (and progress key)
// byte-for-byte when no expression actually needs a correction.
function normalizePlot(spec, referenced) {
  if (spec.type !== 'function' && spec.type !== 'surface') return spec
  const names = new Set(['x', ...(spec.controls || []).map((c) => c.key)])
  let content = spec.content
  if (spec.type === 'surface') {
    names.add('y')
    content = normalizeMath(content, names, referenced)
  } else {
    const plot = JSON.parse(content)
    let changed = false
    for (const [i, curve] of plot.curves.entries()) {
      let expr
      try {
        expr = normalizeMath(curve.expr, names, referenced)
      } catch (e) {
        e.visualPath = 'content.curves[' + i + '].expr'
        throw e
      }
      if (expr !== curve.expr) {
        curve.expr = expr
        changed = true
      }
    }
    if (changed) content = JSON.stringify(plot)
  }
  return content === spec.content ? spec : validate({ ...spec, content })
}

// Only suppress provably unbound sliders. Never infer JS dependencies from
// substrings or a single frame: computed keys and later stages may use them.
export function unusedControls(spec) {
  if (!spec.controls?.length) return []
  if (spec.type === 'interactive' && /^\s*</.test(spec.content))
    return /\bdata-action\s*=/i.test(spec.content) ? [] : spec.controls.map((c) => c.key)
  if (!['function', 'surface'].includes(spec.type)) return []
  const referenced = new Set()
  try {
    normalizePlot(spec, referenced)
  } catch {
    return [] // Older tool records allow expressions outside the inline grammar.
  }
  return spec.controls.filter((c) => !referenced.has(c.key)).map((c) => c.key)
}

export function savedPlot(spec) {
  // Tool records can contain richer QuickJS expressions. Leave those intact.
  // Inline fences always go through the strict path below.
  try {
    return normalizePlot(
      spec.type === 'function' || (spec.type === 'lesson' && (spec.static || spec.numbers))
        ? validate(spec)
        : spec,
    )
  } catch {
    return spec
  }
}

export function inlineSpec(input) {
  // Some answers repeat the subtype in both fields. Only an exact match on
  // a known data component is unambiguous. Never infer a renderer from code.
  let type = input?.type
  if (lessonKinds.includes(type) || chartKinds.includes(type)) {
    const data = typeof input.content === 'string' ? JSON.parse(input.content) : input.content
    if (type === data?.kind) type = lessonKinds.includes(type) ? 'lesson' : 'chart'
  }
  if (!inlineKinds.has(type) || Object.hasOwn(input, 'previous'))
    throw Error(
      local(
        '正文仅支持内置图形，自定义程序和版本修订请用 visualize',
        'Inline figures must use built-in types. Use visualize for custom programs and revisions.',
      ),
    )
  const spec = { ...input, type }
  if (spec.type === 'lesson') {
    const data = typeof spec.content === 'string' ? JSON.parse(spec.content) : spec.content
    // An extra wrapper around a complete built-in diagram can be removed
    // without discarding any fields. The usual diagram checks still apply.
    if (data?.kind === 'diagram' && typeof data.content === 'string' && Object.keys(data).length === 2) {
      spec.type = 'diagram'
      spec.content = data.content
    }
    // A graph title can supply an omitted direction. Explicit flags win.
    if (
      data?.kind === 'graph' &&
      data.directed === undefined &&
      typeof spec.title === 'string' &&
      /有向图|\bdirected graph\b/i.test(spec.title) &&
      !/无向|非有向|[没不]有向|不是|转为|转换|对比|比较|[?？]|\bundirected\b|\bnot\b/i.test(spec.title)
    )
      spec.content = { ...data, directed: true }
  }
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
          throw Error(
            local('顶层与图形内容中的 ', 'Conflicting values for ') +
              key +
              local(' 设置冲突', ' in the figure and its content'),
          )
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
  return normalizePlot(validate(spec))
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
export function decodeInline(raw) {
  if (raw.length > maxInlineLength)
    throw Error(local('图形过大，请拆分图形', 'Figure too large. Split it into smaller figures.'))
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
      throw Error(local('图形 JSON 不完整或格式错误', 'Invalid or incomplete chart JSON'))
    }
  }
  // Lossless recovery for a single wrapped figure or a double-encoded
  // object. Never pick a winner among competing fields or infer any data.
  if (typeof input === 'string' && input.trim().startsWith('{')) input = JSON.parse(input)
  if (Array.isArray(input) && input.length === 1) input = input[0]
  if (
    input &&
    typeof input === 'object' &&
    Object.keys(input).length === 1 &&
    input.spec &&
    typeof input.spec === 'object'
  )
    input = input.spec
  return input
}

export function parseInline(raw) {
  let input = decodeInline(raw)
  if (input?.type === 'mermaid' && typeof input.content === 'string')
    input = { ...input, type: 'diagram' }
  if (
    input?.type === 'diagram' &&
    typeof input.content === 'object' &&
    input.content &&
    Object.keys(input.content).length === 1 &&
    typeof input.content.source === 'string'
  )
    input = { ...input, content: input.content.source }
  if (['lesson', 'quiz', 'quizSet'].includes(input?.type)) {
    const rawLesson = typeof input.content === 'string' ? JSON.parse(input.content) : input.content
    const lesson = input.type === 'lesson' ? unwrapQuiz(rawLesson) : rawLesson
    // Optional feedback with no entry for the right answer is ambiguous.
    // Keep the full explanation and never guess the option mapping.
    const questions =
      lesson?.kind === 'quizSet' ? lesson.questions : lesson?.kind === 'quiz' ? [lesson] : []
    if (Array.isArray(questions) && questions.length <= 12)
      for (const q of questions) {
        if (
          Array.isArray(q?.options) &&
          Array.isArray(q.feedback) &&
          q.feedback.length !== q.options.length &&
          q.feedback.length <= 8 &&
          q.feedback.every((x) => typeof x === 'string' && x.length <= 500)
        ) {
          delete q.feedback
          input.content = lesson
        }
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
      (field === 'series' &&
        (p.stacked || !['line', 'bar', 'radar', 'scatter'].includes(p.kind ?? p.chartType ?? p.type)))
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
    const note =
      'VR-201 · ' +
      local('部分图形未显示。第 ', 'Some data was omitted. Series ') +
      omitted.join('、') +
      local(' 组数据或表达式无效。', ' has invalid data or an invalid expression.')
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
