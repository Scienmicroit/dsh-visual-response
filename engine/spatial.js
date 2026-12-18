import { local } from '../locale/language.js'
import { drawing, el, box } from './view.js'
import { transform, vectors } from './calculus.js'
import { localizedSketchWarning } from '../math.js'

const teal = 'var(--accent)',
  blue = 'var(--blue)',
  amber = 'var(--amber)',
  muted = 'var(--muted)'
const fmt = (n) => String(+n.toPrecision(5))
const cos = (a) => (a === 90 ? 0 : Math.cos((a * Math.PI) / 180))
const sin = (a) => Math.sin((a * Math.PI) / 180)
function diagram(title, h = 252) {
  const { image, add } = drawing(520, h, title)
  image.classList.add('spatial')
  const line = (a, b, color, dotted = false) => {
    add('line', {
      x1: a[0],
      y1: a[1],
      x2: b[0],
      y2: b[1],
      stroke: color,
      'stroke-width': dotted ? 1.5 : 2.5,
      'stroke-dasharray': dotted ? '5 4' : 'none',
    })
  }
  const arrow = (a, b, color) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      length = Math.hypot(dx, dy)
    if (length < 1e-8) return
    const scale = Math.min(0.5, 11 / length)
    const end = [b[0] - dx * scale, b[1] - dy * scale]
    line(a, end, color)
    const head = (side) => [end[0] + side * dy * scale * 0.45, end[1] - side * dx * scale * 0.45]
    add('polygon', { fill: color, points: [b, head(-1), head(1)].join(' ') })
  }
  const label = (x, y, text, fill = muted) =>
    add('text', { x, y, fill, 'text-anchor': 'middle', 'font-size': 17, 'font-weight': 550 }, text)
  return { image, add, line, arrow, label }
}

export function circleModel({ radius: r, angle: a }) {
  return {
    chord: 2 * r * sin(a / 2),
    distance: r * cos(a / 2),
    arc: (r * a * Math.PI) / 180,
    rise: 2 * r * sin(a / 4) ** 2,
  }
}
export function inclineModel({ mass, angle, g }) {
  const weight = mass * g
  return { weight, parallel: weight * sin(angle), normal: weight * cos(angle) }
}

// Formal drawings keep a common length scale for all quantities of one type.
export function spatial(p, s) {
  const circle = p.kind === 'chord'
  const title = circle
    ? local('圆心角 ', 'Central angle ') + s.angle + local('° · 半径 ', '° · Radius ') + s.radius
    : local('斜面倾角 ', 'Incline ') + s.angle + local('° · 质量 ', '° · Mass ') + s.mass + ' kg'
  const plot = diagram(title)
  const { add, line, arrow, label } = plot
  if (circle) {
    const { chord, distance, arc, rise } = circleModel(s)
    const a = [260, 126],
      b = [260 + 108 * cos(s.angle / 2), 126 - 108 * sin(s.angle / 2)],
      c = [b[0], 252 - b[1]]
    add('circle', { cx: 260, cy: 126, r: 108, stroke: 'var(--edge)', fill: 'none', 'stroke-width': 1.5 })
    line(a, b, muted)
    line(a, c, muted)
    line(a, [b[0], 126], amber, true)
    line(b, c, blue)
    add('path', { d: 'M' + b + 'A108 108 0 0 1 ' + c, stroke: teal, 'stroke-width': 3, fill: 'none' })
    add('circle', { cx: 260, cy: 126, r: 4, fill: muted })
    label(243, 132, 'O')
    if (s.angle === 180) label(424, 132, local('弦 = 直径', 'Chord = diameter'), blue)
    return {
      title,
      plot,
      legends: [
        [local('弦', 'Chord'), blue],
        [s.angle === 180 ? local('半圆弧', 'Semicircle') : local('劣弧', 'Minor arc'), teal],
        [local('弦心距', 'Center distance'), amber],
      ],
      stats: [
        [local('弦长', 'Chord length'), fmt(chord)],
        [local('弧长', 'Arc length'), fmt(arc)],
        [local('弦心距', 'Center distance'), fmt(distance)],
      ],
      note:
        s.angle === 180
          ? local(
              '弦经过圆心，成为直径。弦心距为 0，弓高等于半径 ',
              'The chord is a diameter. Its distance to the center is zero and the sagitta equals the radius ',
            ) +
            s.radius +
            local('。', '. ')
          : local('弓高为 ', 'Sagitta ') +
            fmt(rise) +
            local(
              '，即半径减弦心距。半弦长为 r sin(θ/2)，弧长为 rθ（θ 用弧度）。',
              ' = radius minus center distance. Half-chord = r sin(θ/2). Arc length = rθ in radians.',
            ),
    }
  }
  const { weight, parallel, normal } = inclineModel(s)
  const a = [260, 48],
    b = [260, 222]
  const d = [cos(s.angle), -sin(s.angle)]
  const along = (n) => [a[0] + n * d[0], a[1] + n * d[1]]
  const foot = along(-174 * sin(s.angle)),
    other = [520 - foot[0], 270 - foot[1]]
  line(along(-195), along(42), muted)
  line(foot, b, muted, true)
  line(other, b, muted, true)
  arrow(a, b, amber)
  arrow(a, foot, teal)
  arrow(a, other, blue)
  add('circle', { cx: a[0], cy: a[1], r: 5, fill: muted })
  if (s.angle === 0 || s.angle === 90)
    label(
      360,
      140,
      s.angle ? local('沿面 = mg', 'Parallel = mg') : local('垂直 = mg', 'Normal = mg'),
      s.angle ? teal : blue,
    )
  else {
    line([a[0] - 124, a[1]], a, muted, true)
    const end = along(-42)
    add('path', { d: 'M218,48 A42 42 0 0 0 ' + end, fill: 'none', stroke: muted, 'stroke-width': 1.5 })
    label(169, 35, 'θ = ' + s.angle + '°')
  }
  return {
    title,
    plot,
    legends: [
      [local('重力', 'Weight'), amber],
      [local('沿斜面向下', 'Down slope'), teal],
      [local('垂直压向斜面', 'Into slope'), blue],
    ],
    stats: [
      ['mg', fmt(weight) + ' N'],
      ['mg sin θ', fmt(parallel) + ' N'],
      ['mg cos θ', fmt(normal) + ' N'],
    ],
    note:
      s.angle === 90
        ? local(
            '斜面竖直，重力全部沿斜面向下，垂直于斜面的分量为 0。',
            'On a vertical plane all the weight acts along the plane. The normal component is zero.',
          )
        : s.angle === 0
          ? local(
              '斜面水平，重力全部垂直压向斜面，沿斜面的分量为 0。',
              'On a horizontal plane the normal component equals the weight. The parallel component is zero.',
            )
          : local('取 g = ', 'Using g = ') +
            s.g +
            local(
              ' m/s²。两分量的矢量和等于重力，计算合力时只能计入一次。',
              ' m/s². The components add up to the weight. Count it only once.',
            ),
  }
}

