import { narrative as local } from '../locale/language.js'
import { spatial, spatialSketch, closeup } from './spatial.js'
import { drawing, el, box } from './view.js'
import { derivative, integral, approach, vectors, transform, crossesJump } from './calculus.js'
import { highlight, selection, suggest, inspectControls } from './inspect.js'
import { detailPlan } from './detail-data.js'
import { detailView } from './detail-view.js'
import { detailNote } from '../math.js'

const teal = 'var(--accent)',
  blue = 'var(--blue)',
  amber = 'var(--amber)',
  muted = 'var(--muted)'
const finite = Number.isFinite
const fmt = (x) =>
  !finite(x)
    ? local('未定义或非有限', 'Undefined or nonfinite')
    : Math.abs(x) > 1e5 || (x !== 0 && Math.abs(x) < 1e-4)
      ? x.toExponential(3).replace(/\.?0+e/, 'e')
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
  function line(a, b, color, weight = 2, dash, fixed = false) {
    if (![...a, ...b].every(finite)) return
    plot('line', {
      x1: X(a[0]),
      y1: Y(a[1]),
      x2: X(b[0]),
      y2: Y(b[1]),
      stroke: color,
      'stroke-width': weight,
      'stroke-dasharray': dash || 'none',
      ...(fixed ? { 'vector-effect': 'non-scaling-stroke' } : {}),
    })
  }
  function dot(x, y, color, hollow = false, radius = 5) {
    if (finite(y))
      plot('circle', {
        cx: X(x),
        cy: Y(y),
        r: radius,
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
          x: horizontal ? Math.min(X(t), 616 - 4 * text.length) : 52,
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
        prev,
        connected = false,
        isolated = ''
      for (const [i, point] of samples.entries()) {
        if (!finite(point[1])) {
          prev = null
          continue
        }
        const jump = prev && crossesJump(f, prev, point, top - bottom)
        if (jump && !connected) {
          // Stagger isolated probes to avoid another regular sampling grid.
          const x = prev[0] + (point[0] - prev[0]) * ((i * Math.SQRT2) % 1)
          const y = f(x)
          if (finite(y)) isolated += 'M' + xy([x, y]) + 'h0'
        }
        connected = prev && !jump
        d += (connected ? 'L' : 'M') + xy(point)
        prev = point
      }
      const pen = { fill: 'none', stroke: teal, 'vector-effect': 'non-scaling-stroke' }
      plot('path', { ...pen, d, 'stroke-width': 1.8, 'stroke-linejoin': 'round' })
      if (isolated) plot('path', { ...pen, d: isolated, 'stroke-width': 2, 'stroke-linecap': 'round' })
      return !!isolated
    },
  }
}

function limitNote({ center, estimate: { value, reason, witnesses } }) {
  if (reason === 'domain')
    return local(
      '部分位置没有有限函数值，无法确认双侧极限。可分别考察左右两侧的定义域。',
      'Some sample values are not finite. Check the domain on each side before inferring a two-sided limit.',
    )
  if (reason === 'precision')
    return local(
      '取样间距或数值超出可用精度，无法确认极限。',
      'Sample spacing or values exceed available precision. The limit is uncertain.',
    )
  if (reason === 'stable') {
    const marker = finite(center)
      ? local('实心点表示该点的函数值。', 'A filled dot marks the function value.')
      : local('空心点只标出估计位置。', 'An open dot marks an estimate only.')
    return (
      local('多个距离的左右取样趋近于 ', 'Samples on both sides at several distances approach ') +
      fmt(value) +
      local('。', '. ') +
      marker +
      local('', ' ') +
      local('有限取样不能证明极限存在。', 'Finite samples cannot prove a limit exists.')
    )
  }
  const [low, high] = witnesses
  const sample = ({ dx, v }) =>
    'h ≈ ' + Number(dx.toPrecision(6)) + local(' 时约为 ', ' gives approximately ') + fmt(v)
  const detail =
    fmt(low.v) === fmt(high.v)
      ? local('加密取样的最大值与最小值相差约 ', 'The spread of the denser samples is about ') +
        fmt(high.v - low.v) +
        local('。', '. ')
      : local('对比 f(a + h)，', 'Compare f(a + h). ') +
        sample(low) +
        local('，', ', ') +
        sample(high) +
        local('。', '. ')
  const warning =
    reason === 'sides'
      ? local('左右取样仍有差异', 'Left and right samples still differ')
      : local('加密取样仍不稳定', 'Denser samples remain unstable')
  return warning + local('，无法确认极限。', '. The limit is uncertain. ') + detail
}

