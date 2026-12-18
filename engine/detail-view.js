import { narrative as local } from '../locale/language.js'
import { box, el, drawing } from './view.js'
import { localizedSketchWarning } from '../math.js'
import { colorsFor } from './palette.js'
import { localRange, localSegments, turningIndices, differenceLine, envelopes } from './detail-data.js'

const fmt = (n) => String(Number(n.toPrecision(6)))
const position = (value, [a, b]) => (value - a) / (b - a)
const pen = (stroke, width) => ({
  fill: 'none',
  stroke,
  'stroke-width': width,
  'vector-effect': 'non-scaling-stroke',
  'stroke-linejoin': 'round',
  'stroke-linecap': 'round',
})

// HTML ticks keep digits legible even on a narrow card. Use an explicit
// offset when ordinary labels would round e.g. sin(x)/x to 1 at every tick.
function ticks(axis, [a, b]) {
  const mid = a + (b - a) / 2
  const ratio = Math.abs(mid) / (b - a)
  const offset = ratio > 10000 ? Number(mid.toPrecision(Math.floor(Math.log10(ratio)))) : 0
  const labels = [a, a + (b - a) / 2, b].map((v) => fmt(v - offset))
  if (axis === 'y') labels.reverse()
  return {
    labels: box('detail-' + axis, ...labels.map((s) => el('span', '', s))),
    note: offset
      ? (axis === 'y' ? local('纵', 'Vertical') : local('横', 'Horizontal')) +
        local('轴显示 ', ' axis shows ') +
        axis +
        (offset < 0 ? ' + ' : ' − ') +
        Math.abs(offset)
      : '',
  }
}

