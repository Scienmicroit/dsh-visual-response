import { narrative as local } from '../locale/language.js'
import { drawing, box, el } from './view.js'
import { sizeGraph } from './measure.js'
import { softwareLayout } from './software-layout.js'

const palette = ['var(--accent)', 'var(--se-blue)', 'var(--se-violet)', 'var(--se-gold)']
const ink = 'var(--fg)',
  wire = 'var(--muted)',
  bg = 'var(--bg)'
const tint = (color, strength = 9) => 'color-mix(in srgb,' + color + ' ' + strength + '%,var(--bg))'
const symbols = {
  inheritance: local('空心三角指向父类', 'Hollow triangle points to superclass'),
  realization: local('虚线三角指向接口', 'Dashed line to interface'),
  dependency: local('虚线箭头指向被依赖者', 'Dashed arrow points to dependency'),
  composition: local('实心菱形在整体端', 'Filled diamond at whole'),
  aggregation: local('空心菱形在整体端', 'Hollow diamond at whole'),
}

// SVG text follows paint order. Keep endpoints together in a follow-up so
// the model can distinguish, for example, owner and part or source and sink.
function describe(p) {
  const links = {
    association: local('关联', 'Association'),
    composition: local('组合', 'Composition'),
    aggregation: local('聚合', 'Aggregation'),
    inheritance: local('继承', 'Inheritance'),
    realization: local('实现', 'Realization'),
    dependency: local('依赖', 'Dependency'),
    include: local('包含', 'Include'),
    extend: local('扩展', 'Extend'),
  }
  const details = (p.relations || p.flows || []).map(([a, b, k, v, f, t]) => {
    if (p.kind === 'dfd') return a + ' → ' + b + local('（', ' (') + k + local('）', ')')
    if (p.kind === 'er')
      return (
        a +
        local('（', ' (') +
        v +
        local('）— ', ')— ') +
        k +
        (t?.length ? '〔' + t.join(local('、', ', ')) + '〕' : '') +
        ' — ' +
        b +
        local('（', ' (') +
        f +
        local('）', ')')
      )
    const ends = [
      a + (f ? local('（', ' (') + f + local('）', ')') : ''),
      b + (t ? local('（', ' (') + t + local('）', ')') : ''),
    ]
    return ends.join(
      ' — ' + (links[k] || local('关联', 'Association')) + (v ? '〔' + v + '〕' : '') + ' → ',
    )
  })
  if (p.kind === 'er')
    return (
      local('E-R 图。', 'ER diagram. ') +
      [
        ...details,
        ...p.entities.map((e) => e.name + '〔' + (e.fields || []).join(local('、', ', ')) + '〕'),
      ].join(local('。', '. '))
    )
  if (p.kind === 'dfd')
    return local('数据流图。', 'Data flow diagram. ') + details.join(local('。', '. '))
  if (p.kind === 'usecase')
    return (
      local('用例图。系统边界为', 'Use case diagram. System boundary ') +
      p.system +
      local('。', '. ') +
      details.join(local('。', '. '))
    )
  return (
    local('UML 类图。', 'UML class diagram. ') +
    [
      ...details,
      ...p.classes.map(
        (c) =>
          c.name + '〔' + [...(c.fields || []), ...(c.methods || [])].join(local('、', ', ')) + '〕',
      ),
    ].join(local('。', '. '))
  )
}

