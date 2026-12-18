import test from 'node:test'
import assert from 'node:assert/strict'
import { sorts } from '../lessons.js'
import { steps, sortOverview, sortRows, sortStage } from '../engine/steps.js'
import { linearSteps, treeTrace, graphTrace } from '../engine/traversal.js'
import { inlineSpec, savedPlot } from '../ui/inline.js'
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
      assert.equal(result[0].pass, 0)
      if (input.length === 1) {
        assert.equal(result.length, 1)
        assert.match(sortStage(kind, result, 0), /0 /)
      } else {
        assert.equal(result.at(-1).pass, result.at(-2).pass)
        assert(result.every((s, i) => i === 0 || [0, 1].includes(s.pass - result[i - 1].pass)))
      }
      assert.deepEqual(a, input)
      assert.deepEqual(
        result.at(-1).values,
        a.sort((a, b) => a - b),
      )
      assert(result.length <= 3600)
      assert(result.every((f) => f.values.length === a.length && f.values.every(Number.isFinite)))
    }
  })
test('insertion has one pass per key, independent of shifts, initial and end frames', () => {
  const input = [5, 2, 4, 1]
  const frames = steps('insertion', input)
  assert.deepEqual(
    frames.map((s) => s.pass),
    [0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 3, 3, 3],
  )
  assert.equal(sortStage('insertion', frames, 0), '初始状态')
  assert.equal(sortStage('insertion', frames, 2), '第 1 趟')
  assert.equal(sortStage('insertion', frames, 12), '共 3 趟')
  const overview = sortOverview('insertion', input)
  assert.deepEqual(
    overview.map((r) => r.badge),
    ['初始', '第 1 趟', '第 2 趟', '第 3 趟'],
  )
  assert.deepEqual(
    overview.map((r) => r.values),
    [input, [2, 5, 4, 1], [2, 4, 5, 1], [1, 2, 4, 5]],
  )
  assert.deepEqual(
    overview.map((r) => r.note),
    ['原始数组', '插入 2', '插入 4', '插入 1'],
  )
})

test('sort summaries use actual scans, gaps, digits, partitions, merges and heap extractions', () => {
  for (const [kind, input, count, label] of [
    ['insertion', [1, 1, 2, 2], 3, '趟'],
    ['selection', [1, 1, 2, 2], 3, '趟'],
    ['bubble', [1, 2, 3, 4], 1, '趟'],
    ['bubble', [1, 3, 2, 4], 2, '趟'],
    ['bubble', [4, 3, 2, 1], 3, '趟'],
    ['shell', [8, 5, 3, 7, 6, 2, 1, 4], 3, '趟'],
    ['quick', [1, 3, 2], 1, '次分区'],
    ['quick', [1, 2, 3, 4], 3, '次分区'],
    ['merge', [2, 1, 4, 3], 3, '次归并'],
    ['heap', [5, 2, 4, 1], 3, '次取顶'],
    ['radix', [0, 0], 1, '趟'],
    ['radix', [9, -205, 20], 3, '趟'],
  ]) {
    const frames = steps(kind, input)
    const rows = sortOverview(kind, input)
    assert.equal(frames.at(-1).pass, count)
    assert.equal(sortStage(kind, frames, frames.length - 1), '共 ' + count + ' ' + label)
    assert.deepEqual(
      rows.map((s) => s.badge),
      [
        '初始',
        ...(kind === 'heap' ? ['建堆'] : []),
        ...Array.from({ length: count }, (_, i) => '第 ' + (i + 1) + ' ' + label),
      ],
    )
    assert.deepEqual(
      rows.at(-1).values,
      [...input].sort((a, b) => a - b),
    )
    const spec = inlineSpec({
      type: 'lesson',
      title: '逐趟结果',
      static: true,
      numbers: input,
      content: { kind },
    })
    assert.deepEqual(sortRows(spec, JSON.parse(spec.content)), rows)
  }
  const fixed = (numbers) =>
    inlineSpec({ type: 'lesson', title: '结果', static: true, numbers, content: { kind: 'radix' } })
  assert.throws(() => fixed(Array(13).fill(1)), /12/)
  assert.throws(() => fixed([1.5, -3]), /integers/)
})

test('bubble excludes the settled tail and quick puts pivot ties on the left', () => {
  const input = [1, 3, 2, 4]
  const scans = steps('bubble', input)
  assert.deepEqual(
    scans.filter((s) => s.pass === 1).map((s) => s.focus),
    [1, 2, 3],
  )
  assert.deepEqual(
    scans.filter((s) => s.pass === 2 && s.code !== '结束').map((s) => s.focus),
    [1, 2],
  )
  assert.deepEqual(
    sortOverview('bubble', input).map((r) => r.note),
    ['原始数组', '比较 3 对，归位 4', '比较 2 对，无交换，结束'],
  )
  const split = steps('quick', [2, 2, 1, 2])
  assert.deepEqual(
    split.filter((s) => s.note.includes('归位到下标')).map((s) => [s.pass, s.focus]),
    [
      [1, 3],
      [2, 0],
      [3, 2],
    ],
  )
})
test('old incorrect four-round title is corrected only for a verified complete sorting trace', () => {
  const steps = [
    { note: '初始：有序前缀只有 5', values: [5, 2, 4, 1] },
    { note: '插入 2 后', values: [2, 5, 4, 1] },
    { note: '插入 4 后', values: [2, 4, 5, 1] },
    { note: '插入 1 后', values: [1, 2, 4, 5] },
  ]
  const raw = {
    type: 'lesson',
    title: '插入排序的四轮结果',
    static: true,
    content: { kind: 'trace', steps },
  }
  const fixed = inlineSpec(raw)
  assert.equal(fixed.title, '插入排序的 3 趟结果')
  const player = inlineSpec({
    ...raw,
    static: false,
    numbers: [5, 2, 4, 1],
    content: { kind: 'insertion' },
  })
  assert.equal(player.title, '插入排序结果')
  assert.equal(savedPlot({ ...raw, content: JSON.stringify(raw.content) }).title, fixed.title)
  assert.equal(raw.title, '插入排序的四轮结果')
  assert.deepEqual(JSON.parse(fixed.content), raw.content)
  assert.deepEqual(
    sortRows(fixed, raw.content).map((s) => s.badge),
    ['初始', '第 1 趟', '第 2 趟', '第 3 趟'],
  )
  assert.equal(inlineSpec({ ...raw, title: '插入排序 4 趟演示' }).title, '插入排序的 3 趟演示')
  for (const title of [
    '插入排序第4轮结果',
    '插入排序前四轮结果',
    '插入排序的三轮结果',
    '四轮结果',
    '选择排序的四轮结果',
  ])
    assert.equal(inlineSpec({ ...raw, title }).title, title)
  for (const content of [
    { ...raw.content, steps: steps.slice(0, 3) },
    { ...raw.content, steps: [steps[0], steps[2], steps[1], steps[3]] },
    { ...raw.content, names: ['A', 'B', 'C', 'D'] },
    { ...raw.content, steps: [{ ...steps[0], note: '第一次比较' }, ...steps.slice(1)] },
  ]) {
    assert.equal(inlineSpec({ ...raw, content }).title, raw.title)
    assert.equal(sortRows(raw, content), undefined)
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
