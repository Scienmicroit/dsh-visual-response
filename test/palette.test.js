import test from 'node:test'
import assert from 'node:assert/strict'
import { answerColors } from '../ui/palette.js'
import { namedColors } from '../engine/palette.js'
import { inlineSpec } from '../ui/inline.js'
import { patchSpec } from '../revisions.js'
import { sceneText, sceneFor } from '../scenes.js'
const names = ['甲', '乙']
const chart = inlineSpec({
  title: '对照',
  type: 'chart',
  content: { kind: 'line', labels: ['1', '2'], series: names.map((name) => ({ name, data: [1, 2] })) },
})
test('colors are local to a single answer and survive order changes, subsets and type changes', () => {
  const turn = {}
  assert.deepEqual(answerColors(turn, chart), [
    ['甲', 0],
    ['乙', 1],
  ])
  const trace = { type: 'lesson', content: JSON.stringify({ kind: 'trace', names: ['乙', '甲'] }) }
  const b = answerColors(turn, trace)
  assert.deepEqual(b, [
    ['乙', 1],
    ['甲', 0],
  ])
  assert.deepEqual(answerColors({}, trace), [
    ['乙', 0],
    ['甲', 1],
  ])
  const svg = { type: 'svg', content: '<svg><text data-key="乙">乙</text></svg>' }
  assert.deepEqual(answerColors(turn, svg), [['乙', 1]])
  const d = {
    type: 'diagram',
    content: 'sequenceDiagram\nparticipant B as 乙\nparticipant A as 甲\nB->>A: msg',
  }
  assert.deepEqual(answerColors(turn, d), b)
  for (const dark of [false, true]) {
    const a = namedColors({ palette: names }, dark),
      c = namedColors(trace, dark, b)
    assert.equal(a('乙'), c('乙'))
    assert.notEqual(a('乙'), c('甲'))
  }
  assert.deepEqual(answerColors(null, trace), [])
})
test('palette is bounded, applies through revisions, and stays out of opt-outs', () => {
  assert.deepEqual(patchSpec(chart, JSON.stringify({ palette: names })).palette, names)
  for (const palette of [
    [],
    ['bad', 'bad'],
    [''],
    [' a'],
    null,
    ['甲', 5],
    Array.from({ length: 13 }, (_, i) => String(i)),
  ])
    assert.throws(() => inlineSpec({ ...chart, palette }))
  const scenario = sceneFor('只用静态图比较不同电路的状态')
  assert.match(sceneText(scenario, true, true), /跨图.*palette/)
  assert.equal(sceneText(scenario, true, true, 'off'), '')
})
