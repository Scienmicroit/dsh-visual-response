import { decisionTreePattern } from '../ui/mermaid.js'
import { textWrapper } from './measure.js'
import { colorsFor } from './palette.js'
import { svg } from './view.js'

// A decision diamond is not evidence of a decision tree. In particular, a
// program with several early returns can also have a tree-shaped control flow.
export function wantsDecisionTree({ title, description }) {
  return (
    !/流程图|控制流|流程圖|菱形|\b(?:flow ?charts?|control flow|diamonds?)\b/i.test(title) &&
    (decisionTreePattern.test(title) || decisionTreePattern.test(description))
  )
}

function hierarchy({ nodes, edges, issues }) {
  if (issues?.length || nodes.length < 3 || edges.length !== nodes.length - 1) return
  const byId = new Map(nodes.map((n) => [n.id, { ...n, children: [] }]))
  for (const edge of edges) {
    const parent = byId.get(edge.from)
    const child = byId.get(edge.to)
    if (!parent || !child || child.edge || edge.dashed || edge.color) return
    child.edge = edge
    parent.children.push(child)
  }
  const root = [...byId.values()].find((n) => !n.edge)
  if (!root) return
  // With one incoming edge per non-root, any cycle must be disconnected.
  const order = [root]
  for (const n of order) order.push(...n.children)
  if (order.length !== nodes.length || !order.some((n) => n.children.length > 1)) return
  // A single Mermaid class is often shared by every leaf. Keep specifically
  // assigned outcome colors, but do not let a generic style hide distinctions.
  const leaves = order.filter((n) => !n.children.length)
  if (new Set(leaves.map((n) => n.ink)).size === 1) for (const leaf of leaves) leaf.ink = undefined
  return root
}

function caption(lines, x, y, size, weight) {
  const text = svg('text', {
    'text-anchor': 'middle',
    'font-size': size,
    'font-weight': weight,
    fill: 'var(--fg)',
  })
  for (const [i, line] of lines.entries()) {
    const baseline = y + (i - (lines.length - 1) / 2) * (size + 4) + size * 0.35
    text.append(svg('tspan', { x, y: baseline }, line))
  }
  return text
}

// Work in depth and sibling coordinates. Rotate only the geometry for LR,
// never the text. Pack adjacent subtrees by their occupied span at each depth,
// so an early exit can sit above a deeper sibling's leaves.
function arrange(root, horizontal) {
  const wrap = textWrapper()
  const levels = []
  const along = (w, h) => (horizontal ? w : h)
  const across = (w, h) => (horizontal ? h : w)
  function place(n, depth) {
    n.depth = depth
    const rank = (levels[depth] ??= { size: 0, gap: 0 })
    const { lines, width } = wrap(n.label, 156, 15, 600)
    n.lines = lines
    n.circle = !n.children.length && lines.length === 1 && width <= 44
    n.w = n.circle ? Math.max(46, width + 18) : Math.max(92, width + 28)
    n.h = n.circle ? n.w : Math.max(42, lines.length * 19 + 18)
    n.length = along(n.w, n.h)
    rank.size = Math.max(rank.size, n.length)
    const span = Math.max(across(n.w, n.h), n.branch?.breadth || 0) / 2
    const contour = []
    const children = n.children
    for (const child of children) {
      const label = wrap(child.edge.label || '', 100, 14, 500)
      const h = label.lines.length * 18
      const length = along(label.width, h)
      child.branch = { ...label, length, breadth: across(label.width, h) }
      rank.gap = Math.max(rank.gap, length + 18, horizontal ? 41 : 26)
    }
    // Short binary labels fit beside the two drops, just below the fork.
    // For multi-way splits or long labels reserve a break in each drop.
    n.sideLabels = children.length === 2 && children.every((c) => c.branch.breadth <= 42)
    for (const child of children) {
      const next = place(child, depth + 1)
      let offset = 0
      if (n.sideLabels && contour.length)
        offset = 2 * (Math.max(...children.map((c) => c.branch.breadth)) + 12)
      for (let i = 0; i < Math.min(next.length, contour.length); i++)
        offset = Math.max(offset, contour[i].right + 20 - next[i].left)
      child.offset = offset
      next.forEach(({ left, right }, i) => {
        contour[i] = { left: contour[i]?.left ?? left + offset, right: right + offset }
      })
    }
    const center = (children.at(-1)?.offset || 0) / 2
    for (const child of children) child.offset -= center
    for (const row of contour) {
      row.left -= center
      row.right -= center
    }
    return [{ left: -span, right: span }, ...contour]
  }
  const bounds = place(root, 0)
  const start = 12 - Math.min(...bounds.map((r) => r.left))
  const breadth = start + Math.max(...bounds.map((r) => r.right)) + 12
  let end = 12
  for (const rank of levels) {
    rank.center = end + rank.size / 2
    end += rank.size
    rank.fork = end + 19
    if (rank.gap) end = rank.fork + rank.gap
  }
  return { levels, start, breadth, length: end + 12 }
}