export function softwareView(ctx) {
  const { lesson: p, root } = ctx
  ctx.summary = describe(p)
  const meter = document.createElement('canvas').getContext('2d')
  const measure = (s, size, weight) => {
    meter.font = weight + ' ' + size + 'px system-ui, sans-serif'
    return meter.measureText(s).width
  }
  const width = Math.max(240, root.clientWidth - 24)
  const { nodes, paths, width: w, height: h, boundary } = softwareLayout(p, width, measure)
  const { image, add } = drawing(w, h + (boundary?.extra || 0), ctx.spec.title)
  sizeGraph(ctx, image, w * 1.12)
  image.dataset.diagram = p.kind
  if (boundary) {
    const { left, title, extra } = boundary
    image.setAttribute('viewBox', [0, -extra, w, h + extra].join(' '))
    rect(left, 6 - extra, w - left - 2, h - 12 + extra, bg, 'var(--edge)', 9, 'system')
    text(title, left + 16, 14 - extra, ink, 'start')
  }
  function rect(x, y, width, height, fill, stroke = 'none', rx = 0, cls = '') {
    return add('rect', { class: cls, x, y, width, height, rx, fill, stroke, 'stroke-width': 1.4 })
  }
  function line(d, color, attrs = {}) {
    return add('path', {
      d,
      fill: 'none',
      stroke: color,
      'stroke-width': 1.6,
      'stroke-linejoin': 'round',
      'stroke-linecap': 'round',
      ...attrs,
    })
  }
  function text(block, x, y, color = ink, align = 'middle', attrs = {}) {
    block.lines.forEach((s, i) =>
      add(
        'text',
        {
          x,
          y: y + i * (block.size + 6) + block.size + 2,
          fill: color,
          'text-anchor': align,
          'font-size': block.size,
          'font-weight': block.weight,
          ...attrs,
        },
        s,
      ),
    )
  }
  const captions = []
  for (const edge of paths) {
    const { type, caption, x, y, points } = edge
    const color = type === 'flow' ? palette[1] : type === 'attribute' ? 'var(--edge)' : wire
    const dotted = ['dependency', 'realization', 'include', 'extend'].includes(type)
    line('M' + points.map((pt) => pt.x + ' ' + pt.y).join(' L'), color, {
      class: 'se-wire',
      'stroke-dasharray': dotted ? '6 5' : 'none',
    })
    if (caption) captions.push({ x, y, caption, color: type === 'plain' ? ink : color })
    for (const start of [true, false]) {
      const tip = start ? points[0] : points.at(-1),
        next = start ? points[1] : points.at(-2)
      const dx = next.x - tip.x,
        dy = next.y - tip.y,
        angle = Math.atan2(dy, dx)
      const transform = 'translate(' + tip.x + ' ' + tip.y + ') rotate(' + (angle * 180) / Math.PI + ')'
      const marker = (d, fill = 'none') => line(d, color, { transform, fill, 'data-marker': type })
      let offset = 0
      if (start && ['composition', 'aggregation'].includes(type)) {
        marker('M0 0L10 -5L20 0L10 5Z', type === 'composition' ? color : bg)
        offset = 20
      }
      if (!start) {
        if (['inheritance', 'realization'].includes(type)) {
          marker('M0 0L15 -8V8Z', bg)
          offset = 15
        } else if (type === 'flow') marker('M0 0L10 -4V4Z', color)
        else if (dotted) marker('M11 -5L0 0L11 5')
      }
      const multiplicity = start ? edge.from : edge.to
      if (!multiplicity) continue
      const c = Math.cos(angle),
        s = Math.sin(angle)
      const label = {
        lines: [multiplicity],
        size: 12,
        weight: 650,
        height: 18,
        width: Math.ceil(measure(multiplicity, 12, 650)),
      }
      const span = offset + 9 + (Math.abs(c) * label.width) / 2 + Math.abs(s) * 6
      const side = 12 + (Math.abs(s) * label.width) / 2
      const signs = [1, -1].map((sign) => ({
        x: tip.x + span * c - side * s * sign,
        y: tip.y + span * s + side * c * sign,
      }))
      const fits = (pt) =>
        pt.x > label.width / 2 + 3 &&
        pt.x < w - label.width / 2 - 3 &&
        pt.y > 10 &&
        pt.y < h - 10 &&
        !nodes.some(
          (n) =>
            Math.abs(pt.x - n.x) < (n.width + label.width) / 2 + 2 &&
            Math.abs(pt.y - n.y) < n.height / 2 + 10,
        )
      const anchor = signs.find(fits) || { x: tip.x + c * span, y: tip.y + s * span }
      captions.push({ ...anchor, caption: label, color: palette[1] })
    }
  }

  for (const node of nodes) {
    const { x, y, type, title, width, height } = node,
      l = x - width / 2,
      t = y - height / 2
    if (type === 'table') {
      const color = ctx.colorFor(title.text) ?? palette[node.index % palette.length]
      rect(l, t, width, height, bg, color, 6, 'se-node')
      rect(l + 1, t + 1, width - 2, node.header - 2, tint(color, 12), 'none', 5)
      if (node.stereotype === 'interface')
        add(
          'text',
          { x, y: t + 17, 'font-size': 12, 'text-anchor': 'middle', fill: color },
          '«interface»',
        )
      text(title, x, t + 10 + (node.stereotype === 'interface' ? 18 : 0), color, 'middle', {
        'font-style': node.stereotype === 'abstract' ? 'italic' : 'normal',
      })
      const rule = (at) => line('M' + l + ' ' + (t + at) + 'h' + width, color, { 'stroke-width': 1 })
      rule(node.header)
      for (const { divider, key, row, y: top } of node.rows) {
        if (divider) {
          rule(divider)
          continue
        }
        if (key)
          add(
            'text',
            {
              x: l + 13,
              y: t + top + 16,
              fill: key === 'FK' ? palette[1] : palette[3],
              'font-size': 12,
              'font-weight': 700,
            },
            key,
          )
        text(row, l + 13 + (key ? key.length * 8 + 12 : 0), t + top, ink, 'start')
      }
      continue
    }
    const color =
      ctx.colorFor(title.text) ??
      palette[{ attribute: 1, relationship: 3, actor: 1, process: 0, external: 1, store: 2 }[type] ?? 0]
    const cls = { class: 'se-node', fill: tint(color), stroke: color, 'stroke-width': 1.5 }
    if (type === 'actor') {
      add('circle', { cx: x, cy: t + 10, r: 8, ...cls })
      line(
        'M' + x + ' ' + (t + 18) + 'v19l-14 18m14 -18l14 18M' + (x - 20) + ' ' + (t + 29) + 'h40',
        color,
        { 'stroke-width': 2 },
      )
      text(title, x, t + 62, color)
      continue
    }
    if (['attribute', 'case', 'process'].includes(type))
      add('ellipse', { cx: x, cy: y, rx: width / 2, ry: height / 2, ...cls })
    else if (type === 'relationship')
      line(
        'M' +
          x +
          ' ' +
          t +
          'L' +
          (x + width / 2) +
          ' ' +
          y +
          'L' +
          x +
          ' ' +
          (t + height) +
          'L' +
          l +
          ' ' +
          y +
          'Z',
        color,
        cls,
      )
    else if (type === 'store') {
      rect(l, t, width, height, tint(color))
      line('M' + l + ' ' + t + 'h' + width + 'M' + l + ' ' + (t + height) + 'h' + width, color, {
        class: 'se-node',
        'stroke-width': 2,
      })
    } else rect(l, t, width, height, tint(color), color, 0, 'se-node')
    text(title, x, y - title.height / 2, color, 'middle', {
      'text-decoration': node.primary ? 'underline' : 'none',
    })
  }
  for (const { caption, x, y, color } of captions) {
    rect(
      x - caption.width / 2 - 4,
      y - caption.height / 2,
      caption.width + 8,
      caption.height,
      bg,
      'none',
      4,
      'se-label',
    )
    text(caption, x, y - caption.height / 2, color)
  }
  const view = box('software', image)
  let notes = []
  if (p.kind === 'uml') notes = [...new Set(paths.map((e) => symbols[e.type]).filter(Boolean))]
  if (p.kind === 'er' && p.notation === 'chen')
    notes = [
      local('矩形表示实体', 'Rectangles are entities'),
      local('菱形表示联系', 'Diamonds are relationships'),
      local('椭圆表示属性', 'Ovals are attributes'),
      ...(nodes.some((n) => n.primary) ? [local('下划线标出键属性', 'Underlined keys')] : []),
    ]
  if (p.kind === 'er' && p.notation !== 'chen')
    notes = [
      ...(nodes.some((n) => n.rows.some((r) => r.key?.includes('PK')))
        ? [local('PK 主键', 'PK Primary key')]
        : []),
      ...(nodes.some((n) => n.rows.some((r) => r.key?.includes('FK')))
        ? [local('FK 外键', 'FK Foreign key')]
        : []),
    ]
  if (p.kind === 'dfd')
    notes = [
      ...(p.external?.length ? [local('矩形表示外部实体', 'Rectangles are external entities')] : []),
      local('圆形表示加工', 'Circles are processes'),
      ...(p.stores?.length ? [local('平行线表示数据存储', 'Parallel lines indicate data stores')] : []),
      local('箭头表示数据流', 'Arrows indicate data flow'),
    ]
  if (notes.length) view.append(box('se-guide', ...notes.map((n) => el('span', '', n))))
  return view
}

export function watchSoftware(ctx) {
  let previous = ctx.root.clientWidth
  new ResizeObserver(() => {
    if (ctx.root.clientWidth === previous) return
    previous = ctx.root.clientWidth
    ctx.draw()
  }).observe(ctx.root)
}
