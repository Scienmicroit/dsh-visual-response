import { box, svg } from './view.js'
import { sizeGraph, textWrapper } from './measure.js'

// Measure all rows before stacking subtrees. The cusp, parent and subtree
// share one centre, irrespective of repeat annotations and wrapped labels.
export function drawGroups(ctx, { root, nodes }) {
  const image = svg('svg', { role: 'img', 'aria-label': ctx.spec.title, fill: 'var(--fg)' })
  ctx.root.replaceChildren(box('drawing', image))
  const wrap = textWrapper()
  const widths = []
  const limit = Math.max(
    88,
    Math.min(195, (ctx.root.clientWidth - 48) / (1 + Math.max(...nodes.map((n) => n.depth))) - 36),
  )
  for (const n of nodes) {
    const weight = n.children.length ? 600 : 400
    const group = (n.group = svg('g', { 'font-size': 15, 'font-weight': weight }))
    const { lines } = wrap(n.label, limit, 15, weight)
    lines.forEach((line, i) => group.append(svg('text', { x: 0, y: i * 22 }, line)))
    image.append(group)
  }
  for (const n of nodes) {
    const b = (n.bounds = n.group.getBBox())
    widths[n.depth] = Math.max(widths[n.depth] || 0, Math.ceil(b.width))
  }
  const gap = 14
  for (const n of [...nodes].reverse()) {
    const height = n.children.reduce((sum, c) => sum + c.height + gap, 0) - gap
    n.height = Math.max(Math.ceil(n.bounds.height) + 10, height, 32)
  }
  function place(n, x, y) {
    const mid = y + n.height / 2
    const b = n.bounds
    n.group.setAttribute('transform', 'translate(' + (x - b.x) + ' ' + (mid - b.y - b.height / 2) + ')')
    if (!n.children.length) return
    const left = x + widths[n.depth] + 10
    const span = n.children.reduce((sum, c) => sum + c.height + gap, 0) - gap
    const h = span / 2
    const a = Math.min(8, h / 2)
    const d =
      'M18 ' +
      -h +
      ' Q9 ' +
      -h +
      ' 9 ' +
      (-h + a) +
      ' V' +
      -a +
      ' Q9 0 0 0 Q9 0 9 ' +
      a +
      ' V' +
      (h - a) +
      ' Q9 ' +
      h +
      ' 18 ' +
      h
    image.append(
      svg('path', {
        d,
        transform: 'translate(' + left + ' ' + mid + ')',
        stroke: 'var(--muted)',
        'stroke-width': 1.6,
        fill: 'none',
      }),
    )
    let offset = mid - h
    for (const child of n.children) {
      place(child, left + 28, offset)
      offset += child.height + gap
    }
  }
  place(root, 10, 10)
  const w = widths.reduce((sum, n) => sum + n + 38, 20 - 38)
  image.setAttribute('viewBox', [0, 0, w, root.height + 20].join(' '))
  sizeGraph(ctx, image, w * 1.15)
  ctx.summary = nodes.map((n) => '  '.repeat(n.depth) + n.label).join('\n')
}
