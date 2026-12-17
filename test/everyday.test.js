import test from 'node:test'
import assert from 'node:assert/strict'
import { budgetBalance, everydayState, weightedScores } from '../everyday.js'
import { inlineSpec } from '../ui/inline.js'
import { progressKey } from '../ui/progress.js'
const check = (content, fixed = false) =>
  inlineSpec({ type: 'lesson', title: '示例', content, static: fixed })
const plan = { kind: 'plan', stages: [{ name: '准备', tasks: ['阅读', '标记'] }] }
const budget = {
  kind: 'budget',
  income: 20.5,
  items: [
    ['通勤', 10.5],
    ['早餐', 11],
  ],
}
const decision = {
  kind: 'decision',
  criteria: ['速度', '舒适'],
  options: [
    { name: '高铁', scores: [9, 6] },
    { name: '汽车', scores: [6, 9] },
  ],
}
test('plan, decision and budget are validated in both static and live inline cards', () => {
  for (const p of [plan, budget, decision]) {
    const spec = check(p)
    assert.deepEqual(JSON.parse(spec.content), p)
    assert(check(p, true).static)
    assert.notEqual(progressKey('a', null, spec), progressKey('b', null, spec))
    assert.throws(() => check({ ...p, onclick: 'run()' }))
  }
})
test('input is bounded, labels are unique and array dimensions match', () => {
  for (const p of [
    { ...plan, stages: [] },
    { ...plan, stages: Array(13).fill(plan.stages[0]) },
    { ...plan, stages: [{ name: 'x', tasks: [] }] },
    { ...plan, stages: [{ name: 'x', tasks: Array(61).fill('a') }] },
    { ...plan, stages: [{ name: 'x', tasks: ['abc'], url: 'x' }] },
    { ...budget, income: -4 },
    { ...budget, income: 1e9 },
    { ...budget, income: 0.004 },
    { ...budget, items: [['a', '2']] },
    {
      ...budget,
      items: [
        ['A', 2],
        [' A', 3],
      ],
    },
    { ...budget, unit: 4 },
    { ...budget, items: Array(21).fill(['a', 0]) },
    { ...decision, options: [decision.options[0]] },
    { ...decision, weights: [1] },
    { ...decision, weights: [101, 1] },
    { ...decision, weights: [1.1, 1] },
    { ...decision, criteria: ['A', 'A'] },
    { ...decision, options: [decision.options[0], { name: '乙', scores: [11, 3] }] },
    { ...decision, options: [decision.options[0], { name: '乙', scores: [2] }] },
  ])
    assert.throws(() => check(p))
})
test('saved state is copied, restored by shape and discarded if incompatible', () => {
  const saved = { done: [true, false], weights: [8, 2], amounts: [10.1, 2, 3] }
  assert.deepEqual(everydayState(plan, saved), { done: saved.done })
  assert.deepEqual(everydayState(budget, saved), { amounts: saved.amounts })
  assert.deepEqual(everydayState(decision, saved), { weights: saved.weights })
  assert.notEqual(everydayState(plan, saved).done, saved.done)
  assert.deepEqual(everydayState(plan, { done: [true, 45] }), { done: [false, false] })
  assert.deepEqual(everydayState(budget, { amounts: [1, NaN, 3] }), { amounts: [20.5, 10.5, 11] })
  assert.deepEqual(everydayState(decision, { weights: [500, 0] }), { weights: [50, 50] })
})
test('money and weighted totals use hundredths; ties and zero weights do not pick an arbitrary winner', () => {
  assert.deepEqual(budgetBalance([0.3, 0.1, 0.2]), { left: 0, spent: 0.3 })
  assert.deepEqual(budgetBalance([0, 0, 2.75]), { left: -2.75, spent: 2.75 })
  assert.deepEqual(weightedScores(decision.options, [3, 3]), [
    { score: 7.5, best: true },
    { score: 7.5, best: true },
  ])
  assert.equal(weightedScores(decision.options, [0, 0]), null)
  assert.deepEqual(weightedScores(decision.options, [0, 5]), [
    { score: 6, best: false },
    { score: 9, best: true },
  ])
})
