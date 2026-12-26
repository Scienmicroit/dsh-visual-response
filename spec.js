import { diagramBudget, sequenceText } from './ui/mermaid.js'
import { preflight } from './engine/markup.js'
import { local } from './locale/language.js'
import { checkActions, intents } from './actions.js'
import { boardItems } from './board.js'
import { checkDrawing } from './drawing.js'
import { everydayKinds, checkEveryday } from './everyday.js'
import { softwareKinds, checkSoftware } from './software.js'
import { systems, checkSystem } from './systems.js'
import { mathKinds, compile } from './math.js'
import { timed, sorts, linear, item, validOp, treeOrders, graphOrders, treeNodes } from './lessons.js'
import { sortTitle } from './sorting.js'
export const chartKinds = ['bar', 'line', 'scatter', 'pie', 'radar']
export const lessonKinds = [
  ...timed,
  ...mathKinds,
  ...softwareKinds,
  ...everydayKinds,
  'sine',
  'matrix',
  'ns',
  'quiz',
  'quizSet',
]
export const kinds = [
  'board',
  'drawing',
  'lesson',
  'chart',
  'function',
  'svg',
  'diagram',
  'formula',
  'surface',
  'interactive',
]
export const isId = (v) => typeof v === 'string' && /^[0-9a-f]{32}$/.test(v)
const number = (v) => Number.isFinite(v) && Math.abs(v) <= 1e12
const string = (v, limit = 160) => typeof v === 'string' && v.trim() && v.length <= limit
function check(ok, why, visualPath, visualCode) {
  if (!ok) throw Object.assign(Error(why), { visualPath, visualCode })
}
function fieldsOnly(obj, keys, prefix, msg) {
  const extra = Object.keys(obj).find((k) => !keys.includes(k))
  if (extra !== undefined) {
    const key = /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(extra) ? extra : '?'
    throw Object.assign(Error(msg), { visualCode: 102, visualPath: prefix + key, unknownField: true })
  }
}

// Only operate on freshly parsed JSON. Never choose between conflicting values.
function alias(obj, from, to, path) {
  if (!obj || !Object.hasOwn(obj, from)) return false
  check(
    !Object.hasOwn(obj, to) || JSON.stringify(obj[to]) === JSON.stringify(obj[from]),
    'Conflicting ' + from + ' and ' + to,
    path + '.' + to,
  )
  obj[to] = obj[from]
  delete obj[from]
  return true
}

function normalizeSeries(plot, chart) {
  let changed = false
  if (chart) {
    for (const key of ['chartType', 'type']) {
      if (key === 'type' && !chartKinds.includes(plot?.type)) continue
      if (alias(plot, key, 'kind', 'content')) changed = true
    }
    if (alias(plot, 'categories', 'labels', 'content')) changed = true
    // Normalize one unambiguous vector, then apply all ordinary chart limits.
    if (['pie', 'line', 'bar', 'radar'].includes(plot?.kind)) {
      const pairs =
        plot.kind === 'pie' &&
        !Object.hasOwn(plot, 'labels') &&
        Array.isArray(plot.series) &&
        plot.series.length > 0 &&
        plot.series.length <= 3000 &&
        plot.series.every(
          (r) => Array.isArray(r) && r.length === 2 && typeof r[0] === 'string' && number(r[1]),
        )
      if (pairs) {
        check(!Object.hasOwn(plot, 'values'), 'Conflicting values and series', 'content.series')
        plot.labels = plot.series.map((r) => r[0])
        plot.values = plot.series.map((r) => r[1])
        delete plot.series
      }
      if (Array.isArray(plot.labels) && Array.isArray(plot.values) && plot.values.every(number)) {
        check(!Object.hasOwn(plot, 'series'), 'Conflicting values and series', 'content.series')
        plot.series = [{ name: local('数值', 'Value'), data: plot.values }]
        delete plot.values
        changed = true
      }
    }
  }
  const key = chart ? 'series' : 'curves'
  const rows = plot?.[key]
  if (Array.isArray(rows) && rows.length <= (chart ? 16 : 8)) {
    for (const [i, row] of rows.entries()) {
      const path = 'content.' + key + '[' + i + ']'
      if (Array.isArray(row) && row.length === 2) {
        rows[i] = { name: row[0], [chart ? 'data' : 'expr']: row[1] }
        changed = true
        continue
      }
      if (alias(row, 'label', 'name', path)) changed = true
      if (chart ? alias(row, 'values', 'data', path) : alias(row, 'expression', 'expr', path))
        changed = true
    }
  }
  // A complete categorical matrix has a lossless default display. Never
  // infer shares, interpolate a trend, or override a declared chart type.
  if (
    chart &&
    plot &&
    !Object.hasOwn(plot, 'kind') &&
    Object.keys(plot).every((k) =>
      ['labels', 'series', 'unit', 'orientation', 'stacked', 'y'].includes(k),
    ) &&
    Array.isArray(plot.labels) &&
    Array.isArray(rows) &&
    rows.every((row) => row && Object.keys(row).every((k) => k === 'name' || k === 'data'))
  ) {
    plot.kind = 'bar'
    changed = true
  }
  return changed
}

