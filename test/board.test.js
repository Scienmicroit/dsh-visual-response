import test from 'node:test'
import assert from 'node:assert/strict'
import { boardItems } from '../board.js'
import { inlineSpec } from '../ui/inline.js'
import { sceneFor, sceneText } from '../scenes.js'
import { actionsFor } from '../actions.js'
const metric = { kind: 'metric', label: '温度', value: 0, unit: '℃' }
test('flat board combines components and isolates invalid siblings by original index', () => {
  const content = {
    columns: 2,
    items: [
      metric,
      { kind: 'board', items: [metric] },
      null,
      {
        kind: 'compare',
        options: [
          { name: '甲', points: ['轻'] },
          { name: '乙', points: ['快'] },
        ],
      },
    ],
  }
  const spec = inlineSpec({ title: 'test', type: 'board', content })
  assert.deepEqual(actionsFor(spec), ['compare', 'analyze'])
  assert.deepEqual(
    boardItems(content).map((x) => !!x.item),
    [true, false, false, true],
  )
  for (const items of [
    [],
    [{}],
    [{ ...metric, html: 'bad' }],
    [{ ...metric, value: '' }],
    Array(13).fill(metric),
  ])
    assert.throws(() => boardItems({ items }))
  assert.throws(() => boardItems({ items: [metric], columns: 0 }))
})
test('component hints are selected on demand and accepted by the same schema', () => {
  for (const [q, type] of [
    ['请画依赖图', 'drawing'],
    ['数据看板', 'board'],
    ['可以筛选的表格', 'board'],
  ]) {
    const hint = sceneText(sceneFor(q))
    const content = JSON.parse(hint.match(/content 如 (\{[^\n]*?\})。/)[1])
    inlineSpec({ title: q, type, content })
  }
})
test('local fallbacks never advertise actions for rejected components', () => {
  const items = [metric, { kind: 'calendar', events: [] }, { kind: 'compare', options: [] }]
  const spec = inlineSpec({ type: 'board', title: '验证', content: { items } })
  assert.deepEqual(actionsFor(spec), ['analyze'])
})
