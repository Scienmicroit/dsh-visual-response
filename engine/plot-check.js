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
function axisSegments(d, add) {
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
      if ((a !== x && b !== y) || ++count > 2) return false
      add(a === x ? 'v' : 'h', x, y, a, b)
    }
    x = a
    y = b
  }
  return true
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
      const d =
        name === 'line'
          ? 'M' + (a.x1 ?? 0) + ' ' + (a.y1 ?? 0) + 'L' + (a.x2 ?? 0) + ' ' + (a.y2 ?? 0)
          : name === 'polyline'
            ? 'M' + (a.points ?? '')
            : (a.d ?? '')
      data = !axisSegments(d, (axis, x, y, a, b) => {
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