function sampleLabel(xs, data, indices) {
  const pairs = indices
    .filter((i) => Number.isFinite(data[i]))
    .map((i) => '(' + fmt(xs[i]) + ', ' + fmt(data[i]) + ')')
  return pairs.length
    ? box('detail-samples', local('样本 (x, y)  ', 'Samples (x, y)  ') + pairs.join('  ·  '))
    : null
}
function zoom(xs, lines, y, interval, marks, options = {}, title = local('局部放大', 'Close-up')) {
  const head = box('detail-heading', el('strong', '', title), el('span', '', interval))
  const pane = box('detail-pane detail-zoom', head)
  if (!y || !xs.length) {
    pane.append(
      local(
        '局部区间缺少可用的有限取样，请调整范围。',
        'No finite samples in this interval. Adjust the range.',
      ),
    )
    return pane
  }
  const x = [xs[0], xs.at(-1)]
  const xt = ticks('x', x),
    yt = ticks('y', y)
  const { image, add } = drawing(500, 160, local('原式重新取样，', 'Resampled function, ') + interval)
  image.setAttribute('preserveAspectRatio', 'none')
  for (const i of [0, 0.25, 0.5, 0.75, 1]) {
    add('path', { ...pen('var(--rule)', 1), d: 'M' + 500 * i + ' 0v160M0 ' + 160 * i + 'h500' })
  }
  if (x[0] < 0 && x[1] > 0)
    add('path', { ...pen('var(--muted)', 1), opacity: 0.6, d: 'M' + 500 * position(0, x) + ' 0v160' })
  if (y[0] < 0 && y[1] > 0)
    add('path', {
      ...pen('var(--muted)', 1),
      opacity: 0.6,
      d: 'M0 ' + 160 * (1 - position(0, y)) + 'h500',
    })
  let gaps = false,
    hasEnvelope = false
  const envelope = options.envelope ?? options.focus === 'oscillation'
  const labels = []
  for (const { data, color, name } of lines) {
    const { runs, dots } = localSegments(data, y[1] - y[0])
    const xy = (i) =>
      (500 * position(xs[i], x)).toFixed(3) +
      ',' +
      (160 * (1 - Math.min(100, Math.max(-100, position(data[i], y))))).toFixed(3)
    if (envelope) {
      const parts = envelopes(data, runs)
      if (parts.length) {
        add('path', {
          ...pen(color, 1.25),
          class: 'detail-envelope',
          'stroke-dasharray': '5 4',
          d: parts.map((part) => 'M' + part.map(xy).join('L')).join(''),
        })
        hasEnvelope = true
      }
    }
    if (options.samples) {
      const label = sampleLabel(xs, data, [0, 240, 480, 720, 960])
      if (label) {
        if (lines.length > 1) label.prepend(el('strong', '', name + '  '))
        labels.push(label)
      }
    }
    if (runs.length)
      add('path', { ...pen(color, 1.5), d: runs.map((run) => 'M' + run.map(xy).join('L')).join('') })
    if (dots.length) {
      gaps = true
      add('path', { ...pen(color, 2), d: dots.map((i) => 'M' + xy(i) + 'h0').join('') })
    }
  }
  for (const { at, value, color, slope, hollow, dashed } of marks) {
    if (!Number.isFinite(value)) continue
    const Y = (v) => 160 * (1 - position(v, y))
    if (Number.isFinite(slope)) {
      const ends = x.map((t) => Y(value + (t - at) * slope))
      if (ends.every((v) => Number.isFinite(v) && Math.abs(v) < 1e6))
        add('path', {
          ...pen(color, 1.4),
          'stroke-dasharray': dashed ? '6 5' : 'none',
          d: 'M0 ' + ends[0] + 'L500 ' + ends[1],
        })
    } else if (at >= x[0] && at <= x[1] && value >= y[0] && value <= y[1]) {
      const d = 'M' + 500 * position(at, x) + ',' + Y(value) + 'h0'
      add('path', { ...pen(hollow ? color : 'var(--bg)', hollow ? 11 : 9), d })
      add('path', { ...pen(hollow ? 'var(--bg)' : color, 7), d })
    }
  }
  pane.append(box('detail-axes', yt.labels, image, xt.labels))
  const flat = lines.some((line) => new Set(line.data.filter(Number.isFinite)).size === 1)
  const notes = [
    xt.note,
    envelope &&
      (hasEnvelope
        ? local(
            '虚线连接样本峰谷，仅为估计包络，不能据此确认上下界。',
            'Dashed lines connect sampled peaks and troughs. They only estimate the envelope and cannot establish bounds.',
          )
        : local('连续峰谷不足，未连包络线。', 'Too few consecutive extrema to draw an envelope.')),
    options.y &&
      local('纵轴按框选范围显示，框外部分已裁切。', 'The vertical axis is clipped to the selection.'),
    yt.note,
    flat &&
      local(
        '取样读数相同，可能受数值精度限制。',
        'Identical sample values may reflect limited precision.',
      ),
    gaps &&
      local(
        '变化过快或缺少取样处已断开，散点为有效样本。',
        'Gaps indicate rapid changes or missing samples. Dots mark valid samples.',
      ),
  ].filter(Boolean)
  pane.append(...labels)
  if (notes.length) pane.append(box('detail-caption', notes.join(' · ')))
  return pane
}

