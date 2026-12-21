import { local } from '../locale/language.js'
import { sizeGraph, waitForText, textWrapper } from './measure.js'
import { Graph } from 'dagre-d3-es/src/graphlib/graph.js'
import { layout } from 'dagre-d3-es/src/dagre/layout.js'
import { drawGroups } from './groups.js'
import { normalizeDrawing } from '../drawing.js'
import { svg, box } from './view.js'
import { colorsFor } from './palette.js'
import { decisionTree, wantsDecisionTree } from './decision-tree.js'
import css from './drawing.css'
export { png } from './snapshot.js'

document.head.appendChild(document.createElement('style')).textContent = css
const tones = { teal: 0, blue: 1, amber: 2, purple: 4, green: 5, red: 7 }
const shapeTone = { pill: 0, diamond: 2, box: 1, data: 4, database: 4, circle: 5 }
const pos = (x, y) => 'translate(' + x + ' ' + y + ')'

function labels(graph, staging, compact) {
  const wrap = textWrapper()
  const blocks = []
  function prepare(record, edge) {
    if (!record.label) return
    const size = edge ? 13 : 15,
      weight = edge ? 550 : 600
    const { label, vertical } = record
    const limit =
      (compact ? 128 : 196) * (edge || ['circle', 'diamond'].includes(record.shape) ? 0.76 : 1)
    const { lines } = wrap(label, limit, size, weight, vertical)
    const text = svg('g', { 'font-size': size, 'font-weight': weight })
    for (const line of lines.length ? lines : [label])
      text.append(svg('text', { 'writing-mode': vertical ? 'vertical-rl' : 'horizontal-tb' }, line))
    staging.append(text)
    record.text = text
    blocks.push({ record, edge })
  }
  for (const node of graph.nodes) prepare(node, false)
  for (const edge of graph.edges) prepare(edge, true)

  // Measure actual SVG text once before routing. This accounts for fallback
  // fonts, rotated Latin runs and the typographic centre of mixed scripts.
  for (const block of blocks) block.bounds = [...block.record.text.children].map((t) => t.getBBox())
  for (const { record, edge, bounds } of blocks) {
    const { text, vertical, shape } = record
    const length = Math.ceil(Math.max(...bounds.map((b) => (vertical ? b.height : b.width))))
    const pitch = Math.ceil(Math.max(...bounds.map((b) => (vertical ? b.width : b.height)))) + 3
    const w = vertical ? pitch * bounds.length : length
    const h = vertical ? length : pitch * bounds.length
    bounds.forEach((rect, i) => {
      const offset = (i - (bounds.length - 1) / 2) * pitch
      const x = (vertical ? -offset : 0) - rect.x - rect.width / 2
      const y =
        (vertical ? -length / 2 : offset - rect.height / 2) - rect.y + (shape === 'database' ? 6 : 0)
      text.children[i].setAttribute('transform', pos(x, y))
    })
    if (edge) {
      record.width = w + 14
      record.height = h + 6
    } else if (shape === 'circle') {
      record.width = record.height = Math.max(54, Math.ceil(Math.hypot(w, h)) + 20)
    } else if (shape === 'diamond') {
      record.width = Math.max(compact ? 92 : 108, w * 2 + 32)
      record.height = Math.max(72, h * 2 + 24)
    } else {
      record.width = Math.max(
        vertical ? 46 : compact ? 68 : 86,
        w + (shape === 'data' ? 58 : compact ? 24 : 32),
      )
      record.height = Math.max(44, h + (shape === 'database' ? 42 : 20))
    }
  }
}

