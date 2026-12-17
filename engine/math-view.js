import { drawing, el, box } from './view.js'
import {
  derivative,
  integral,
  approach,
  vectors,
  transform,
  holeEstimate,
  crossesJump,
} from './calculus.js'

const teal = 'var(--accent)',
  blue = 'var(--blue)',
  amber = 'var(--amber)',
  muted = 'var(--muted)'
const finite = Number.isFinite
const fmt = (x) =>
  !finite(x)
    ? '未定义或非有限'
    : Math.abs(x) > 1e5 || (x !== 0 && Math.abs(x) < 1e-5)
      ? x.toExponential(3)
      : String(Number(x.toFixed(6)))
const vec = (v) => '(' + v.map(fmt).join(', ') + ')'
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
function gridStep(n) {
  const base = 10 ** Math.floor(Math.log10(n))
  return [1, 2, 2.5, 5, 10].find((v) => v * base >= n) * base || n
}
function plane(title, lo, hi, bottom, top) {
  const { image, add } = drawing(620, 320, title)
  const X = (x) => clamp(60 + (540 * (x - lo)) / (hi - lo), -5000, 5000)
  const Y = (y) => clamp(286 - (270 * (y - bottom)) / (top - bottom), -5000, 5000)
  const xy = ([x, y]) => X(x) + ',' + Y(y)
  const clip = add('clipPath', { id: 'plot' })
  clip.append(add('rect', { x: 60, y: 16, width: 540, height: 270 }))
  const plot = (tag, attrs) => add(tag, { 'clip-path': 'url(#plot)', ...attrs })
  function line(a, b, color, weight = 2, dash) {
    if (![...a, ...b].every(finite)) return
    plot('line', {
      x1: X(a[0]),
      y1: Y(a[1]),
      x2: X(b[0]),
      y2: Y(b[1]),
      stroke: color,
      'stroke-width': weight,
      'stroke-dasharray': dash || 'none',
    })
  }
  function dot(x, y, color, hollow = false) {
    if (finite(y))
      plot('circle', {
        cx: X(x),
        cy: Y(y),
        r: 5,
        fill: hollow ? 'var(--bg)' : color,
        stroke: hollow ? color : 'var(--bg)',
        'stroke-width': 2,
      })
  }
  function arrow(v, color, dashed = false) {
    const [x, y] = v,
      angle = Math.atan2(Y(y) - Y(0), X(x) - X(0))
    if (Math.hypot(X(x) - X(0), Y(y) - Y(0)) < 3) {
      dot(0, 0, color)
      return
    }
    line([0, 0], v, color, 3, dashed ? '6 4' : '')
    const head = [angle - 0.42, angle + 0.42].map((a) =>
      [X(x) - Math.cos(a) * 13, Y(y) - Math.sin(a) * 13].join(','),
    )
    plot('polygon', { points: [xy(v), ...head].join(' '), fill: color })
  }
  function ticks(min, max, horizontal) {
    const step = gridStep((max - min) / (horizontal ? 7 : 5))
    if (!finite(step) || step <= 0) return
    for (let i = Math.ceil(min / step); i <= Math.floor(max / step); i++) {
      const t = i * step
      const ends = horizontal
        ? [
            [t, bottom],
            [t, top],
          ]
        : [
            [lo, t],
            [hi, t],
          ]
      line(...ends, i === 0 ? 'var(--edge)' : 'var(--rule)', i === 0 ? 1.5 : 1)
      const text = fmt(t)
      add(
        'text',
        {
          x: horizontal ? X(t) : 52,
          y: horizontal ? 308 : Y(t) + 5,
          'text-anchor': horizontal ? 'middle' : 'end',
          fill: muted,
          'font-size': text.length > 6 ? 11 : 14,
        },
        text,
      )
    }
  }
  ticks(lo, hi, true)
  ticks(bottom, top, false)
  return {
    image,
    line,
    dot,
    arrow,
    polygon: (points, color, opacity) =>
      plot('polygon', {
        points: points.map(xy).join(' '),
        fill: color,
        'fill-opacity': opacity,
        stroke: color,
        'stroke-width': 1,
      }),
    curve(samples, f) {
      let d = '',
        prev
      for (const point of samples) {
        if (!finite(point[1])) {
          prev = null
          continue
        }
        const jump = prev && crossesJump(f, prev, point, top - bottom)
        d += (prev && !jump ? 'L' : 'M') + xy(point)
        prev = point
      }
      plot('path', { d, fill: 'none', stroke: teal, 'stroke-width': 3, 'stroke-linejoin': 'round' })
    },
  }
}