function waveSketch(pane, plan, lines, waves, bounds) {
  const split = plan.sides[0].length
  let line, sides, data, indices
  for (const candidate of lines) {
    data = waves.map((row) => row[candidate.index])
    indices = [
      turningIndices(data.slice(0, split)),
      turningIndices(data.slice(split)).map((i) => split + i),
    ]
    sides = indices.map((side) => side.map((i) => data[i]))
    if (sides.some((side) => side.length)) {
      line = candidate
      break
    }
  }
  if (!line) {
    pane.append(
      local(
        '当前取样不足以显示反复起伏，未绘制振荡草图。可调整局部范围。',
        'Too few samples to sketch repeated oscillations. Adjust the interval.',
      ),
    )
    return
  }
  const values = sides.flat()
  const fits =
    bounds &&
    [...data, ...line.data].every((v) => !Number.isFinite(v) || (v >= bounds[0] && v <= bounds[1]))
  const range = fits ? bounds : [Math.min(...values), Math.max(...values)]
  if (!Number.isFinite(range[1] - range[0])) {
    pane.append(local('取样超出可显示的数值范围。', 'Samples exceed the display range.'))
    return
  }
  const { image, add } = drawing(
    500,
    160,
    local('向 ', 'Samples near ') +
      fmt(plan.center) +
      local(' 靠近的代表取样，间距和次数已简化', ' with simplified spacing and count'),
  )
  image.setAttribute('preserveAspectRatio', 'none')
  for (const y of [16, 144])
    add('path', {
      ...pen('var(--muted)', 1),
      'stroke-dasharray': '4 5',
      opacity: 0.55,
      d: 'M0 ' + y + 'H500',
    })
  const pivot = !sides[0].length ? 0 : !sides[1].length ? 500 : 250
  for (const [j, side] of sides.entries()) {
    if (!side.length) continue
    const start = j ? 493 : 7,
      end = pivot + (j ? 31 : -31)
    let path = '',
      last
    const points = []
    for (const [i, v] of side.entries()) {
      const t = i / (side.length - 1)
      const x = start + (end - start) * t
      const y = 144 - 128 * position(v, range)
      if (last) {
        const mid = (last.x + x) / 2
        path += 'C' + mid + ',' + last.y + ' ' + mid + ',' + y + ' ' + x + ',' + y
      } else path = 'M' + x + ',' + y
      points.push('M' + x + ',' + y + 'h0')
      last = { x, y }
    }
    add('path', { ...pen(line.color, 1.7), d: path })
    add('path', { ...pen(line.color, 5), d: points.join('') })
  }
  const measured = sampleLabel(
    plan.sides.flat(),
    data,
    indices.flatMap((side) => side.slice(0, 2)),
  )
  const gap = pivot === 0 ? 13 : pivot === 500 ? 487 : pivot
  for (const delta of [-8, 0, 8])
    add('path', { ...pen('var(--muted)', 3), d: 'M' + (gap + delta) + ',80h0' })
  const guide = fits
    ? local('参考范围 [', 'Reference range [') + bounds.map(fmt).join(', ') + local(']。', '].')
    : bounds
      ? local(
          '取样超出给定范围，已舍弃该范围。',
          'Samples fall outside the specified range, so it was discarded.',
        )
      : ''
  const direction =
    pivot === 0
      ? local('从右侧', 'Right-hand samples')
      : pivot === 500
        ? local('从左侧', 'Left-hand samples')
        : local('从两侧', 'Two-sided samples')
  pane.append(
    image,
    box(
      'detail-caption',
      line.name +
        ' · ' +
        direction +
        local('靠近 x = ', ' near x = ') +
        fmt(plan.center) +
        local(' 时的代表取样，省略重复起伏。', '. Repeated oscillations omitted. ') +
        guide +
        local('图中次数不代表实际频率。', 'The number of waves does not indicate the actual frequency.'),
    ),
    measured,
  )
}

