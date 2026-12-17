import test from 'node:test'
import assert from 'node:assert/strict'
import { inlineSpec } from '../ui/inline.js'
import { frameFor } from '../ui/step-links.js'
import { patchSpec } from '../revisions.js'
import { sorts } from '../lessons.js'
import { steps } from '../engine/steps.js'
import { prediction } from '../engine/predict.js'
import { semaphore, schedule, paging, pipeline } from '../engine/systems.js'
const spec = (content, extra = {}) => inlineSpec({ title: '自测', type: 'lesson', content, ...extra })
test('numbered captions count initial state and semantic markers use domain indices', () => {
  assert.equal(frameFor('第 3 步 · 复制', 'insertion'), 2)
  assert.equal(frameFor('第3步｜测试', 'pv'), 2)
  assert.equal(frameFor('第 4 拍 · 停顿', 'pipeline'), 4)
  assert.equal(frameFor('第 1 次访问 · 左子树', 'tree'), 1)
  assert.equal(frameFor('第 2 次操作 · 入栈', 'stack'), 2)
  assert.equal(frameFor('时刻 2 · 时间片结束', 'schedule'), 2)
  assert.equal(frameFor('t=0 · 到达', 'schedule'), 0)
  assert.equal(frameFor('第 1 拍 · 停顿', 'paging'), null)
  assert.equal(frameFor('第 0 步 · 复制', 'insertion'), null)
  assert.equal(frameFor('第 1 步：普通标题', 'insertion'), null)
  assert.equal(frameFor('把 8 向右移动一位', 'insertion', [{ text: '把 8 向右移动一位', step: 3 }]), 2)
})
test('only playable figures support bounded unambiguous cue text', () => {
  const p = { kind: 'tree', nodes: ['A', 'B', 'C'] }
  spec(p, { cues: [{ step: 2, text: '根' }] })
  assert.throws(() =>
    spec(p, {
      cues: [
        { step: 2, text: '根' },
        { step: 1, text: '根' },
      ],
    }),
  )
  assert.throws(() => spec(p, { cues: [{ step: -1, text: '根' }] }))
  assert.throws(() => spec({ kind: 'vector' }, { cues: [{ step: 2, text: '根' }] }))
})
test('next-state answers use actual transitions, with distinct reasons for mistakes', () => {
  const ctx = (kind, state, sequence, frame, content = {}) => ({
    lesson: { kind, ...content },
    state,
    sequence,
    frame,
  })
  function expect(input, value) {
    const q = prediction(input)
    assert.deepEqual(q, prediction(input))
    assert.equal(q.options[q.answer].label, value)
    assert(q.options.every((o, i) => i === q.answer || o.feedback.length > 0))
    return q
  }
  expect(
    ctx(
      'pv',
      {},
      semaphore(1, [
        ['A', 'P'],
        ['B', 'P'],
      ]),
      1,
    ),
    '阻塞并入队',
  )
  const jobs = [
    ['A', 0, 4],
    ['B', 1, 2],
  ]
  expect(ctx('schedule', { policy: 'rr' }, schedule(jobs, 'rr', 2), 2, { jobs }), '进程 B')
  const q = expect(ctx('paging', { policy: 'lru' }, paging([1, 2, 1, 3], 2, 'lru'), 3), '淘汰页 2')
  assert.match(q.options.find((o) => o.label === '命中').feedback, /没有页 3/)
  assert.match(q.options.find((o) => o.label === '淘汰页 1').feedback, /最后访问/)
  expect(ctx('pipeline', {}, pipeline(['LW R1, 0(R2)', 'ADD R4, R1, R3'], true), 3), '译码停顿')
  expect(ctx('tree', { order: 'inorder' }, null, 0, { nodes: ['A', 'B', 'C'] }), 'B')
  expect(ctx('graph', { order: 'dfs', start: 0 }, null, 1, { nodes: ['A', 'B'], edges: [[0, 1]] }), 'B')
  expect(ctx('stack', { ops: [['pop']] }, null, 0, { items: [] }), '0')
  expect(ctx('linked', { ops: [['find', 2]] }, null, 0, { items: [1, 2] }), '下标 1')
  expect(ctx('insertion', {}, steps('insertion', [8, 3, 8, 6]), 1), '8')
})
test('every sorting transition offers a single answer and unique distractors', () => {
  for (const kind of sorts) {
    const sequence = steps(kind, [-1, 3, 3, -5, 2])
    for (let frame = 0; frame < sequence.length - 1; frame++) {
      const q = prediction({ lesson: { kind }, sequence, frame })
      const labels = q.options.map((o) => o.label)
      assert(labels.length >= 2 && labels.length === new Set(labels).size)
      assert(q.why && labels[q.answer] && labels[q.answer] !== 'NaN')
    }
  }
})
test('option-specific quiz feedback validates and can be revised', () => {
  const p = {
    kind: 'quiz',
    question: 'S 为 1，执行 P 会阻塞吗？',
    options: ['会', '不会'],
    answer: 1,
    why: '减 1 后为零。',
    feedback: ['不能把等于 0 当作阻塞。', ''],
  }
  const card = spec(p)
  assert.throws(() => spec({ ...p, feedback: ['不匹配'] }))
  assert.throws(() => spec({ ...p, feedback: [null, null] }))
  assert.equal(
    JSON.parse(patchSpec(card, '{"content":{"feedback":["注意条件是负数。",""]}}').content).feedback[0],
    '注意条件是负数。',
  )
})
test('a hint or a diagram cannot replace a checked quiz answer', () => {
  const p = {
    kind: 'quiz',
    diagram: { kind: 'ns', blocks: ['v=12', 'v=v/2'] },
    question: '结果？',
    hint: '观察除数',
    options: ['6', '24'],
    answer: 0,
    why: '12 除以 2 得 6',
  }
  spec(p)
  for (const patch of [
    { hint: [] },
    { diagram: { kind: 'ns', blocks: [] } },
    { diagram: { kind: 'quiz' } },
    { answer: 2 },
  ])
    assert.throws(() => spec({ ...p, ...patch }))
})