const slopeWarnings = {
  center: local('切点没有有限函数值', 'The function is not finite at this point'),
  domain: local(
    '部分位置没有有限函数值，无法比较两侧差商',
    'Some samples are not finite, so the two sides cannot be compared',
  ),
  precision: local('取样精度不足，差分可能丢失有效数字', 'Limited precision may cause cancellation'),
  sides: local('左右差商仍有差异', 'The one-sided slopes still differ'),
  unstable: local('不同距离的差商尚未稳定', 'Slopes at different distances have not stabilized'),
}

// The main plot owns its scale. Adding or removing an inset must never
// collapse the plotted curve or move the two h markers onto each other.
export function limitRadius(f, at, { h, estimate }) {
  if (estimate.reason !== 'unstable') return 2
  const [low, high] = estimate.witnesses
  let r = 2 * h
  // At coarse k even this window can show just a flat plateau. Look at
  // positions at least ~20 SVG units away from the axis. Tighten only if
  // their spread is tiny against both the ordinate scale and the evidence.
  // These probes affect framing only, never the numerical conclusion.
  const minRadius = 2e-6 // k = 6, the last stop of the distance slider
  while (r > minRadius) {
    // Reciprocal integer fractions alone can all hit the same phase.
    const ys = [1, Math.SQRT1_2, 1 / Math.PI, 1 / (4 * Math.PI)].flatMap((t) => [
      f(at - t * r),
      f(at + t * r),
    ])
    if (!ys.every(finite)) break
    const span = Math.max(...ys) - Math.min(...ys)
    const scale = Math.min(high.v - low.v, Math.max(...ys.map(Math.abs)))
    if (span >= scale * 0.2) break
    r = Math.max(minRadius, r / 10)
  }
  return r
}