function trendSketch(pane, lines, y) {
  if (!y) {
    pane.append(local('没有足够的局部取样，暂不画草图。', 'Too few local samples to draw a sketch.'))
    return
  }
  const { image, add } = drawing(
    500,
    160,
    local('曲线趋势示意，间距已调整', 'Trend sketch with adjusted spacing'),
  )
  image.setAttribute('preserveAspectRatio', 'none')
  // A single positive gain relative to the first curve preserves its shape
  // and never splits ties. Skip amplification on mismatched domains.
  const span = y[1] - y[0]
  const baseline = lines[0].data
  let gap = 0
  for (const { data } of lines.slice(1))
    for (let i = 0; i < data.length; i++)
      if (Number.isFinite(data[i]) && Number.isFinite(baseline[i]))
        gap = Math.max(gap, Math.abs(data[i] - baseline[i]))
  const widen =
    gap > 0 &&
    gap < span * 0.12 &&
    baseline.every(Number.isFinite) &&
    gap > 32 * Number.EPSILON * Math.max(...y.map(Math.abs))
  let drawn = false
  for (const { data, color } of lines) {
    const { runs } = localSegments(data, span)
    for (const run of runs) {
      const points = []
      for (const [k, i] of run.entries()) {
        if (k % 4 && k !== run.length - 1) continue
        const v = data[i]
        const height = widen
          ? 0.72 * position(v, y) + 0.14 + 0.14 * ((v - baseline[i]) / gap)
          : position(v, y)
        points.push((500 * i) / (data.length - 1) + ',' + (160 - 160 * height))
      }
      add('path', { ...pen(color, 1.8), d: 'M' + points.join('L') })
      drawn = true
    }
  }
  if (drawn)
    pane.append(
      image,
      box(
        'detail-caption',
        widen
          ? local('以 ', 'Gaps magnified relative to ') +
              lines[0].name +
              local(' 为基准放大间距，颜色与原图一致。', '. Colors match the original plot.')
          : local('仅示意局部走势，省略部分取样。', 'Local trend only. Some samples omitted.'),
      ),
    )
  else
    pane.append(local('有效线段不足，暂不画趋势草图。', 'Too few valid segments to sketch the trend.'))
}

export function detailView(ctx, p, plan, rows, waves, marks = []) {
  const { range, xs } = plan
  const { mode, focus, bounds } = p.detail
  const colors = colorsFor(ctx.dark)
  const lines = (p.curves || [{ name: local('函数', 'Function') }])
    .map(({ name }, i) => ({
      name,
      index: i,
      color: p.curves ? ctx.colorFor?.(name) || colors[i] : 'var(--accent)',
      data: rows.map((row) => (Number.isFinite(row[i]) ? row[i] : null)),
    }))
    .filter((line) => !ctx.view?.hidden?.includes(line.name))
  const y = localRange(lines)
  const labels = range.map(fmt)
  const interval = 'x ∈ [' + (labels[0] === labels[1] ? range : labels).join(', ') + ']'
  const group = box('math-details')
  if (p.detail.only && p.curves) {
    const key = box('detail-key')
    for (const { name, color } of lines) {
      const chip = el('strong', '', name)
      chip.style.color = color
      key.append(chip)
    }
    group.append(key)
  }
  if (mode !== 'sketch') {
    group.append(zoom(xs, lines, p.detail.y ?? y, interval, marks, p.detail))
    if (p.detail.difference) {
      const diff = differenceLine(lines, p.detail.difference)
      const panel = diff
        ? zoom(
            xs,
            [diff],
            localRange([diff]),
            interval,
            [],
            {},
            local('差值 · ', 'Difference · ') + diff.name,
          )
        : box(
            'detail-pane',
            local('请显示参与相减的两条曲线。', 'Show both curves to see their difference.'),
          )
      panel.classList.remove('detail-zoom')
      panel.classList.add('detail-difference')
      if (diff)
        panel.append(
          box(
            'detail-caption',
            local(
              '同一横坐标下逐点相减。接近零时可能有舍入误差。',
              'Values are subtracted at the same x. Rounding can affect results near zero.',
            ),
          ),
        )
      group.append(panel)
    }
  }
  if (mode !== 'zoom') {
    const pane = box(
      'detail-pane detail-sketch',
      box(
        'detail-heading',
        el('strong', '', local('局部草图 · 非等比例', 'Local sketch · Not to scale')),
        el('span', '', interval),
      ),
    )
    if (focus === 'oscillation') waveSketch(pane, plan, lines, waves, bounds)
    else trendSketch(pane, lines, y)
    pane.append(el('aside', 'detail-warning', localizedSketchWarning()))
    group.append(pane)
  }
  return group
}
