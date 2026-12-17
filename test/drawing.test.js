import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeDrawing, checkDrawing } from '../drawing.js'

test('drawing validates graph budgets, prevents empty output and keeps inert ids separate', () => {
  const nodes = [
    { id: '__proto__', label: '初始\n状态' },
    { id: 'constructor', label: '拍照', vertical: true },
    { id: 0, label: '完成' },
  ]
  const p = {
    nodes,
    edges: [
      ['__proto__', 'constructor'],
      ['constructor', 0],
    ],
  }
  assert.deepEqual(checkDrawing(p), [])
  assert.equal(normalizeDrawing(p).edges[1].to, '0')
  for (const input of [
    null,
    [],
    { nodes: [] },
    { nodes: [{ label: '缺少标识' }, null, { id: 'c', label: '非法\u0000' }] },
    { nodes: Array(49).fill(nodes[0]) },
    { nodes, edges: Array(81).fill(['__proto__', 0]) },
    { nodes, edges: 'A → B' },
    { nodes, onclick: 'alert(1)' },
  ])
    assert.throws(() => checkDrawing(input), /drawing/)
})

test('drawing preserves valid nodes and links while quarantining invalid data and styles', () => {
  const graph = {
    direction: 'LR',
    nodes: [
      { id: 'a', label: '标题', color: 'url(https://example.invalid)' },
      { id: 'b', label: '提交', shape: 'diamond', vertical: true },
      { id: 'a', label: 'duplicate' },
      { id: 'c', label: ' ' },
      { id: 'd', label: 'x'.repeat(241) },
      null,
    ],
    edges: [
      ['a', 'b', '通过'],
      { from: 'a', to: 'b', color: 'green', dashed: true, arrow: false },
      { from: 'b', to: 'b', label: '等待', onload: 'exit' },
      ['a', 'c'],
      ['a', 'a', 'x'.repeat(121)],
      null,
      { from: 'b', to: 'b', arrow: 'no' },
    ],
  }
  const before = structuredClone(graph)
  const { nodes, edges, issues } = normalizeDrawing(graph)
  assert.deepEqual(graph, before)
  assert.equal(nodes.length, 2)
  assert.equal(nodes[0].color, undefined)
  assert.equal(nodes[1].shape, 'diamond')
  assert.equal(nodes[1].vertical, true)
  assert.equal(edges.length, 3)
  assert.equal(edges[0].arrow, true)
  assert.equal(edges[1].dashed, true)
  assert.equal(edges[1].arrow, false)
  assert(!('onload' in edges[2]))
  assert.equal(issues.length, 10)
  assert.deepEqual(checkDrawing(graph), issues)
  assert.doesNotMatch(JSON.stringify(issues), /example\.invalid|duplicate|exit/)
})
