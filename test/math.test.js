import test from 'node:test'
import assert from 'node:assert/strict'
import { compile, lessonControls } from '../math.js'
import { inlineSpec } from '../ui/inline.js'
import { patchSpec } from '../revisions.js'
import {
  derivative,
  integral,
  approach,
  vectors,
  transform,
  holeEstimate,
  crossesJump,
} from '../engine/calculus.js'
const lesson = (content) => inlineSpec({ type: 'lesson', title: 'math', content })
test('bounded grammar, precedence and native Math spellings', () => {
  assert.equal(compile('-x^2 + 2^3^2')(2), 508)
  assert.equal(compile('Math.pow(x,2)+sin(Math.PI/2)')(3), 10)
  assert.equal(compile('x**-2')(2), 0.25)
  assert.equal(compile('ln(e)')(1), 1)
  for (const expr of [
    'x; alert(1)',
    'x.__proto__',
    'constructor(x)',
    'Math.random()',
    '(x',
    'x +',
    '2x',
    'x'.repeat(400),
    'x / /*hi*/ 1',
  ])
    assert.throws(() => lesson({ kind: 'derivative', expr }))
})
test('derivative compares one-sided slopes and shows secants', () => {
  const result = derivative(compile('x^2'), 2, 1)
  assert.equal(result.secant, 5)
  assert(Math.abs(result.slope - 4) < 1e-5)
  assert(Number.isNaN(derivative(Math.abs, 0, 1).slope))
  assert(Number.isNaN(derivative(Math.sin, 0, 0).secant))
})
test('signed midpoint sums, reversed bounds and nonfinite samples', () => {
  const f = compile('x*x')
  assert(Math.abs(integral(f, 0, 2, 100).sum - 8 / 3) < 0.0001)
  assert.equal(integral(f, 3, 0, 4).sum, -integral(f, 0, 3, 4).sum)
  assert.equal(integral(f, 1, 1, 4).sum, 0)
  assert(Number.isNaN(integral((x) => 1 / x, -1, 1, 20).ref))
})
test('two sides and point value are distinguished', () => {
  const { left, right, center } = approach(compile('sin(x)/x'), 0, 5)
  assert(Math.abs(left - 1) < 1e-10 && Math.abs(right - 1) < 1e-10)
  assert(Number.isNaN(center))
  assert.equal(approach(Math.sign, 0, 4).left, -1)
})
test('prevent false holes at poles and oscillations and avoid connecting across jumps', () => {
  assert(Math.abs(holeEstimate(compile('sin(x)/x'), 0) - 1) < 1e-10)
  assert(Number.isNaN(holeEstimate(compile('1/x^2'), 0)))
  assert(Number.isNaN(holeEstimate(compile('cos(1/x)'), 0)))
  assert(crossesJump(Math.sign, [-0.01, -1], [0, 0], 3))
  assert(!crossesJump((x) => 10 * x, [0, 0], [0.1, 1], 3))
})
test('vector projection, angles and zero vector', () => {
  const v = vectors({ ux: 1, uy: 0, vx: 0, vy: 2 })
  assert.equal(v.angle, 90)
  assert.deepEqual(v.sum, [1, 2])
  assert.deepEqual(v.projection, [0, 0])
  assert.equal(vectors({ ux: 0, uy: 0, vx: 0, vy: 2 }).projection, null)
})
test('collinear diagonals retain exact angles without flattening nearby directions', () => {
  const angle = (vx, vy) => vectors({ ux: 1, uy: -1, vx, vy }).angle
  assert.equal(angle(-1, 1), 180)
  assert.equal(angle(2, -2), 0)
  assert(Number.isNaN(angle(0, 0)))
  assert(angle(1, -0.999999999) > 0)
})
test('identity, shear, singularity and reflection', () => {
  const s = { a: 1, b: 2, c: 0, d: 1, t: 0, vx: 2, vy: 3 }
  assert.deepEqual(transform(s).result, [2, 3])
  assert.deepEqual(transform({ ...s, t: 1 }).result, [8, 3])
  assert.equal(transform({ ...s, d: -1, t: 0.5 }).det, 0)
  assert.equal(transform({ ...s, d: -1, t: 1 }).det, -1)
})
test('math lesson defaults, field limits and validated revisions', () => {
  const s = lesson({ kind: 'integral', expr: 'x^2' })
  assert.equal(JSON.parse(patchSpec(s, '{"content":{"n":32}}').content).n, 32)
  for (const p of [
    { kind: 'integral', expr: 'x', n: 0 },
    { kind: 'vector', u: [0] },
    { kind: 'transform', matrix: [[1, 1], [0]] },
    { kind: 'limit', expr: 'x', k: 7 },
    { kind: 'derivative', at: '0', expr: 'x' },
  ])
    assert.throws(() => lesson(p))
  for (const kind of ['derivative', 'limit', 'integral', 'vector', 'transform'])
    for (const c of lessonControls({ kind })) assert(c.min <= c.value && c.max >= c.value)
})
