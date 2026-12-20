import { straightenJoins } from './flow-joins.js'

// Reserve real ports before ELK chooses lanes and places labels. Editing the
// first bend in the resulting SVG can run a line through a neighbouring node.
const decisions = new Set(['diamond', 'diam', 'decision', 'question'])

export async function layoutDecisions(elk, graph) {
  if (!graph.edges?.length || !graph.children?.length) return elk.layout(graph)
  const outgoing = new Map()
  const ids = new Set()
  function collect(node) {
    ids.add(node.id)
    node.children?.forEach(collect)
    node.ports?.forEach((port) => ids.add(port.id))
  }
  collect(graph)
  for (const edge of graph.edges) {
    ids.add(edge.id)
    const source = edge.sources[0]
    if (!outgoing.has(source)) outgoing.set(source, [])
    outgoing.get(source).push(edge)
  }
  const portFor = new Map(),
    owner = new Map()
  function place(node, inherited) {
    const direction = node.layoutOptions?.['elk.direction'] ?? inherited
    if (node.children?.length)
      return { ...node, children: node.children.map((child) => place(child, direction)) }
    const edges = outgoing.get(node.id)
    if (
      !decisions.has(node.shape) ||
      node.ports?.length ||
      edges?.length !== 2 ||
      edges.some(
        (edge) =>
          edge.type !== 'arrow_point' ||
          edge.layoutReversed ||
          edge.targets[0] === node.id ||
          !edge.classes?.includes('flowchart-link'),
      )
    )
      return node
    const sides = direction === 'RIGHT' || direction === 'LEFT' ? ['NORTH', 'SOUTH'] : ['WEST', 'EAST']
    // Preserve declaration order and edge identities even when F precedes T.
    const ports = edges.map((edge, i) => {
      let id = 'vr:branch:' + edge.id
      while (ids.has(id)) id += ':'
      ids.add(id)
      owner.set(id, node.id)
      portFor.set(edge, id)
      return { id, width: 0, height: 0, layoutOptions: { 'elk.port.side': sides[i] } }
    })
    return {
      ...node,
      ports,
      layoutOptions: { ...node.layoutOptions, 'elk.portConstraints': 'FIXED_SIDE' },
    }
  }

  const children = graph.children.map((node) => place(node, graph.layoutOptions?.['elk.direction']))
  const edges = graph.edges.map((e) => (portFor.has(e) ? { ...e, sources: [portFor.get(e)] } : e))
  const result = await elk.layout(portFor.size ? { ...graph, children, edges } : graph)
  straightenJoins(result)
  // Mermaid resolves vertices (not ports) when clipping a path to the
  // outline. Return its original IDs with ELK's computed sections.
  for (const edge of result.edges) {
    const id = owner.get(edge.sources[0])
    if (id !== undefined) edge.sources = [id]
  }
  return result
}
