import test from 'node:test'
import assert from 'node:assert/strict'
import { withinBudget, inlineHeight, maxInlineHeight } from '../engine/budget.js'

test('inline sizing stays natural unless the viewport budget is exceeded', () => {
  for (const invalid of [0, -5, 3.2, Infinity, '800', null, Number.MAX_VALUE])
    assert.equal(inlineHeight(invalid), 0)
  for (const n of [220, 800, 1250, maxInlineHeight]) assert.equal(inlineHeight(n), n)
  assert.equal(inlineHeight(9032), maxInlineHeight)
})
test('bound dimensions, fonts and grid tracks independently of the viewport cap', () => {
  for (const [prop, value] of [
    ['height', '100dvh'],
    ['height', '99999px'],
    ['height', '1e5px'],
    ['width', 'calc(800px * 80)'],
    ['font-size', '900px'],
    ['line-height', '90'],
    ['padding', '0 500rem'],
    ['grid-template-columns', 'repeat(70, 1fr 1fr)'],
    ['grid-template-rows', 'repeat(80, 1fr) repeat(80, 2fr)'],
  ])
    assert.equal(withinBudget(prop, value), false, value)
  for (const [prop, value] of [
    ['height', '1200px'],
    ['font-size', '16px'],
    ['width', '100%'],
    ['line-height', '1.5'],
    ['grid-template-columns', 'repeat(12, minmax(0px, 1fr))'],
    ['transform', 'translateX(-20px)'],
  ])
    assert.equal(withinBudget(prop, value), true, value)
})

import { preflight, maxDepth, maxElements, maxCoordinates } from '../engine/markup.js'
import { validate } from '../spec.js'
test('markup estimates ignore comments and quotes, reject excessive depth, siblings and geometry', () => {
  preflight('<!--' + '<div>'.repeat(3000) + '--><div title="x > 2">1 < 2</div>')
  preflight('<div>'.repeat(maxDepth) + '</div>'.repeat(maxDepth))
  preflight('<br>'.repeat(maxElements))
  preflight('<svg><rect/>'.replace('<rect/>', '<rect/>'.repeat(400)) + '</svg>', true)
  assert.throws(() => preflight('<div>'.repeat(maxDepth + 1)))
  assert.throws(() => preflight('<span></span>'.repeat(maxElements + 1)))
  assert.throws(() => preflight('<path d="M' + '1 '.repeat(maxCoordinates + 1) + '"/>'))
  assert.throws(() =>
    validate({ type: 'interactive', title: 'depth', content: '<div>'.repeat(maxDepth + 1) }),
  )
})
test('static SVG accepts local artwork and rejects unsupported elements before rendering', () => {
  const svg = (part) =>
    validate({ type: 'svg', title: '图案', content: '<svg viewBox="0 0 40 40">' + part + '</svg>' })
  svg('<defs><linearGradient id="paint"/></defs><rect fill="url(#paint)"/>')
  for (const el of ['video', 'input', 'animateMotion', 'animateColor', 'filter'])
    assert.throws(() => svg('<' + el + '/>'))
})