function calculus(p, s, f) {
  const area = p.kind === 'integral',
    limit = p.kind === 'limit'
  const { at, h, k, a, b, n } = s
  const mid = area ? (a + b) / 2 : at
  const nearby = limit ? approach(f, at, k) : null
  const zoom = nearby?.estimate.reason === 'unstable'
  const radius = area
    ? Math.max(1, Math.abs(b - a) * 0.68)
    : limit
      ? limitRadius(f, at, nearby)
      : Math.max(2, Math.abs(h) * 1.25)
  const title = 'f(x) = ' + p.expr.replaceAll('Math.', '')
  const diff = !area && !limit ? derivative(f, at, h) : null
  const marks = []
  if (!p.detail?.only || p.detail.mode !== 'sketch') {
    if (nearby) {
      const { center, estimate, h: dist, left, right } = nearby
      marks.push(
        { at, value: finite(center) ? center : estimate.value, color: teal, hollow: !finite(center) },
        { at: at - dist, value: left, color: blue },
        { at: at + dist, value: right, color: amber },
      )
    } else if (diff) {
      const { y, other, slope, secant } = diff
      if (finite(secant)) marks.push({ at, value: y, color: amber, slope: secant, dashed: true })
      if (finite(slope)) marks.push({ at, value: y, color: blue, slope })
      marks.push({ at, value: y, color: blue })
      if (h !== 0) marks.push({ at: at + h, value: other, color: amber })
    }
  }
  // A separate card needs just the local samples and their reference marks.
  // Do not build the primary curve or an invisible copy of the result table.
  const zoomRadius = zoom ? radius : undefined
  if (p.detail?.only) {
    const legends = []
    if (marks.length && finite(diff?.slope)) legends.push([local('估算切线', 'Estimated tangent'), blue])
    if (marks.length && finite(diff?.secant)) legends.push([local('割线', 'Secant'), amber])
    const note = limit && marks.length ? limitNote(nearby) : ''
    return { title, marks, zoomRadius, legends, stats: [], note }
  }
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
  let min = Math.min(0, ys[trim] ?? -1),
    max = Math.max(0, ys[ys.length - 1 - trim] ?? 1)
  // Show the off-grid evidence as isolated samples. Do not let a pole
  // flatten the rest of the plot or join these points into a vertical line.
  const extra =
    nearby?.estimate.witnesses?.filter(
      ({ dx, v }) =>
        Math.abs(dx) <= radius &&
        Math.abs(v) <= 4 * (max - min) &&
        v !== nearby.left &&
        v !== nearby.right,
    ) || []
  for (const { v } of extra) {
    min = Math.min(min, v)
    max = Math.max(max, v)
  }
  const pad = Math.max(1e-90, (max - min || 2) * 0.13)
  const plot = plane(title, lo, hi, min - pad, max + pad)
  const legends = [[local('函数', 'Function'), teal]]
  let stats, note, isolated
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
    isolated = plot.curve(samples, f)
    legends.push([local('正贡献', 'Positive area'), blue], [local('负贡献', 'Negative area'), amber])
    stats = [
      [local('中点和', 'Midpoint sum'), fmt(sum)],
      [
        local('细分参考值', 'Finer estimate'),
        finite(ref) ? '≈ ' + fmt(ref) : local('不稳定', 'Unstable'),
      ],
      [local('分段宽度 Δx', 'Width Δx'), fmt(width)],
    ]
    note =
      finite(sum) && finite(ref)
        ? local('将区间分为 ', 'Split the interval into ') +
          n +
          local(
            ' 段，取各段中点的函数值乘以 Δx，再相加。',
            ' parts and add each midpoint value times Δx. ',
          ) +
          (a > b
            ? local('上下限已反转，贡献的符号随之反转。', 'Reversing the limits reverses the signs.')
            : local('下方矩形按负值计入。', 'Rectangles below the axis count as negative.')) +
          local('参考值为 512 段中点和。', ' The reference uses 512 midpoint rectangles.')
        : local(
            '采样存在无定义点、异常值或收敛较慢。当前中点和不能用于判断积分是否存在。',
            'Some samples are undefined, extreme or slow to converge. This sum cannot establish integrability.',
          )
  } else if (limit) {
    const { h: dist, left, right, center, estimate } = nearby
    isolated = plot.curve(samples, f)
    plot.line([at, min - pad], [at, max + pad], muted, 1.5, '4 4')
    // A sample drawn over the axis looks like an actual value at x = a.
    // Keep subpixel evidence in the note, not as a solid point at the center.
    const visible = extra.filter(({ dx }) => Math.abs(dx) * 270 > 6 * radius)
    for (const { dx, v } of visible) plot.dot(at + dx, v, muted)
    if (finite(center)) plot.dot(at, center, teal)
    else if (finite(estimate.value)) plot.dot(at, estimate.value, teal, true, 8)
    if (dist <= radius) {
      plot.dot(at - dist, left, blue)
      plot.dot(at + dist, right, amber)
      legends.push([local('左侧取样', 'Left sample'), blue], [local('右侧取样', 'Right sample'), amber])
    }
    if (visible.length) legends.push([local('补充取样', 'Extra samples'), muted])
    stats = [
      ['f(' + fmt(at - dist) + ')', fmt(left)],
      ['f(' + fmt(at) + ')', fmt(center)],
      ['f(' + fmt(at + dist) + ')', fmt(right)],
    ]
    note = limitNote(nearby)
    if (dist > radius)
      note +=
        local('', ' ') +
        local(
          '主图已放大中心区域，左右取样点在图外，数值见上方。',
          'The main plot zooms in on the center. The side samples are outside the plot. See the values above.',
        )
    else if (zoom) note += local('横轴随 k 放大。', ' The x-axis zooms in as k increases.')
  } else {
    const { y, other, slope, secant, reason } = diff
    isolated = plot.curve(samples, f)
    const through = (m, color, dash) =>
      plot.line([lo, y - m * radius], [hi, y + m * radius], color, 1.5, dash, true)
    if (finite(secant)) through(secant, amber, '7 5')
    if (finite(slope)) through(slope, blue)
    if (h !== 0) plot.dot(at + h, other, amber)
    plot.dot(at, y, blue)
    if (finite(slope)) legends.push([local('估算切线', 'Estimated tangent'), blue])
    if (finite(secant)) legends.push([local('割线', 'Secant'), amber])
    stats = [
      ['f(x₀)', fmt(y)],
      [local('割线斜率', 'Secant slope'), h === 0 ? 'h = 0' : fmt(secant)],
      [
        local('切线斜率', 'Tangent slope'),
        finite(slope) ? '≈ ' + fmt(slope) : local('无法确认', 'Uncertain'),
      ],
    ]
    const secantNote =
      h === 0
        ? local(
            'h 为 0 时两点重合，差商没有定义。',
            'At h = 0 the points coincide and the difference quotient is undefined.',
          )
        : !finite(secant)
          ? local('当前两点无法计算有限差商。', 'These points do not give a finite difference quotient.')
          : local('割线斜率等于 [f(x₀ + h) − f(x₀)] / h。', 'Secant slope = [f(x₀ + h) − f(x₀)] / h.')
    note =
      secantNote +
      local('', ' ') +
      (finite(slope)
        ? local(
            '蓝线根据两侧多个距离的差商估算，有限取样不能证明可导。',
            'The blue line estimates the tangent from both sides at several distances. Sampling cannot prove differentiability.',
          )
        : slopeWarnings[reason] + local('，暂不画切线。', '. Tangent omitted.'))
  }
  if (isolated)
    note += local(
      '变化过密处用散点表示，断线不能证明间断。',
      ' Dots mark dense changes. A gap alone does not establish a discontinuity.',
    )
  const plotArea = {
    surface: plot.image,
    uncertain: zoom || isolated,
    left: 60,
    top: 16,
    width: 540,
    height: 270,
    x: [lo, hi],
    y: [min - pad, max + pad],
    xs: samples.map(([x]) => x),
    lines: [{ name: local('函数', 'Function'), index: 0, data: samples.map(([, y]) => y) }],
    spacing: area ? Math.abs(b - a) : limit ? nearby.h : Math.abs(h),
  }
  return { title, plot, legends, stats, note, marks, zoomRadius, area: plotArea }
}