// Some model replies put zoom options next to detail. Only move known
// fields on the freshly parsed content, then apply the usual validation.
function functionDetail(spec, plot) {
  const keys = ['difference', 'samples', 'envelope'].filter((key) => Object.hasOwn(plot, key))
  if (keys.length) {
    if (plot.detail === undefined && keys.some((key) => plot[key] !== false))
      plot.detail = { mode: 'zoom' }
    for (const key of keys) {
      if (plot.detail !== undefined) {
        const detail = plot.detail
        check(
          detail && typeof detail === 'object' && !Array.isArray(detail),
          local('无效的 content.detail', 'Invalid content.detail'),
        )
        check(
          !Object.hasOwn(detail, key) || JSON.stringify(detail[key]) === JSON.stringify(plot[key]),
          local('content 和 detail 中的 ', 'Conflicting settings for ') +
            key +
            local(' 设置冲突', ' in content and detail'),
        )
        detail[key] = plot[key]
      }
      delete plot[key]
    }
  }
  checkDetail(plot.detail, plot.x || [-10, 10], plot.curves.length)
  if (!keys.length) return spec
  const content = JSON.stringify(plot)
  check(
    string(content, 64000),
    local('函数图内容超过 64000 字符', 'Function content exceeds 64,000 characters'),
  )
  return { ...spec, content }
}

function checkDetail(detail, domain, count = 1) {
  if (detail === undefined) return
  check(
    detail &&
      typeof detail === 'object' &&
      ['zoom', 'sketch', 'both'].includes(detail.mode) &&
      Object.keys(detail).every((k) =>
        ['mode', 'x', 'focus', 'bounds', 'only', 'samples', 'envelope', 'difference'].includes(k),
      ),
    local(
      '局部图用 content.detail，mode 选 zoom、sketch 或 both',
      'Use content.detail with mode zoom, sketch or both',
    ),
  )
  for (const key of ['samples', 'envelope'])
    if (detail[key] !== undefined)
      check(
        typeof detail[key] === 'boolean',
        'detail.' + key + local(' 应为布尔值', ' must be a boolean'),
      )
  const pair = detail.difference
  if (pair !== undefined)
    check(
      pair === false ||
        (count >= 2 &&
          detail.mode !== 'sketch' &&
          (pair === true ||
            (Array.isArray(pair) &&
              pair.length === 2 &&
              pair[0] !== pair[1] &&
              pair.every((i) => Number.isInteger(i) && i >= 0 && i < count)))),
      local(
        '差值曲线需在 zoom 或 both 中指定两条不同曲线的下标，从 0 开始',
        'For differences, select two distinct zero-based curve indices in zoom or both mode',
      ),
    )
  if (detail.only !== undefined)
    check(
      typeof detail.only === 'boolean',
      local('独立局部图 detail.only 应为 true 或 false', 'Set detail.only to true or false'),
    )
  if (detail.focus !== undefined)
    check(
      detail.mode !== 'zoom' && ['trend', 'oscillation'].includes(detail.focus),
      local('草图的 focus 选 trend 或 oscillation', 'Sketch focus must be trend or oscillation'),
    )
  if (detail.bounds !== undefined) {
    const b = detail.bounds
    check(
      detail.focus === 'oscillation' &&
        Array.isArray(b) &&
        b.length === 2 &&
        b.every(number) &&
        b[0] < b[1],
      local(
        '振荡草图的参考范围 bounds 需为递增的有限区间',
        'Use increasing finite bounds for the oscillation sketch',
      ),
    )
  }
  if (detail.x !== undefined) {
    const x = detail.x
    check(
      Array.isArray(x) &&
        x.length === 2 &&
        x.every(number) &&
        x[0] < x[1] &&
        (!domain || (x[0] >= domain[0] && x[1] <= domain[1])),
      local(
        'detail.x 需为递增的有限区间，函数图请选主图 x 范围内的区间',
        'Use an increasing finite detail.x interval inside the main domain',
      ),
    )
  }
}

