import assert from 'node:assert/strict'
import test from 'node:test'
import { compile } from '../math.js'
import { approach, crossesJump, derivative, holeEstimate } from '../engine/calculus.js'

const close = (got, expected, eps = 1e-7) =>
  assert(Math.abs(got - expected) < eps, `${got} is not near ${expected}`)

test('matching all six decimal probes is not evidence for a hole', () => {
  const f = compile('cos(2*pi*1e-4/x)')
  for (const h of [1e-4, 1e-5, 1e-6]) {
    close(f(-h), 1)
    close(f(h), 1)
  }
  // Two sequences approaching zero with different constant images.
  for (const n of [1, 10, 100, 1000]) {
    close(f(1e-4 / n), 1)
    close(f(1e-4 / (n + 0.5)), -1)
  }
  assert(Number.isNaN(holeEstimate(f, 0)))
  const { estimate } = approach(f, 0, 4)
  assert.equal(estimate.reason, 'unstable')
  assert(Number.isNaN(estimate.value))
  close(estimate.witnesses[0].v, -1)
  close(estimate.witnesses[1].v, 1)
  for (let k = 0; k <= 6; k++) {
    const result = approach(f, 0, k)
    assert.equal(result.left, f(-result.h))
    assert.equal(result.right, f(result.h))
    assert.deepEqual(result.estimate, estimate)
  }
})

test('shifted oscillations, small jumps, poles and domain boundaries withhold the marker', () => {
  for (const [expr, a] of [
    ['sin(2*pi*1e-4/x)', 0],
    ['cos(2*pi*1e-4/(x-1))', 1],
    ['1e-10*cos(2*pi*1e-4/x)', 0],
    ['1e-6*x/abs(x)', 0],
    ['1e9+x/abs(x)', 0],
    ['1/x', 0],
    ['1/x^2', 0],
    ['sqrt(x)/sqrt(x)', 0],
  ])
    assert(Number.isNaN(holeEstimate(compile(expr), a)), expr)
  assert.equal(approach(Math.sign, 0, 5).estimate.reason, 'sides')
  assert.equal(approach(Math.sqrt, 0, 5).estimate.reason, 'domain')
  assert.equal(approach(Math.sin, 1e20, 4).estimate.reason, 'precision')
})

test('smooth holes stay visible, a defined point is separate from the nearby trend', () => {
  for (const [expr, a, expected] of [
    ['sin(x)/x', 0, 1],
    ['(x^2-1)/(x-1)', 1, 2],
    ['(exp(x)-1)/x', 0, 1],
    ['x^2/x', 0, 0],
  ])
    close(holeEstimate(compile(expr), a), expected)
  const point = compile('sign(abs(x))')
  const result = approach(point, 0, 5)
  assert.equal(result.center, 0)
  close(result.estimate.value, 1)
  assert(Number.isNaN(holeEstimate(point, 0)))
})

test('constant values inside each decade can still alternate or diverge across decades', () => {
  for (const expr of [
    '1e-8*(-1)^floor(-log10(abs(x)))',
    '1e-6*floor(-log10(abs(x)))',
    '1e8+(-1)^floor(-log10(abs(x)))',
  ]) {
    const f = compile(expr)
    assert.equal(f(1e-4), f(1e-4 / Math.PI))
    assert.notEqual(f(1e-4), f(1e-5))
    assert(Number.isNaN(holeEstimate(f, 0)), expr)
    assert(Number.isNaN(derivative((x) => (x === 0 ? 0 : x * f(x)), 0, 1).slope), expr)
  }
})

test('paired secants can agree on a false derivative even with a defined center', () => {
  // f(0) = 0, but the difference quotient is the oscillating cosine.
  const f = (x) => (x === 0 ? 0 : x * Math.cos((2 * Math.PI * 1e-4) / x))
  assert(Number.isNaN(derivative(f, 0, 1).slope))
  for (const expr of [
    'abs(x)*cos(500000*pi*x)',
    '1e-8*abs(x)',
    'x^2+1e-8*abs(x)',
    'sign(x)',
    'sqrt(x)',
    'sin(x)/x',
  ]) {
    const d = derivative(compile(expr), 0, 1)
    assert(Number.isNaN(d.slope), expr)
    assert.notEqual(d.reason, 'stable')
  }
  const rounded = derivative(compile('1e12+x'), 0, 1)
  assert.equal(rounded.secant, 1)
  assert.equal(rounded.reason, 'precision')
  assert(Number.isNaN(rounded.slope))
})

test('ordinary slopes survive including flat, tiny and negative derivatives', () => {
  for (const [expr, x, expected] of [
    ['x^2', 0, 0],
    ['x^3', 0, 0],
    ['sin(x)', 0, 1],
    ['cos(x)', 0, 0],
    ['-3*x+7', 2, -3],
    ['1e-8*x', 0, 1e-8],
  ]) {
    const f = compile(expr)
    const result = derivative(f, x, 0)
    assert(Number.isNaN(result.secant))
    close(result.slope, expected, expected === 1e-8 ? 1e-14 : 1e-7)
    assert.equal(derivative(f, x, -1).slope, result.slope)
  }
})

test('chord refinement catches hidden poles and tiny steps without cutting steep lines', () => {
  const gap = (f, a, b, span) => crossesJump(f, [a, f(a)], [b, f(b)], span)
  for (const p of [0.0014, 0.004, 0.005, 0.0083]) {
    for (const n of [1, 2]) assert(gap((x) => 1 / (x - p) ** n, 0, 0.01, 1e7))
  }
  assert(gap(Math.floor, -0.1, 0.1, 100))
  assert(gap((x) => 1e-6 * Math.sign(x), -0.1, 0.1, 1))
  assert(!gap((x) => 100 * x, 0, 0.1, 5))
  assert(!gap((x) => x * x, -0.01, 0.01, 1))
  assert(!gap(Math.abs, -0.01, 0.01, 1))
  assert(!gap(Math.sqrt, 0, 0.01, 1))
})
