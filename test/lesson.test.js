import test from 'node:test'
import assert from 'node:assert/strict'
import { steps } from '../engine/steps.js'
import { inlineSpec } from '../ui/inline.js'
import { progressKey } from '../ui/progress.js'
test('moves preserve the held key and the duplicate until write-back', () => {
  const a = [8, 3, 8, 6]
  const frames = steps('insertion', a)
  assert.deepEqual(frames[2].values, [8, 8, 8, 6])
  assert.equal(frames[2].key, 3)
  assert.equal(frames[2].hole, 0)
  assert.deepEqual(frames[3].values, [3, 8, 8, 6])
  assert.equal(frames[5].code, 'a[2] = key')
  assert.deepEqual(a, [8, 3, 8, 6])
  for (const kind of ['insertion', 'bubble'])
    for (const input of [a, [1], [0, -1, 3.5, -1], Array.from({ length: 50 }, (_, i) => 50 - i)]) {
      const seq = steps(kind, input)
      assert.deepEqual(
        seq.at(-1).values,
        [...input].sort((x, y) => x - y),
      )
      assert(seq.length <= 3600)
    }
})
test('teaching data stays declarative and bounded', () => {
  const parse = (content, numbers) => inlineSpec({ title: 'test', type: 'lesson', numbers, content })
  parse({ kind: 'insertion' }, [0])
  parse({ kind: 'ns', blocks: [{ while: 'x', body: [{ if: 'y', then: ['a'] }] }] })
  for (const invalid of [
    { kind: 'insertion' },
    { kind: 'sine', a: Infinity },
    { kind: 'sine', w: -2 },
    { kind: 'ns', blocks: [{ while: 'x' }] },
    { kind: 'trace', steps: [{ note: 'x', values: [1], focus: 1 }] },
    { kind: 'matrix', rows: [[1, 2], [3]] },
    { kind: 'quiz', question: 'x', options: ['a', 'b'], answer: 2, why: 'x' },
    { kind: 'ns', blocks: ['x'], script: 'x' },
  ])
    assert.throws(() => parse(invalid))
})
test('inline keys are scoped and never contain the source', () => {
  const s = { title: 'sensitive title' }
  assert.notEqual(progressKey('one', null, s), progressKey('two', null, s))
  assert(!progressKey('one', null, s).includes(s.title))
  assert.equal(progressKey(null, null, s), null)
})
import { question } from '../ui/question.js'
test('questions include the displayed state without code or quiz keys', () => {
  const spec = {
    title: 'test',
    type: 'lesson',
    content: JSON.stringify({ kind: 'quiz', options: ['A', 'secret'], answer: 1 }),
  }
  const text = question(
    { spec, version: 2 },
    { state: { choice: 0, numbers: [9, 8] }, frame: 3, total: 6 },
    'example',
  )
  assert.match(text, /第 4 \/ 6 步/)
  assert.match(text, /9, 8/)
  assert.match(text, /选择为 A/)
  assert.doesNotMatch(text, /secret|answer/)
})

test('N-S accepts the explicit empty alternative and still checks all nonempty nodes', () => {
  const parse = (blocks) =>
    inlineSpec({ title: '门禁灯状态', type: 'lesson', content: { kind: 'ns', blocks } })
  const test = { if: '有人经过', then: ['亮灯'] }
  parse([test])
  parse([{ ...test, else: [] }])
  parse([{ while: '未关闭', body: [{ ...test, else: [] }] }])
  for (const other of [null, {}, 0, '', [null], [{ call: '' }]])
    assert.throws(() => parse([{ ...test, else: other }]))
  assert.throws(() => parse([]))
  assert.throws(() => parse([{ if: '测试', then: [], else: [] }]))
})

import { validate } from '../spec.js'
import { problems } from '../repair.js'

test('lesson display defaults tolerate bounded decoration without changing step data or triggering repair', async () => {
  const trace = {
    kind: 'trace',
    names: ['年末余额 B_i（元）'],
    steps: [50000, 45521, 39203, 30293, 17725, 0].map((v, i) => ({
      values: [v],
      focus: 0,
      note: '第' + i + '年',
      code: 'B_' + i + '=' + v,
    })),
  }
  for (const lesson of [trace, { kind: 'matrix', rows: [[1, 2]] }, { kind: 'ns', blocks: ['input'] }]) {
    const title = '演示'
    const content = {
      ...lesson,
      title,
      legend: ['年末余额'],
      showLegend: true,
      showGrid: false,
      showLabels: true,
      colors: ['#abc', '#ABCDEF'],
      palette: ['#def'],
    }
    const spec = { type: 'lesson', title, content }
    const raw = JSON.stringify(spec)
    const tool = { ...spec, content: JSON.stringify(content) }
    for (const output of [inlineSpec(spec), validate(tool)])
      assert.deepEqual(JSON.parse(output.content), lesson)
    assert.equal(JSON.stringify(spec), raw)
    assert.equal(tool.content, JSON.stringify(content))
    assert.deepEqual(await problems('```dsh-visual\n' + raw + '\n```'), [])
  }
})

test('lesson display compatibility never accepts malformed settings, unknown data or invalid steps', async () => {
  const base = { kind: 'trace', names: ['v'], steps: [{ note: 'start', values: [7] }], legend: ['v'] }
  const parse = (content) => inlineSpec({ type: 'lesson', title: 'A', content })
  for (const extra of [
    { legend: { show: true } },
    { legend: ['<script>'] },
    { legend: Array(51).fill('v') },
    { colors: ['url(x)'] },
    { showGrid: 1 },
    { title: 'different' },
    { script: 'x' },
    { onclick: 'x' },
    { constructor: 'x' },
    { ['__proto__']: {} },
    { labels: ['x'] },
    { names: ['x', 'y'] },
    { steps: [{ ...base.steps[0], focus: 1 }] },
    { steps: [{ ...base.steps[0], legend: ['v'] }] },
    { steps: [] },
    { kind: 'unknown' },
  ])
    assert.throws(() => parse({ ...base, ...extra }))
  assert.throws(() =>
    parse({ kind: 'quiz', question: '?', options: ['a', 'b'], answer: 0, why: 'a', legend: ['a'] }),
  )
  const bad = { type: 'lesson', title: 'A', content: { ...base, steps: [] } }
  assert.equal((await problems('```dsh-visual\n' + JSON.stringify(bad) + '\n```')).length, 1)
})
