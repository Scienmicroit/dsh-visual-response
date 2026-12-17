import test from 'node:test'
import assert from 'node:assert/strict'
import { actionPrompt, actionsFor } from '../actions.js'
import { inlineSpec } from '../ui/inline.js'

const plan = inlineSpec({
  type: 'lesson',
  title: '准备',
  content: { kind: 'plan', stages: [{ name: '启动', tasks: ['阅读'] }] },
})
test('only built-in actions are available and drafts contain a bounded snapshot', () => {
  assert.deepEqual(actionsFor(plan), ['replan'])
  const snapshot = { state: { otherUser: 'private', token: 'secret' }, frame: 2, total: 4 }
  const text = actionPrompt('replan', { spec: plan, version: 1 }, snapshot, '已完成\n下一步')
  assert.equal(text.split('\n').length, 3)
  assert.deepEqual(JSON.parse(text.split('> ')[1]), {
    action: 'replan',
    title: '准备',
    type: 'lesson',
    version: 1,
    step: 3,
    visible: '已完成\n下一步',
  })
  assert.throws(() => actionPrompt('analyze', { spec: plan }, snapshot, ''))
  for (const actions of [
    [],
    ['__proto__'],
    ['replan', 'replan'],
    [{ label: '发送' }],
    ['https://example.invalid'],
    ['replan', 'compare', 'analyze', 'practice'],
  ])
    assert.throws(() => inlineSpec({ ...plan, actions }))
  assert.deepEqual(actionsFor({ ...plan, static: true }), [])
})