function calculus(p, s, f) {
  const area = p.kind === 'integral',
    limit = p.kind === 'limit'
  const { at, h, k, a, b, n } = s
  const mid = area ? (a + b) / 2 : at
  const radius = area ? Math.max(1, Math.abs(b - a) * 0.68) : limit ? 2 : Math.max(2, Math.abs(h) * 1.25)
  const lo = mid - radius,
    hi = mid + radius
  const samples = Array.from({ length: 481 }, (_, i) => {
    const x = mid + (radius * (i - 240)) / 240
    return [x, f(x)]
  })
  // Trim extreme tails near poles. Clipping only affects the drawing.
  const ys = samples
    .map((v) => v[1])
    .filter((y) => finite(y) && Math.abs(y) < 1e100)
    .sort((a, b) => a - b)
  const trim = Math.floor(0.02 * ys.length)
  const min = Math.min(0, ys[trim] ?? -1),
    max = Math.max(0, ys[ys.length - 1 - trim] ?? 1)
  const pad = Math.max(1e-90, (max - min || 2) * 0.13)
  const title = 'f(x) = ' + p.expr.replaceAll('Math.', '')
  const plot = plane(title, lo, hi, min - pad, max + pad)
  const legends = [['函数', teal]]
  let stats, note
  if (area) {
    const { bars, width, sum, ref } = integral(f, a, b, n)
    for (const { x, y } of bars)
      if (finite(y))
        plot.polygon(
          [
            [x, 0],
            [x, y],
            [x + width, y],
            [x + width, 0],
          ],
          y * width >= 0 ? blue : amber,
          0.14,
        )
    plot.curve(samples, f)
    legends.push(['正贡献', blue], ['负贡献', amber])
    stats = [
      ['中点和', fmt(sum)],
      ['细分参考值', finite(ref) ? '≈ ' + fmt(ref) : '不稳定'],
      ['分段宽度 Δx', fmt(width)],
    ]
    note =
      finite(sum) && finite(ref)
        ? '将区间分为 ' +
          n +
          ' 段，取各段中点的函数值乘以 Δx，再相加。' +
          (a > b ? '上下限已反转，贡献的符号随之反转。' : '下方矩形按负值计入。') +
          '参考值为 512 段中点和。'
        : '采样存在无定义点、异常值或收敛较慢。当前中点和不能用于判断积分是否存在。'
  } else if (limit) {
    const { h: dist, left, right, center } = approach(f, at, k)
    plot.curve(samples, f)
    plot.line([at, min - pad], [at, max + pad], muted, 1.5, '4 4')
    if (finite(center)) plot.dot(at, center, teal)
    else plot.dot(at, holeEstimate(f, at), teal, true)
    plot.dot(at - dist, left, blue)
    plot.dot(at + dist, right, amber)
    legends.push(['左侧取样', blue], ['右侧取样', amber])
    stats = [
      ['f(' + fmt(at - dist) + ')', fmt(left)],
      ['f(' + fmt(at) + ')', fmt(center)],
      ['f(' + fmt(at + dist) + ')', fmt(right)],
    ]
    note =
      '从两侧距离 ' +
      fmt(dist) +
      ' 的位置取样。增大 k 使取样点靠近 ' +
      fmt(at) +
      '，观察左右值是否趋向同一个数。单次取样不能证明极限存在。'
  } else {
    const { y, other, slope, secant } = derivative(f, at, h)
    plot.curve(samples, f)
    const through = (m, color, dash) =>
      plot.line([lo, y - m * radius], [hi, y + m * radius], color, 2.3, dash)
    if (finite(secant)) through(secant, amber, '7 5')
    if (finite(slope)) through(slope, blue)
    if (h !== 0) plot.dot(at + h, other, amber)
    plot.dot(at, y, blue)
    legends.push(['切线', blue], ['割线', amber])
    stats = [
      ['f(x₀)', fmt(y)],
      ['割线斜率', h === 0 ? 'h = 0' : fmt(secant)],
      ['切线斜率', finite(slope) ? '≈ ' + fmt(slope) : '无法确认'],
    ]
    note = !finite(slope)
      ? '两侧斜率不一致、取值无定义或数值不稳定，暂不画切线。'
      : h === 0
        ? 'h 为 0 时两点重合，差商没有定义。蓝线使用两侧数值估计。'
        : !finite(secant)
          ? '第二个取样点没有有限函数值，试着调整 h。'
          : '割线斜率等于 [f(x₀ + h) − f(x₀)] / h。让 h 从正负两侧靠近 0，观察割线怎样靠近切线。'
  }
  return { title, plot, legends, stats, note }
}

