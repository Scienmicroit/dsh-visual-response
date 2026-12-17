import test from 'node:test'
import assert from 'node:assert/strict'
import { sorts } from '../lessons.js'
import { steps } from '../engine/steps.js'
import { linearSteps, treeTrace, graphTrace } from '../engine/traversal.js'
import { inlineSpec } from '../ui/inline.js'
import { patchSpec } from '../revisions.js'
const lesson = (content, numbers) => inlineSpec({ title: '实验', type: 'lesson', content, numbers })
for (const kind of sorts)
  test(kind + ' computes ascending order and bounded snapshots', () => {
    for (const input of [
      [1],
      [-1, 4, 0, 2, 2, -21, 10, -9, -11],
      Array.from({ length: 50 }, (_, i) => 50 - i),
      Array(50).fill(2),
      [1e12, -1e12, 0],
    ]) {
      lesson({ kind }, input)
      const a = input.slice()
      const result = steps(kind, input)
      assert.deepEqual(a, input)
      assert.deepEqual(
        result.at(-1).values,
        a.sort((a, b) => a - b),
      )
      assert(result.length <= 3600)
      assert(result.every((f) => f.values.length === a.length && f.values.every(Number.isFinite)))
    }
  })
test('stack, queue, linked list and operation boundaries', () => {
  const end = (kind, items, ops) => {
    lesson({ kind, items, ops })
    return linearSteps({ kind, items }, ops).at(-1)
  }
  assert.deepEqual(end('queue', [1, 2], [['enqueue', 3], ['dequeue']]).values, [2, 3])
  assert.deepEqual(end('stack', [1, 2], [['push', 3], ['pop']]).values, [1, 2])
  assert.match(end('stack', [], [['pop']]).note, /空/)
  assert.deepEqual(
    end(
      'linked',
      ['a', 'b'],
      [
        ['insert', 1, 'x'],
        ['remove', 2],
      ],
    ).values,
    ['a', 'x'],
  )
  assert.equal(end('linked', ['a', 'b'], [['find', 'b']]).focus, 1)
  assert.deepEqual(end('linked', [1], [['remove', 4]]).values, [1])
})
test('sparse tree visits, repeated labels, cyclic graphs, direction, disconnected vertices', () => {
  const nodes = ['A', 'B', 'C', null, 'D', 'B']
  for (const [order, want] of Object.entries({
    preorder: [0, 1, 3, 2, 4],
    inorder: [1, 3, 0, 4, 2],
    postorder: [3, 1, 4, 2, 0],
    level: [0, 1, 2, 3, 4],
  })) {
    lesson({ kind: 'tree', nodes, order })
    assert.deepEqual(treeTrace(nodes, order).visits, want)
  }
  const g = {
    kind: 'graph',
    nodes: ['A', 'B', 'C', 'D', 'E'],
    edges: [
      [0, 2],
      [0, 1],
      [1, 3],
      [3, 0],
    ],
    directed: true,
  }
  const visit = (order, start) => graphTrace(g, order, start).map((n) => n.current)
  assert.deepEqual(visit('bfs', 0), [0, 1, 2, 3])
  assert.deepEqual(visit('dfs', 0), [0, 1, 3, 2])
  assert.deepEqual(visit('dfs', 2), [2])
  assert.deepEqual(visit('bfs', 4), [4])
  assert.equal(JSON.parse(patchSpec(lesson(g), '{"content":{"start":1}}').content).start, 1)
})
test('reject malformed data structures and incompatible operations', () => {
  for (const data of [
    { kind: 'stack', ops: [['dequeue']] },
    { kind: 'linked', ops: [['insert', -1, 5]] },
    { kind: 'tree', nodes: [1, null, null, 2] },
    { kind: 'graph', nodes: ['a'], edges: [[0, 1]] },
    { kind: 'graph', nodes: [1, '1'], edges: [] },
    { kind: 'tree', nodes: [0], order: 'xyz' },
  ])
    assert.throws(() => lesson(data))
  assert.throws(() => lesson({ kind: 'radix' }, [1.4]))
})
