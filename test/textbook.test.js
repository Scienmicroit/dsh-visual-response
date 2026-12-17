import test from 'node:test'
import assert from 'node:assert/strict'
import { inlineSpec } from '../ui/inline.js'
const ns = (patch) =>
  inlineSpec({ type: 'lesson', title: '控制结构', content: { kind: 'ns', blocks: ['A'], ...patch } })
test('textbook symbols are declarative and keep semantic branch order', () => {
  const diagram = {
    notation: 'textbook',
    trueSide: 'right',
    labels: ['真', '假'],
    empty: 'arrow',
    blocks: [
      { if: 'ok', then: [{ call: '输出' }] },
      { until: 'ok', label: '检验 ok', side: 'right', body: ['重试'] },
    ],
  }
  assert.deepEqual(JSON.parse(ns(diagram).content), { kind: 'ns', ...diagram })
  ns({ blocks: [{ if: '无效', then: [], else: ['计算'] }] })
  for (const patch of [
    { notation: 'other' },
    { labels: ['a', 'a'] },
    { labels: ['a'] },
    { trueSide: 'T' },
    { empty: 'svg' },
    { blocks: [{ call: 'a', body: ['b'] }] },
    { blocks: [{ if: 'P', then: ['1'], trueSide: 'x' }] },
    { blocks: [{ until: 'p', body: ['y'], side: 'bad' }] },
  ])
    assert.throws(() => ns(patch))
})
test('trace links validate branch targets, snapshots and line numbers', () => {
  const trace = {
    kind: 'trace',
    diagram: { kind: 'ns', notation: 'textbook', blocks: [{ if: 'P', then: [{ call: 'A' }] }] },
    lines: ['if P', '  A()'],
    names: ['a'],
    steps: [
      { note: 'begin', line: 1, block: 1, values: [1] },
      { note: 'pass', line: 2, block: 2, values: [2] },
    ],
  }
  const parse = (content) => inlineSpec({ title: '排水', type: 'lesson', content })
  parse(trace)
  for (const patch of [
    { names: ['x', 'x'] },
    { diagram: { kind: 'trace' } },
    { lines: ['a'] },
    { lines: ['1', '2\n3'] },
    { names: ['x', 'y'] },
  ])
    assert.throws(() => parse({ ...trace, ...patch }))
  for (const patch of [
    { block: 3 },
    { block: 0 },
    { line: 1.5 },
    { line: '1' },
    { line: 0 },
    { values: [] },
  ]) {
    assert.throws(() => parse({ ...trace, steps: [{ ...trace.steps[0], ...patch }] }))
  }
})