// Offer a close-up only if a nonzero feature is hard to see at the
// main drawing's scale. Exact degeneracies are explained in the main note.
export function closeup(p, s) {
  if (p.kind === 'chord') {
    const { rise } = circleModel(s)
    return (108 * rise) / s.radius < 10 ? local('放大弓高', 'Zoom sagitta') : null
  }
  if (p.kind === 'incline') {
    const { parallel, normal, weight } = inclineModel(s)
    const length = (174 * Math.min(parallel, normal)) / weight
    return length > 0 && length < 24 ? local('放大小分量', 'Zoom component') : null
  }
  return local('辅助草图', 'Sketch')
}

function bow(s) {
  const { rise, arc, chord } = circleModel(s)
  const { image, add, line, label } = diagram(
    local('弦到弧顶的距离，沿法向夸大', 'Exaggerated distance from chord to arc'),
    198,
  )
  // Shift the short arc to a horizontal chord. Normalize its height and
  // width independently; stable subtraction matters for very small angles.
  const data = Array.from({ length: 65 }, (_, i) => {
    const t = ((i / 32 - 1) * s.angle) / 2
    const x = 260 + (189 * sin(t)) / sin(s.angle / 2)
    const y = 34 + 93 * (sin(t / 2) / sin(s.angle / 4)) ** 2
    return [x, y]
  })
  add('polyline', { points: data.join(' '), stroke: teal, 'stroke-width': 3, fill: 'none' })
  line([71, 127], [449, 127], blue)
  line([260, 34], [260, 127], amber, true)
  line([260, 115], [272, 115], amber)
  line([272, 115], [272, 127], amber)
  label(260, 23, local('弧顶', 'Arc apex'), teal)
  label(260, 153, local('弦的中点', 'Chord midpoint'), blue)
  label(260, 184, local('弓高 h = ', 'Sagitta h = ') + fmt(rise), amber)
  return [
    image,
    local(
      '将弦转到水平，放大弦与弧的间隙。弓高 h = r − 弦心距，弧长比弦长多 ',
      'The chord is horizontal and the gap is enlarged. Sagitta = radius minus center distance. Arc length exceeds chord length by ',
    ) +
      fmt(arc - chord) +
      local('。', '. '),
  ]
}
function component(s) {
  const { weight, parallel, normal } = inclineModel(s)
  const along = parallel < normal
  const ratio = Math.min(parallel, normal) / weight
  const scale = Math.floor(0.8 / ratio)
  const color = along ? teal : blue
  const name = along ? local('沿斜面向下', 'Down slope') : local('垂直压向斜面', 'Into slope')
  const { image, line, label, arrow, add } = diagram(
    local('小分量的方向与它随倾角的变化', 'Direction of the smaller component as the angle changes'),
    172,
  )
  const dx = cos(s.angle),
    dy = -sin(s.angle)
  const a = [120 + (along ? 57 : -57), 76]
  const at = (t) => [a[0] + t * dx, a[1] + t * dy]
  line(at(along ? -153 : -56), at(48), muted)
  const k = 174 * ratio * scale
  arrow(a, along ? at(-k) : [a[0] - dy * k, a[1] + dx * k], color)
  add('circle', { cx: a[0], cy: a[1], r: 4, fill: muted })
  label(120, 23, name, color)
  label(120, 149, local('箭头放大 ', 'Arrow enlarged ') + scale + local(' 倍', '×'))
  const lo = along ? 0 : 80
  const pt = (i) => [275 + i * 20, 120 - (83 * (along ? sin(lo + i) : cos(lo + i))) / sin(10)]
  const [x, y] = pt(s.angle - lo)
  line([275, 37], [275, 120], muted)
  line([275, 120], [475, 120], muted)
  add('polyline', {
    points: Array.from({ length: 41 }, (_, i) => pt(i / 4)).join(' '),
    fill: 'none',
    stroke: color,
    'stroke-width': 2.5,
  })
  line([x, y], [x, 120], color, true)
  add('circle', { cx: x, cy: y, r: 5, fill: color })
  label(375, 23, local('分量占重力的 ', 'Share of weight ') + fmt(ratio * 100) + '%', color)
  label(275, 149, lo + '°')
  label(475, 149, lo + 10 + '°')
  return [
    image,
    local('当前分量为 ', 'Component ') +
      fmt(weight * ratio) +
      local(' N。', ' N.') +
      (along
        ? local(
            '斜面越接近水平，沿面分量越接近零。',
            'The parallel component tends to zero as the plane approaches horizontal.',
          )
        : local(
            '斜面越接近竖直，垂直分量越接近零。',
            'The normal component tends to zero as the plane approaches vertical.',
          )),
  ]
}
function directions(p, s) {
  const matrix = p.kind === 'transform'
  const a = matrix ? [s.vx, s.vy] : [s.ux, s.uy],
    b = matrix ? transform(s).result : [s.vx, s.vy]
  const { image, add, arrow, line, label } = diagram(
    local('分开对比两个向量的方向', 'Compare vector directions'),
    202,
  )
  for (const [i, value] of [a, b].entries()) {
    const x = i ? 380 : 140,
      y = 84
    const norm = Math.hypot(...value)
    const color = i ? blue : teal
    add('circle', { cx: x, cy: y, r: 66, stroke: 'var(--rule)', fill: 'none', 'stroke-width': 1.5 })
    line([x - 72, y], [x + 72, y], muted, true)
    line([x, y - 72], [x, y + 72], muted, true)
    const name = matrix
      ? i
        ? local('变换结果', 'Transformed')
        : local('原向量', 'Original')
      : i
        ? 'v'
        : 'u'
    if (norm > 0) arrow([x, y], [x + (66 * value[0]) / norm, y - (66 * value[1]) / norm], color)
    label(
      x,
      186,
      name + (norm ? local(' · 长度 ', ' · Length ') + fmt(norm) : local(' · 零向量', ' · Zero vector')),
      color,
    )
  }
  const { angle } = vectors({ ux: a[0], uy: a[1], vx: b[0], vy: b[1] })
  return [
    image,
    Number.isFinite(angle)
      ? local(
          '仅比较方向。非零向量按单位长度显示，夹角 ',
          'Direction only. Nonzero vectors have unit length here. Angle ',
        ) +
        fmt(angle) +
        local('°。', '°.')
      : local(
          '零向量没有方向，夹角未定义。',
          'A zero vector has no direction, so the angle is undefined.',
        ),
  ]
}
export function spatialSketch(p, s) {
  const [image, note] =
    p.kind === 'chord' ? bow(s) : p.kind === 'incline' ? component(s) : directions(p, s)
  return box(
    'math-details',
    box(
      'detail-pane detail-sketch',
      box('detail-heading', el('strong', '', local('辅助草图 · 非等比例', 'Sketch · Not to scale'))),
      image,
      box('detail-caption', note),
      el('aside', 'detail-warning', localizedSketchWarning()),
    ),
  )
}
