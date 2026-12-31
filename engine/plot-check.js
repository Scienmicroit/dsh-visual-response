import { preflight } from './markup.js'

// A warning for an apparent quantitative plot, never a reason to discard a
// saved SVG. Do not infer data from the surrounding prose or from grid lines.
const plot =
  /折线|柱状|条形图|散点|趋势|累计|净现金流|随.{1,12}变化|曲线|数据分布|变化图|走势|统计图|\b(?:(?:line|bar|column|scatter|area|time series) (?:chart|graph|plot)|trends?|cumulative|curves?|over time|vs)\b/i
const exemplar =
  /空白|模板|待填|待绘|自行绘|自己画|仅.{0,5}(?:坐标|网格|参考线)|坐标系示意|全(?:部)?(?:为|是)?(?:零|0)|零值|均为\s*0|all (?:zero|0)|无(?:有效)?数据|暂无数据|恒定|常数函数|渐近线|\b(?:blank|template|empty|axes only|no data|constant|asymptote)\b/i
const hidden = /^(?:defs|marker|clippath|mask|pattern|symbol|metadata)$/

function attributes(raw) {
  const out = Object.create(null)
  for (const m of raw.matchAll(/(?:^|\s)([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/g))
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4]
  return out
}

// Recognize only straight, axis-aligned segments. Unknown commands, oblique
// lines, polygons and stair-step traces are all possible data.
function axisSegments(d, add, limit = 2) {
  const tokens = d.match(/[a-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || []
  let x = 0,
    y = 0,
    cmd,
    count = 0
  for (let i = 0; i < tokens.length;) {
    if (/^[a-z]$/i.test(tokens[i])) cmd = tokens[i++]
    if (!cmd || !/^[mlhv]$/i.test(cmd)) return false
    const relative = cmd === cmd.toLowerCase()
    const op = cmd.toUpperCase()
    const a = op === 'V' ? x : Number(tokens[i++]) + (relative ? x : 0)
    const b = op === 'H' ? y : Number(tokens[i++]) + (relative ? y : 0)
    if (!Number.isFinite(a) || !Number.isFinite(b)) return false
    if (op === 'M') {
      cmd = relative ? 'l' : 'L'
      count = 0
    } else if (a !== x || b !== y) {
      if ((a !== x && b !== y) || ++count > limit) return false
      add(a === x ? 'v' : 'h', x, y, a, b)
    }
    x = a
    y = b
  }
  return true
}

function pathData(name, a) {
  if (name === 'line')
    return 'M' + (a.x1 ?? 0) + ' ' + (a.y1 ?? 0) + 'L' + (a.x2 ?? 0) + ' ' + (a.y2 ?? 0)
  return name === 'polyline' ? 'M' + (a.points ?? '') : (a.d ?? '')
}

// Only retry an unambiguous counter reset: assignment, test and update of
// the same variable, with the return leg attached to the assignment's input.
export function resetsCounter(spec) {
  if (
    spec?.type !== 'svg' ||
    !/>\s*\w+\s*(?:[≤≥>]|!=|&[lg]t;)/.test(spec.content) ||
    /反例|错误示范|故意|counterexample|incorrect|broken loop/i.test(spec.title) ||
    /\b(?:transform|style|display|visibility|opacity|clip-path|mask)\s*=/i.test(spec.content)
  )
    return false
  const labels = [],
    boxes = [],
    edges = []
  let skip = Infinity
  preflight(spec.content, true, (name, raw, depth, text) => {
    if (depth > skip) return
    skip = hidden.test(name) ? depth : Infinity
    const a = attributes(raw)
    if (name === 'text')
      labels.push({ x: +a.x, y: +a.y, text: text.trim().replace(/&lt;/g, '<').replace(/&gt;/g, '>') })
    if (name === 'rect') boxes.push({ x: +a.x, y: +a.y, w: +a.width, h: +a.height })
    if (['line', 'path', 'polyline'].includes(name) && !a['stroke-dasharray'] && !a['marker-start']) {
      const parts = []
      if (axisSegments(pathData(name, a), (_, x, y, u, v) => parts.push({ x, y, u, v }), 8))
        edges.push(...parts)
    }
  })
  if (labels.length > 64 || boxes.length > 64 || edges.length > 128) return false
  const box = ({ x, y }) => {
    const matches = boxes.filter((b) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h)
    return matches.length === 1 && matches[0]
  }
  for (const test of labels) {
    const variable = /^([a-zA-Z_]\w*)\s*(?:[≤≥<>]|!=)/.exec(test.text)?.[1]
    if (!variable) continue
    const init = new RegExp(
      '(?:^|[,，;；]\\s*)' + variable + '\\s*(?::?=|←)\\s*-?\\d+(?=\\s*[,，;；]|$)',
    )
    const update = new RegExp(
      '^' + variable + '\\s*(?:\\+\\+|--|[+-]=|(?::?=|←)\\s*' + variable + '\\s*[+-])',
    )
    const starts = labels.filter((l) => init.test(l.text))
    const step = labels.find((l) => update.test(l.text) && box(l))
    if (starts.length !== 1 || !step) continue
    const start = box(starts[0]),
      check = box(test)
    if (!start || !check) continue
    // Project a top-down or left-to-right spine onto the direction of flow.
    for (const [x, y, u, v, w, h] of [
      ['x', 'y', 'u', 'v', 'w', 'h'],
      ['y', 'x', 'v', 'u', 'h', 'w'],
    ]) {
      if (step[y] <= check[y]) continue
      const spine = edges.find(
        (e) =>
          e[y] === start[y] + start[h] &&
          e[v] === check[y] &&
          e[x] === e[u] &&
          e[y] < e[v] &&
          [start, check].every((b) => e[x] > b[x] && e[x] < b[x] + b[w]),
      )
      if (!spine) continue
      const input = edges.find(
        (e) => e[v] === start[y] && e[y] < e[v] && e[x] === spine[x] && e[u] === spine[x],
      )
      if (
        input &&
        edges.some(
          (e) =>
            e[u] === spine[x] &&
            e[x] !== e[u] &&
            e[y] === e[v] &&
            e[y] >= input[y] &&
            e[y] <= input[v] &&
            edges.some(
              (back) =>
                back[x] === e[x] &&
                back[u] === e[x] &&
                back[v] === e[y] &&
                back[y] > check[y] + check[h],
            ),
        )
      )
        return true
    }
  }
  return false
}

// Border decorations should never cause paid retries on their own. Without
// explicit legend metadata a small symbol + caption is only a soft warning.
function canvas(a, view) {
  return ['width', 'height'].every(
    (k, i) =>
      (a[k] === '100%' ||
        (view?.[i + 2] > 0 && parseFloat(a[k]) === view[i + 2] && !a[k].includes('%'))) &&
      Number(a[i ? 'y' : 'x'] || 0) === (view?.[i] || 0),
  )
}
function legendMark(mark, captions, view, axes) {
  const [left, top, w, h] = view || []
  const x = Number(mark.cx ?? mark.x),
    y = Number(mark.cy ?? mark.y)
  const size = mark.r ? 2 * Number(mark.r) : Math.max(Number(mark.width), Number(mark.height))
  if (!(size > 0 && size <= 20 && w && h)) return false
  const outside = axes
    ? y < axes.top || y > axes.bottom || x < axes.left || x > axes.right
    : y < top + h * 0.12 || y > top + 0.9 * h || x > left + w * 0.88
  return (
    outside &&
    captions.some((c) => Math.abs(c.y - y) <= Math.max(8, size) && c.x > x && c.x - x <= size + 16)
  )
}

export function missingPlot(spec, { automatic = false } = {}) {
  if (spec?.type !== 'svg' || typeof spec.content !== 'string') return false
  const labels = [spec.title, spec.description]
  let skip = Infinity,
    data = false,
    horizontal = 0,
    vertical = 0
  const styles = [],
    marks = [],
    captions = []
  let view, axes
  const extents = (x, y) => {
    if (!axes) axes = { left: x, right: x, top: y, bottom: y }
    axes.left = Math.min(axes.left, x)
    axes.right = Math.max(axes.right, x)
    axes.top = Math.min(axes.top, y)
    axes.bottom = Math.max(axes.bottom, y)
  }
  preflight(spec.content, true, (name, raw, depth, text) => {
    if (data || depth > skip) return
    skip = Infinity
    const a = attributes(raw)
    for (const pair of (a.style || '').split(';')) {
      const [key, val] = pair.split(':')
      if (val) a[key.trim().toLowerCase()] = val.trim()
    }
    if (/(?:^|[-_\s])legend(?:[-_\s]|$)/i.test([a.id, a.class, a.role].join(' '))) {
      skip = depth
      return
    }
    if (
      hidden.test(name) ||
      a.display === 'none' ||
      a.visibility === 'hidden' ||
      Number(a.opacity) === 0
    ) {
      skip = depth
      return
    }
    const dash = a['stroke-dasharray'] ?? styles[depth - 1]
    styles[depth] = dash
    if (name === 'svg') {
      labels.push(a['aria-label'])
      view = a.viewbox
        ?.trim()
        .split(/[\s,]+/)
        .map(Number)
    }
    if (name === 'text') captions.push({ x: Number(a.x), y: Number(a.y) })
    if (name === 'text' || name === 'title' || name === 'tspan') labels.push(text)
    if (/rotate|skew|matrix/i.test(a.transform)) data = true
    if (name === 'rect') {
      // A canvas background is common even on an unfinished plot.
      if (!canvas(a, view) && Number(a.width) !== 0 && Number(a.height) !== 0) marks.push(a)
    } else if (name === 'circle') {
      if (Number(a.r) !== 0) marks.push(a)
    } else if (['ellipse', 'polygon'].includes(name)) data = true
    else if (['line', 'path', 'polyline'].includes(name)) {
      data = !axisSegments(pathData(name, a), (axis, x, y, a, b) => {
        extents(x, y)
        extents(a, b)
        if (dash && dash !== 'none') return
        if (axis === 'h') horizontal++
        else vertical++
      })
    }
  })
  const title = labels.filter(Boolean).join(' ')
  if (data || !plot.test(title) || exemplar.test(title)) return false
  if (
    marks.length &&
    (automatic || marks.length > 24 || !marks.every((m) => legendMark(m, captions, view, axes)))
  )
    return false
  // Preserve a solid horizontal series (including a zero line) when in doubt.
  return horizontal === 0 || (horizontal === 1 && vertical === 1)
}
