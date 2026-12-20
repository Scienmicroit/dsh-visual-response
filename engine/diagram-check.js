import { plainDiagramLabel } from '../ui/diagram-labels.js'

// Compare per label, not totals. A swapped condition can change the algorithm
// even when the diagram still contains the correct number of each operator.
function operators(text) {
  return text.match(/[<>=!≤≥≠≡≧≦＜＞＝！]/gu)?.join('') || ''
}

export function captureComparisons(db) {
  const expected = new Map()
  function add(key, text) {
    if (typeof text !== 'string') return
    const signs = operators(plainDiagramLabel(text))
    if (signs) expected.set(key, signs)
  }
  for (const node of db.getVertices().values()) add('node:' + node.domId, node.text)
  for (const edge of db.getEdges()) add('edge:' + edge.id, edge.text)
  for (const group of db.getSubGraphs()) add('group:' + group.id, group.title)
  return expected
}

export function comparisonsMatch(expected, chart) {
  const actual = new Map()
  function read(selector, prefix, id) {
    for (const el of chart.querySelectorAll(selector)) {
      const key = prefix + id(el)
      if (expected.has(key)) actual.set(key, operators(el.querySelector('text')?.textContent || ''))
    }
  }
  // Only inspect visible text elements. IDs and CSS are not label content.
  const unprefix = (el) => el.id.replace(/^visualDiagram-/, '')
  read('g.node', 'node:', unprefix)
  read('g.cluster', 'group:', unprefix)
  read('g.edgeLabel [data-id]', 'edge:', (el) => el.getAttribute('data-id'))
  for (const [key, signs] of expected) if (actual.get(key) !== signs) return false
  return true
}