export const appearances = ['default', 'academic', 'textbook', 'infographic', 'auto']
export const parameters = {
  type: 'object',
  required: ['title', 'type', 'content'],
  additionalProperties: false,
  properties: {
    appearance: { type: 'string', enum: appearances },
    title: { type: 'string', description: 'Concise title in the language of the user.' },
    language: {
      type: 'string',
      enum: ['zh', 'en'],
      description: 'Language of generated chart explanations. Keep author text unchanged.',
    },
    type: {
      type: 'string',
      enum: kinds,
      description:
        'Prefer built-ins. For checklists and completion progress use lesson kind plan. A curve with live sliders uses function plus controls. Use interactive only for custom JS beyond the built-ins. Forms, inputs, CSS blocks and event handlers are stripped.',
    },
    actions: {
      type: 'array',
      items: { type: 'string', enum: Object.keys(intents) },
      minItems: 1,
      maxItems: 3,
      uniqueItems: true,
      description: 'Optional follow-up drafts, sent only by the user.',
    },
    content: {
      type: 'string',
      description:
        'String. JSON-encode board, drawing, lesson, chart and function. For function use {"x":[-4,4],"curves":[{"name":"y","expr":"b*x"}]} with b in top-level controls. Only custom interactive uses a JS body returning one HTML/SVG string using s.key, frame, t and dark. No DOM, imports, network or scripts.',
    },
    palette: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Optional shared order of entity names across related figures, e.g. ["A","B"]. Use the same order, including absent entities.',
    },
    cues: {
      type: 'array',
      description:
        'Optional for playback only. A bold sentence immediately after the figure jumps to its one-based frame (initial = 1, no operations yet). Use exact plain text without ** here. Prefer domain links such as **第 2 次访问 · 说明** or **第 3 拍 · 说明** without cues.',
      items: {
        type: 'object',
        required: ['step', 'text'],
        additionalProperties: false,
        properties: { step: { type: 'integer' }, text: { type: 'string' } },
      },
    },
    static: {
      type: 'boolean',
      description:
        'Set true for a fixed chart, function or lesson. Structures and systems show the final state, sorts show passes and trace compares snapshots (max 12 × 12). Quizzes require interaction. svg, diagram and formula are inherently static.',
    },
    description: { type: 'string', description: 'Short reading tip, caveat or data source.' },
    previous: {
      type: 'string',
      description:
        'Only for revising an existing figure. Omit for every additional independent figure, including figures in the same answer.',
    },
    height: {
      type: 'integer',
      description:
        'Optional canvas height for chart, function or surface in pixels, 220-800. Other types size to their content automatically.',
    },
    controls: {
      type: 'array',
      description:
        'Optional parameter sliders (up to 8). Omit for built-in step navigation. For function, surface or interactive. Keys are JS identifiers, also variables for expressions.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['key', 'label', 'min', 'max', 'value', 'step'],
        properties: {
          key: { type: 'string' },
          label: { type: 'string' },
          min: { type: 'number' },
          max: { type: 'number' },
          step: { type: 'number' },
          value: { type: 'number' },
        },
      },
    },
    numbers: {
      type: 'array',
      items: { type: 'number' },
      description:
        'Required for sorting lessons (1–50 numbers, radix integers). Set static:true for a pass-by-pass overview with up to 12 numbers. For a merge or quick recursion tree add view "tree" inside static lesson content. Initial state and playback frames do not count as passes. Omit for other lessons. For custom interactive scripts use s.numbers and return data-frames="N" on the root element to set a dynamic step count. Clamp frame to computed steps.',
    },
    frames: {
      type: 'integer',
      description:
        'Number of interactive states including the initial state (2–3600). Enables previous, next, seek, play and speed automatically. Omit for static.',
    },
    fps: { type: 'number', description: '1 to 30 frames per second. Use 1 for algorithm steps.' },
  },
}