function arrange({ direction, nodes, edges }, available) {
  const gap = available < 520 ? 18 : 34
  // Without links there are no ranks. Flow the nodes into a responsive grid
  // instead of shrinking a single long row of unrelated items.
  if (!edges.length) {
    const w = Math.max(...nodes.map((n) => n.width)) + gap
    const h = Math.max(...nodes.map((n) => n.height)) + gap
    // Keep independent nodes in a compact grid even in a wide conversation.
    const balanced = Math.ceil(Math.sqrt((nodes.length * h * 2) / w))
    const count = Math.max(1, Math.min(nodes.length, balanced, Math.floor(available / w)))
    nodes.forEach((n, i) => {
      n.x = ((i % count) + 0.5) * w
      n.y = (Math.floor(i / count) + 0.5) * h
    })
    return { width: count * w, height: Math.ceil(nodes.length / count) * h }
  }
  const g = new Graph({ multigraph: true }).setGraph({
    rankdir: direction,
    nodesep: gap,
    edgesep: 22,
    ranksep: gap + 12,
    marginx: 10,
    marginy: 10,
  })
  // Never put user-supplied names in graphlib's internal dictionaries.
  const keys = new Map()
  nodes.forEach((n, i) => {
    const key = 'n' + i
    keys.set(n.id, key)
    g.setNode(key, n)
  })
  edges.forEach((e, i) => {
    e.labelpos = 'c'
    g.setEdge(keys.get(e.from), keys.get(e.to), e, 'e' + i)
  })
  // Reserve space in the same rank for two side exits. Dagre supplies
  // the lanes beyond that rank, including edge labels and return paths.
  const [along, across, span, depth] =
    direction === 'LR' ? ['x', 'y', 'height', 'width'] : ['y', 'x', 'width', 'height']
  const decisions = new Map()
  const lead = 18
  for (const node of nodes) {
    if (node.shape !== 'diamond') continue
    const branches = edges.filter((e) => e.from === node.id)
    if (branches.length !== 2 || branches.some((e) => !e.arrow || e.to === node.id)) continue
    node[span] += lead * 2
    decisions.set(node, branches)
  }
  layout(g)
  for (const [node, branches] of decisions) {
    node[span] -= lead * 2
    branches.sort((a, b) => a.points[1][across] - b.points[1][across])
    branches.forEach(({ points }, i) => {
      const exit = {
        [across]: node[across] + (i ? 1 : -1) * (node[span] / 2 + lead),
        [along]: node[along],
      }
      const turn = node[along] + Math.sign(points[1][along] - node[along]) * (node[depth] / 2 + gap / 3)
      const lane = { [along]: turn, [across]: points[1][across] }
      points.splice(1, 0, exit, { ...exit, [along]: turn }, lane)
    })
  }
  return g.graph()
}

function silhouette({ shape, width: w, height: h }) {
  const x = w / 2,
    y = h / 2
  if (shape === 'diamond') return svg('polygon', { points: [0, -y, x, 0, 0, y, -x, 0].join(' ') })
  if (shape === 'circle') return svg('circle', { r: x })
  if (shape === 'data')
    return svg('polygon', { points: [-x + 14, -y, x, -y, x - 14, y, -x, y].join(' ') })
  if (shape === 'database') {
    const top = 'M' + -x + ' ' + (8 - y)
    const arc = 'a' + x + ' 8 0 0 1 ' + w + ' 0'
    return svg('path', {
      d: top + arc + 'v' + (h - 16) + 'a' + x + ' 8 0 0 1 ' + -w + ' 0Z',
    })
  }
  return svg('rect', { x: -x, y: -y, width: w, height: h, rx: shape === 'pill' ? Math.min(x, y) : 9 })
}

// A ranker gives endpoints on the bounding rectangle. Intersect the ray
// with the actual convex silhouette so arrowheads reach diamonds and pills.
function contact(node, next) {
  const { x, y, width, height, outline } = node
  const dx = next.x - x,
    dy = next.y - y
  let lower = 0,
    upper = Math.min(width / 2 / Math.abs(dx), height / 2 / Math.abs(dy))
  for (let i = 0; i < 12; i++) {
    const mid = (lower + upper) / 2
    if (outline.isPointInFill(new DOMPoint(dx * mid, dy * mid))) lower = mid
    else upper = mid
  }
  const offset = lower + 1 / Math.hypot(dx, dy)
  return { x: x + dx * offset, y: y + dy * offset }
}
function route(layer, edge, nodes, color) {
  const points = edge.points
  points[0] = contact(nodes.get(edge.from), points[1])
  points[points.length - 1] = contact(nodes.get(edge.to), points.at(-2))
  const xy = ({ x, y }) => x + ' ' + y
  const near = (a, b) => {
    const k = Math.min(0.45, 8 / Math.hypot(a.x - b.x, a.y - b.y))
    return { x: a.x + k * (b.x - a.x), y: a.y + k * (b.y - a.y) }
  }
  let d = 'M' + xy(points[0])
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]
    d += 'L' + xy(near(p, points[i - 1])) + 'Q' + xy(p) + ' ' + xy(near(p, points[i + 1]))
  }
  const tip = points.at(-1),
    before = points.at(-2)
  const angle = Math.atan2(tip.y - before.y, tip.x - before.x)
  if (edge.arrow) {
    layer.append(
      svg('path', {
        class: 'arrow',
        fill: color,
        transform: pos(tip.x, tip.y) + ' rotate(' + (angle * 180) / Math.PI + ')',
        d: 'M0 0L-10 -4.5L-8 0L-10 4.5Z',
      }),
    )
  }
  d +=
    'L' + xy(edge.arrow ? { x: tip.x - 7.5 * Math.cos(angle), y: tip.y - 7.5 * Math.sin(angle) } : tip)
  layer.append(
    svg('path', {
      class: 'wire',
      fill: 'none',
      stroke: color,
      'stroke-width': 1.7,
      'stroke-dasharray': edge.dashed ? '5 5' : 'none',
      d,
    }),
  )
}

