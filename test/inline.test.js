import { createTool } from '../index.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseInline, inlineSpec, draftSpec } from '../ui/inline.js'
import { examples, tangent } from './examples.js'

test('inline quiz keeps the explanation without guessing how to map incomplete feedback', () => {
  const quiz = {
    kind: 'quiz',
    question: '哪个最大？',
    options: ['1', '4', '2', '3'],
    answer: 1,
    why: '4 最大',
  }
  const data = { ...quiz, feedback: ['正确', '易错点'] }
  const spec = { type: 'lesson', title: '数字比较', content: data }
  for (const content of [data, JSON.stringify(data)]) {
    assert.deepEqual(JSON.parse(parseInline(JSON.stringify({ ...spec, content })).content), quiz)
  }
  assert.deepEqual(data.feedback, ['正确', '易错点'])
  const full = { ...quiz, feedback: ['小于 4', '', '小于 4', '小于 4'] }
  assert.deepEqual(JSON.parse(parseInline(JSON.stringify({ ...spec, content: full })).content), full)
  for (const patch of [
    { answer: 4 },
    { why: '' },
    { feedback: [1] },
    { feedback: ['x'.repeat(501)] },
    { feedback: Array(9).fill('x') },
    { other: true },
  ]) {
    assert.throws(() => parseInline(JSON.stringify({ ...spec, content: { ...data, ...patch } })))
  }
})

test('declarative fences accept built-ins with object or encoded content', () => {
  for (const spec of examples.filter((s) => s.type !== 'interactive')) {
    assert.deepEqual(parseInline(JSON.stringify(spec)), spec)
    if (['chart', 'function'].includes(spec.type))
      assert.deepEqual(inlineSpec({ ...spec, content: JSON.parse(spec.content) }), spec)
  }
})
test('inline specs never load arbitrary engines, programs or revisions', () => {
  for (const patch of [
    tangent,
    { type: '../record' },
    { previous: 'a'.repeat(32) },
    { type: 'svg', content: '<svg viewBox="0 0 1 1"><script/></svg>' },
  ])
    assert.throws(() => inlineSpec({ ...examples[1], ...patch }))
  for (const expr of [
    'Math.sin(x);alert(1)',
    'Math.constructor(x)',
    'Math.sin.call(x)',
    'a.b',
    'Math.random()',
    '(()=>1)()',
    'document',
    'x//foo',
    'x+'.repeat(700),
  ]) {
    assert.throws(() =>
      inlineSpec({ type: 'function', title: 'test', content: { curves: [{ name: 'y', expr }] } }),
    )
  }
  assert.throws(() => parseInline(' '.repeat(80001)))
})

test('streaming preview never fills in partial data or executes program text', () => {
  const start = '{"title":"趋势","type":"chart","content":{"kind":"bar","labels":["a","b"],"series":['
  const line = '{"name":"含 \\" 和 } 字符","data":[1,2]}'
  assert.equal(draftSpec(start + line.slice(0, -2)), undefined)
  assert.equal(JSON.parse(draftSpec(start + line + ',{"name":"x","data":[12').content).series.length, 1)
  const svg = JSON.stringify({
    type: 'svg',
    title: '示意图',
    content: '<svg viewBox="0 0 120 80"><circle r="10"/><text x="2">A</text></svg>',
  })
  assert.match(draftSpec(svg.slice(0, svg.indexOf('<text') + 3)).content, /\/><\/svg>$/)
  assert.equal(draftSpec(svg.replace('circle', 'circle onload=bad').slice(0, -3)), undefined)
  assert.equal(draftSpec(svg.replace('svg', 'interactive').slice(0, -3)), undefined)
})

test('the live prompt leads with teaching, shows a static comparison by default', () => {
  const { guidance, description } = createTool({})
  assert.match(guidance.text, /先在正文/)
  assert.doesNotMatch(guidance.text, /所需图都准备好后/)
  assert.match(description, /without calling this tool/)
  const spec = parseInline(guidance.text.split('```dsh-visual\n')[1].split('\n```')[0])
  assert.equal(spec.type, 'function')
  assert.equal(spec.static, true)
  assert.equal(spec.controls, undefined)
  assert.equal(JSON.parse(spec.content).curves.length, 2)
})

test('one missing outer brace in a closed data fence does not lose the chart', () => {
  const data = JSON.stringify({
    type: 'chart',
    title: '各库位余量',
    content: { kind: 'bar', labels: ['东', '西'], series: [{ name: '存量', data: [4, 9] }] },
  })
  assert.deepEqual(parseInline(data.slice(0, -1) + '\n'), parseInline(data))
  for (const raw of [
    data.slice(0, -2),
    data.slice(0, -4),
    data.slice(0, -1) + ',',
    data + '{}',
    '{"title":"未结束',
    '{"type":"interactive","title":"wrong","content":"return 3"',
    '{"type":"lesson","title":"wrong","content":{"kind":"something"}',
  ])
    assert.throws(() => parseInline(raw))
})

test('nested plot settings receive exactly the same validation as top-level options', () => {
  const base = { type: 'function', title: '随半径变化的体积' }
  const controls = [{ key: 'k', label: '比例', min: 1, max: 5, step: 0.5, value: 2 }]
  const data = { x: [0, 4], curves: [{ name: '变化', expr: 'k*x**3' }] }
  const expected = inlineSpec({ ...base, controls, content: data })
  const content = { ...data, controls }
  for (const source of [content, JSON.stringify(content)]) {
    assert.deepEqual(parseInline(JSON.stringify({ ...base, content: source })), expected)
    assert.deepEqual(inlineSpec({ ...base, controls, content: source }), expected)
  }
  assert.ok(Object.hasOwn(content, 'controls'))
  assert.throws(() => inlineSpec({ ...base, content, static: true }), /Static/)
  assert.throws(() => inlineSpec({ ...base, controls: [], content }), /设置冲突/)
  for (const bad of [{ key: 'constructor' }, { key: 'x' }, { max: 0 }, { step: -1 }, { other: 1 }]) {
    assert.throws(() =>
      inlineSpec({ ...base, content: { ...data, controls: [{ ...controls[0], ...bad }] } }),
    )
  }
  assert.throws(() =>
    inlineSpec({ ...base, content: { ...content, curves: [{ name: '变化', expr: 'u*x' }] } }),
  )
  const series = { kind: 'bar', labels: ['小', '大'], series: [{ name: '数量', data: [3, 5] }] }
  const chart = { type: 'chart', title: '杯子' }
  assert.deepEqual(
    inlineSpec({ ...chart, content: { ...series, static: true } }),
    inlineSpec({ ...chart, content: series, static: true }),
  )
  assert.throws(() => inlineSpec({ ...chart, content: { ...series, controls } }))
})
