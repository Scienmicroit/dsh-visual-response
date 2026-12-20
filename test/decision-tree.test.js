import assert from 'node:assert/strict'
import test from 'node:test'
import { sceneFor, sceneText } from '../scenes.js'
import { wantsDecisionTree } from '../engine/decision-tree.js'
import { figureText } from '../ui/copy-text.js'

test('round conditions and circular leaves keep their relationships when copied', () => {
  const content = 'flowchart TD\nA("天气") -->|晴| B(("出行"))\nA -->|雨| C(("在家"))'
  assert.equal(
    figureText({ title: '判定树', type: 'diagram', content }),
    '判定树\n天气（晴） → 出行\n天气（雨） → 在家',
  )
})

test('decision trees receive focused instructions in both languages', () => {
  for (const q of ['画一张判定树', '横向决策树', 'Show a decision tree', 'A classification tree']) {
    const scene = sceneFor(q)
    const text = sceneText(scene, true, true)
    assert.match(text, /flowchart TD.*LR/)
    assert.match(text, scene.english ? /rounded tests.*each leaf its own ID/i : /圆角矩形.*叶子单独/)
    assert.equal(sceneText(scene, true, true, 'off'), '')
    assert.ok(wantsDecisionTree({ title: q }))
  }
  assert.ok(wantsDecisionTree({ title: 'Weather', description: 'Decision tree' }))
  for (const title of [
    '程序流程图',
    '决策矩阵',
    '控制流图',
    'Binary tree',
    'Decision tree training flowchart',
  ]) {
    assert.ok(!wantsDecisionTree({ title }))
  }
  assert.ok(!sceneFor('画判断奇偶的流程图').keys.includes('decisionTree'))
  assert.equal(sceneText(sceneFor('纯文字解释决策树'), true, true), '')
})
