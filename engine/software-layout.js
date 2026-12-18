import { Graph } from 'dagre-d3-es/src/graphlib/graph.js'
import { layout } from 'dagre-d3-es/src/dagre/layout.js'
import { softwareLineBreak } from '../software.js'

// Wrap before layout so all compartments, including Chinese and long signatures,
// reserve their real line widths. All distances below are in SVG user units.
export function softwareLayout(p, available, measure) {
  const nodes = [],
    edges = [],
    lookup = new Map()
  function wrap(text, limit, size, weight) {
    const lines = []
    let buffer = ''
    for (const word of text.match(/[A-Za-z0-9_]+|./gu) || []) {
      if (buffer && measure(buffer + word, size, weight) > limit) {
        lines.push(buffer.trimEnd())
        buffer = ''
      }
      if (measure(word, size, weight) > limit) {
        for (const ch of word) {
          if (buffer && measure(buffer + ch, size, weight) > limit) {
            lines.push(buffer)
            buffer = ''
          }
          buffer += ch
        }
      } else buffer += !buffer && word === ' ' ? '' : word
    }
    if (buffer) lines.push(buffer)
    return lines
  }
  function block(text, limit = 164, size = 14, weight = 500) {
    // Respect authored breaks before fitting each segment to the available width.
    // Blank segments must not inflate a node or its edge label.
    const lines = text
      .split(softwareLineBreak)
      .flatMap((line) => (line.trim() ? wrap(line, limit, size, weight) : []))
    if (!lines.length) lines.push('')
    return {
      text,
      lines,
      size,
      weight,
      width: Math.ceil(Math.max(...lines.map((x) => measure(x, size, weight)))),
      height: lines.length * (size + 6),
    }
  }
  function node(type, title, width, height, data = {}) {
    const id = 'n' + nodes.length
    nodes.push({ id, type, title, width, height, ...data })
    return id
  }
  function edge(a, b, type, label, from, to) {
    const caption = label ? block(label, 116, 13, 600) : null
    edges.push({
      a,
      b,
      type,
      caption,
      from,
      to,
      width: caption ? caption.width + 16 : 0,
      height: caption ? caption.height + 6 : 0,
    })
  }
  const er = p.kind === 'er',
    chen = p.notation === 'chen',
    usecase = p.kind === 'usecase'
  const compact = available < 520
  if (p.kind === 'uml' || er) {
    for (const [i, it] of (er ? p.entities : p.classes).entries()) {
      const title = block(it.name, compact ? 130 : 184, 15, 650)
      if (chen) {
        const id = node('entity', title, Math.max(100, title.width + 32), title.height + 24)
        lookup.set(it.name, id)
        for (const field of it.fields || []) {
          const primary = /^PK\s+/i.test(field)
          const attr = block(field.replace(/^PK\s+/i, ''), 106, 13)
          const oval = node(
            'attribute',
            attr,
            Math.max(74, attr.width * 1.34 + 24),
            attr.height * 1.3 + 18,
            { primary },
          )
          if (p.relations?.some((r) => r[1] === it.name) && !p.relations.some((r) => r[0] === it.name))
            edge(id, oval, 'attribute')
          else edge(oval, id, 'attribute')
        }
        continue
      }
      const header = title.height + 20 + (it.stereotype === 'interface' ? 18 : 0)
      const rows = []
      let height = header
      for (const [section, fields] of [it.fields, ...(er ? [] : [it.methods])].entries()) {
        height += 7
        for (const field of fields || []) {
          const key = er ? field.match(/^(PK|FK|PK\/FK)\s+/i)?.[1] : null
          const row = block(key ? field.slice(key.length).trim() : field, compact ? 132 : 192, 14)
          rows.push({ row, key: key?.toUpperCase(), y: height })
          height += row.height + 4
        }
        height += fields?.length ? 3 : 6
        if (!er && section === 0) rows.push({ divider: height })
      }
      const width = Math.max(
        compact ? 124 : 148,
        title.width + 36,
        ...rows.map((r) => (r.row ? r.row.width + 30 + (r.key ? r.key.length * 8 + 12 : 0) : 0)),
      )
      lookup.set(
        it.name,
        node('table', title, width, height, { header, rows, stereotype: it.stereotype, index: i }),
      )
    }
    for (const [a, b, kind, label, from, to] of p.relations || []) {
      const left = lookup.get(a),
        right = lookup.get(b)
      if (chen) {
        const title = block(kind, 98, 14, 600)
        const id = node(
          'relationship',
          title,
          Math.max(106, title.width * 1.6 + 40),
          Math.max(68, title.height * 2 + 26),
        )
        edge(left, id, 'plain', label)
        edge(id, right, 'plain', from)
        for (const attribute of to || []) {
          const attr = block(attribute, 106, 13)
          const oval = node(
            'attribute',
            attr,
            Math.max(74, attr.width * 1.34 + 24),
            attr.height * 1.3 + 18,
          )
          edge(id, oval, 'attribute')
        }
      } else if (er) edge(left, right, 'relation', kind, label, from)
      else edge(left, right, kind, label, from, to)
    }
  } else if (usecase) {
    const anchor = node('hidden', null, 1, 1)
    for (const name of p.actors) {
      const title = block(name, compact ? 44 : 92, 14, 600)
      const id = node('actor', title, Math.max(compact ? 48 : 64, title.width + 8), title.height + 66)
      lookup.set(name, id)
      edge(id, anchor, 'hidden')
    }
    for (const name of p.cases) {
      const title = block(name, compact ? 56 : 120, 14, 600)
      const id = node(
        'case',
        title,
        compact ? Math.max(78, title.width * 1.25 + 20) : Math.max(108, title.width * 1.36 + 32),
        title.height * 1.4 + 26,
      )
      lookup.set(name, id)
      edge(anchor, id, 'hidden')
    }
    for (const [a, b, kind] of p.relations)
      edge(lookup.get(a), lookup.get(b), kind || 'plain', kind ? '«' + kind + '»' : '')
  } else {
    for (const [type, names] of [
      ['external', p.external],
      ['process', p.processes],
      ['store', p.stores],
    ]) {
      for (const name of names || []) {
        const title = block(name, type === 'process' ? 88 : 126, 14, 600)
        const radius = Math.max(44, Math.hypot(title.width, title.height) / 2 + 13)
        const process = type === 'process'
        lookup.set(
          name,
          node(
            type,
            title,
            process ? radius * 2 : Math.max(104, title.width + 32),
            process ? radius * 2 : title.height + 22,
          ),
        )
      }
    }
    for (const [a, b, label] of p.flows) edge(lookup.get(a), lookup.get(b), 'flow', label)
  }

  function arrange(rankdir) {
    const g = new Graph({ multigraph: true }).setGraph({
      rankdir,
      nodesep: compact ? 24 : 36,
      edgesep: 28,
      ranksep: usecase ? (compact ? 22 : 36) : chen ? 36 : edges.some((e) => e.from || e.to) ? 86 : 54,
      marginx: compact && usecase ? 6 : 16,
      marginy: usecase ? 50 : 16,
    })
    for (const n of nodes) g.setNode(n.id, { ...n })
    edges.forEach((e, i) =>
      g.setEdge(e.a, e.b, { ...e, weight: e.type === 'hidden' ? 0.1 : 1, labelpos: 'c' }, String(i)),
    )
    layout(g)
    const { width, height } = g.graph()
    const scale = Math.min(1, available / width)
    // At a comparable text scale prefer a balanced diagram over a strip.
    // A long vertical chain is just as costly as a horizontal one.
    const strip = Math.max(0, width - 2.8 * height, height - 2.8 * width)
    const score =
      scale * 1000 - Math.max(0, height * scale - 380) * 0.34 - height * 0.04 - strip * scale * 0.2
    return { g, width, height, score, rankdir }
  }
  const vertical = edges.some((e) => e.type === 'inheritance' || e.type === 'realization') ? 'BT' : 'TB'
  const candidates = usecase ? [arrange('LR')] : [arrange(vertical), arrange('LR')]
  const { g, width, height } = candidates.sort((a, b) => b.score - a.score)[0]
  const visible = g
    .nodes()
    .map((id) => g.node(id))
    .filter((n) => n.type !== 'hidden')
  const paths = g
    .edges()
    .map((key) => g.edge(key))
    .filter((e) => e.type !== 'hidden')
  for (const path of paths) {
    for (const [id, i, j] of [
      [path.a, 0, 1],
      [path.b, path.points.length - 1, path.points.length - 2],
    ]) {
      const n = g.node(id),
        next = path.points[j]
      const x = (next.x - n.x) / (n.width / 2),
        y = (next.y - n.y) / (n.height / 2)
      let ratio
      if (['process', 'case', 'attribute'].includes(n.type)) ratio = Math.hypot(x, y)
      else if (n.type === 'relationship') ratio = Math.abs(x) + Math.abs(y)
      else if (n.type === 'actor') {
        const side = next.x < n.x ? -1 : 1
        path.points[i] = { x: n.x + side * 20, y: n.y - n.height / 2 + 29 }
      }
      if (ratio) path.points[i] = { x: n.x + (next.x - n.x) / ratio, y: n.y + (next.y - n.y) / ratio }
    }
  }
  let boundary
  if (usecase) {
    const left =
      Math.min(...visible.filter((n) => n.type === 'case').map((n) => n.x - n.width / 2)) -
      (compact ? 12 : 22)
    const title = block(p.system, Math.max(80, width - left - 36), 14, 650)
    const extra = title.height - 20
    boundary = { left, title, extra }
  }
  return { nodes: visible, paths, width, height, boundary }
}