// The determinant describes the orientation of the basis. A single vector
// may turn even when that orientation is preserved (e.g. a rotation).
function describeTransform(det, [x, y], [u, v]) {
  const grid =
    Math.abs(det) < 1e-10
      ? local('网格压缩到直线或一点。', 'The grid collapses to a line or point.')
      : det < 0
        ? local('网格定向翻转。', 'Orientation reverses.')
        : local('网格定向保持不变。', 'Orientation is preserved.')
  if (!x && !y)
    return grid + local('原向量为零向量，没有方向。', 'The original zero vector has no direction.')
  if (!u && !v) return grid + local('原向量被映到原点。', 'The vector maps to the origin.')
  const scale = Math.hypot(x, y) * Math.hypot(u, v)
  if (Math.abs(x * v - y * u) > 1e-10 * scale)
    return grid + local('当前向量与原向量不共线。', 'The vectors are not collinear.')
  const factor = Math.abs(x) >= Math.abs(y) ? u / x : v / y
  return (
    grid +
    local('当前向量与原向量', 'The two vectors point in ') +
    (factor < 0 ? local('反向', 'opposite directions') : local('同向', 'the same direction')) +
    local('，Bv = ', ', Bv = ') +
    fmt(factor) +
    local('v。', 'v.')
  )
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
      [local('第一基向量', 'First basis vector'), muted],
      [local('第二基向量', 'Second basis vector'), amber],
      [local('原向量 v', 'Original v'), teal],
      [local('变换结果', 'Transformed'), blue],
    ]
    stats = [
      [local('当前坐标', 'Coordinates'), vec(result)],
      [local('最终 Av', 'Final Av'), vec(model.target)],
      [local('当前行列式', 'Determinant'), fmt(det)],
    ]
    note =
      local('当前变换 B = (1 − t)I + tA，t = ', 'Current transform B = (1 − t)I + tA, t = ') +
      fmt(t) +
      local('。单位正方形的像面积为 |det B| = ', '. Transformed unit square area = abs(det B) = ') +
      fmt(Math.abs(det)) +
      local('。', '. ') +
      describeTransform(det, v, result)
  } else if (direction) {
    const { angle } = model
    plot.arrow(v, blue)
    plot.arrow(u, teal, true)
    legends = [
      [local('向量 u', 'Vector u'), teal],
      [local('向量 v', 'Vector v'), blue],
    ]
    stats = [
      ['|u|', fmt(Math.hypot(...u))],
      ['|v|', fmt(Math.hypot(...v))],
      [local('夹角', 'Angle'), finite(angle) ? fmt(angle) + '°' : local('未定义', 'Undefined')],
    ]
    note = !finite(angle)
      ? local('零向量没有确定方向。', 'A zero vector has no direction.')
      : Math.abs(180 - angle) < 1e-12
        ? local(
            '两个向量在同一直线上，方向相反。',
            'The vectors are collinear and point in opposite directions.',
          )
        : angle < 1e-12
          ? local(
              '两个向量在同一直线上，方向相同。',
              'The vectors are collinear and point in the same direction.',
            )
          : local('两个向量不在同一直线上。', 'The vectors are not collinear.')
  } else {
    const { sum, dot, projection, angle } = model
    plot.line(u, sum, blue, 1.5, '5 4')
    plot.line(v, sum, teal, 1.5, '5 4')
    plot.arrow(u, teal)
    plot.arrow(v, blue)
    plot.arrow(sum, amber)
    legends = [
      [local('向量 u', 'Vector u'), teal],
      [local('向量 v', 'Vector v'), blue],
      [local('和向量', 'Sum'), amber],
    ]
    if (projection) {
      plot.line(v, projection, muted, 1.6, '4 3')
      plot.line([0, 0], projection, muted, 1.6, '4 3')
      plot.dot(...projection, muted, true)
      legends.push([local('投影点', 'Projection'), muted])
    }
    stats = [
      ['u + v', vec(sum)],
      [local('点积 u · v', 'Dot product u · v'), fmt(dot)],
      [local('夹角', 'Angle'), finite(angle) ? fmt(angle) + '°' : local('未定义', 'Undefined')],
    ]
    note =
      local('用平行四边形法则作和向量。', 'Use the parallelogram rule to add the vectors.') +
      (projection
        ? local('v 在 u 上的正交投影为 ', 'The orthogonal projection of v onto u is ') +
          vec(projection) +
          local('。', '. ')
        : local(
            'u 为零向量，无法指定投影方向。',
            'The zero vector u does not define a projection direction.',
          )) +
      (finite(angle)
        ? local(
            '点积等于两向量长度的乘积乘以夹角余弦。',
            'The dot product equals the product of the lengths times the cosine of the angle.',
          )
        : local('零向量没有确定方向。', 'A zero vector has no direction.'))
  }
  return { title, plot, legends, stats, note }
}
export function mathView(ctx) {
  const { lesson: p, state: s, fn } = ctx
  const { title, plot, legends, stats, note, marks, zoomRadius, area } = fn
    ? calculus(p, s, fn)
    : ['chord', 'incline'].includes(p.kind)
      ? spatial(p, s)
      : geometry(p, s, ctx.spec)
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
  ].join(local('。', '. '))
  const extra = !fn && closeup(p, s)
  const solo = p.detail?.only && (fn || extra)
  const view = box('sequence math', box('operation', heading, key))
  if (plot && !solo)
    view.append(
      plot.image,
      box(
        'results',
        ...stats.map(([label, value]) => box('', el('small', 'muted', label), el('b', '', value))),
      ),
    )
  if (note && (fn || !solo)) view.append(box('note', note))
  if (fn) {
    if (area) area.scale = Math.min(740, Math.max(1, ctx.root.clientWidth - 24)) / 620
    const hint = area && suggest(ctx, area)
    const detail = selection(ctx, p, hint)
    const config = { ...p, detail }
    const plan = detail && detailPlan(config, s, zoomRadius)
    if (area && !ctx.draft) {
      const mark = highlight(area, plan, detail)
      const bar = inspectControls(ctx, p, area, hint, detail, mark)
      if (bar) view.append(bar)
    }
    if (!detail) return view
    const sample = (x) => [fn(x)]
    view.append(detailView(ctx, config, plan, plan.xs.map(sample), plan.sides.flat().map(sample), marks))
    ctx.summary = detailNote({ ...detail, x: plan.range }) + '\n' + ctx.summary
  } else if (!ctx.draft && extra) {
    const detail = selection(ctx, p)
    const bar = inspectControls(ctx, p, null, { label: extra }, detail)
    if (bar) view.append(bar)
    if (detail) {
      const sketch = spatialSketch(p, s)
      view.append(sketch)
      ctx.summary =
        detailNote(detail) +
        '\n' +
        sketch.querySelector('.detail-caption').textContent +
        '\n' +
        ctx.summary
    }
  }
  return view
}