export function decisionTree(ctx, graph) {
  const root = hierarchy(graph)
  if (!root || graph.nodes.some((n) => n.vertical)) return
  const horizontal = graph.direction === 'LR' || graph.direction === 'RL'
  const reverse = graph.direction === 'BT' || graph.direction === 'RL'
  const { levels, start, breadth, length } = arrange(root, horizontal)
  function point(depth, cross) {
    const d = reverse ? length - depth : depth
    return horizontal ? [d, cross] : [cross, d]
  }
  const size = horizontal ? [length, breadth] : [breadth, length]
  const tree = svg('svg', {
    class: 'decision-tree',
    viewBox: '0 0 ' + size.join(' '),
    role: 'img',
    'aria-label': ctx.spec.description || ctx.spec.title,
    'font-family': 'system-ui, sans-serif',
  })
  const colors = colorsFor(ctx.dark)
  const levelsInk = ['var(--muted)', colors[1], colors[5], colors[0]]
  const outcomes = new Map()
  const accents = [2, 4, 7, 0, 6, 3]
  function draw(n, cross) {
    const { center, fork } = levels[n.depth]
    const [x, y] = point(center, cross)
    const leaf = n.children.length === 0
    let ink = levelsInk[n.depth % levelsInk.length]
    if (leaf) {
      if (!outcomes.has(n.label))
        outcomes.set(
          n.label,
          ctx.colorFor(n.label) || n.ink || colors[accents[outcomes.size % accents.length]],
        )
      ink = outcomes.get(n.label)
    }
    const group = svg('g', { class: 'node', color: ink, transform: 'translate(' + x + ' ' + y + ')' })
    if (n.domId) group.id = n.domId
    const shape = n.circle
      ? svg('circle', { r: n.w / 2 })
      : svg('rect', { x: -n.w / 2, y: -n.h / 2, width: n.w, height: n.h, rx: leaf ? n.h / 2 : 8 })
    shape.setAttribute(
      'fill',
      'color-mix(in srgb, currentColor ' + (n.depth ? '14%' : '6%') + ', var(--bg))',
    )
    shape.setAttribute('stroke', 'color-mix(in srgb, currentColor 75%, var(--bg))')
    shape.setAttribute('stroke-width', 1.8)
    group.append(shape, caption(n.lines, 0, 0, 15, 600))
    tree.append(group)
    if (leaf) return

    const segment = (a, b) => 'M' + a + 'L' + b
    let d = segment(point(center + n.length / 2, cross), point(fork, cross))
    if (n.children.length > 1)
      d += segment(
        point(fork, cross + n.children[0].offset),
        point(fork, cross + n.children.at(-1).offset),
      )
    for (const child of n.children) {
      const row = cross + child.offset
      const end = levels[child.depth].center - child.length / 2
      const label = child.branch
      const mid = (fork + end) / 2
      if (label.lines.length) {
        const outer = svg('g', { class: 'edgeLabel' })
        const inner = svg('g', { 'data-id': child.edge.id || child.id })
        const anchor = n.sideLabels ? (row + cross) / 2 : row
        inner.append(caption(label.lines, ...point(mid, anchor), 14, 500))
        outer.append(inner)
        tree.append(outer)
      }
      if (n.sideLabels || !label.lines.length) d += segment(point(fork, row), point(end, row))
      else {
        const gap = label.length / 2 + 4
        d += segment(point(fork, row), point(mid - gap, row))
        d += segment(point(mid + gap, row), point(end, row))
      }
      draw(child, row)
    }
    tree.append(
      svg('path', {
        d,
        fill: 'none',
        stroke: ink,
        'stroke-opacity': 0.72,
        'stroke-width': 1.7,
        'stroke-linecap': 'square',
      }),
    )
  }
  draw(root, start)
  return tree
}
