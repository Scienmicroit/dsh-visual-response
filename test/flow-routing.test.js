import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sharedLinks } from '../engine/flow-routing.js'
import { layoutDecisions } from '../engine/decision-ports.js'
import { straightenJoins } from '../engine/flow-joins.js'

function joinCase(direction = 'RIGHT') {
  const point = (x, y) => {
    const d = ['LEFT', 'UP'].includes(direction) ? 200 - x : x
    return ['RIGHT', 'LEFT'].includes(direction) ? { x: d, y } : { x: y, y: d }
  }
  const wire = (id, startPoint, ...bendPoints) => ({
    targets: ['join'],
    sources: [id],
    sections: [{ startPoint, bendPoints, endPoint: point(200, 60) }],
  })
  const graph = {
    layoutOptions: { 'elk.layered.mergeEdges': true, 'elk.direction': direction },
    children: [],
    edges: [
      wire(
        'a',
        point(0, 75),
        point(25, 75),
        point(25, 100),
        point(120, 100),
        point(120, 96),
        point(180, 96),
        point(180, 60),
      ),
      wire('b', point(70, 22), point(180, 22), point(180, 60)),
    ],
  }
  return { graph, point }
}

test('keep an incoming lane straight until the common join in all four directions', () => {
  for (const dir of ['RIGHT', 'LEFT', 'DOWN', 'UP']) {
    const { graph, point } = joinCase(dir)
    straightenJoins(graph)
    assert.deepEqual(graph.edges[0].sections[0].bendPoints, [
      point(25, 75),
      point(25, 100),
      point(180, 100),
      point(180, 60),
    ])
    const stable = structuredClone(graph)
    straightenJoins(graph)
    assert.deepEqual(graph, stable)
  }
})

test('keep the detour when a node, label or unrelated edge blocks it, or ports differ', () => {
  const block = { x: 146, y: 98, width: 12, height: 8 }
  for (const change of [
    (g) => g.children.push(block),
    (g) => (g.edges[1].labels = [block]),
    (g) => (g.edges[0].labels = [{ ...block, y: 86 }]),
    (g) =>
      g.edges.push({
        sources: ['c'],
        targets: ['other'],
        sections: [{ startPoint: { x: 144, y: 99 }, endPoint: { x: 144, y: 118 } }],
      }),
    (g) => g.edges[1].sections[0].endPoint.y++,
    (g) => (g.layoutOptions['elk.layered.mergeEdges'] = false),
  ]) {
    const { graph } = joinCase()
    change(graph)
    const before = structuredClone(graph)
    straightenJoins(graph)
    assert.deepEqual(graph, before)
  }
})

function decisionGraph() {
  return {
    children: [{ id: 'A', shape: 'diamond' }, { id: 'B' }, { id: 'C' }, { id: 'vr:branch:F' }],
    edges: ['F', 'T'].map((id, i) => ({
      id,
      sources: ['A'],
      targets: [i ? 'C' : 'B'],
      type: 'arrow_point',
      classes: 'flowchart-link',
    })),
    layoutOptions: { 'elk.direction': 'DOWN' },
  }
}

test('binary decision ports are private to layout and preserve edge identity and order', async () => {
  const graph = decisionGraph()
  const result = await layoutDecisions(
    {
      layout(input) {
        const ports = input.children[0].ports
        assert.deepEqual(
          ports.map((p) => p.layoutOptions['elk.port.side']),
          ['WEST', 'EAST'],
        )
        assert.deepEqual(
          input.edges.map((e) => e.sources[0]),
          ports.map((p) => p.id),
        )
        assert.ok(!input.children.some((c) => c.id === ports[0].id))
        return input
      },
    },
    graph,
  )
  assert.deepEqual(result.edges, decisionGraph().edges)
  assert.deepEqual(graph, decisionGraph())
})

test('leave explicit ports, other diagram types and non-binary or non-directed links alone', async () => {
  for (const change of [
    (g) => (g.children[0].ports = [{ id: 'existing' }]),
    (g) => (g.children[0].shape = 'circle'),
    (g) => g.edges.pop(),
    (g) => g.edges.push({ ...g.edges[0], id: 'extra' }),
    (g) => (g.edges[0].classes = 'relationship'),
    (g) => (g.edges[0].type = 'arrow_open'),
    (g) => (g.edges[0].targets = ['A']),
    (g) => (g.edges[0].layoutReversed = true),
  ]) {
    const graph = decisionGraph()
    change(graph)
    assert.equal(await layoutDecisions({ layout: (g) => g }, graph), graph)
  }
})

function plan(pairs, mutate = () => {}, groups = []) {
  const edges = pairs.map(([start, end], i) => ({
    start,
    end,
    id: 'e' + i,
    type: 'arrow_point',
    stroke: 'normal',
    classes: [],
  }))
  mutate(edges)
  return sharedLinks({ getEdges: () => edges, getSubGraphs: () => groups })
}

test('shared routing preserves ordered edge identities across multiple decisions and a common exit', () => {
  const graph = [
    ['甲', '乙'],
    ['甲', '退'],
    ['乙', '丙'],
    ['乙', '退'],
    ['丙', '进'],
    ['丙', '退'],
    ['进', '完'],
    ['退', '完'],
  ]
  const links = plan(graph)
  assert.deepEqual(
    links,
    graph.map(([start, end], i) => ({ start, end, id: 'e' + i })),
  )
  assert.equal(plan(['AB', 'CB']).length, 2)
  assert.equal(plan(['AB', 'AC', 'AD']).length, 3)
  assert.equal(plan(['AB', 'AC', 'BD', 'CD', 'DE', 'DF']).length, 6)
})

test('independent routes for cycles, parallel links, dense forks, nested groups and very large fans', () => {
  for (const pairs of [
    [],
    ['AB', 'BC'],
    ['AA', 'AB'],
    ['AB', 'AC', 'CB', 'BD', 'DC'],
    ['AB', 'AC', 'XY', 'YX'],
    ['AB', 'AB'],
    ['AC', 'AD', 'BC', 'BD'],
    ['AB', 'AC', 'AD', 'AE', 'AF', 'AG', 'AH'],
    ['BA', 'CA', 'DA', 'EA', 'FA', 'GA', 'HA'],
    [...Array.from({ length: 64 }, (_, i) => [i, i + 1]), [0, 65]],
  ])
    assert.deepEqual(plan(pairs), [])
  assert.deepEqual(plan(['AB', 'AC'], undefined, [{ id: 'g' }]), [])
})

test('respect explicit edge semantics, including whole-graph link styling', () => {
  for (const change of [
    { type: 'arrow_open' },
    { type: 'double_arrow_point' },
    { type: 'arrow_circle' },
    { stroke: 'dotted' },
    { stroke: 'invisible' },
    { stroke: 'thick' },
    { classes: ['custom'] },
    { style: ['stroke:red'] },
    { interpolate: 'step' },
    { animate: true },
    { isUserDefinedId: true },
  ])
    assert.deepEqual(
      plan(['AB', 'AC'], (edges) => Object.assign(edges[1], change)),
      [],
    )
  assert.deepEqual(
    plan(['AB', 'AC'], (edges) => (edges.defaultStyle = ['stroke:red'])),
    [],
  )
})