// The determinant describes the orientation of the basis. A single vector
// may turn even when that orientation is preserved (e.g. a rotation).
function describeTransform(det, [x, y], [u, v]) {
  const grid =
    Math.abs(det) < 1e-10 ? '网格压缩到直线或一点。' : det < 0 ? '网格定向翻转。' : '网格定向保持不变。'
  if (!x && !y) return grid + '原向量为零向量，没有方向。'
  if (!u && !v) return grid + '原向量被映到原点。'
  const scale = Math.hypot(x, y) * Math.hypot(u, v)
  if (Math.abs(x * v - y * u) > 1e-10 * scale) return grid + '当前向量与原向量不共线。'
  const factor = Math.abs(x) >= Math.abs(y) ? u / x : v / y
  return grid + '当前向量与原向量' + (factor < 0 ? '反向' : '同向') + '，Bv = ' + fmt(factor) + 'v。'
}

function geometry(p, s, spec) {
  const matrix = p.kind === 'transform'
  // For a static comparison of directions keep both arrowheads visible.
  // Interactive labs and explicit vector operations retain all constructions.
  const direction =
    !matrix &&
    spec.static &&
    /共线|同向|反向|特征向量|特征值|特征方向|collinear|eigenvector|antiparallel/i.test(spec.title) &&
    !/投影|平行四边形|点积|内积|合成|和向量|相加|projection|dot product|sum/i.test(spec.title)
  const { ux, uy, vx, vy, a, b, c, d, t } = s,
    u = [ux, uy],
    v = [vx, vy]
  const model = matrix ? transform(s) : vectors(s)
  const extent = matrix
    ? [v, model.target, [a, c], [b, d], [a + b, c + d]]
    : direction
      ? [u, v]
      : [u, v, model.sum]
  if (!direction && model.projection) extent.push(model.projection)
  const size = Math.max(2, ...extent.map(([x, y]) => Math.max(Math.abs(x) / 2, Math.abs(y)))) * 1.22
  const title = matrix
    ? 'A = [ ' + a + '   ' + b + '  /  ' + c + '   ' + d + ' ]'
    : 'u = ' + vec(u) + '     v = ' + vec(v)
  const plot = plane(title, -2 * size, 2 * size, -size, size)
  let legends, stats, note
  if (matrix) {
    const { apply, result, det } = model
    for (let i = -4; i <= 4; i++) {
      plot.line(apply([i, -4]), apply([i, 4]), 'var(--edge)', 0.85, '4 4')
      plot.line(apply([-4, i]), apply([4, i]), 'var(--edge)', 0.85, '4 4')
    }
    plot.polygon(
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ].map(apply),
      teal,
      0.15,
    )
    plot.arrow(apply([1, 0]), muted)
    plot.arrow(apply([0, 1]), amber)
    plot.arrow(result, blue)
    plot.arrow(v, teal, true)
    legends = [
      ['第一基向量', muted],
      ['第二基向量', amber],
      ['原向量 v', teal],
      ['变换结果', blue],
    ]
    stats = [
      ['当前坐标', vec(result)],
      ['最终 Av', vec(model.target)],
      ['当前行列式', fmt(det)],
    ]
    note =
      '当前变换 B = (1 − t)I + tA，t = ' +
      fmt(t) +
      '。单位正方形的像面积为 |det B| = ' +
      fmt(Math.abs(det)) +
      '。' +
      describeTransform(det, v, result)
  } else if (direction) {
    const { angle } = model
    plot.arrow(v, blue)
    plot.arrow(u, teal, true)
    legends = [
      ['向量 u', teal],
      ['向量 v', blue],
    ]
    stats = [
      ['|u|', fmt(Math.hypot(...u))],
      ['|v|', fmt(Math.hypot(...v))],
      ['夹角', finite(angle) ? fmt(angle) + '°' : '未定义'],
    ]
    note = !finite(angle)
      ? '零向量没有确定方向。'
      : Math.abs(180 - angle) < 1e-12
        ? '两个向量在同一直线上，方向相反。'
        : angle < 1e-12
          ? '两个向量在同一直线上，方向相同。'
          : '两个向量不在同一直线上。'
  } else {
    const { sum, dot, projection, angle } = model
    plot.line(u, sum, blue, 1.5, '5 4')
    plot.line(v, sum, teal, 1.5, '5 4')
    plot.arrow(u, teal)
    plot.arrow(v, blue)
    plot.arrow(sum, amber)
    legends = [
      ['向量 u', teal],
      ['向量 v', blue],
      ['和向量', amber],
    ]
    if (projection) {
      plot.line(v, projection, muted, 1.6, '4 3')
      plot.line([0, 0], projection, muted, 1.6, '4 3')
      plot.dot(...projection, muted, true)
      legends.push(['投影点', muted])
    }
    stats = [
      ['u + v', vec(sum)],
      ['点积 u · v', fmt(dot)],
      ['夹角', finite(angle) ? fmt(angle) + '°' : '未定义'],
    ]
    note =
      '用平行四边形法则作和向量。' +
      (projection
        ? 'v 在 u 上的正交投影为 ' + vec(projection) + '。'
        : 'u 为零向量，无法指定投影方向。') +
      (finite(angle) ? '点积等于两向量长度的乘积乘以夹角余弦。' : '零向量没有确定方向。')
  }
  return { title, plot, legends, stats, note }
}
export function mathView(ctx) {
  const { lesson: p, state: s, fn } = ctx
  const { title, plot, legends, stats, note } = fn ? calculus(p, s, fn) : geometry(p, s, ctx.spec)
  const key = box('keys')
  for (const [label, color] of legends) {
    const chip = el('span', '', label)
    chip.style.color = color
    key.append(chip)
  }
  const heading = el('strong', 'equation', title)
  if (p.kind === 'transform') {
    const m = box('matrix', ...[s.a, s.b, s.c, s.d].map((x) => el('span', '', x)))
    m.style.gridTemplateColumns = '1fr 1fr'
    heading.replaceChildren('A = ', m, 'v = ' + vec([s.vx, s.vy]))
  }
  ctx.summary = [
    title,
    ...Object.entries(s).map(([k, v]) => k + '=' + v),
    ...stats.map((pair) => pair.join(' ')),
    note,
  ].join('。')
  return box(
    'sequence math',
    box('operation', heading, key),
    plot.image,
    box(
      'results',
      ...stats.map(([label, value]) => box('', el('small', 'muted', label), el('b', '', value))),
    ),
    box('note', note),
  )
}