// Read only attributes on the outer element. Text in data-viewBox or a
// quoted description must not supply dimensions for the drawing.
export function svgViewBox(content) {
  const open = /^\s*<svg\s((?:"[^"]*"|'[^']*'|[^'">])*)>/i.exec(content)
  if (!open || !/<\/svg>\s*$/i.test(content)) return
  const attrs = new Map()
  for (const m of open[1].matchAll(
    /(?:^|\s)([^\s="'<>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/g,
  )) {
    const name = m[1].toLowerCase()
    if (attrs.has(name)) return
    attrs.set(name, m[2] ?? m[3] ?? m[4])
  }
  if (attrs.has('viewbox'))
    return attrs
      .get('viewbox')
      .trim()
      .split(/[\s,]+/)
      .map(Number)
  const length = (name) => Number(/^(\d*\.?\d+)(?:px)?$/i.exec(attrs.get(name)?.trim())?.[1])
  return [0, 0, length('width'), length('height')]
}
export function validate(v) {
  check(v && !Array.isArray(v) && typeof v === 'object', 'Unexpected fields')
  fieldsOnly(v, Object.keys(parameters.properties), '', 'Unexpected fields')
  check(
    kinds.includes(v.type) && string(v.title) && string(v.content, 64000),
    'Require type, title and nonempty content (max 64000 chars)',
  )
  check(v.appearance === undefined || appearances.includes(v.appearance), 'Invalid appearance')
  // Inline answers sometimes use a locale tag. Keep the stored and rendered
  // value canonical without treating arbitrary text as a default language.
  if (v.language !== undefined && v.language !== 'zh' && v.language !== 'en') {
    const tag =
      typeof v.language === 'string' &&
      /^(zh|en)(?:[-_](?:Hans|Hant|Latn))?(?:[-_](?:[a-z]{2}|[0-9]{3}))?$/i.exec(v.language)
    check(tag, 'Invalid chart language')
    v = { ...v, language: tag[1].toLowerCase() }
  }
  if (v.actions !== undefined) checkActions(v.actions)
  if (v.palette !== undefined)
    check(
      Array.isArray(v.palette) &&
        v.palette.length > 0 &&
        v.palette.length <= 12 &&
        v.palette.every((k) => string(k, 80) && k === k.trim()) &&
        new Set(v.palette).size === v.palette.length,
      'Use 1–12 distinct palette labels',
    )
  if (v.static !== undefined) {
    check(typeof v.static === 'boolean', 'Expected boolean static flag')
    if (v.static)
      check(
        !['surface', 'interactive'].includes(v.type) && !v.controls?.length,
        'Static plots cannot have controls or playback',
      )
  }
  if (v.type === 'svg') {
    const bounds = svgViewBox(v.content)
    check(
      bounds?.length === 4 &&
        bounds.every(number) &&
        bounds[2] > 0 &&
        bounds[3] > 0 &&
        !/<\/svg>\s*<svg\b/i.test(v.content),
      'Provide a single static SVG with a viewBox or positive width and height',
    )
    preflight(v.content, true)
  }
  check(v.description === undefined || string(v.description, 800), 'Invalid description')
  check(v.previous === undefined || isId(v.previous), 'Invalid previous id')
  check(
    v.height === undefined || (Number.isInteger(v.height) && v.height >= 220 && v.height <= 800),
    'Height must be 220–800',
  )
  check(
    v.frames === undefined ||
      (v.type === 'interactive' && Number.isInteger(v.frames) && v.frames >= 2 && v.frames <= 3600),
    'Invalid frame count',
  )
  check(v.fps === undefined || (v.frames && number(v.fps) && v.fps >= 1 && v.fps <= 30), 'Invalid fps')
  // Some models put the input beside the lesson kind. Move only this field
  // for known sorts, before applying all size, numeric and lesson checks.
  let lesson = v.type === 'lesson' ? JSON.parse(v.content) : undefined
  if (sorts.includes(lesson?.kind) && Object.hasOwn(lesson, 'numbers')) {
    const { numbers, ...rest } = lesson
    check(
      v.numbers === undefined ||
        (Array.isArray(v.numbers) &&
          Array.isArray(numbers) &&
          v.numbers.length === numbers.length &&
          numbers.every((value, i) => value === v.numbers[i])),
      'Conflicting sort inputs',
    )
    v = { ...v, numbers, content: JSON.stringify(rest) }
    lesson = rest
  }
  if (v.numbers !== undefined)
    check(
      ['interactive', 'lesson'].includes(v.type) &&
        Array.isArray(v.numbers) &&
        v.numbers.length >= 1 &&
        v.numbers.length <= 50 &&
        v.numbers.every(number),
      'Invalid numeric array',
    )
  if (v.type === 'board') boardItems(JSON.parse(v.content))
  if (v.type === 'drawing') checkDrawing(JSON.parse(v.content))
  if (v.type === 'lesson') {
    const p = unwrapQuiz(lesson)
    if (p !== lesson) v = { ...v, content: JSON.stringify(p) }
    // Only normalize the outer lesson. Keep quiz payloads, nested diagrams
    // and each individual step subject to their original exact schemas.
    if (stripLessonDisplay(p, v.title)) v = { ...v, content: JSON.stringify(p) }
    // Do not package a local key in a question intended for the next turn.
    if (p.kind === 'quiz' && p.grading === 'chat') {
      delete p.answer
      delete p.why
      delete p.feedback
      v = { ...v, content: JSON.stringify(p) }
    }
    lessonSpec(v, p)
    if (v.numbers || (v.static && p.kind === 'trace')) {
      const title = sortTitle(v, p)
      if (title !== v.title) v = { ...v, title }
    }
  }
  if (v.cues !== undefined) {
    const playable = v.frames || (!v.static && v.type === 'lesson' && timed.includes(lesson.kind))
    check(
      playable &&
        Array.isArray(v.cues) &&
        v.cues.length > 0 &&
        v.cues.length <= 16 &&
        v.cues.every(
          (c) =>
            c &&
            typeof c === 'object' &&
            Object.keys(c).length === 2 &&
            string(c.text, 160) &&
            c.text === c.text.trim() &&
            Number.isInteger(c.step) &&
            c.step >= 1 &&
            c.step <= (v.frames || 3600),
        ) &&
        new Set(v.cues.map((c) => c.text)).size === v.cues.length,
      'Use unique cue text and one-based step numbers on playable cards',
    )
  }
  const controls = v.controls === undefined ? [] : v.controls
  check(
    Array.isArray(controls) &&
      controls.length <= 8 &&
      (!controls.length || ['interactive', 'function', 'surface'].includes(v.type)),
    'Unsupported controls',
  )
  const used = new Set([
    'Math',
    's',
    't',
    'dark',
    'frame',
    'constructor',
    'prototype',
    'numbers',
    'eval',
    'arguments',
    ...(v.type === 'interactive' ? [] : ['x', 'y']),
  ])
  for (const [i, c] of controls.entries()) {
    check(
      c && string(c.label, 60) && string(c.key, 32) && /^[a-zA-Z]\w*$/.test(c.key) && !used.has(c.key),
      'Invalid or duplicate control key',
      'controls[' + i + '].key',
    )
    used.add(c.key)
    check(
      [c.min, c.max, c.value, c.step].every(number) &&
        c.min < c.max &&
        c.value >= c.min &&
        c.value <= c.max &&
        c.step > 0 &&
        c.step <= c.max - c.min &&
        (c.max - c.min) / c.step <= 1e6,
      'Invalid slider range',
      'controls[' + i + ']',
    )
    check(
      Object.keys(c).every((k) => Object.hasOwn(parameters.properties.controls.items.properties, k)),
      'Unknown control property',
    )
  }
  if (v.type === 'chart' || v.type === 'function') {
    const p = JSON.parse(v.content)
    if (normalizeSeries(p, v.type === 'chart')) {
      const content = JSON.stringify(p)
      check(string(content, 64000), 'Normalized content exceeds 64000 characters')
      v = { ...v, content }
    }
    if (v.type === 'chart') {
      check(chartKinds.includes(p.kind), 'Expected chart kind', 'content.kind', 103)
      check(
        Array.isArray(p.series) && p.series.length && p.series.length <= 16,
        'Expected 1–16 series',
        'content.series',
        103,
      )
      check(
        p.stacked === undefined || p.stacked === false || (p.kind === 'bar' && p.stacked === true),
        'Invalid chart stacking',
        'content.stacked',
        103,
      )
      const xy = p.kind === 'scatter'
      check(
        xy || (Array.isArray(p.labels) && p.labels.every((x) => string(x, 100) || number(x))),
        'Missing chart labels',
      )
      check(p.unit === undefined || p.unit === '' || string(p.unit, 24), 'Invalid unit')
      check(p.kind !== 'pie' || p.series.length === 1, 'Pie needs a single series')
      check(
        p.kind !== 'radar' || (p.labels.length >= 3 && p.labels.length <= 30),
        'Radar needs 3–30 axes',
      )
      for (const [i, line] of p.series.entries()) {
        check(
          string(line?.name, 80) &&
            Array.isArray(line.data) &&
            line.data.length > 0 &&
            line.data.length <= 3000 &&
            (xy || line.data.length === p.labels.length) &&
            line.data.every((d) =>
              xy
                ? Array.isArray(d) && d.length === 2 && d.every(number)
                : number(d) && (!['pie', 'radar'].includes(p.kind) || d >= 0),
            ),
          'Check chart data and label count',
          'content.series[' + i + '].' + (string(line?.name, 80) ? 'data' : 'name'),
          xy ? 113 : 103,
        )
      }
    } else {
      check(
        Array.isArray(p.curves) &&
          p.curves.length > 0 &&
          p.curves.length <= 8 &&
          p.curves.every((c) => string(c.name, 80) && string(c.expr, 1200)),
        'Expected curves with name and expr',
      )
    }
    if (v.type === 'function' || !['pie', 'radar'].includes(p.kind)) {
      for (const axis of v.type === 'function' || p.kind === 'scatter' ? ['x', 'y'] : ['y'])
        check(
          p[axis] === undefined ||
            (Array.isArray(p[axis]) &&
              p[axis].length === 2 &&
              p[axis].every(number) &&
              p[axis][0] < p[axis][1]),
          'Invalid domain for ' + axis + '. Expected [min, max] with finite min < max.',
        )
    }
    if (v.type === 'function') return functionDetail(v, p)
  }
  if (v.type === 'interactive' && /^\s*</.test(v.content)) {
    preflight(v.content)
    check(!/<script[\s>]/i.test(v.content), 'Use a function body returning HTML, no script tag')
  }
  if (v.type === 'diagram') {
    check(diagramBudget(v.content), 'Mermaid source too complex')
    const content = sequenceText(v.content)
    if (content !== v.content) v = { ...v, content }
    check(
      diagramBudget(v.content) &&
        !/%%\{|^\s*---|\bclick\s|(?:https?|javascript|data):/im.test(v.content),
      'Remove Mermaid directives, actions and URLs',
    )
  }
  return v
}

// Lessons own their palette and legend. Do not forward model-supplied
// styling to the renderer, infer variable names or discard arbitrary keys.
// p is parsed from the string in validate, never the caller's object.
function stripLessonDisplay(p, title) {
  if (!lessonKinds.includes(p?.kind) || p.kind === 'quiz' || p.kind === 'quizSet') return false
  const list = (value, valid) => Array.isArray(value) && value.length <= 50 && value.every(valid)
  let changed = false
  for (const [key, value] of Object.entries(p)) {
    if (
      (key === 'title' && value === title) ||
      (['showLegend', 'showLabels', 'showGrid'].includes(key) && typeof value === 'boolean') ||
      (key === 'legend' &&
        (typeof value === 'boolean' || list(value, (s) => string(s, 80) && !/[<>\x00-\x1f]/.test(s)))) ||
      (['colors', 'palette'].includes(key) &&
        list(value, (s) => typeof s === 'string' && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(s)))
    ) {
      delete p[key]
      changed = true
    }
  }
  return changed
}

// Only unwrap a homogeneous set. Never infer missing choices, keys or grading.
export function unwrapQuiz(p) {
  if (!p || ![undefined, 'quiz', 'quizSet'].includes(p.kind)) return p
  const field = ['steps', 'items', 'questions'].find((k) => Array.isArray(p[k]))
  if (!field || (field === 'questions' && p.kind === 'quizSet')) return p
  const items = p[field]
  if (
    !items.length ||
    items.length > 12 ||
    (p.title !== undefined && !string(p.title)) ||
    !Object.keys(p).every((k) => [field, 'kind', 'title', 'layout'].includes(k)) ||
    !items.every(
      (q) =>
        q &&
        (q.kind === 'quiz' || q.kind === undefined) &&
        typeof q.question === 'string' &&
        Array.isArray(q.options),
    )
  )
    return p
  if (items.length === 1 && p.layout === undefined) return { kind: 'quiz', ...items[0] }
  return { kind: 'quizSet', questions: items, layout: p.layout }
}

function lessonSpec(spec, p = JSON.parse(spec.content)) {
  const list = (a, max) => Array.isArray(a) && a.length > 0 && a.length <= max
  const text = (x) => string(x, 500)
  const cell = (x) => number(x) || text(x)
  const fields = (obj, names) =>
    obj && typeof obj === 'object' && Object.keys(obj).every((k) => names.includes(k))
  check(p && typeof p === 'object', 'Expected lesson object')
  const sort = sorts.includes(p.kind)
  check(sort === !!spec.numbers, 'Use top-level numbers only for sorting lessons')
  check(
    !spec.static ||
      timed.includes(p.kind) ||
      ['matrix', 'ns', 'sine', ...softwareKinds, ...mathKinds, ...everydayKinds].includes(p.kind),
    'This lesson needs interaction',
  )
  const only = (...keys) => fieldsOnly(p, ['kind', ...keys], 'content.', 'Unexpected lesson fields')
  if (everydayKinds.includes(p.kind)) return checkEveryday(p, only, check)
  if (softwareKinds.includes(p.kind)) return checkSoftware(p, only, check)
  if (systems.includes(p.kind)) return checkSystem(p, only, check)
  if (mathKinds.includes(p.kind)) {
    const range = (v, min, max, scale) =>
      v === undefined ||
      (number(v) && v >= min && v <= max && Math.abs(v * scale - Math.round(v * scale)) < 1e-8)
    const pair = (v) =>
      Array.isArray(v) && v.length === 2 && v.every((n) => number(n) && range(n, -6, 6, 10))
    if (['chord', 'incline', 'vector', 'transform'].includes(p.kind) && p.detail !== undefined) {
      checkDetail(p.detail)
      check(
        p.detail.mode === 'sketch' && fields(p.detail, ['mode', 'only']),
        local(
          '方向和分解示意请用 detail.mode = sketch，可加 only',
          'Use detail.mode = sketch for directions and components. You may add only.',
        ),
      )
    }
    if (p.kind === 'chord') {
      only('radius', 'angle', 'detail')
      check(
        range(p.angle, 1, 180, 1) && range(p.radius, 0.1, 100, 10),
        local(
          '圆心角为 1 到 180 的整数度数，半径 0.1 到 100，保留一位小数',
          'Choose an integer angle from 1 to 180 degrees and a radius from 0.1 to 100 with one decimal place',
        ),
      )
    } else if (p.kind === 'incline') {
      only('angle', 'mass', 'g', 'detail')
      check(
        range(p.angle, 0, 90, 1) && range(p.mass, 0.1, 100, 10) && range(p.g, 0.01, 30, 100),
        local(
          '倾角为 0 到 90 的整数度数，质量 0.1 到 100 kg，g 在 0.01 到 30 之间',
          'Choose an integer angle from 0 to 90 degrees, mass from 0.1 to 100 kg and g from 0.01 to 30',
        ),
      )
    } else if (p.kind === 'vector' || p.kind === 'transform') {
      only(p.kind === 'vector' ? 'u' : 'matrix', 'v', 'detail', ...(p.kind === 'transform' ? ['t'] : []))
      check(
        (p.u === undefined || pair(p.u)) && (p.v === undefined || pair(p.v)),
        'Use 2D vectors with components -6 to 6 in tenths',
      )
      if (p.kind === 'transform')
        check(
          (p.matrix === undefined ||
            (Array.isArray(p.matrix) && p.matrix.length === 2 && p.matrix.every(pair))) &&
            range(p.t, 0, 1, 100),
          'Use a 2x2 matrix in tenths from -6 to 6 and t in [0,1]',
        )
    } else {
      if (p.kind === 'integral') {
        only('expr', 'a', 'b', 'n', 'detail')
        check(
          range(p.a, -100, 100, 100) && range(p.b, -100, 100, 100) && range(p.n, 1, 120, 1),
          'Use bounds -100 to 100 in hundredths and 1–120 rectangles',
        )
      } else {
        only('expr', 'at', p.kind === 'limit' ? 'k' : 'h', 'detail')
        check(
          range(p.at, -100, 100, 100) && range(p.h, -3, 3, 100) && range(p.k, 0, 6, 1),
          'Use at in -100 to 100, h in -3 to 3 (hundredths), k integer 0 to 6',
        )
      }
      checkDetail(p.detail)
      compile(p.expr)
    }
    return
  }
  if (sort) {
    check(
      !spec.static || spec.numbers.length <= 12,
      'A static sorting overview accepts up to 12 numbers',
    )
    if (p.view !== undefined) {
      check(
        p.view === 'tree' && spec.static && ['merge', 'quick'].includes(p.kind),
        'Tree view requires a static merge or quick sort',
      )
      return only('view')
    }
    if (p.kind === 'radix')
      check(spec.numbers.every(Number.isSafeInteger), 'Radix sort requires integers')
    return only()
  }
  if (linear.includes(p.kind)) {
    only('items', 'ops')
    check(
      p.items === undefined || (Array.isArray(p.items) && p.items.length <= 24 && p.items.every(item)),
      'Use up to 24 short initial items',
    )
    check(
      p.ops === undefined ||
        (Array.isArray(p.ops) && p.ops.length <= 100 && p.ops.every((op) => validOp(p.kind, op))),
      'Invalid structure operations (up to 100)',
    )
    return
  }
  const label = (v) => item(v) && String(v).length <= 8
  if (p.kind === 'tree') {
    only('nodes', 'order')
    check(p.order === undefined || treeOrders.includes(p.order), 'Invalid tree order')
    check(
      treeNodes(p.nodes).every((n) => label(n.value)),
      'Use short tree labels',
    )
    return
  }
  if (p.kind === 'graph') {
    only('nodes', 'edges', 'order', 'start', 'directed')
    check(
      list(p.nodes, 14) && p.nodes.every(label) && new Set(p.nodes.map(String)).size === p.nodes.length,
      'Use 1–14 unique short graph labels',
    )
    const vertex = (i) => Number.isInteger(i) && i >= 0 && i < p.nodes.length
    check(p.order === undefined || graphOrders.includes(p.order), 'Use bfs or dfs')
    check(p.start === undefined || vertex(p.start), 'Unknown start index')
    check(p.directed === undefined || typeof p.directed === 'boolean', 'Invalid graph direction')
    check(
      Array.isArray(p.edges) &&
        p.edges.length <= 48 &&
        p.edges.every((e) => Array.isArray(e) && e.length === 2 && e.every(vertex) && e[0] !== e[1]),
      'Use edges [from,to] with distinct zero-based node indices',
    )
    return
  }
  if (p.kind === 'sine') {
    only('a', 'w')
    for (const n of [p.a, p.w])
      check(
        n === undefined || (number(n) && n >= 0.1 && n <= 5 && Number.isInteger(n * 10)),
        'Use 0.1–5 in tenths',
      )
  } else if (p.kind === 'matrix') {
    only('rows')
    check(
      list(p.rows, 24) &&
        p.rows.every((r) => list(r, 16) && r.length === p.rows[0].length && r.every(cell)),
      'Expected rectangular matrix',
    )
  } else if (p.kind === 'quizSet') {
    only('questions', 'layout')
    check(
      p.layout === undefined || ['horizontal', 'vertical', 'paged'].includes(p.layout),
      'Invalid quiz layout',
    )
    check(
      list(p.questions, 12) && p.questions.length >= 2,
      local('联合测验需要 2–12 题', 'A quiz set needs 2–12 questions'),
    )
    for (const q of p.questions) {
      check(
        q &&
          typeof q === 'object' &&
          !Array.isArray(q) &&
          (!Object.hasOwn(q, 'kind') || q.kind === 'quiz') &&
          q.grading !== 'chat',
        local('测验中只能包含单选题', 'Only single-choice questions are supported'),
      )
      lessonSpec({ content: JSON.stringify({ ...q, kind: 'quiz' }) })
    }
  } else if (p.kind === 'quiz') {
    only('question', 'options', 'answer', 'why', 'feedback', 'hint', 'diagram', 'grading')
    check(
      p.grading === undefined || ['local', 'chat'].includes(p.grading),
      'Expected local or chat grading',
    )
    if (p.diagram !== undefined) {
      check(p.diagram?.kind === 'ns', 'Quiz diagram must be a static N-S diagram')
      lessonSpec({ content: JSON.stringify(p.diagram) })
    }
    check(p.hint === undefined || text(p.hint), 'Expected a short hint')
    check(
      text(p.question) &&
        list(p.options, 8) &&
        p.options.length >= 2 &&
        p.options.every(text) &&
        (p.feedback === undefined ||
          (Array.isArray(p.feedback) &&
            p.feedback.length === p.options.length &&
            p.feedback.every((x) => typeof x === 'string' && x.length <= 500))) &&
        (p.grading === 'chat' ||
          (Number.isInteger(p.answer) && p.answer >= 0 && p.answer < p.options.length && text(p.why))),
      'Expected question, options, zero-based answer and why',
    )
  } else if (p.kind === 'trace') {
    only('steps', 'names', 'lines', 'diagram')
    const { names, lines, diagram } = p
    if (names !== undefined)
      check(
        list(names, 12) &&
          names.every((x) => string(x, 32)) &&
          new Set(names.map((x) => x.trim())).size === names.length,
        'Expected unique variable names',
      )
    if (lines !== undefined)
      check(
        list(lines, 60) && lines.every((x) => string(x, 240) && !/[\n\r]/.test(x)),
        'Use one string per line of code',
      )
    let blocks
    if (diagram !== undefined) {
      check(!spec.static && diagram?.kind === 'ns', 'A linked diagram needs an interactive N-S trace')
      blocks = lessonSpec({ content: JSON.stringify(diagram) })
    }
    const ref = (i, size) =>
      size === undefined ? i === undefined : Number.isInteger(i) && i >= 1 && i <= size
    check(
      list(p.steps, spec.static ? 12 : 200) &&
        p.steps.every(
          (s) =>
            fields(s, ['note', 'values', 'focus', 'code', 'line', 'block']) &&
            ref(s.line, lines?.length) &&
            ref(s.block, blocks) &&
            (!names || s.values?.length === names.length) &&
            text(s.note) &&
            Array.isArray(s.values) &&
            s.values.length <= (spec.static ? 12 : 50) &&
            s.values.every(cell) &&
            (s.code === undefined || text(s.code)) &&
            (s.focus === undefined ||
              (Number.isInteger(s.focus) && s.focus >= 0 && s.focus < s.values.length)),
        ),
      'Expected trace steps with note, values, optional focus and code' +
        (spec.static ? ' (max 12 steps and 12 values per step)' : ''),
    )
  } else if (p.kind === 'ns') {
    only('blocks', 'notation', 'trueSide', 'labels', 'empty')
    const side = (x) => x === undefined || ['left', 'right'].includes(x)
    function branchStyle(b) {
      check(side(b.trueSide), 'Expected left or right for trueSide')
      const a = b.labels
      check(
        a === undefined ||
          (Array.isArray(a) &&
            a.length === 2 &&
            a.every((x) => string(x, 8)) &&
            a[0].trim() !== a[1].trim()),
        'Use distinct [true,false] labels',
      )
    }
    branchStyle(p)
    check(
      p.notation === undefined || ['standard', 'textbook'].includes(p.notation),
      'Invalid N-S notation',
    )
    check(p.empty === undefined || ['arrow', 'text'].includes(p.empty), 'Invalid empty branch style')
    let count = 0
    function blocks(a, depth) {
      check(depth <= 6 && list(a, 60), 'Invalid or too deeply nested blocks')
      for (const item of a) {
        check(++count <= 100, 'Too many blocks')
        if (text(item)) continue
        if (fields(item, ['call']) && text(item.call)) continue
        if (fields(item, ['if', 'then', 'else', 'trueSide', 'labels']) && text(item.if)) {
          branchStyle(item)
          if (!(Array.isArray(item.then) && item.then.length === 0 && list(item.else, 60)))
            blocks(item.then, depth + 1)
          // A single-branch conditional may omit else or spell it as [].
          if (item.else !== undefined && !(Array.isArray(item.else) && !item.else.length))
            blocks(item.else, depth + 1)
        } else if (fields(item, ['switch', 'cases']) && text(item.switch)) {
          check(list(item.cases, 6) && item.cases.length >= 2, 'Use 2–6 switch cases')
          const labels = new Set()
          for (const branch of item.cases) {
            check(
              Array.isArray(branch) && branch.length === 2 && text(branch[0]) && !labels.has(branch[0]),
              'Expected distinct [case,blocks] pairs',
            )
            labels.add(branch[0])
            blocks(branch[1], depth + 1)
          }
        } else {
          const key = item?.for !== undefined ? 'for' : item?.until !== undefined ? 'until' : 'while'
          check(
            fields(item, [key, 'body', 'side', 'label']) &&
              side(item.side) &&
              text(item[key]) &&
              (item.label === undefined || text(item.label)),
            'Invalid block',
          )
          blocks(item.body, depth + 1)
        }
      }
    }
    blocks(p.blocks, 1)
    return count
  } else throw Error('Unknown lesson kind')
}

// Only existing 0.4.0 records may contain a group of figures. Never accept
// groups in tool calls or inline JSON, including inside another group.
export function storedFigures(spec) {
  if (spec?.type !== 'page') {
    validate(spec)
    return null
  }
  check(
    Object.keys(spec).every((k) =>
      ['title', 'description', 'type', 'content', 'previous'].includes(k),
    ) &&
      string(spec.title) &&
      string(spec.content, 64000) &&
      (spec.description === undefined || string(spec.description, 800)) &&
      (spec.previous === undefined || isId(spec.previous)),
    'Invalid archived visual',
  )
  const input = JSON.parse(spec.content)
  check(Array.isArray(input) && input.length >= 1 && input.length <= 8, 'Invalid archived figures')
  return input.map((block) => {
    check(block && !Object.hasOwn(block, 'previous'), 'Invalid archived figure')
    if (['chart', 'function', 'lesson'].includes(block.type) && typeof block.content === 'object')
      block.content = JSON.stringify(block.content)
    return validate(block)
  })
}