export async function render(ctx) {
  await waitForText()
  const { root, spec, dark } = ctx
  const raw = JSON.parse(spec.content)
  const graph = normalizeDrawing(raw, spec.language)
  if (graph.root) return drawGroups(ctx, graph)
  const { nodes, edges, issues } = graph
  const lookup = new Map(nodes.map((n) => [n.id, n]))
  const palette = colorsFor(dark)
  const paint = (name) => (name === 'slate' ? 'var(--muted)' : palette[tones[name]])
  const tree =
    wantsDecisionTree(spec) &&
    decisionTree(ctx, {
      ...graph,
      nodes: nodes.map((n) => ({ ...n, ink: paint(n.color) })),
    })
  if (tree) {
    root.replaceChildren(box('drawing', tree))
    sizeGraph(ctx, tree, tree.viewBox.baseVal.width)
  } else drawGraph(ctx, raw, graph, lookup, palette, paint)
  const descriptions = edges.map(
    (e) =>
      lookup.get(e.from).label +
      (e.arrow ? ' → ' : ' — ') +
      lookup.get(e.to).label +
      (e.label ? local('（', ' (') + e.label + local('）', ')') : ''),
  )
  const isolated = nodes.filter((n) => !edges.some((e) => n.id === e.from || n.id === e.to))
  ctx.summary = [...descriptions, ...isolated.map((n) => n.label), ...issues].join(local('。', '. '))
}

function drawGraph(ctx, raw, graph, lookup, palette, paint) {
  const { root, spec, colorFor } = ctx
  const { nodes, edges, issues } = graph
  const width = Math.max(240, root.clientWidth - 24)
  const image = svg('svg', { role: 'img', 'aria-label': spec.description || spec.title })
  const view = box('drawing', image)
  root.replaceChildren(view)
  labels(graph, image, width < 520)
  const { width: w, height: h } = arrange(graph, width)
  image.setAttribute('viewBox', [0, 0, w, h].join(' '))
  sizeGraph(ctx, image, w * 1.1)
  const wires = svg('g', {})
  image.replaceChildren(wires)
  for (const node of nodes) {
    const color = paint(node.color) || colorFor(node.label) || palette[shapeTone[node.shape]]
    const group = svg('g', { class: 'node', color, transform: pos(node.x, node.y) })
    node.outline = silhouette(node)
    node.outline.classList.add('shape')
    group.append(node.outline)
    if (node.shape === 'database') {
      // The lid is a stroke, not a hole in the silhouette. Keep it out of
      // isPointInFill() so the incoming arrow stops at the outer rim.
      const r = node.width / 2
      group.append(
        svg('path', {
          d: 'M' + -r + ' ' + (8 - node.height / 2) + 'a' + r + ' 8 0 0 0 ' + node.width + ' 0',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': 1.4,
        }),
      )
    }
    group.append(node.text)
    image.append(group)
  }
  for (const edge of edges) {
    const color = paint(edge.color) || 'var(--muted)'
    route(wires, edge, lookup, color)
    if (!edge.text) continue
    const { x, y, width, height } = edge
    const chip = svg('g', { class: 'link-label', color, transform: pos(x, y) })
    chip.append(svg('rect', { x: -width / 2, y: -height / 2, width, height, rx: 6 }), edge.text)
    image.append(chip)
  }
  if (issues.length) {
    const skippedNodes = raw.nodes.length - nodes.length
    const skippedEdges = (raw.edges?.length || 0) - edges.length
    const skipped = [
      skippedNodes && skippedNodes + local(' 个无效节点', ' invalid nodes'),
      skippedEdges && skippedEdges + local(' 条无效连线', ' invalid edges'),
    ].filter(Boolean)
    const note = skipped.length
      ? local('已略过 ', 'Skipped ') + skipped.join(local('和 ', ' and ')) + local('。', '. ')
      : ''
    const fallback =
      issues.length > skippedNodes + skippedEdges
        ? local('部分样式已恢复默认。', 'Some styles were reset.')
        : ''
    const warning = box('partial', note + fallback)
    warning.setAttribute('role', 'status')
    view.append(warning)
  }
}

render.setup = (ctx) => {
  let width = ctx.root.clientWidth
  new ResizeObserver(() => {
    if (width === ctx.root.clientWidth) return
    width = ctx.root.clientWidth
    ctx.draw()
  }).observe(ctx.root)
}
